# SPDX-License-Identifier: AGPL-3.0-only
"""Expand the exact Windows installer as data. No installer or application runs."""
from pathlib import Path
import argparse
import io
import os
import subprocess
import tarfile
import tempfile
from build import BASE, verified_set
from source_set import plain, regular, sha, need

SETUP = 'f94857389c49ec12ce06806541362419cf20bc625a71e1dd929796390a0fb9af'
SEVEN_ARCHIVE = '04f9738ee00be8be53f5d06254a9e6e4b5117b17f8b74058477d870e62764a7d'
SEVEN = 'b0cfdeaf429f5cc53f85123dd8f5a5feb92c19d31aa34df257edf9a26be05f95'


def extract(setup,tool,target):
    need(os.name=='nt' and __debug__,'Use Windows without -O')
    need(not target.exists() and not target.is_symlink(),'Output must be new')
    for p in target.parents:
        regular(p)
    raw=plain(setup)
    need(sha(raw)==SETUP and len(raw)==177740847,'Wrong upstream Windows x64 installer')
    archive=plain(tool)
    need(sha(archive)==SEVEN_ARCHIVE,'Wrong 7zip-bin 5.2.0 archive')
    with tarfile.open(fileobj=io.BytesIO(archive),mode='r:gz') as f:
        member=f.getmember('package/win/x64/7za.exe')
        need(member.isfile(),'Expected file')
        binary=f.extractfile(member).read()
        need(sha(binary)==SEVEN,'Unexpected extractor')
    target.mkdir()
    with tempfile.TemporaryDirectory(prefix='lh-prepare-',dir=target.parent) as tmp:
        decoder=Path(tmp)/'7za.exe'
        decoder.write_bytes(binary)
        # Copy the verified bytes so the extractor sees exactly what was hashed.
        snapshot=Path(tmp)/'installer.exe'
        snapshot.write_bytes(raw)
        subprocess.run([str(decoder),'x',str(snapshot),'-o'+str(target),'-aos','-bd'],
                       cwd=tmp,check=True,stdin=subprocess.DEVNULL)
    verified_set(target,6604,BASE)
    print('Verified 6,604 official files, including both public TLS test fixtures. The fixtures are excluded at packaging.')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__,allow_abbrev=False)
    p.add_argument('installer')
    p.add_argument('sevenzip_bin_tgz')
    p.add_argument('output')
    a=p.parse_args()
    extract(*(Path(os.path.abspath(s)) for s in (a.installer,a.sevenzip_bin_tgz,a.output)))
