# SPDX-License-Identifier: AGPL-3.0-only
"""Verify or import the exact Simplified Chinese 1.3.0 release on Windows."""
import argparse
import ctypes
import hashlib
import io
import os
from pathlib import Path
import stat
import tempfile
import zipfile

PLUGIN = 'zh-cn-language-pack'
ARCHIVE = '1f5a057f4e62da628b4e98bb1daad0a7b40041b926a07305cdf95646168b0973'
FILES = {
    'manifest.json': '33df54cc0999a37d35dd374f4e1098b6d404baa6f642cc14ffe0515493677b06',
    'main.js': '5acec378fe2e108a62016c5a9df0622f7ca6973c54e53380cdd8e2fcdb9664c0',
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def local(raw):
    p = Path(raw)
    require(p.is_absolute() and len(p.drive) == 2 and p.drive[1] == ':'
            and p.drive[0].isascii() and p.drive[0].isalpha(), 'Use an absolute local path')
    require(all(part != '..' and not os.path.isreserved(part) for part in p.parts[1:]),
            'Unsafe path component')
    require(ctypes.windll.kernel32.GetDriveTypeW(p.anchor) == 3, 'Fixed local disk required')
    for entry in reversed([p, *p.parents]):
        require(not entry.lstat().st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT,
                'Links and junctions are not allowed')
    return p


def verified_files(raw):
    path = local(raw)
    require(path.is_file() and path.stat().st_size == 31789, 'Unexpected ZIP size')
    data = path.read_bytes()
    require(hashlib.sha256(data).hexdigest() == ARCHIVE, 'ZIP SHA-256 mismatch')
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        require(sorted(z.namelist()) == sorted(FILES), 'Unexpected ZIP layout')
        files = {name: z.read(name) for name in FILES}
    for name, content in files.items():
        require(hashlib.sha256(content).hexdigest() == FILES[name], 'File SHA-256 mismatch')
    return files


def publish(raw, files):
    root = local(raw)
    require(root.name == 'LearnHarness-Phone' and root.is_dir(), 'Select LearnHarness-Phone')
    data = local(root / 'data')
    require(data.is_dir(), 'Expected an existing data folder')
    plugins = data / 'plugins'
    if not os.path.lexists(plugins):
        plugins.mkdir()
    require(local(plugins).is_dir(), 'Expected a plain plugins directory')
    target = plugins / PLUGIN
    require(not os.path.lexists(target), 'Plugin already exists. Nothing overwritten.')
    with tempfile.TemporaryDirectory(prefix='.zh-', dir=data) as tmp:
        dist = Path(tmp) / PLUGIN / 'dist'
        dist.mkdir(parents=True)
        for name, content in files.items():
            with (dist / name).open('xb') as f:
                f.write(content)
            require((dist / name).read_bytes() == content, 'Write verification failed')
        local(plugins)
        local(dist)
        # On Windows rename fails if the target has appeared in the meantime.
        dist.parent.rename(target)
    print('Imported', target, 'Trust and enable settings unchanged.')


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('zip', help='Absolute path to the original release ZIP')
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--check', action='store_true')
    mode.add_argument('--import-into', metavar='PROFILE')
    args = parser.parse_args()
    require(os.name == 'nt' and hasattr(os.path, 'isreserved'), 'Windows Python 3.13+ required')
    files = verified_files(args.zip)
    if args.check:
        print('Verified', PLUGIN, '1.3.0', ARCHIVE)
    else:
        publish(args.import_into, files)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        raise SystemExit(str(error))
