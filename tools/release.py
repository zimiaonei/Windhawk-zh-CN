"""Package only the text files of the installer. Refuse stale or unexpected build artifacts."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
LABEL = 'Windhawk-zh-CN-v1.0.1-win-x64'
BETA_LABEL = 'Windhawk-zh-CN-v1.1.0-beta.1-win-x64'
BETA_ALLOWED = {
    'install.cmd', 'restore.cmd', 'manage.ps1', 'worker.py', 'preload.py',
    'windhawk-zh-local.wh.cpp', 'panel.js', 'mods.json', '使用说明.txt', '开源组件说明.txt',
    'files.sha256', 'dependencies.json',
}
ALLOWED = {
    '安装汉化.cmd', '仅保留人工汉化.cmd', '检查安装.cmd', '一键还原.cmd', '预下载依赖.cmd',
    '使用说明.txt', '开源组件说明.txt', 'manage.ps1', 'worker.py', 'mt-bridge.cjs',
    'files.sha256', 'legacy-v1.sha256', 'dependencies.json', 'windhawk-zh-cn.js', 'offline-v1.js.bak',
}


def release(output, beta=False):
    dist = ROOT / ('dist-beta' if beta else 'dist')
    label, allowed = (BETA_LABEL, BETA_ALLOWED) if beta else (LABEL, ALLOWED)
    entries = {p.name for p in dist.iterdir()}
    if entries != allowed or dist.is_symlink():
        raise SystemExit('Unexpected dist layout: ' + str(sorted(entries ^ allowed)))
    files = {}
    for name in sorted(allowed):
        path = dist / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 1_000_000:
            raise SystemExit('Unexpected file: ' + name)
        raw = path.read_bytes()
        if not raw or '\0' in raw.decode('utf-8-sig') or raw.startswith((b'PK', b'MZ')):
            raise SystemExit('Expected plain text: ' + name)
        files[label + '/' + name] = raw
    if beta:
        manager = files[label+'/manage.ps1'].decode('utf-8-sig')
        for filename in ('worker.py','preload.py','panel.js','mods.json','windhawk-zh-local.wh.cpp',
                         'dependencies.json','files.sha256'):
            if hashlib.sha256(files[label+'/'+filename]).hexdigest().upper() not in manager:
                raise SystemExit('Rebuild dist-beta/ before packaging: ' + filename)
    items = json.loads((dist / 'dependencies.json').read_text('utf8'))
    if len(items) != 7 or 'cudnn64_9.dll' in (dist / 'files.sha256').read_text('ascii').lower():
        raise SystemExit('Review the dependency list')
    if output.resolve().is_relative_to(dist.resolve()):
        raise SystemExit('Choose an output directory outside dist/')
    output.mkdir(parents=True, exist_ok=True)
    target = output / (label + '.zip')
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
    parser.add_argument('--beta', action='store_true', help='Package the Windhawk 2.0 beta extension')
    args = parser.parse_args()
    release(args.output, args.beta)
