"""Recompute the allowlist offline from verified upstream archives, never copy binaries."""
import argparse
import hashlib
import json
import re
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1] / 'runtime'


def inventory(cache):
    rows = {}
    specs = json.loads((ROOT / 'dependencies.json').read_text('utf8'))
    for spec in specs:
        url = urlsplit(spec['url'])
        fn = spec['file']
        if (url.scheme != 'https' or url.hostname not in {'www.python.org', 'files.pythonhosted.org', 'argos-net.com'}
                or url.path.split('/')[-1] != fn or not re.fullmatch(r'[\w.-]+', fn)):
            raise ValueError('unexpected source')
        src = cache / fn
        if src.stat().st_size != spec['bytes'] or hashlib.sha256(src.read_bytes()).hexdigest() != spec['sha256']:
            raise ValueError('integrity check failed: ' + fn)
        with ZipFile(src) as z:
            for item in z.infolist():
                if item.is_dir():
                    continue
                path = PurePosixPath(item.filename)
                if path.is_absolute() or '..' in path.parts or not re.fullmatch(r'[a-zA-Z0-9_./+ -]+', item.filename):
                    raise ValueError(path)
                if fn.endswith('.whl'):
                    if path.name.lower() == 'cudnn64_9.dll':
                        continue
                    if 'licenses' not in path.parts and {'test','tests'}.intersection(path.parts):
                        continue
                    output = 'mtlib' / path
                elif fn.endswith('.argosmodel'):
                    name = path.relative_to('translate-en_zh-1_9')
                    if name.parts[0] == 'stanza':
                        continue
                    output = 'mtmodel' / name
                else:
                    output = 'python' / path
                name = output.as_posix()
                if name.casefold() in rows:
                    raise ValueError('duplicate: ' + name)
                checksum = hashlib.sha256(z.read(item)).hexdigest().upper()
                rows[name.casefold()] = checksum + ' ' + name + '\n'
    return ''.join(rows[k] for k in sorted(rows)).encode('ascii')


if __name__ == '__main__':
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('cache', type=Path)
    cmd.add_argument('--write', action='store_true')
    args = cmd.parse_args()
    result = inventory(args.cache)
    expected = ROOT / 'files.sha256'
    if args.write:
        expected.write_bytes(result)
    elif result != expected.read_bytes():
        raise SystemExit('Inventory mismatch')
    print('Verified upstream files:', len(result.splitlines()))
