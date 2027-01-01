"""Windhawk offline en→zh worker. Local JSON lines over standard I/O only."""
import json
import os
import re
import sys
import time
from collections import Counter
from functools import lru_cache
from pathlib import Path

try:
    import sqlite3
except ImportError:  # A stripped-down runtime can still run the translator.
    sqlite3 = None

ROOT = Path(__file__).resolve().parent
MODEL = ROOT / "mtmodel"
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "mtlib"))


@lru_cache(maxsize=1)
def load_engine():
    import ctranslate2
    import sentencepiece
    from opencc import OpenCC

    # In-memory model_proto also works when the parent directory contains Han.
    sp = sentencepiece.SentencePieceProcessor(
        model_proto=(MODEL / "sentencepiece.model").read_bytes())
    ct = ctranslate2.Translator(str(MODEL / "model"), device="cpu",
                              compute_type="int8", inter_threads=1, intra_threads=3)
    return sp, ct, OpenCC("t2s")


HAN = re.compile(r"[\u3400-\u9fff]")
ASCII_WORD = re.compile("[a-zA-Z]{2}")
CODE = re.compile(
    r"^(?:#(?:include|define)\b|//|/\*|[{}<>]|[-+]?\d+(?:\.\d+)*$)"
    r"|(?:=>|::|\{[^{}]*;|[;{}]\s*$|\w+\([^()]*\)\s*;|\w+\s*:=)"
)
SHORT = {
    "file explorer": "文件资源管理器", "windows explorer": "Windows 资源管理器",
    "start menu": "开始菜单", "action center": "操作中心",
    "notification center": "通知中心", "quick settings": "快速设置",
    "background opacity": "背景不透明度", "window opacity": "窗口不透明度",
    "taskbar opacity": "任务栏不透明度", "transparent": "透明",
    "acrylic": "亚克力", "mica": "云母", "rounded corners": "圆角",
    "recommended": "推荐", "advanced options": "高级选项",
    "enabled by default": "默认启用", "disabled by default": "默认禁用",
    "enable this mod": "启用此插件", "disable this mod": "停用此插件",
    "yes": "是", "no": "否", "show more": "显示更多", "hide more": "收起",
    "changelog": "更新日志", "what's new": "更新内容", "known issues": "已知问题",
    "usage": "使用方法", "how to use": "使用方法", "how it works": "工作原理",
    "installation": "安装方法", "configuration": "配置", "settings": "设置",
    "features": "功能", "examples": "示例", "example": "示例",
    "troubleshooting": "故障排查", "compatibility": "兼容性",
    "requirements": "使用条件", "limitations": "限制", "important": "重要提示",
    "note": "注意", "warning": "警告", "credits": "鸣谢", "license": "许可证",
    "left click": "单击左键", "right click": "单击右键", "middle click": "单击中键",
    "single click": "单击", "double click": "双击", "mouse hover": "鼠标悬停",
    "do not show this message again": "不再显示此消息",
    "don't show this message again": "不再显示此消息",
    "registry": "注册表", "registry editor": "注册表编辑器",
    "shift": "Shift 键", "ctrl": "Ctrl 键", "alt": "Alt 键", "win": "Win 键",
    "modifier keys": "辅助键", "mouse wheel": "鼠标滚轮", "scroll": "滚动",
    "mute": "静音", "unmute": "取消静音", "mute/unmute": "静音或取消静音",
    "mute toggle": "静音切换", "toggle mute": "切换静音", "muted": "已静音",
    "volume": "音量", "system volume": "系统音量", "volume indicator": "音量指示器",
    "volume control": "音量控制", "volume control indicator": "音量控制指示器",
    "aspect ratio": "宽高比", "min/max": "最小值和最大值",
    "absolute sizing": "固定尺寸", "percentage-based scaling": "按百分比缩放",
    "scroll area": "滚动区域", "tray area": "系统托盘区域", "scroll anywhere": "在任意位置滚动",
    "minimum": "最小值", "maximum": "最大值", "default": "默认", "pixels": "像素",
    "size": "大小", "width": "宽度", "height": "高度", "icon size": "图标大小",
    "taskbar height": "任务栏高度", "button width": "按钮宽度", "icon spacing": "图标间距",
    "volume change step": "每次调节的音量", "no automatic mute toggle": "禁止自动切换静音状态",
    "ctrl + scroll to change volume": "按住 Ctrl 并滚动滚轮调节音量",
    "scroll anywhere modifier keys": "在任意位置滚动时需按住的辅助键",
    "full screen scrolling": "全屏时仍可滚动", "additional scroll regions": "额外滚动区域",
    "the taskbar without the tray area": "任务栏（不含系统托盘）",
    "the tray area": "系统托盘区域", "none (only additional scroll regions)": "无（仅使用额外滚动区域）",
    "middle click to mute": "单击鼠标中键切换静音",
    "small taskbar button width": "任务栏小按钮宽度",
    "also check out the": "另请参阅", "also check out": "另请参阅",
    "percentage of the original size": "相对于原始大小的百分比",
    "used when absolute sizing is disabled": "未启用固定尺寸时生效",
    "only used when absolute sizing is enabled": "仅在启用固定尺寸时生效",
    "fits minimum constraints as best as possible": "尽可能满足最小尺寸要求",
    "set to 0 to disable": "设为 0 即可停用",
    "allows to configure the volume change that will occur with each notch of mouse wheel movement":
        "设置鼠标滚轮每滚动一格时音量的变化幅度",
    "note that scrolling won't work when the foreground window is of an elevated process (such as windhawk or task manager)":
        "注意，前台窗口以管理员身份运行时（例如 Windhawk 或任务管理器），滚轮调节无效",
}
TERMS = (
    ("文件浏览器", "文件资源管理器"), ("档案总管", "文件资源管理器"),
    ("文件探索器", "文件资源管理器"), ("Windows 探索器", "Windows 资源管理器"),
    ("启动菜单", "开始菜单"), ("Start 菜单", "开始菜单"), ("动作中心", "操作中心"),
    ("“启动”菜单", "开始菜单"), ("“开始”菜单", "开始菜单"),
    ("关上窗户", "关闭窗口"), ("打开窗户", "打开窗口"), ("窗户", "窗口"),
    ("任务条", "任务栏"), ("系统托盘区", "系统托盘"),
    ("不透明性", "不透明度"), ("丙烯酸", "亚克力"), ("丙烯", "亚克力"),
    ("四舍五入的角", "圆角"), ("四舍五入的任务栏", "圆角任务栏"),
    ("任务栏角", "任务栏边角"), ("双重点击", "双击"),
    ("透明度水平", "透明度"), ("字体重量", "字体粗细"), ("样式器", "美化"),
    ("不透明到", "不透明度设为"), ("不透明设置", "不透明度设置"),
    ("不透明降低", "不透明度降低"), ("不透明改为", "不透明度改为"),
    ("鼠标轮", "鼠标滚轮"), ("被扣下", "被按住"), ("中间单击", "中键单击"),
    ("绝对缩放", "固定尺寸"), ("绝对大小", "固定尺寸"), ("绝对尺寸", "固定尺寸"),
    ("基于百分比的缩放", "按百分比缩放"), ("最小/最大", "最小和最大"),
    ("最低限度的限制", "最小值限制"), ("新建筑", "新版本"),
    ("尊重最大限制", "遵守上限"), ("像素约束", "像素限制"),
    ("，像素", "，单位为像素"), ("按钮宽：", "按钮宽度："),
)
MONTHS = "January February March April May June July August September October November December".split()
MONTH_NUM = {name.lower(): n for n, name in enumerate(MONTHS, 1)}
DATE = re.compile(r"\b(" + "|".join(MONTHS) + r")\s+(\d{4})\b", re.I)
GLOSSARY = {
    "aspect ratio": "宽高比", "aspect ratios": "宽高比", "registry": "注册表",
    "mute/unmute": "切换静音状态", "unmute": "取消静音", "mute": "静音",
    "muted": "静音", "unmuted": "取消静音", "mute status": "静音状态",
    "modifier keys": "辅助键", "volume indicator": "音量指示器",
    "min/max": "最小和最大", "volume control indicator": "音量控制指示器",
}
GLOSS = re.compile(r"\b(?:" + "|".join(map(re.escape, sorted(GLOSSARY,key=len,reverse=True))) + r")\b", re.I)
# Keep machine-readable terms out of translation. Require a one-to-one match
# between placeholders and output, even when the sentence order changes.
FROZEN = re.compile(
    r"`[^`\n]+`|(?:https?://|www\.)[^\s<>]+|[\w.-]+@[\w.-]+\.\w+"
    r"|(?:[a-zA-Z]:\\|%[\w]+%\\)[^\r\n<>|\t]*"
    r"|(?i:\b(?:ctrl|win|shift|alt|control|super|windows)(?:\s*\+\s*(?:[\w]+|[+-]))+)"
    r"|\b(?:F\d{1,2}|(?i:ctrl|shift|alt|win)|Esc|Enter|Spacebar|Backspace|Tab|Del|PgUp|PgDn)\b"
    r"|\b\d+(?:\.\d+)?(?:[ \t]*[xX×][ \t]*\d+(?:\.\d+)?){1,2}(?:[ \t]*px)?\b"
    r"|(?i:\bWindows\s+(?:XP|Vista|\d+(?:\.\d+)?)\s+(?:version\s+)?\d{2}H\d\b)"
    r"|(?<!\w)[+-]?\d+(?:\.\d+)?%?[-–]\d+(?:\.\d+)?%?"
    r"|\b(?:[\w-]+\.)+(?:exe|dll|ini|json|cpp|yaml|yml|xml|bat|cmd|msi|ps1|zip|reg)\b"
    r"|\b(?:Windhawk|WindHawk|macOS|iOS|Android|Windows\s+(?:XP|Vista|\d+(?:\.\d+)?)"
    r"|Microsoft Edge|Microsoft Teams|Visual Studio Code|VS Code|Google Chrome|Firefox|GitHub"
    r"|ExplorerPatcher|StartAllBack|Start11|Discord|Office|OneDrive|PowerToys|Spotify|Steam)\b"
    r"|\b(?:[A-Z]{2,}[\dA-Z]*|[a-zA-Z]+[a-z][A-Z][A-Za-z0-9]*|\w+_\w+|\d{2}H\d)\b"
    r"|#[\dA-Fa-f]{3,8}\b|0x[\dA-Fa-f]+|%\w+%|\{[^{}\n]+\}"
    r"|(?<!\w)[+-]?\d+(?:[.,]\d+)*(?:%|[ \t]?(?:ms|px|MB|GB|Hz|dpi)\b)?"
    r"|(?i:" + DATE.pattern + "|" + GLOSS.pattern + ")"
)
MASK = re.compile(r"Z\s*(\d+)\s*Z", re.I)
REPEAT = re.compile(r"(.{2,12})\1{3,}|(.)\2{5,}")


def prepare(src):
    frozen = []

    def protect(match):
        token = f"Z{len(frozen)}Z"
        text = match.group()
        date = DATE.fullmatch(text)
        if date:
            text = f"{date[2]} 年 {MONTH_NUM[date[1].lower()]} 月"
        elif re.fullmatch(r"Windows \d+ version \d{2}H\d", text, re.I):
            text = text.replace(" version ", " ")
        else:
            text = GLOSSARY.get(text.lower(), text)
        frozen.append(text)
        return token

    s = FROZEN.sub(protect, src)
    if not ASCII_WORD.search(MASK.sub("", s)):
        return None
    s = re.sub(r"\bmods\b", "plugins", s, flags=re.I)
    s = re.sub(r"\bmod\b", "plugin", s, flags=re.I)
    s = re.sub(r"\bmiddle clicking\b", "clicking the middle mouse button on", s, flags=re.I)
    s = re.sub(r"\bfitting (maximum|minimum) constraints\b", r"respecting the \1 limits", s, flags=re.I)
    s = re.sub(r"\brounded (.+?) corners\b", r"\1 with rounded corners", s, flags=re.I)
    return s, frozen


def finish(out, original, frozen, cc):
    out = cc.convert(out.replace("▁", " ")).strip()
    if ((not HAN.search(out) and not any(map(HAN.search, frozen))) or len(out) > 3 * len(original) + 12
            or REPEAT.search(out) or "<unk>" in out or re.search(r"[\ue000-\uf8ff\ufffd]", out)):
        return ""
    if Counter(MASK.findall(out)) != Counter(map(str, range(len(frozen)))):
        return ""
    # No invented numbers, missing defaults, changed shortcuts or units.
    if re.search(r"\d", MASK.sub("", out)):
        return ""
    for wrong, better in TERMS:
        out = out.replace(wrong, better)
    if "hover" in original.lower():
        out = re.sub(r"绕过图标|悬停在图标上", "将鼠标悬停在图标上", out)
        out = re.sub(r"[Hh]over|徘徊", "悬停", out)
    if "volume" in original.lower():
        out = out.replace("体积", "音量").replace("卷册", "音量")
    if "indicator" in original.lower():
        out = out.replace("指标", "指示器")
    if "downscaled" in original.lower():
        out = out.replace("降级版本", "缩小版").replace("被降级", "缩小自")
    if "crisp" in original.lower():
        out = out.replace("脆", "清晰")
    if "builds" in original.lower():
        out = out.replace("构建", "版本").replace("用于更新的", "适用于较新的")
    out = re.sub(r"不透明(?!度|的|效果|背景|区域|窗口)(?=[，。,. ]|$)", "不透明度", out)
    out = re.sub(r"\s+", " ", out)
    out = re.sub(r"(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff])", "", out)
    out = re.sub(r"\s*([,;:?!()])\s*", lambda m: m[1].translate(
        str.maketrans(",;:?!()", "，；：？！（）")), out)
    out = re.sub(r"\s+([，。；：？！、）])|（\s+", lambda m: m[1] or "（", out)
    out = re.sub(r"\s*\.$", "。", out)
    if original[-1] in ".!?:":
        out = out.rstrip(".。,，!！?？:： ") + dict(zip(".!?:", "。！？："))[original[-1]]
    elif not original.endswith(("。", "!", "?")):
        out = out.rstrip("。")
    out = MASK.sub(lambda m: frozen[int(m[1])], out)
    out = re.sub(r"(?i)(\+\s*)scroll\b", r"\1滚轮", out)
    out = re.sub(r"(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff])", "", out)
    out = re.sub(r"保存([^，。]{0,10})宽高比", r"保持\1宽高比", out)
    out = out.replace("将会将", "将").replace("将系统音量切换静音状态","切换系统静音状态")
    out = re.sub(r"(?<=[\u3400-\u9fff])(?=[A-Za-z0-9])|(?<=[A-Za-z0-9%])(?=[\u3400-\u9fff])", " ", out)
    return out.strip()


def short_lookup(text):
    text = text.lower()
    if text in SHORT:
        return SHORT[text]
    click = re.fullmatch(r"((?:left|right|middle|double|single)[- ]click) to (.+)", text)
    if click and click[2] in SHORT:
        return SHORT[click[1].replace("-", " ")] + SHORT[click[2]]
    version = re.fullmatch(
        r"\((before |after )?(windows \d+(?:\.\d+)?)\s*(?:version )?(\d{2}h\d)?( or (?:newer|later|older|earlier)| default)?\)", text)
    if version:
        prefix, product, build, suffix = version.groups()
        direction = {"before ": " 之前", "after ": " 之后"}.get(prefix, "")
        if suffix:
            direction = {" default": " 默认", " or newer": " 及更高版本", " or later": " 及更高版本",
                         " or older": " 及更早版本", " or earlier": " 及更早版本"}[suffix]
        return "（" + product.capitalize() + (" " + build.upper() if build else "") + direction + "）"
    return ""


def chunks(text):
    for line in re.split(r"(\r?\n+)", text):
        if not line:
            continue
        for part in re.split(r"(?<=[.!?])(?=\s+[A-Z])", line):
            while len(part) > 300:
                cut = max(part.rfind(b, 110, 300) for b in (", ", "; ", " "))
                if cut < 0:
                    break
                yield part[:cut]
                part = part[cut:]
            # Translate trailing platform details separately to avoid
            # dropped or transposed version markers in longer sentences.
            suffix = re.search(r"\((?:before |after )?Windows \d+[^()]*\)\.?$", part, re.I)
            if suffix and suffix.start() > 0:
                yield part[:suffix.start()]
                yield part[suffix.start():]
            else:
                yield part


def translate(lines):
    rendered = [[] for _ in lines]
    jobs, invalid = [], set()
    for idx, line in enumerate(lines):
        if not isinstance(line, str) or not 1 <= len(line) <= 640:
            continue
        for raw in chunks(line):
            src = raw.strip()
            if (not ASCII_WORD.search(src) or HAN.search(src) or CODE.search(src)
                    or MASK.search(src) or len(src) > 300 or re.search(r"[\ud800-\udfff]", src)):
                rendered[idx].append(raw)
                continue
            row = rendered[idx]
            direct = short_lookup(src.rstrip(".:"))
            if direct:
                row.append(raw.replace(src, direct + {".": "。", ":": "："}.get(src[-1], "")))
                continue
            payload = prepare(src)
            if payload is None:
                row.append(raw)
                continue
            jobs.append((idx, len(row), src, *payload))
            row.append(raw)

    if jobs:
        sp, ct, cc = load_engine()
        for offset in range(0, len(jobs), 8):
            batch = jobs[offset:offset + 8]
            try:
                pieces = sp.encode([job[3] for job in batch], out_type=str)
                if any(len(p) > 480 for p in pieces):
                    raise ValueError("oversize")
                outputs = ct.translate_batch(
                    pieces, beam_size=2, max_input_length=512,
                    max_decoding_length=min(384, 24 + 3 * max(map(len, pieces))),
                    no_repeat_ngram_size=4, repetition_penalty=1.025,
                    length_penalty=0.2, replace_unknowns=True)
            except Exception:
                invalid.update(job[0] for job in batch)
                continue
            for output, (idx, pos, src, _, frozen) in zip(outputs, batch):
                try:
                    target = finish(sp.decode_pieces(output.hypotheses[0]), src, frozen, cc)
                    if target:
                        rendered[idx][pos] = rendered[idx][pos].replace(src, target)
                except Exception:
                    invalid.add(idx)
    result = []
    for idx, row in enumerate(rendered):
        joined = "".join(row)
        if joined != lines[idx]:
            joined = re.sub(r"(?<=[。？！]) +(?=[\u3400-\u9fff])|(?<=\S) +(?=（Windows )", "", joined)
        result.append(joined if idx not in invalid and joined != lines[idx] else "")
    return result


CACHE_LIMIT = 100_000
# The UI already excludes editable fields. Reject sensitive-looking text again
# on both sides of the worker, including manual import, before any SQLite I/O.
PRIVATE = re.compile(
    r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff]"
    r"|\\|[a-z]:/|(?:^|[\s'\"(=])(?:\.\.?|~)?/[\w.~-]"
    r"|(?:^|[^\w])[\w.-]+/(?:[\w.-]+/|[\w.-]+\.[\w]+)"
    r"|%[a-z][\w]*%/|://|(?:mailto|file|data|tel):|www\."
    r"|[\w.+-]+@[\w.-]+|\b[\w-]+\.(?:com|net|org|io|co|cn|dev|edu|gov|app|me|info)\b"
    r"|(?<!\d)(?:[0-9]{1,3}\.){3}[0-9]{1,3}(?!\d)"
    r"|password|passwd|passphrase|pwd\b|bearer\b|cookie\b|authorization\b|credential"
    r"|(?:api|access|private|secret|client|session|auth|refresh|oauth)[\s_.-]*(?:key|token|secret|id)"
    r"|\b(?:secret|token)\b|密码|口令|密钥|秘钥|私钥|令牌|凭据|验证码"
    r"|(?:sk[-_]|gh[pousr]_|github_pat_|glpat-|xox[baprs]-|AIza|AKIA|eyJ)[a-z0-9._-]{6,}"
    r"|[a-f0-9]{24,}|[a-z0-9_+=/-]{40,}"
    r"|(?<!\d)(?:\+?\d[ -]?){11,19}(?!\d)", re.I)


def safe_text(value, limit=2048):
    return (isinstance(value, str) and 0 < len(value) <= limit
            and bool(value.strip()) and not PRIVATE.search(value))


def open_store():
    """Only the explicit per-user location may be used for persistence."""
    if sqlite3 is None:
        return None, False
    base = os.environ.get("LOCALAPPDATA")
    file = None
    if base and Path(base).is_absolute() and not base.startswith(("\\\\", "//")):
        file = Path(base) / "Windhawk-zh-CN" / "translations-v2.sqlite3"
    for target in (file, ":memory:"):
        if target is None:
            continue
        db = None
        try:
            if target == file:
                if file.is_symlink() or file.parent.is_symlink():
                    continue
                file.parent.mkdir(parents=True, exist_ok=True)
            db = sqlite3.connect(target, timeout=0.6)
            db.executescript("""
                PRAGMA trusted_schema = OFF;
                PRAGMA temp_store = MEMORY;
                PRAGMA secure_delete = ON;
                CREATE TABLE IF NOT EXISTS cache(
                    source TEXT PRIMARY KEY, value TEXT NOT NULL, updated INTEGER NOT NULL);
                CREATE INDEX IF NOT EXISTS cache_age ON cache(updated);
                CREATE TABLE IF NOT EXISTS corrections(
                    source TEXT PRIMARY KEY, value TEXT NOT NULL, updated INTEGER NOT NULL);
            """)
            return db, target == file
        except (OSError, ValueError, sqlite3.Error):
            if db is not None:
                db.close()
    return None, False


def lookup(db, source):
    if db is None:
        return ""
    row = db.execute("""
        SELECT COALESCE((SELECT value FROM corrections WHERE source=?),
                        (SELECT value FROM cache WHERE source=?))
    """, (source, source)).fetchone()
    return row[0] if row and safe_text(row[0]) else ""


def remember(db, pairs):
    # Separate tables prevent pretranslation from editing a user's dictionary.
    with db:
        db.executemany("""
            INSERT OR IGNORE INTO cache(source, value, updated)
            SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM corrections WHERE source=?)
        """, ((s, v, time.time_ns(), s) for s, v in pairs))
        extra = db.execute("SELECT count(*) FROM cache").fetchone()[0] - CACHE_LIMIT
        if extra > 0:
            db.execute("""DELETE FROM cache WHERE rowid IN
                        (SELECT rowid FROM cache ORDER BY updated, rowid LIMIT ?)""", (extra,))


def resolve(db, lines, generate):
    sources = [s if safe_text(s, 640 if generate else 2048) else "" for s in lines]
    answers = {}
    for text in dict.fromkeys(sources):
        if text:
            try:
                answers[text] = lookup(db, text)
            except sqlite3.Error:
                answers[text] = ""
    missing = [s for s, val in answers.items() if not val]
    if generate and missing:
        generated = [(s, v) for s, v in zip(missing, translate(missing)) if safe_text(v)]
        answers.update(generated)
        if db is not None and generated:
            try:
                remember(db, generated)
                # A second window may have corrected a row during inference.
                for s, v in generated:
                    answers[s] = lookup(db, s) or v
            except sqlite3.Error:
                pass  # A lock or a full disk must not discard good translations.
    return [answers.get(s, "") for s in sources]


def manage(db, persistent, request):
    op = request.get("op")
    if db is None:
        return {"ok": False, "persistent": False}
    result = {"ok": True, "persistent": persistent}
    if op in ("correct", "import"):
        entries = ([[request.get("source"), request.get("value")]]
                   if op == "correct" else request.get("entries"))
        if not isinstance(entries, list) or not all(
                isinstance(pair, list) and len(pair) == 2 and safe_text(pair[0]) and
                (safe_text(pair[1]) or (op == "correct" and pair[1] == "")) for pair in entries):
            result.update(ok=False, error="invalid-entry")
        else:
            with db:
                if op == "correct" and entries[0][1] == "":
                    db.execute("DELETE FROM corrections WHERE source=?", (entries[0][0],))
                else:
                    db.executemany("""
                        INSERT INTO corrections(source, value, updated) VALUES (?, ?, ?)
                        ON CONFLICT(source) DO UPDATE SET value=excluded.value, updated=excluded.updated
                    """, ((s, v, time.time_ns()) for s, v in entries))
            if op == "import":
                result["imported"] = len(entries)
    elif op == "clear":
        with db:
            db.execute("DELETE FROM cache")
    elif op == "export":
        result["entries"] = [[s, v] for s, v in db.execute(
            "SELECT source, value FROM corrections ORDER BY source") if safe_text(s) and safe_text(v)]
    elif op != "stats":
        return {"ok": False, "error": "unknown-op"}
    result["cached"], result["corrected"] = db.execute(
        "SELECT (SELECT count(*) FROM cache), (SELECT count(*) FROM corrections)").fetchone()
    return result


def dispatch(db, persistent, request):
    if isinstance(request, list):
        if not 1 <= len(request) <= 8:
            return []
        return resolve(db, request, True)
    if not isinstance(request, dict):
        return []
    op = request.get("op")
    if op == "preload":
        import preload
        return preload.control(request.get("action"))
    if op == "options":
        import preload
        return {"ok": True, "labels": preload.option_labels(request.get("mod"))}
    if op == "health":
        # Local, aggregate counters only. No strings from the webview are stored.
        if persistent:
            keys = ("button", "cards", "titles", "summaries", "settings", "readme",
                    "translated", "machine", "pending", "windowWidth", "overflow")
            counts = {k: v for k in keys if type(v := request.get(k)) is int and 0 <= v <= 100000}
            counts.update(time=int(time.time()), persistent=True)
            target = Path(os.environ["LOCALAPPDATA"]) / "Windhawk-zh-CN" / "ui-status.json"
            target.write_text(json.dumps(counts), encoding="ascii")
        return {"ok": True, "persistent": persistent}
    if op in ("translate", "lookup"):
        lines = request.get("texts")
        if not isinstance(lines, list) or not 1 <= len(lines) <= 8:
            return {"ok": False, "translations": []}
        return {"ok": True, "translations": resolve(db, lines, op == "translate")}
    return manage(db, persistent, request)


def main():
    db, persistent = open_store()
    try:
        for raw in sys.stdin.buffer:
            response = []
            try:
                request = json.loads(raw)
                if isinstance(request, dict):
                    response = {"ok": False, "error": "unavailable"}
                elif isinstance(request, list) and 1 <= len(request) <= 8:
                    response = [""] * len(request)
                response = dispatch(db, persistent, request)
            except Exception:
                pass  # Never echo request contents, file paths, or stack traces.
            print(json.dumps(response, ensure_ascii=True, separators=(",", ":")), flush=True)
    finally:
        if db is not None:
            db.close()


if __name__ == "__main__":
    main()
