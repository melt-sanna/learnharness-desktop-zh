"""Build one optional extension locally, without touching a live plugin tree."""
import argparse
from pathlib import Path
from build import PINS,transform,verify

FILES={k.split('/')[1]:k for k in PINS if k.startswith('optional-plugin-payload/')}

def local(name,source):
    key=FILES[name]
    old,new=PINS[key]
    return verify(transform(key,verify(source,old,key)),new,key)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('plugin',choices=sorted(FILES))
    parser.add_argument('input',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    value=local(args.plugin,args.input.read_bytes())
    with args.output.open('xb') as file:
        file.write(value)
    print('verified',args.plugin)
