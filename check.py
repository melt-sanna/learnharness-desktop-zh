# SPDX-License-Identifier: AGPL-3.0-only
"""Offline read-only inspection of the two release archives. No extraction or application launch."""
import argparse
from pathlib import Path
import re
import stat
import zipfile
import json

from source_set import (PORTABLE,SOURCE,LOCK,UPSTREAM_FILES,EXCLUDED,sha,need,safe,lines,audited)

# Unmodified binaries include compiler paths. Next's stack formatter has an example path.
# These exceptions apply only to the user-path check and exact upstream bytes.
VENDOR_PATHS={
    'node_modules/@silvia-odwyer/photon-node/photon_rs_bg.wasm':'10468181565c56004c867f3a4af96f89a0ef5a63a72f2b5fb12c1f1992a3615c',
    '.next/node_modules/@silvia-odwyer/photon-node-7e3f0fa95cf5be5e/photon_rs_bg.wasm':'10468181565c56004c867f3a4af96f89a0ef5a63a72f2b5fb12c1f1992a3615c',
    'node_modules/@resvg/resvg-js-win32-x64-msvc/resvgjs.win32-x64-msvc.node':'a762c7c3d34a0083e50e44a88b6bb95bbc156386ae473e6eb7231c27cb23c04d',
    'node_modules/@napi-rs/canvas-win32-x64-msvc/skia.win32-x64-msvc.node':'f69cac8093b0a4914d41a01add30a08cb739ecc254ad1d124b1804384af16586',
    'node_modules/next/dist/server/patch-error-inspect.js':'b436b5fe7e61dbe08d17f417058e1ea5e7d6fdcff600a273cec35f32492bfb93',
}
# These checks supplement human review. Do not log potentially sensitive values.
def inspect(name,data):
    need(not re.search(r'(?i)(?:^|/)(?:auth\.json|\.env\b|\.git/|desktop\.ini|gateway-v1\.json|switch-v1\.json|\.npmrc|\.netrc)|\.(?:pem|key|pfx|sqlite3?|db|p12|log|turn|session|kdbx)$',name),
         'Disallowed state file: '+name)
    for start,pattern in (
        (b'-----BEGIN ',rb'-----BEGIN (?:EC |RSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----[\r\n]+[A-Za-z0-9/+]{16,}'),
        (b'gh',rb'\bgh[pousr]_[A-Za-z0-9_]{28,}'),
        (b'github_pat_',rb'github_pat_[A-Za-z0-9_]{28,}'),
        (b'sk-',rb'\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}'),
        (b'xox',rb'xox[baprs]-[A-Za-z0-9_-]{24,}'),
        (b'Users',rb'(?i)[a-z]:[\\/]+Users[\\/]+(?!Public[\\/])[^\\/ \r\n]{1,64}[\\/]'),
        (b'.ts.net:',rb'(?i)\b(?!desktop\.example\.ts\.net:)[a-z0-9-]{1,63}\.[a-z0-9-]{1,63}\.ts\.net:8443'),
    ):
        if start in data and re.search(pattern,data):
            key=name.removeprefix('resources/server/standalone/')
            need(start==b'Users' and key!=name and VENDOR_PATHS.get(key)==sha(data),
                 'Review possible private value: '+name)


def entries(archive,base):
    seen=set()
    for item in archive.infolist():
        need(item.filename.startswith(base+'/') and not item.is_dir(),'Unexpected archive layout')
        name=safe(item.filename[len(base)+1:])
        need(name.casefold() not in seen and stat.S_ISREG(item.external_attr >> 16),'Duplicate path or non-file')
        need(item.file_size<=300*1024*1024 and not item.flag_bits & 1,'Unexpected archive metadata')
        seen.add(name.casefold())
        yield name,archive.read(item)


def verify(folder):
    source=folder/(SOURCE+'.zip')
    win=folder/(PORTABLE+'.zip')
    hashes={p.name:sha(p.read_bytes()) for p in [source,win]}
    need(lines(hashes)==(folder/'SHA256SUMS.txt').read_bytes(),'Release SHA-256 mismatch')
    mods,original={},{}
    with zipfile.ZipFile(source) as z:
        for name,data in entries(z,SOURCE):
            inspect(name,data)
            if name.startswith('upstream/'):
                original[name[9:]]=sha(data)
            elif name==LOCK:
                inventory=data
            else:
                audited(name,data)
                mods[name]=sha(data)
    need(sha(lines(original))==UPSTREAM_FILES,'Upstream source mismatch')
    need(lines(mods)==inventory,'Incomplete corresponding source')
    print('Verified upstream sources:',len(original),'Community sources:',len(mods)+1,flush=True)
    actual={}
    with zipfile.ZipFile(win) as z:
        for name,data in entries(z,PORTABLE):
            inspect(name,data)
            if name=='Community/files.sha256':
                manifest=data
            else:
                actual[name]=sha(data)
        static=json.loads(z.read(PORTABLE+'/resources/phone-web/gateway/static.json'))
    need(lines(actual)==manifest,'Windows package inventory mismatch')
    for item in EXCLUDED:
        need('resources/server/standalone/'+item not in actual,'TLS test fixture in release')
    digest=hashes[source.name]
    need(actual['resources/phone-web/ui/public/source.zip']==digest
         and static['source.zip']==['application/zip',digest],'Website source mismatch')
    for name in ('LearnHarness.exe','LICENSE.electron.txt','LICENSES.chromium.html',
                 'resources/app.asar','resources/phone-web/desktop/FunnelOwner.exe',
                 'Community/LICENSE','Community/README.md','Community/BUILD.md','Community/RELEASE.md',
                 'Community/web/THIRD-PARTY.txt','Community/core/THIRD-PARTY.txt',
                 'Community/language/LICENSE.zh-cn-language-pack.txt',
                 'Community/language/zh-cn-language-pack-1.3.0.zip',
                 'resources/phone-web/gateway/LICENSE.http_ece.txt'):
        need(name in actual,'Missing file: '+name)
    for name,digest in actual.items():
        if name.startswith('Community/') and name!='Community/language/zh-cn-language-pack-1.3.0.zip':
            need(mods.get(name[10:])==digest,'Documentation differs from source: '+name)
    need(actual['Community/language/zh-cn-language-pack-1.3.0.zip']=='1f5a057f4e62da628b4e98bb1daad0a7b40041b926a07305cdf95646168b0973','Language ZIP mismatch')
    print('Verified Windows files:',len(actual)+1,'Embedded source matches. No flagged state or credentials.')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder',type=Path)
    verify(p.parse_args().folder)
