"""User-initiated, rate-limited cache warming. Never execute mod code."""
import html
import subprocess
import json
import os
import re
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,127}")
MAX_HEADER = 1024 * 1024
MAX_CATALOG = 8 * 1024 * 1024
NETWORK_GAP = 1.2
BATCH_GAP = 0.12
_condition = threading.Condition()
_status = dict(ok=True, state="idle", done=0, total=0, failed=0, label="未开始")
_generation = 0
_pending = None
_active = False


class Cancelled(Exception):
    pass


def _checkpoint(job, delay=0):
    until = time.monotonic() + delay
    with _condition:
        while job == _generation:
            if _status["state"] == "paused":
                _condition.wait()
            elif until > time.monotonic():
                _condition.wait(max(0, until - time.monotonic()))
            else:
                return
    raise Cancelled()


def _progress(job, **changes):
    with _condition:
        if job != _generation:
            raise Cancelled()
        _status.update(changes)


def control(action):
    """Acknowledges controls immediately, even during network I/O or inference."""
    global _generation, _pending, _active
    with _condition:
        state = _status["state"]
        if action in ("catalog", "all"):
            if state not in ("running", "paused"):
                _generation += 1
                _pending = (_generation, action)
                _status.update(state="running", done=0, total=0, failed=0, label="正在读取插件目录")
                if not _active:
                    _active = True
                    threading.Thread(target=_background, name="translation-preload", daemon=True).start()
        elif action == "stop":
            _generation += 1
            _pending = None
            _status.update(state="idle", label="已停止")
        elif action == "pause":
            if state == "running":
                _status.update(state="paused")
        elif action == "resume":
            if state == "paused":
                _status.update(state="running")
        elif action != "status":
            return dict(_status, ok=False)
        if action != "status":
            _condition.notify_all()
        return _status.copy()


def _background():
    # A restart waits for the previous outstanding request to return. At most one
    # preload task can ever read the network or write the cache at a time.
    global _active, _pending
    while True:
        with _condition:
            if _pending is None:
                _active = False
                return
            job, mode = _pending
            _pending = None
        try:
            _checkpoint(job)
            _run(job, mode)
        except Cancelled:
            pass
        except Exception:
            with _condition:
                if job == _generation:
                    _status.update(state="error", label="预翻译未完成，请检查本地缓存和翻译组件")


def _header(stream, job=None):
    buf = bytearray()
    while len(buf) < MAX_HEADER:
        if job is not None:
            _checkpoint(job)
        chunk = stream.read(min(32768, MAX_HEADER - len(buf)))
        if not chunk:
            break
        buf.extend(chunk)
        end_readme = buf.find(b"==/WindhawkModReadme==")
        if b"==/WindhawkModSettings==" in buf:
            break
        if (end_readme >= 0 and b"==WindhawkModSettings==" not in buf
                and buf.find(b"#include", end_readme) >= 0):
            break
    return buf.decode("utf-8-sig", errors="replace")


def _repository(mod_id):
    # Use the host's documented read-only API. No shell, PATH lookup, or mod execution.
    cli = ROOT.parent / "windhawk-cli.exe"
    args = ["show", mod_id] if mod_id else ["list", "--no-external"]
    try:
        result = subprocess.run(
            [str(cli), "--app-root", str(cli.parent), "--json", "--quiet", "repo", *args],
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            timeout=25, cwd=cli.parent, creationflags=subprocess.CREATE_NO_WINDOW)
    except subprocess.TimeoutExpired:
        raise OSError("repository timeout") from None
    if len(result.stdout) > MAX_CATALOG:
        raise ValueError("catalog size")
    if result.returncode:
        error = OSError("repository unavailable")
        if re.search(rb"\b(?:403|429)\b", result.stdout):
            error.code = 429
        raise error
    reply = json.loads(result.stdout)
    if reply.get("success") is not True or not isinstance(reply.get("data"), dict):
        raise ValueError("invalid repository response")
    return reply["data"]


def _fetch(job, mod_id=None):
    if mod_id is not None and not ID.fullmatch(mod_id):
        raise ValueError("mod id")
    _checkpoint(job)
    data = _repository(mod_id)
    _checkpoint(job)
    if mod_id is not None:
        if data.get("id") != mod_id:
            raise ValueError("mod mismatch")
        return data
    catalog = data["mods"]
    if not isinstance(catalog, list) or not 1 <= len(catalog) <= 15_000:
        raise ValueError("invalid catalog")
    return {row["id"]: row.get("metadata", {}) for row in catalog if isinstance(row, dict)
            and isinstance(row.get("id"), str) and ID.fullmatch(row["id"])}


def _initial_text(items, depth=0):
    if not isinstance(items, list) or depth > 24:
        return
    for item in items:
        if isinstance(item, list):
            yield from _initial_text(item, depth+1)
        if not isinstance(item, dict) or "key" not in item:
            continue
        for field in ("name", "description"):
            if isinstance(item.get(field), str):
                yield item[field]
        if isinstance(item.get("options"), list):
            for option in item["options"]:
                if isinstance(option, dict):
                    yield from (s for s in option.values() if isinstance(s, str))
        yield from _initial_text(item.get("value"), depth+1)


def _local_files():
    root = os.environ.get("PROGRAMDATA") or os.environ.get("ProgramData")
    if not root or not Path(root).is_absolute() or root.startswith(("\\\\", "//")):
        return {}
    path = Path(root) / "Windhawk" / "ModsSource"
    if any(p.is_symlink() or getattr(p, "is_junction", lambda: False)() for p in (path.parent, path)):
        return {}
    return {p.name[:-7]: p for p in path.glob("*.wh.cpp")
            if ID.fullmatch(p.name[:-7]) and not p.is_symlink() and p.is_file()}


def _block(src, kind):
    start, end = "==WindhawkMod" + kind + "==", "==/WindhawkMod" + kind + "=="
    section = src.partition(start)[2].partition(end)
    if section[0] and not section[1]:
        raise ValueError("truncated metadata")
    return section[0].partition("/*")[2].rpartition("*/")[0].strip()


def _settings(raw, *, options_only=False):
    if not raw:
        return
    import yaml
    if len(raw) > 384 * 1024:
        raise ValueError("settings size")
    # Preflight before constructing objects. No anchors, aliases, custom tags,
    # pathological nesting or huge collections, even with safe_load.
    depth = 0
    for i, evt in enumerate(yaml.parse(raw, Loader=yaml.SafeLoader)):
        if i > 16000 or getattr(evt, "anchor", None) is not None or getattr(evt, "tag", None):
            raise ValueError("YAML metadata")
        if isinstance(evt, (yaml.MappingStartEvent, yaml.SequenceStartEvent)):
            depth += 1
            if depth > 24:
                raise ValueError("YAML depth")
        elif isinstance(evt, (yaml.MappingEndEvent, yaml.SequenceEndEvent)):
            depth -= 1

    def walk(item):
        if isinstance(item, list):
            for child in item:
                yield from walk(child)
        elif isinstance(item, dict):
            for key in (("$options",) if options_only else ("$name", "$description", "$options")):
                field = item.get(key + ":zh-CN") or item.get(key) or item.get(key + ":en")
                if key == "$options" and isinstance(field, list):
                    for option in field:
                        if isinstance(option, dict) and len(option) == 1:
                            yield from (s for s in option.values() if isinstance(s, str))
                elif key != "$options" and isinstance(field, str):
                    yield field
            for key, child in item.items():
                if isinstance(key, str) and not key.startswith("$") and isinstance(child, (dict, list)):
                    yield from walk(child)

    # BaseLoader only constructs strings, lists and dictionaries. Keep
    # unquoted "On", "Off", "Yes" and "No" exactly as the dropdown shows them.
    data = yaml.load(raw, Loader=yaml.BaseLoader) if options_only else yaml.safe_load(raw)
    yield from walk(data)


def option_labels(mod_id):
    """Return only static dropdown labels; independent of any paused preload."""
    if not isinstance(mod_id, str) or not ID.fullmatch(mod_id):
        return []
    try:
        import worker as engine
        source = _local_files().get(mod_id)
        if source is None:
            return []
        with source.open("rb") as stream:
            definition = _block(_header(stream), "Settings")
        labels = {}
        remaining = 16384
        for raw in _settings(definition, options_only=True):
            text = raw.strip()
            if (text in labels or not engine.safe_text(text, 256)
                    or not engine.ASCII_WORD.search(text) or engine.HAN.search(text)
                    or engine.CODE.search(text) or re.search(r"[\r\n\t<>]", text)):
                continue
            if len(labels) >= 384 or len(text) > remaining:
                break
            labels[text] = None
            remaining -= len(text)
        return list(labels)
    except Exception:
        return []


def _readme(md):
    # Text fragments correspond to text nodes in rendered Markdown. Discard
    # destinations, code, images and tags rather than following any links.
    lines, fence, blocked = [], "", ""
    for line in md.splitlines():
        part = line.strip()
        lower = part.lower()
        if not blocked:
            tag = re.search(r"<(script|style|pre|code)\b|<!--", lower)
            if tag and not fence:
                blocked = "</" + tag[1] + ">" if tag[1] else "-->"
        if blocked:
            if blocked in lower:
                blocked = ""
            lines.append("")
            continue
        if part.startswith(("\x60\x60\x60", "~~~")):
            fence = "" if part.startswith(fence) and fence else fence or part[:3]
            lines.append("")
        elif not fence and not line.startswith(("    ", "\t")):
            tag = re.match(r"^(?:#{1,6}|[-*+>]|\d+\.)\s+", part)
            if tag:
                lines.append("")
                part = part[tag.end():]
            lines.append(part)
            if tag and tag[0].startswith("#"):
                lines.append("")
    for paragraph in re.split(r"\n{2,}", "\n".join(lines)):
        plain = re.sub(r"\s+", " ", paragraph).strip()
        plain = re.sub(r"!\[[^\[\]]*\]\([^)]*\)|\x60[^\x60]*\x60|<[^<>]+>", "\n", plain)
        plain = re.sub(r"\[([^\[\]]+)\]\([^)]*\)", r"\n\1\n", plain)
        for fragment in re.split(r"\*\*|__|[|\n]", plain):
            text = html.unescape(fragment.strip(" *~"))
            if text:
                yield text


def _candidates(texts, engine):
    seen = set()
    for text in texts:
        if not isinstance(text, str):
            continue
        for piece in ([text] if len(text) <= 640 else engine.chunks(text)):
            piece = " ".join(piece.split())
            if (piece not in seen and engine.safe_text(piece, 640)
                    and engine.ASCII_WORD.search(piece) and not engine.HAN.search(piece)
                    and not engine.CODE.search(piece)):
                seen.add(piece)
                yield piece


def _warm(job, engine, db, texts):
    pending = []
    for text in _candidates(texts, engine):
        _checkpoint(job)
        if not engine.lookup(db, text):
            pending.append(text)
    for start in range(0, len(pending), 4):
        _checkpoint(job, BATCH_GAP)
        batch = pending[start:start + 4]
        values = engine.translate(batch)
        _checkpoint(job)
        valid = [(s, v) for s, v in zip(batch, values) if engine.safe_text(v)]
        if valid:
            engine.remember(db, valid)


def _run(job, mode):
    # worker.py runs in __main__. A separate module gives the background job
    # its own model instance and SQLite connection, with no inference queue
    # shared with foreground requests.
    import worker as engine
    db, persistent = engine.open_store()
    try:
        if not persistent:
            _progress(job, state="error", label="预翻译需要可写的本地缓存")
            return
        _process(job, mode, engine, db)
    finally:
        if db is not None:
            db.close()
        engine.load_engine.cache_clear()


def _process(job, mode, engine, db):
    known = json.loads((ROOT / "mods.json").read_text(encoding="utf-8-sig"))
    local = _local_files() if mode == "all" else {}
    try:
        catalog = _fetch(job)
        online = bool(catalog)
    except (OSError, KeyError, ValueError, TypeError, RecursionError):
        online = False
    if not online:
        catalog = dict.fromkeys(known, {})
    detail_ids = list(local)
    if mode == "all" and online:
        detail_ids.extend(key for key in catalog if key not in local)
    total = len(catalog) + len(detail_ids)
    done = failed = 0
    _progress(job, total=total, label="目录名称和简介" if online else "离线目录")
    for mod_id, metadata in catalog.items():
        _checkpoint(job)
        row = known.get(mod_id, ["", ""])
        if isinstance(metadata, dict):
            _warm(job, engine, db, (metadata[k] for i, k in enumerate(("name", "description"))
                                    if metadata.get(k) and metadata[k] != row[i]))
        done += 1
        _progress(job, done=done)
    failures = 0
    for mod_id in detail_ids:
        _checkpoint(job)
        _progress(job, label="已安装插件的设置和说明" if mod_id in local else "目录插件的设置和说明")
        try:
            if mod_id in local:
                with local[mod_id].open("rb") as stream:
                    source = _header(stream, job)
                readme = _block(source, "Readme")
                settings = _settings(_block(source, "Settings"))
            else:
                _checkpoint(job, NETWORK_GAP)
                detail = _fetch(job, mod_id)
                readme = detail.get("readme")
                settings = _initial_text(detail.get("initialSettings"))
                failures = 0
            if isinstance(readme, str) and readme:
                known_fields = known.get(mod_id, [])[:2]
                _warm(job, engine, db, (text for text in _readme(readme) if text not in known_fields))
            _warm(job, engine, db, settings)
        except Cancelled:
            raise
        except Exception as exc:
            failed += 1
            if isinstance(exc, OSError) and mod_id not in local:
                failures += 1
                if failures >= 3 or getattr(exc, "code", 0) in (403, 429):
                    _progress(job, state="error", failed=failed, label="下载受限或网络中断，已有译文已保留")
                    return
        done += 1
        _progress(job, done=done, failed=failed)
    _checkpoint(job)
    label = "目录已就绪" if mode == "catalog" else "预翻译完成"
    if not online:
        label = "离线，已使用随包词典" + ("和已安装的插件" if local else "")
    _progress(job, state="done", label=label)
