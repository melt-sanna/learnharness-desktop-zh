# SPDX-License-Identifier: AGPL-3.0-only
"""2026-12-18. Run with python -I -B run.py RELEASE_DIR OFFICIAL_X64."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent


def copy_tree(src, dst):
    # The official program is trusted. Never follow a shortcut into another tree.
    for path in [src, *src.rglob('*')]:
        if path.is_symlink() or getattr(path.lstat(), 'st_file_attributes', 0) & 1024:
            raise ValueError('Reparse points are not test inputs')
    shutil.copytree(src, dst)


def run(release, official, tmp, node, patch, baseline):
    profile = tmp/'profile'
    profile.mkdir()
    env = {name: str(profile) for name in
           ('HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'TMPDIR',
            'XDG_CONFIG_HOME', 'XDG_CACHE_HOME')}
    env.update(PATH=str(node.parent), NEXT_TELEMETRY_DISABLED='1', DO_NOT_TRACK='1',
               NODE_ENV='production', HOSTNAME='127.0.0.1', LH_DESKTOP_SERVER='1',
               LH_DATA_DIR=str(profile/'data'), LH_AUTH_FILE=str(profile/'empty.json'))
    if os.name == 'nt':
        env['SystemRoot'] = os.environ['SystemRoot']
    # The audited desktop build invokes Node. Give it the same clean environment.
    os.environ.clear()
    os.environ.update(env)
    src = official/'resources/server/standalone'
    host = runpy.run_path(str(release/'host/patch_host.py'))
    archive = host['shell']((official/'resources/app.asar').read_bytes())
    header, body = host['unpack'](archive)
    main = host['read_file'](header['files']['electron']['files']['main.cjs'], body)
    for setting in [b'HOSTNAME: "127.0.0.1"', b'LH_DESKTOP_SERVER: "1"',
                    b'LH_DESKTOP_API_SECRET: desktopAPISecret', b'LH_DATA_DIR: DATA_DIR()']:
        if setting not in main:
            raise ValueError('Host launch contract changed')
    print('PASS packaged host environment contract (static)', flush=True)
    sys.path.insert(0, str(release/'desk'))
    service = runpy.run_path(str(release/'service/patch_service.py'))['build'](src)
    desk = runpy.run_path(str(release/'desk/build.py'))['official'](src)
    if service.keys() & desk.keys() or len(service) != 8 or len(desk) != 8:
        raise ValueError('Unexpected official overlay')
    server = tmp/'server'
    copy_tree(src, server)
    for key, data in {**service, **desk}.items():
        dest = (server/key).resolve()
        if not dest.is_relative_to(server):
            raise ValueError('Invalid overlay path')
        dest.write_bytes(data)
    phone = tmp/'phone'
    for part in ('adapter', 'features'):
        copy_tree(release/'phone'/part, phone/part)
    if patch:
        for name in ('adapter/index.cjs','features/index.cjs','features/stats/data.cjs'):
            shutil.copyfile(patch/'phone'/name,phone/name)
    (phone/'desktop').mkdir()
    shutil.copyfile(release/'phone/desktop/request.cjs',phone/'desktop/request.cjs')
    core = (release/'core/adapter/core.cjs').read_bytes()
    if hashlib.sha256(core).hexdigest() != json.loads((release/'core/release.json').read_bytes())['sha256']:
        raise ValueError('Unexpected adapter core')
    (phone/'adapter/core.cjs').write_bytes(core)
    calendar = (release/'desk/official/calendar.js').read_text(encoding='utf8')
    functions = calendar[calendar.index('async function LHMonth('):calendar.index('function LHCalendar(')]
    if not any(functions.encode() in data for data in desk.values()):
        raise ValueError('Calendar helper absent from release')
    shutil.copyfile(release/'desk/official/calendar.js',tmp/'calendar.js')
    shutil.copyfile(HERE/'next_check.cjs',tmp/'probe.cjs')
    shutil.copyfile(HERE/'heatmap_test.cjs',tmp/'heatmap_test.cjs')
    print('PASS isolated staging, 8 service and 8 desktop files, pinned core', flush=True)
    for scenario in ('fresh','enabled'):
        test_home = tmp/scenario
        test_home.mkdir()
        child = {k:v.replace(str(profile),str(test_home)) for k,v in env.items()}
        command = [str(node), '--permission', '--allow-fs-read='+str(tmp),
                   '--allow-fs-write='+str(test_home), '--no-global-search-paths',
                   str(tmp/'probe.cjs'), scenario, 'baseline' if baseline else 'current']
        result = subprocess.run(command, cwd=server, env=child, stdin=subprocess.DEVNULL, timeout=75)
        if result.returncode:
            raise SystemExit('Failed scenario: '+scenario)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('release', type=Path)
    parser.add_argument('official', type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--patch',type=Path,help='Overlay candidate directory containing phone/')
    mode.add_argument('--baseline',action='store_true',help='Expect old behavior without optional heatmap')
    args = parser.parse_args()
    if not sys.flags.isolated or not sys.dont_write_bytecode:
        parser.error('Use python -I -B')
    node = Path(shutil.which('node')).resolve()
    with tempfile.TemporaryDirectory(dir=HERE.parent, prefix='run-') as name:
        run(args.release.resolve(), args.official.resolve(), Path(name), node,
            args.patch.resolve() if args.patch else None, args.baseline)
    print('PASS disposable tree removed')
