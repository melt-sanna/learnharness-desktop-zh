"""Opt-in public ZIP retrieval and offline verification. Never extracts or runs code."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import subprocess
import zipfile

LOCK = json.loads(Path(__file__).with_name('plugins.lock.json').read_bytes())['plugins']


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify(plugin, data):
    item = LOCK[plugin]
    require(hashlib.sha256(data).hexdigest() == item['sha256'], 'Archive SHA-256 mismatch')
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        files = [e for e in z.infolist() if not e.is_dir()]
        require(len(files) == len(item['files']), 'File count mismatch')
        hashes = {e.filename: hashlib.sha256(z.read(e)).hexdigest() for e in files}
        require(hashes == item['files'], 'Archive contents mismatch')
        manifest = json.loads(z.read(item['manifestPath']))
        require(manifest['id'] == plugin and all(manifest[k] == item[k]
                for k in ['version', 'minAppVersion', 'apiVersion']), 'Manifest mismatch')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('plugin', choices=sorted(LOCK))
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument('--check', type=Path, metavar='EXISTING_ZIP')
    mode.add_argument('--download', type=Path, metavar='NEW_ZIP')
    args = p.parse_args()
    item = LOCK[args.plugin]
    if args.check:
        data = args.check.read_bytes()
    else:
        require(not args.download.exists(), 'Choose a new file')
        url = 'https://github.com/{repository}/releases/download/{tag}/{asset}'.format(**item)
        print('Downloading', url, flush=True)
        data = subprocess.run(['curl.exe', '-q', '--proto', '=https', '--proto-redir',
                               '=https', '--fail', '--silent', '--location', '--max-time',
                               '90', '--max-filesize', '8388608', '--url', url],
                              stdout=subprocess.PIPE, check=True).stdout
    verify(args.plugin, data)
    if args.download:
        with args.download.open('xb') as f:
            f.write(data)
    print('Verified', args.plugin, item['version'], item['sha256'])


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError, zipfile.BadZipFile) as error:
        raise SystemExit(str(error))
