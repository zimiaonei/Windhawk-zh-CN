"""Validate the pinned binary dependencies and package the two editable sources."""
from hashlib import sha256
from pathlib import Path
import shutil
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BASE_SHA = "9B37A55DAC4782BD7566C093AAA610FEA8C11E22A9E9D60D8B5BAB85CAE04EBC"


def digest(file):
    value = sha256()
    with file.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            value.update(chunk)
    return value.hexdigest().upper()


def pack(src):
    if digest(src) != BASE_SHA:
        raise ValueError("Expected runtime.zip extracted from the v1.0.0 release")
    dst = ROOT / "dist" / "runtime.zip"
    data = ROOT / "runtime"
    inventory = {}
    for line in (data / "files.sha256").read_text("utf-8").splitlines():
        checksum, name = line.split(" ", 1)
        inventory[name] = checksum
    bridge = (data / "mt-bridge.cjs").read_text("utf-8").removesuffix("\n") + "\r\n"
    local = {"worker.py": (data / "worker.py").read_text("utf-8").encode(),
             "mt-bridge.cjs": bridge.encode()}
    with zipfile.ZipFile(src) as original:
        if original.namelist() != list(inventory):
            raise ValueError("Unexpected runtime content")
        for name, checksum in inventory.items():
            if sha256(original.read(name)).hexdigest().upper() != checksum:
                raise ValueError(name)
        if all(original.read(name) == content for name, content in local.items()):
            if src.resolve() != dst.resolve():
                shutil.copyfile(src, dst)
        else:
            if src.resolve() == dst.resolve():
                raise ValueError("Keep the base runtime outside dist/")
            with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED, compresslevel=3) as out:
                for name in inventory:
                    content = local[name] if name in local else original.read(name)
                    inventory[name] = sha256(content).hexdigest().upper()
                    out.writestr(name, content)
    content = "".join(f"{h} {name}\r\n" for name, h in inventory.items())
    (dst.parent / "files.sha256").write_bytes(content.encode("utf-8"))
    print("Verified runtime files", len(inventory))


if __name__ == "__main__":
    pack(Path(sys.argv[1]))
