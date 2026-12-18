# SPDX-License-Identifier: AGPL-3.0-only
"""Add a same-origin source download to the signed-out and settings views."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BASE_APP = 'a4246932b7a167edde334e83156f94e79d8b7e52999762aa92e61d0f6aef6ecf'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def link(module, text):
    return ('(0,' + module + '.jsx)("a",{className:"text-xs text-muted-foreground underline",'
            'href:"/source.zip",download:"LearnHarness-Community-source.zip",'
            'children:' + json.dumps(text) + '})')


def apply(raw):
    if sha(raw) != BASE_APP:
        raise ValueError('Review the source links for this new application build')
    code = raw.decode('utf8')
    device = '(0,sr.jsx)(O_,{})'
    scan = r'"\u626B\u7801\u8FDE\u63A5"]}),t]})]})}var nC='
    if any(code.count(x) != 1 for x in (device, scan)):
        raise ValueError('Missing or ambiguous view')
    code = code.replace(device, device + ',' + link('sr', '社区增强版 · 下载源码与许可（AGPL v3）'))
    code = code.replace(scan, scan.replace('t]})]', 't]}),' + link('an', '社区增强版 · 下载源码与许可') + ']'))
    if code.count('href:"/source.zip"') != 2:
        raise ValueError('Source offer count')
    return code.encode('utf8')


def web_files(public, device):
    original = {p.relative_to(public).as_posix(): p.read_bytes() for p in public.rglob('*') if p.is_file()}
    if len(original) != 32:
        raise ValueError('Rebuild the clean web assets')
    original['assets/app.js'] = apply(original['assets/app.js'])
    files = {'/' + f: sha(original[f.partition('?')[0]]) for f in (
        'assets/icon-192.png', 'assets/icon-512.png', 'manifest.webmanifest',
        'assets/app.js?desk=1', 'assets/ui.css?desk=1')}
    files['/device.js?desk=1'] = sha(device)
    table = json.dumps(files)
    sw = (ROOT/'web/layers/sw.js').read_text('utf8')
    original['sw.js'] = sw.replace('@FILES@', table).replace('@VERSION@', sha(table.encode())[:24]).encode('utf8')
    return original
