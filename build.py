# SPDX-License-Identifier: AGPL-3.0-only
"""Assemble the portable Windows x64 community build in a new directory."""
import argparse
from io import BytesIO
import json
import os
from pathlib import Path
import subprocess
import sys

from host.patch_host import shell
from language.import_zh import verified_files
from offer import web_files
from service.patch_service import build as service_build
from source_set import (EXCLUDED, PORTABLE, ROOT, SOURCE, files, lines, need, plain, regular,
                        safe, sha, source_files, upstream_files, zip_items)

BASE = '0d60a6506191a37724d7dffddf49b40bf96c87b766184794d5eac3744ae74925'
WEB = 'e5e0ec9f88a043b5b0363152e205d04aaebf6c945ada989c34a5b8db81d869b2'
DEPS = '2ac498e67f1f975b89d6c29ddbad7b94e8c6c9460b89c92eaac4ead0936fcdcf'
STAND = 'resources/server/standalone/'
PHONE = 'resources/phone-web/'
SRC_PATH = PHONE+'ui/public/source.zip'
TRANSLATION = 'zh-cn-language-pack-1.3.0.zip'
BANNED = {STAND+name for name in EXCLUDED}


def run(*args,cwd=ROOT,env=None):
    subprocess.run([str(x) for x in args],check=True,cwd=cwd,env=env)


def verified_set(folder,count,digest,ignore=lambda _:False):
    paths = files(folder,ignore)
    pins = {k:sha(p.read_bytes()) for k,p in paths.items()}
    need(len(pins)==count and sha(lines(pins))==digest,'Unexpected input: '+folder.name)
    return paths,pins


def write(target,data):
    target.parent.mkdir(parents=True,exist_ok=True)
    with target.open('xb') as f:
        f.write(data)


def build(base,upstream,language,out):
    need(os.name=='nt' and __debug__ and sys.version_info>=(3,13),'Use Windows with Python 3.13+ and no -O')
    need(not out.exists() and not out.is_symlink(),'Use a new output directory')
    for path in (base,ROOT,out.parent):
        for parent in (path,*path.parents):
            regular(parent)
    need(not out.is_relative_to(base) and not out.is_relative_to(ROOT/'web') and
         not out.is_relative_to(ROOT/'phone'),'Keep release files outside the input folders')
    src=source_files()
    zh=verified_files(str(language))
    need(set(zh)=={'manifest.json','main.js'},'Language pack contents')
    original,base_hash=verified_set(base,6604,BASE)
    mods,dep_hash=verified_set(ROOT/'phone/gateway/node_modules',145,DEPS,
        lambda k:k in {'.package-lock.json','.bin'} or k.startswith('.bin/'))
    server=base/STAND
    upstream_src=upstream_files(upstream)
    need(src['LICENSE'].replace(b'\r\n',b'\n')==upstream_src['LICENSE'],'Upstream license mismatch')
    print('Verified official tree, public source inventory, upstream, dependencies and optional language pack.',flush=True)
    out.mkdir()
    dest=out/PORTABLE
    dest.mkdir()
    assembled={}
    def put(name,data):
        safe(name)
        need(name not in assembled and name not in BANNED,'Collision: '+name)
        write(dest/name,data)
        assembled[name]=sha(data)
    run('node','build.cjs',cwd=ROOT/'web')
    run('node','test.cjs',cwd=ROOT/'web')
    verified_set(ROOT/'web/public',32,WEB)
    run(sys.executable,'-B','desk/build.py',server,out/'desktop-delta')
    desktop=files(out/'desktop-delta')
    need(len(desktop)==8,'Expected eight desktop changes')
    for k,p in desktop.items():
        need(STAND+k in original,'Unexpected desktop file')
        put(STAND+k,p.read_bytes())
    backend=service_build(server)
    need(len(backend)==8 and set(backend).isdisjoint(desktop),'Service delta')
    for k,data in backend.items():
        put(STAND+k,data)
    asar=shell((base/'resources/app.asar').read_bytes())
    need(sha(asar)=='c64a50f851e91998e5ff3f4e79b9cad812194b3ad26f6fde8bb2fc2bf0f4f52e','Shell mismatch')
    put('resources/app.asar',asar)
    need(len(set(assembled)&set(original))==16,'Unexpected upstream overlay size')
    for k,data in src.items():
        if k.startswith('phone/') and not k.startswith('phone/gateway/test/') and k not in {
            'phone/desktop/FunnelOwner.cs','phone/gateway/static.json','phone/gateway/package-lock.json'}:
            put(PHONE+k[6:],data)
    for k,p in mods.items():
        data=p.read_bytes()
        need(sha(data)==dep_hash[k],'Production dependency changed')
        put(PHONE+'gateway/node_modules/'+k,data)
    run('node','core/build.cjs','core','web',out/'standalone-core')
    put(PHONE+'adapter/core.cjs',plain(out/'standalone-core/core.cjs'))
    run('node','core/test.cjs',dest/PHONE/'adapter')
    run('pwsh','-NoProfile','-NonInteractive','-File',ROOT/'compile-owner.ps1','-OutFile',out/'FunnelOwner.exe')
    put(PHONE+'desktop/FunnelOwner.exe',plain(out/'FunnelOwner.exe'))
    for file in ('main.js','assets/tex-worker.js'):
        name=STAND+'core-plugins/rich-code-blocks/'+file
        raw=original[name].read_bytes()
        need(sha(raw)==base_hash[name],'Unexpected upstream renderer')
        put(PHONE+'web-renderer/'+file,raw)
    public=web_files(ROOT/'web/public',src['phone/gateway/client.js'])
    for file,data in public.items():
        put(PHONE+'ui/public/'+file,data)
    # The same corresponding source bundle is available before and after pairing.
    source={**src,**{'upstream/'+k:v for k,v in upstream_src.items()}}
    buf=BytesIO()
    zip_items(buf,source,SOURCE+'/')
    bundle=buf.getvalue()
    write(out/(SOURCE+'.zip'),bundle)
    put(SRC_PATH,bundle)
    static=json.loads(src['phone/gateway/static.json'])
    for name,(mime,digest) in static.items():
        need(sha(public[name])==digest,'Pinned frontend resource changed: '+name)
    static['source.zip']=['application/zip',sha(bundle)]
    put(PHONE+'gateway/static.json',json.dumps(static,ensure_ascii=False,indent=2).encode())
    for name in ('README.md','THIRD-PARTY.md','LICENSE','SECURITY.md','verify.ps1','RELEASE.md','BUILD.md'):
        put('Community/'+name,src[name])
    reference_files={'phone/gateway/LICENSE.http_ece.txt','phone/gateway/package-lock.json',
                     'phone/desktop/qr/NOTICE','phone/desktop/qr/LICENSE-MIT','phone/desktop/qr/LICENSE-npm',
                     'core/THIRD-PARTY.txt','web/THIRD-PARTY.txt','desk/PARITY.md'}
    for name,content in src.items():
        if name.startswith(('language/','docs/','plugins/')) or name in reference_files or name.endswith('/README.md'):
            put('Community/'+name,content)
    pack=plain(language)
    need(sha(pack)=='1f5a057f4e62da628b4e98bb1daad0a7b40041b926a07305cdf95646168b0973','Language archive changed')
    put('Community/language/'+TRANSLATION,pack)
    for name,p in original.items():
        if name in assembled or name in BANNED:
            continue
        data=p.read_bytes()
        need(sha(data)==base_hash[name],'Base tree changed during build')
        put(name,data)
    need(set(assembled) & BANNED==set() and set(original)-set(assembled)==BANNED,'Unplanned file omission')
    print('Program files:',len(assembled),' Source files:',len(source),flush=True)
    put('Community/files.sha256',lines(assembled))
    subprocess.run(['node','--input-type=module','--check'],input=public['assets/app.js'],check=True,
                   stderr=subprocess.PIPE)
    run('node','--test','phone/gateway/test/public.test.cjs',
        env={**os.environ,'LH_TEST_RESOURCES':str(dest/'resources')})
    actual=files(dest)
    need({k:sha(p.read_bytes()) for k,p in actual.items()}==assembled,'Output changed after tests')
    with (out/(PORTABLE+'.zip')).open('xb') as f:
        zip_items(f,actual,PORTABLE+'/')
    hashes={name+'.zip':sha((out/(name+'.zip')).read_bytes()) for name in (PORTABLE,SOURCE)}
    write(out/'SHA256SUMS.txt',lines(hashes))
    print(lines(hashes).decode(),end='')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__,allow_abbrev=False)
    p.add_argument('--official',required=True,type=Path,help='clean expanded official 0.8.0 x64 installer')
    p.add_argument('--upstream',type=Path,help='upstream git repo if not building from the full source zip')
    p.add_argument('--language',type=Path,required=True,help='original community Chinese pack 1.3.0 ZIP')
    p.add_argument('--output',type=Path,required=True,help='new folder')
    opts=p.parse_args()
    def absolute(path):
        return Path(os.path.abspath(path))
    build(absolute(opts.official),absolute(opts.upstream) if opts.upstream else None,
          absolute(opts.language),absolute(opts.output))
