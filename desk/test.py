"""Rebuild twice in memory, check all outputs, and run synthetic tests."""
import argparse,subprocess
from pathlib import Path
from build import build,verify,HERE,ROUTE,sha
from official.adapt import CHAT
from local_plugin import local

def main():
    if not __debug__:
        raise SystemExit('Run Python without -O')
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('standalone',type=Path)
    parser.add_argument('--graph',type=Path)
    args=parser.parse_args()
    subprocess.run(['node',str(HERE/'test.cjs')],check=True)
    result=build(args.standalone,args.graph)
    assert result==build(args.standalone,args.graph)
    assert len(result)==(8 if CHAT in result else 14)
    for key,code in result.items():
        mode='commonjs' if key.endswith('.cjs') or key==ROUTE else 'module'
        subprocess.run(['node','--input-type='+mode,'--check'],input=code,check=True)
    if CHAT in result:
        code=result[CHAT]
        for name in ['LHInspector','LHCalendar','LHReadingIndex','LHUseInspector']:
            assert code.count(('function '+name+'(').encode())==1
        assert b'__INSPECTOR_CSS__' not in code
    else:
        print('combined asset route',sha(result[ROUTE]))
    for operation in [lambda:verify(b'changed',sha(b'original'),'input'),lambda:local('activity-heatmap',b'unknown')]:
        try:
            operation()
        except ValueError:
            continue
        raise AssertionError('input drift was accepted')
    print('PASS',len(result),'outputs, repeatability, syntax, drift rejection')

if __name__=='__main__':
    main()
