# SPDX-License-Identifier: AGPL-3.0-only
"""LearnHarness v0.8.0 Windows desktop patch, 2026-12-18. See README.md."""
import argparse
import hashlib
import json
from pathlib import Path
import struct

MAIN_SHA256 = '17212c104fe3ff475eadd124290de6cb5aa962afa787460c44a322c92cea68c7'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, label):
    if not condition:
        raise ValueError(label)


def patch_main(raw):
    src = raw.replace(b'\r\n', b'\n')
    require(sha(src) == MAIN_SHA256, 'Expected upstream v0.8.0 electron/main.cjs')
    js = src.decode('utf-8')

    def replace(old, new):
        nonlocal js
        require(js.count(old) == 1, 'Unexpected source anchor: ' + old[:40])
        js = js.replace(old, new)

    hook = Path(__file__).with_name('phone-host.cjs').read_text(encoding='utf-8')
    anchor = 'app.setName(PRODUCT_NAME);'
    replace(anchor, anchor + '\n' + hook)
    replace('app.on("second-instance", () => {', '''app.on("second-instance", (_event, argv) => {
            if (argv.includes("--phone-control")) {
                phoneHost.open();
                return;
            }''')
    replace('''// Manual checks report their result in Settings → General.
				{ label: "Check for Updates…", click: () => checkForUpdatesFromMenu() },''',
            '{ label: "手机学习网页…", accelerator: "Control+Alt+M", click: phoneHost.open },')
    a = js.index('// Auto-update (Wave C):')
    b = js.index('// Same sender rule', a)
    replace(js[a:b], '// Keep this build off the upstream update channel.\n\t')
    # The original handler stops the server even if the updater is absent.
    replace('installUpdateNow();', 'if (autoUpdater) installUpdateNow();')
    a = js.index('let messages;\n')
    b = js.index('ipcMain.handle("lh:startup-message:take"', a)
    replace(js[a:b], 'const messages = null; // No startup feed.\n\t\t')
    replace('log(`window open: ${url}`);', 'phoneHost.ready(url);')
    return js.encode('utf-8')


def unpack(raw):
    marker, size, payload, length = struct.unpack_from('<4I', raw)
    require(marker == 4 and size == payload + 4 and payload == 4 + ((length + 3) & ~3)
            and size + 8 <= len(raw), 'Invalid ASAR header')
    return json.loads(raw[16:16 + length]), raw[size + 8:]


def pack(header, body):
    data = json.dumps(header, ensure_ascii=False, separators=(',', ':')).encode()
    padded = data + bytes(-len(data) % 4)
    return struct.pack('<4I', 4, len(padded) + 8, len(padded) + 4, len(data)) + padded + body


def integrity(data, block):
    require(isinstance(block, int) and block > 0, 'Invalid block size')
    return dict(algorithm='SHA256', hash=sha(data), blockSize=block,
                blocks=[sha(data[i:i + block]) for i in range(0, len(data), block)])


def packed(tree):
    for entry in tree['files'].values():
        if 'files' in entry:
            yield from packed(entry)
        elif 'offset' in entry:
            yield entry


def read_file(entry, body):
    start = int(entry['offset'])
    end = start + entry['size']
    require(0 <= start <= end <= len(body), 'Invalid ASAR extent')
    data = body[start:end]
    info = entry['integrity']
    require(info == integrity(data, info['blockSize']), 'ASAR integrity mismatch')
    return data


def shell(raw):
    header, body = unpack(raw)
    files = header['files']
    package = json.loads(read_file(files['package.json'], body))
    require(package.get('name') == 'learnharness' and package.get('version') == '0.8.0'
            and package.get('main') == 'electron/main.cjs', 'Unexpected package')
    entry = files['electron']['files']['main.cjs']
    new = patch_main(read_file(entry, body))
    start = int(entry['offset'])
    end = start + entry['size']
    for other in packed(header):
        if other is entry:
            continue
        offset = int(other['offset'])
        limit = offset + other['size']
        require(0 <= offset <= limit <= len(body) and (limit <= start or offset >= end),
                'Invalid ASAR layout')
        if offset >= end:
            other['offset'] = str(offset + len(new) - entry['size'])
    entry.update(size=len(new), integrity=integrity(new, entry['integrity']['blockSize']))
    return pack(header, body[:start] + new + body[end:])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    result = shell(args.source.read_bytes())
    with args.destination.open('xb') as output:
        output.write(result)
    print(sha(result))
