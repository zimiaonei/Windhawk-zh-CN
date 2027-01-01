"""Run with the normal or embedded Python. Never use the real profile."""
import json
import os
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORKER = HERE.parent / "runtime" / "worker.py"


def run(root, *requests, profile=True):
    env = os.environ.copy()
    env.pop("LOCALAPPDATA", None)
    if profile:
        env["LOCALAPPDATA"] = str(root)
    data = "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in requests)
    proc = subprocess.run(
        [sys.executable, "-I", "-B", "-S", "-X", "utf8", "-u", str(WORKER)],
        input=data.encode(), cwd=root, env=env, capture_output=True, timeout=30, check=True)
    assert not proc.stderr
    result = list(map(json.loads, proc.stdout.splitlines()))
    assert len(result) == len(requests)
    return result


def test(root):
    stats, export = {"op": "stats"}, {"op": "export"}
    words = ["Settings", "Mute", "Settings"]
    lookup = {"op": "lookup", "texts": words}
    tr = {"op": "translate", "texts": words}
    correct = {"op": "correct", "source": "Mute", "value": "关闭声音"}
    # Cold lookup must not invoke even the built-in dictionary.
    miss, before, plain, after = run(root, lookup, stats, words, stats)
    assert miss == {"ok": True, "translations": ["", "", ""]}
    assert before == {"ok": True, "persistent": True, "corrected": 0, "cached": 0}
    assert plain == ["设置", "静音", "设置"] and after["cached"] == 2
    warm, saved, updated, exported = run(root, lookup, correct, tr, export)
    assert warm["translations"] == plain and saved["corrected"] == 1
    assert updated["translations"] == ["设置", "关闭声音", "设置"]
    assert exported["entries"] == [["Mute", "关闭声音"]]
    legacy, reset, reverted = run(root, words, dict(correct, value=""), lookup)
    assert legacy == updated["translations"] and reset["corrected"] == 0
    assert reverted["translations"] == plain
    imported, cleared, manual, exported = run(
        root, {"op": "import", "entries": exported["entries"]},
        {"op": "clear"}, lookup, export)
    assert imported["imported"] == 1 and cleared["cached"] == 0
    assert manual["translations"] == ["", "关闭声音", ""]
    assert exported["entries"] == [["Mute", "关闭声音"]]

    rejected = ["C:\\sample\\file", "https://example.invalid/fixture",
                "api_key=example", "password: example", "sample@example.invalid",
                "/tmp/example", "Bearer example", "私钥示例"]
    privacy, bad, batch, too_big, confirmed = run(
        root, rejected, dict(correct, value=rejected[0]),
        {"op": "import", "entries": [["Mute", "意外更改"], [rejected[1], "测试"]]},
        dict(tr, texts=["Settings"] * 9), export)
    assert privacy == [""] * len(rejected)
    assert not any(reply["ok"] for reply in [bad, batch, too_big])
    assert exported == confirmed and confirmed["cached"] == 0
    long_key = "set " * 512
    boundary = dict(correct, source=long_key, value="文" * 2048)
    good, read, badkey, badval = run(
        root, boundary, dict(lookup, texts=[long_key]), dict(boundary, source=long_key + "!"),
        dict(boundary, value="文" * 2049))
    assert good["ok"] and read["translations"] == [boundary["value"]]
    assert not badkey["ok"] and not badval["ok"]

    file = root / "Windhawk-zh-CN" / "translations-v2.sqlite3"
    db = sqlite3.connect(file)
    try:
        with db:
            db.executemany("INSERT INTO cache VALUES (?, ?, ?)",
                           ((f"Example {n}", "示例", n) for n in range(100_000)))
    finally:
        db.close()
    top, limit, evicted = run(
        root, words, stats, dict(lookup, texts=["Example 0", "Example 1", "Mute"]))
    assert top == legacy and limit["cached"] == 100_000
    assert evicted["translations"] == ["", "示例", "关闭声音"]
    for text in rejected:
        assert text.encode() not in file.read_bytes()
    volatile, translated, memory = run(root, stats, words, lookup, profile=False)
    assert volatile["ok"] and not volatile["persistent"]
    assert translated == plain == memory["translations"]
    broken = root / "broken"
    broken.mkdir()
    (broken / "Windhawk-zh-CN").write_bytes(b"not a directory")
    offline, fallback = run(broken, stats, words)
    assert not offline["persistent"] and fallback == plain
    assert run(root, stats)[0] == limit


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=HERE) as sandbox:
        test(Path(sandbox))
    print("PASS offline cache, restart, corrections, import/export, privacy, capacity and fallback")
