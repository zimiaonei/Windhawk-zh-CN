"""Small, strictly isolated preloader integration test. Supply mtlib as argv[1]."""
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import time

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "runtime"))
if len(sys.argv) > 1:
    sys.path.insert(0, str(Path(sys.argv[1]).resolve()))
import preload
import worker

FIXTURE = """
// ==WindhawkModReadme==
/*
# New sample

Read [the guide](https://example.invalid/readme) and use this option.

~~~text
Hidden sample fragment
~~~

![Screenshot](https://example.invalid/image.png)
*/
// ==/WindhawkModReadme==
// ==WindhawkModSettings==
/*
- sample: Do not translate a setting value
  $name: Sample size
  $description: A new setting
  $options:
    - first: First choice
    - second: Second choice
- group:
    - child: true
      $name: Nested option
      $description: Private English description
      $description:zh-CN: 已有原生译文
*/
// ==/WindhawkModSettings==
int ignored() { return 0; }
"""


def wait_for(state):
    end = time.monotonic() + 8
    while time.monotonic() < end:
        report = preload.control("status")
        if report["state"] == state:
            return report
        time.sleep(0.01)
    raise AssertionError("preload did not reach expected state")


def verify(temp):
    os.environ["LOCALAPPDATA"] = str(temp)
    os.environ["PROGRAMDATA"] = str(temp)
    preload.ROOT = temp
    preload.NETWORK_GAP = preload.BATCH_GAP = 0.01
    known = {"existing": ["Known name", "Known description", "旧插件", "旧说明"]}
    (temp / "mods.json").write_text(json.dumps(known), encoding="utf-8")
    catalog = {"mods": {
        "existing": {"metadata": {"name": "Known name", "description": "Known description"}},
        "new-sample": {"metadata": {"name": "New sample", "description": "A new feature"}},
        "../not-a-mod": {"metadata": {"name": "Forbidden identifier"}},
    }}
    calls, translated = [], []
    gate = threading.Event()
    started = threading.Event()
    offline = False

    def local_repository(mod_id):
        calls.append(mod_id)
        if offline:
            raise OSError()
        if mod_id is None:
            started.set()
            assert gate.wait(5)
            return {"mods": [dict(id=key, **row) for key,row in catalog["mods"].items()]}
        assert mod_id in ("new-sample", "existing")
        return {"id": mod_id, "readme": preload._block(FIXTURE, "Readme"),
                "initialSettings": [{"key":"size","name":"Sample size","description":"A new setting",
                                     "value":"Do not translate a setting value",
                                     "options":[{"a":"First choice"},{"b":"Second choice"}]},
                                    {"key":"group","value":[{"key":"child","name":"Nested option"}]}]}

    def fake_translation(batch):
        assert 0 < len(batch) <= 4
        translated.extend(batch)
        return ["模拟译文"] * len(batch)

    worker.translate = fake_translation
    preload._repository = local_repository
    assert preload.control("status")["state"] == "idle" and not calls
    assert not preload.control("invalid")["ok"]
    db, persistent = worker.open_store()
    assert persistent
    try:
        worker.manage(db, True, {"op": "correct", "source": "A new feature", "value": "手工译文"})
        assert preload.control("catalog")["state"] == "running"
        assert started.wait(2)
        assert preload.control("pause")["state"] == "paused"
        gate.set()
        time.sleep(0.06)
        assert not translated
        assert preload.control("resume")["state"] == "running"
        status = wait_for("done")
        assert status["done"] == status["total"] == 2 and not status["failed"]
        assert calls == [None] and translated == ["New sample"]
        assert worker.lookup(db, "A new feature") == "手工译文"
        preload.control("all")
        status = wait_for("done")
        assert status["done"] == status["total"] == 4 and not status["failed"]
        assert len(calls) == 4 and translated.count("New sample") == 1
        expected = {"Sample size", "First choice", "Second choice", "A new setting",
                    "Nested option", "the guide"}
        assert expected.issubset(set(translated))
        assert not any(s in " ".join(translated) for s in (
            "Forbidden", "Private", "ignored", "Hidden", "http", "Screenshot", "setting value"))
        gate.clear()
        started.clear()
        preload.control("all")
        assert started.wait(2)
        assert preload.control("stop")["state"] == "idle"
        gate.set()
        offline = True
        local = temp / "Windhawk" / "ModsSource"
        local.mkdir(parents=True)
        (local / "sample.wh.cpp").write_text(
            FIXTURE.replace("Nested option", "Offline label"), encoding="utf-8")
        preload.control("all")
        status = wait_for("done")
        assert status["done"] == status["total"] == 2 and not status["failed"]
        assert "离线" in status["label"] and worker.lookup(db, "Offline label") == "模拟译文"
        assert worker.lookup(db, "A new feature") == "手工译文"
        before = list(calls)
        assert preload.option_labels("sample") == ["First choice", "Second choice"]
        for mod_id in (None, "../sample", "local@sample", "sample.wh.cpp", "missing", ""):
            assert preload.option_labels(mod_id) == []
        sample = local / "sample.wh.cpp"
        extra = """
      $options:
        - enable: On
        - disable: Off
        - first: First choice
        - plain: 已汉化
        - ignored: /tmp/example
        - skipped: https://example.invalid
        - long: %s
- named: Hidden default text
  $options:
    - key: Not a visible option
  $options:zh-CN:
    - key: 译文
""" % ("Oversized " * 30)
        sample.write_text(FIXTURE.replace("已有原生译文", "已有原生译文" + extra), encoding="utf-8")
        assert preload.option_labels("sample") == ["First choice", "Second choice", "On", "Off"]
        many = "\n".join(f"    - label{i}: Choice {i}" for i in range(410))
        sample.write_text(FIXTURE.replace("    - first: First choice", many), encoding="utf-8")
        assert len(preload.option_labels("sample")) == 384
        sample.write_text(FIXTURE.replace("First choice", "&a Rejected"), encoding="utf-8")
        assert preload.option_labels("sample") == []
        assert calls == before
        for invalid in ("- &x [test]\n- *x", "[" * 27 + "]" * 27, "!" + "x" * 400_000,
                        "!!str rejected"):
            try:
                list(preload._settings(invalid))
            except ValueError:
                continue
            raise AssertionError("unsafe or excessive YAML accepted")
        deadline = time.monotonic() + 3
        while preload._active and time.monotonic() < deadline:
            time.sleep(0.01)
        assert not preload._active
    finally:
        gate.set()
        preload.control("stop")
        db.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=HERE) as temp:
        verify(Path(temp))
    print("PASS offline fixtures, catalog, settings, Markdown, privacy, controls, limits, corrections")
