# SPDX-License-Identifier: AGPL-3.0-only
"""Offline ASAR round trip and Electron simulation, 2026-12-18."""
import argparse
import json
from pathlib import Path
import subprocess

from patch_host import integrity, pack, packed, read_file, require, sha, shell, unpack


def fixture(main):
    package = json.dumps(dict(name='learnharness', version='0.8.0', main='electron/main.cjs')).encode()
    body = bytearray()

    def entry(data):
        meta = dict(size=len(data), offset=str(len(body)), integrity=integrity(data, 1024))
        body.extend(data)
        return meta

    header = {'files': {
        'package.json': entry(package),
        'electron': {'files': {'main.cjs': entry(main), 'preload.cjs': entry(b'// sibling')}},
        'nested': {'files': {'tail': entry(b'end')}}
    }}
    return pack(header, bytes(body))


def rejected(raw):
    try:
        shell(raw)
    except ValueError:
        return
    raise AssertionError('Unexpectedly accepted invalid input')


def check(raw):
    result = shell(raw)
    require(result == shell(raw), 'Non-deterministic output')
    rejected(result)
    before, old = unpack(raw)
    after, new = unpack(result)
    main = before['files']['electron']['files']['main.cjs']
    pos = int(main['offset'])
    rejected(pack(before, old[:pos] + bytes([old[pos] ^ 1]) + old[pos+1:]))
    updated = after['files']['electron']['files']['main.cjs']
    js = read_file(updated, new)
    require(old[:pos] == new[:pos] and old[pos+main['size']:] == new[pos+updated['size']:],
            'Unexpected ASAR changes')
    entries = list(packed(before))
    for src, dest in zip(entries, packed(after), strict=True):
        if src is main:
            continue
        start, target, length = int(src['offset']), int(dest['offset']), src['size']
        require(old[start:start+length] == new[target:target+length], 'Moved file changed')
        dest['offset'] = src['offset']
    after['files']['electron']['files']['main.cjs'] = main
    require(before == after, 'Unexpected metadata changes')
    subprocess.run(['node', str(Path(__file__).with_suffix('.cjs'))], input=js, check=True)
    print(f'PASS {len(entries)} packed entries, SHA256 {sha(raw)} -> {sha(result)}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path, help='Upstream electron/main.cjs or resources/app.asar')
    args = parser.parse_args()
    data = args.input.read_bytes()
    if args.input.suffix == '.asar':
        obj, body = unpack(data)
        check(data)
        data = read_file(obj['files']['electron']['files']['main.cjs'], body)
    rejected(fixture(data + b' '))
    check(fixture(data.replace(b'\r\n', b'\n')))
    check(fixture(data.replace(b'\r\n', b'\n').replace(b'\n', b'\r\n')))
