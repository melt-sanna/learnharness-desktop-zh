# SPDX-License-Identifier: AGPL-3.0-only
"""Read only audited source inventory and one pinned upstream Git tree."""
from __future__ import annotations

import hashlib
import io
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parent
UPSTREAM = '0aecb368fd47d4ad679949664c581cff74f9cce2'
TREE = '7a349e8d9462cef3aeca253e66649602c8ba1057'
EXCLUDED = {'tests/fixtures/security-tls/cert.pem', 'tests/fixtures/security-tls/key.pem',
            'tests/chatgpt-dev-ipc.test.ts','tests/chatgpt-stream.test.ts','tests/file-paths.test.ts',
            'tests/headless-isolation.test.ts','tests/server-keys.test.ts'}
LOCK = 'sources.sha256'
SOURCE = 'LearnHarness-Community-0.8.0-source'
PORTABLE = 'LearnHarness-Community-0.8.0-win-x64'
TOP = {'core','host','phone','plugins','service','web','language','desk','tests','docs','nextcheck'}
ROOT_FILES = {
    'LICENSE','README.md','THIRD-PARTY.md','BUILD.md','RELEASE.md','SECURITY.md',
    'build.py','check.py','compile-owner.ps1','offer.py','source_set.py','verify.ps1',
    '.gitattributes','.gitignore','prepare.py','CHANGELOG.md'
}


def need(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def safe(name):
    key = PurePosixPath(name)
    need(name and not key.is_absolute() and key.as_posix() == name, 'Invalid relative path')
    for part in key.parts:
        need(part not in ('.','..') and not part.endswith((' ','.')) and
             not re.search(r'[\x00-\x1f<>:"\\|?*]', part) and
             not re.fullmatch(r'(?i)(?:CON|PRN|AUX|NUL|COM\d|LPT\d)(?:\..*)?',part), 'Illegal archive path')
    return name


def regular(path):
    s = path.lstat()
    need(not stat.S_ISLNK(s.st_mode) and not (getattr(s,'st_file_attributes',0) & 1024),
         'Symbolic link or reparse point: '+path.name)
    return s


def plain(path):
    """Reject redirected or unexpected build inputs before reading them."""
    for p in reversed(path.parents):
        regular(p)
    need(stat.S_ISREG(regular(path).st_mode), 'Regular file required')
    return path.read_bytes()


def files(folder, exclude=lambda name:False):
    regular(folder)
    need(folder.is_dir(),'Missing directory')
    def walk(base):
        for item in base.iterdir():
            name = safe(item.relative_to(folder).as_posix())
            if exclude(name):
                continue
            info = regular(item)
            if stat.S_ISDIR(info.st_mode):
                yield from walk(item)
            else:
                need(stat.S_ISREG(info.st_mode),'Not a regular file')
                yield name, item
    return dict(walk(folder))


def lines(digests):
    return ''.join(h+'  '+safe(k)+'\n' for k,h in sorted(digests.items())).encode()


def audited(name, value):
    safe(name)
    parts = name.split('/')
    need(name in ROOT_FILES or (len(parts)>1 and parts[0] in TOP),'Outside source list: '+name)
    need(not set(parts) & {'.git','node_modules','__pycache__','coverage','.env','public','dist'},
         'Unexpected generated file: '+name)
    need(not re.search(r'(?i)\.(?:exe|dll|zip|pem|p12|key|pfx|db|sqlite3?|log|bak|asar|pyc|turn|session)$',name),
         'Unexpected binary or state: '+name)
    need(len(value)<8*1024*1024, 'Oversized source: '+name)
    for pattern in (
        rb'-----BEGIN (?:EC |RSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----',
        rb'(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{28,}',
        rb'(?:sk-(?:proj-)?|xox[baprs]-)[A-Za-z0-9_-]{24,}',
        rb'(?i)[a-z]:[\\/]+Users[\\/]+(?!Public[\\/])[^\\/ \r\n]+[\\/]',
        rb'(?i)\b(?:access_token|client_secret|api_key)\s*[:=]\s*["\x27][a-zA-Z0-9_/-]{22,}',
    ):
        need(not re.search(pattern,value),'Review private material in '+name)


def snapshot():
    """Maintainer operation. Only files already in the local Git index qualify."""
    result = subprocess.check_output(['git','ls-files','--cached','-z'],cwd=ROOT)
    lock = {}
    for raw in result.split(b'\0'):
        name = raw.decode()
        if not name or name == LOCK:
            continue
        data = plain(ROOT/safe(name))
        audited(name,data)
        lock[name] = sha(data)
    need(len(lock)>250, 'Incomplete source set')
    (ROOT/LOCK).write_bytes(lines(lock))
    print('Source files:',len(lock))


def source_files():
    raw = plain(ROOT/LOCK)
    result = {LOCK:raw}
    for line in raw.decode().splitlines():
        digest, name = line.split('  ',1)
        need(name not in result,'Duplicate source')
        data = plain(ROOT/safe(name))
        need(sha(data)==digest,'Source changed: '+name)
        audited(name,data)
        result[name] = data
    need(len(result)>250, 'Incomplete source inventory')
    return result


def upstream_files(repo):
    # Read raw Git objects, never the contents of a working directory.
    def git(*args, data=None):
        return subprocess.check_output(['git','--no-replace-objects','-C',str(repo),*args],input=data)
    if repo:
        need(git('rev-parse',UPSTREAM+'^{tree}').decode().strip()==TREE,'Wrong upstream tag')
        entries = git('ls-tree','-rz',UPSTREAM).split(b'\0')
        wanted = {}
        for record in entries:
            if not record:
                continue
            head,name = record.decode().split('\t',1)
            mode,typ,oid = head.split()
            need(typ=='blob' and mode in ('100644','100755'),'Unexpected upstream file mode')
            if name not in EXCLUDED:
                wanted[safe(name)] = oid
        data = io.BytesIO(git('cat-file','--batch',data=''.join(x+'\n' for x in wanted.values()).encode()))
        result = {}
        for name,oid in wanted.items():
            obj,typ,n = data.readline().decode().split()
            value = data.read(int(n))
            need(obj==oid and typ=='blob' and data.read(1)==b'\n' and len(value)==int(n)
                 and hashlib.sha1(b'blob '+n.encode()+b'\0'+value).hexdigest()==oid,'Corrupt upstream object')
            result[name] = value
    else:
        result = {k:p.read_bytes() for k,p in files(ROOT/'upstream').items()}
    need(len(result)==1342-len(EXCLUDED) and not set(result).intersection(EXCLUDED),'Unexpected upstream file set')
    digest = sha(lines({k:sha(data) for k,data in result.items()}))
    need(digest==UPSTREAM_FILES,'Unexpected upstream content: '+digest)
    return result


UPSTREAM_FILES = '5d820f79a0159a3124a52d2134ada6438975e20db49478a63463e053f7d9f7fc'


def zip_items(out, entries, prefix=''):
    """Fixed paths, timestamps, attributes and order. No host metadata."""
    seen = set()
    with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
        for name in sorted(entries):
            value = entries[name]
            filepath = safe(prefix+name)
            need(filepath.casefold() not in seen, 'Duplicate destination: '+name)
            seen.add(filepath.casefold())
            zi = zipfile.ZipInfo(filepath,(2026,12,18,0,0,0))
            zi.create_system = 3
            zi.external_attr = (0o100644 << 16)
            archive.writestr(zi, value if isinstance(value,bytes) else value.read_bytes(),
                             compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)


if __name__=='__main__':
    import argparse
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--snapshot',action='store_true',help='maintainers only, after staging all reviewed sources')
    args = p.parse_args()
    if args.snapshot:
        snapshot()
    else:
        print('Verified sources:',len(source_files()))
