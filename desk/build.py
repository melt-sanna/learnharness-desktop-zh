"""Offline transformations of audited, compiled desktop resources."""
import argparse, base64, json, re, runpy, subprocess
from hashlib import sha256
from pathlib import Path
import route

HERE = Path(__file__).resolve().parent
PINS = json.loads((HERE/'checksums.json').read_text('utf8'))
ROUTE = '.next/server/app/api/plugins/[id]/assets/[...file]/route.js'
LEGACY = 'b4bc44adfb4e46283487924f1e6d73f81a252b1bdb60ee2ec6d84e0e44dc1151'
MASTER_PIN = '9a8448c6359ad8ef79aea53a681ce98c1fa45e3a228b1116dee90ceb37cd45a6'
def sha(data):
    return sha256(data).hexdigest()

def verify(data, expected, name):
    if sha(data) != expected:
        raise ValueError(f'{name}: unexpected SHA-256 {sha(data)}')
    return data

def py(stage, data, method='apply'):
    name = stage if '/' in stage else stage+'/build'
    return runpy.run_path(str(HERE/(name+'.py')))[method](data)

def js(stage, data, method='transform', arg=''):
    command = """const [stage,method,arg]=process.argv.slice(1)
const fn=require('./'+stage+'/build.cjs')[method]
process.stdout.write(fn(require('node:fs').readFileSync(0,'utf8'),arg))"""
    return subprocess.run(['node','-e',command,stage,method,arg],cwd=HERE,
                          input=data,stdout=subprocess.PIPE,check=True).stdout

def session(data):
    for step in ('compose','answer','read','navigate','actions','today','flow',
                 'deskstats','finishdesk','mymessages','integrate/gallery'):
        transform = js if step in ('compose','answer','deskstats','mymessages') else py
        data = transform(step,data)
    return data

def transform(k, data):
    plugin = k.split('/')[1]
    if k.startswith('.next/static/chunks/app/'):
        return py('desktopmap',data)
    if k.startswith('.next/static/'):
        return session(data)
    if k.endswith('tex-worker.js'):
        return py('symbols',data)
    if k.endswith('backend.original.cjs'):
        anchor=b'  register("get-state", view);'
        if data.count(anchor)!=1:
            raise ValueError('expected one flashcard handler')
        return data.replace(anchor,(HERE/'dailydata/recap.inc').read_bytes()+anchor)
    if plugin in ('coding-questions','rich-code-blocks'):
        result=js('coding',data,arg=plugin)
        return py('integrate/fig',result) if plugin=='rich-code-blocks' else result
    if plugin=='flashcards':
        return py('review/apply',js('features',data,'flash'),'desktop')
    if plugin=='drawing-pad':
        return js('features',data,'drawing')
    if plugin in ('study-timer','usage-tracker'):
        return js('deskstats',data,'timer' if plugin=='study-timer' else 'usage')
    if plugin=='activity-heatmap':
        for step in ('daybook','boardcheck','finishboard'):
            data=js(step,data)
        return data
    return py('desktopmap',data)

def official(root):
    from official.adapt import CHAT, HOME, classroom, home
    out={}
    pins=json.loads((HERE/'official/checksums.json').read_text('utf8'))
    for key,(old,new) in pins.items():
        raw=verify((root/key).read_bytes(),old,key)
        if key==CHAT:
            value=classroom(raw.decode()).encode()
        elif key==HOME:
            value=home(raw.decode()).encode()
        elif key.endswith('/flashcards/main.js'):
            value=js('features',raw,'flash')
        else:
            value=transform(key.replace('backend.cjs','backend.original.cjs'),raw)
        out[key]=verify(value,new,key)
    return out

def build(root, graph=None):
    from official.adapt import CHAT
    if (root/CHAT).is_file():
        if graph:
            raise ValueError('--graph is for the legacy baseline only')
        print('Turbopack desktop subset')
        return official(root)
    out,virtual,refs,rename={},{},{},{}
    for k,(old,new) in PINS.items():
        p=graph if k==route.GRAPH and graph else root/k
        if k.startswith('optional-plugin-payload/') and not p.exists():
            print('skip missing',k)
            continue
        data=verify(p.read_bytes(),old,k)
        if k.startswith('.next/server/'):
            refs[k]=data
            continue
        value=verify(transform(k,data),new,k)
        print('verified',k)
        if k.startswith('.next/'):
            name=k[:-19]+new[:16]+'.js'
            rename[k]=name
            out[name]=value
        elif k.startswith(('optional-plugin-payload/','core-plugins/rich-code-blocks/')):
            virtual[k]=value
        else:
            out[k]=value
    for k,data in refs.items():
        for old,new in rename.items():
            data=data.replace(old[6:].encode(),new[6:].encode())
        out[k]=verify(data,PINS[k][1],k)
    raw=verify((root/ROUTE).read_bytes(),LEGACY,ROUTE)
    worker=virtual.pop('core-plugins/rich-code-blocks/assets/tex-worker.js')
    marker,=re.findall(rb'["\x27]([a-zA-Z0-9+/=]{5000,})["\x27]',raw)
    pins={k:v[0] for k,v in PINS.items()}
    pins[route.MASTER]=MASTER_PIN
    out[ROUTE]=route.render(raw,virtual,pins).replace(marker,base64.b64encode(worker))
    if route.GRAPH in virtual and len(virtual)==6:
        verify(out[ROUTE],'a119fd530e0bb6ed21da282d04867fbf5336c01c1649fa7383258b46fed5dbeb','combined route')
    return out

if __name__=='__main__':
    if not __debug__:
        raise SystemExit('Run Python without -O')
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('standalone',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--graph',type=Path)
    args=parser.parse_args()
    data=build(args.standalone,args.graph)
    args.output.mkdir(parents=True,exist_ok=False)
    for key,value in data.items():
        dest=args.output/key
        dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_bytes(value)
    print('Built',len(data),'files')
