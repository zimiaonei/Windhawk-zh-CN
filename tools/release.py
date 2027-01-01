"""Package only the text files of the installer. Refuse stale or unexpected build artifacts."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
LABEL = 'Windhawk-zh-CN-v1.0.1-win-x64'
ALLOWED = {
    '安装汉化.cmd', '仅保留人工汉化.cmd', '检查安装.cmd', '一键还原.cmd', '预下载依赖.cmd',
    '使用说明.txt', '开源组件说明.txt', 'manage.ps1', 'worker.py', 'mt-bridge.cjs',
    'files.sha256', 'legacy-v1.sha256', 'dependencies.json', 'windhawk-zh-cn.js', 'offline-v1.js.bak',
}


def release(output):
    dist = ROOT / 'dist'
    entries = {p.name for p in dist.iterdir()}
    if entries != ALLOWED or dist.is_symlink():
        raise SystemExit('Unexpected dist layout: ' + str(sorted(entries ^ ALLOWED)))
    files = {}
    for name in sorted(ALLOWED):
        path = dist / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 1_000_000:
            raise SystemExit('Unexpected file: ' + name)
        raw = path.read_bytes()
        if not raw or '\0' in raw.decode('utf-8-sig') or raw.startswith((b'PK', b'MZ')):
            raise SystemExit('Expected plain text: ' + name)
        files[LABEL + '/' + name] = raw
    items = json.loads((dist / 'dependencies.json').read_text('utf8'))
    if len(items) != 7 or 'cudnn64_9.dll' in (dist / 'files.sha256').read_text('ascii').lower():
        raise SystemExit('Review the dependency list')
    if output.resolve().is_relative_to(dist.resolve()):
        raise SystemExit('Choose an output directory outside dist/')
    output.mkdir(parents=True, exist_ok=True)
    target = output / (LABEL + '.zip')
    with ZipFile(target, 'w') as archive:
        for name, data in files.items():
            archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(target) as archive:
        if archive.namelist() != list(files) or any(archive.read(k) != v for k, v in files.items()):
            raise SystemExit('Archive mismatch')
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    target.with_suffix('.zip.sha256').write_bytes(f'{digest}  {target.name}\n'.encode('ascii'))
    print(target.name, len(files), 'text files', target.stat().st_size, 'bytes', digest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    release(parser.parse_args().output)
