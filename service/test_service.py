# SPDX-License-Identifier: AGPL-3.0-only
"""Offline checks for the Windows service overlay, 2026-12-18."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

from patch_service import AGENT, HANDLER, HERE, UNCHANGED, build, compiled


def verify(root):
    result = build(root)
    if len(result) != 8 or result != build(root):
        raise AssertionError('Unexpected or non-reproducible service overlay')
    manifest = json.loads((root/'.next/server/functions-config-manifest.json').read_bytes())
    proxy = next(name for name in UNCHANGED if '09lrl7tb9ayw-' in name)
    subprocess.run(['node',str(HERE/'test_service.cjs'),'proxy'],input=(root/proxy).read_bytes(),check=True)
    matchers = manifest['functions']['/_middleware']['matchers']
    subprocess.run(['node', '-e', """
        const matchers=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
        for(const url of ['/api/chat','/api/chats','/api/events']) {
            if(!matchers.some(m=>new RegExp(m.regexp).test(url))) throw Error(url);
        }
    """], input=json.dumps(matchers).encode(), check=True)
    for name, data in result.items():
        if name in (AGENT, HANDLER):
            subprocess.run(['node', '--disable-warning=ExperimentalWarning', '-e',
                "require('node:module').stripTypeScriptTypes(require('node:fs').readFileSync(0,'utf8'))"],
                input=data, check=True)
        else:
            mode = 'module' if name == 'server.js' else 'commonjs'
            subprocess.run(['node', '--check', '--input-type='+mode], input=data, check=True)
        if name.startswith('.next/'):
            text = data.decode()
            for marker, count in [('__lhStudy.run(',1), ('__lhStudy.claim(',1), ('__lhStudy.registry(',1),
                                  ('__lhStudy.modelAllowed(',3), ('Study only',3),
                                  ('__lhStudy.enter(',0 if '/ssr/' in name else 1)]:
                if text.count(marker) != count:
                    raise AssertionError((name,marker))
            try:
                compiled(text, '/ssr/' in name)
            except ValueError:
                pass
            else:
                raise AssertionError('Duplicate application not refused')
            scenario = 'ssr' if '/ssr/' in name else 'handler'
            subprocess.run(['node',str(HERE/'test_service.cjs'),scenario],input=data,check=True)
        print(hashlib.sha256(data).hexdigest(),name,flush=True)
    print('PASS deterministic overlay, middleware matchers, syntax, guarded chunks')


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('standalone', type=Path)
    verify(args.parse_args().standalone)
