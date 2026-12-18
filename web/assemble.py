from pathlib import Path
import hashlib,json,re,runpy,shutil,subprocess,sys
P=Path
root=P(__file__).resolve().parent
layers=root/'layers'
out=root/'public'
assets=out/'assets'
def sha(b):return hashlib.sha256(b).hexdigest()
release='--edit' not in sys.argv
def stage(name):return runpy.run_path(str(layers/(name+'.py')),init_globals={'release':release})
def check(b,prefix):
    if release and not sha(b).startswith(prefix):raise ValueError(f'Expected {prefix}, got {sha(b)}')
    return b
shutil.copytree(root/'static',out,dirs_exist_ok=True)
fonts=out/'fonts'
fonts.mkdir(exist_ok=True)
katex=root/'node_modules/katex/dist'
def font(m):
    name=m[1]
    shutil.copyfile(katex/'fonts'/name,fonts/name)
    return 'src:url(/fonts/'+name+') format("woff2")'
kc=re.sub(r'src:url\(fonts/([^()]+\.woff2)\)[^;}]*',font,(katex/'katex.min.css').read_text('utf8'))
styles=['core', 'flash', 'stats', 'activity', 'manage', 'phone', 'prose', 'answers', 'classroom', 'lesson-blocks']
base=''.join((root/'styles'/(n+'.css')).read_text('utf8') for n in styles)
css='\n'.join([base,kc,*[(layers/n).read_text('utf8') for n in ('single.css','plan.css')]]).encode()
check(css,'c8d986b0e53e01206a9e041aec511560a2070060ff100c1aa0c179aff33b6227')
scope=stage('scope')
css+=scope['css']
js=sys.stdin.buffer.read().decode()
for name,changes in json.loads((layers/'review.json').read_bytes()).items():
    for old,new in changes:
        if js.count(old)!=1:raise ValueError('Review anchor changed in '+name)
        js=js.replace(old,new)
js=(scope['upgrade']+js).encode()
check(js,'56a2b7d876a9339a868fc33e3a69c49bc1be28a61474912865af95989540dcc9')
js=subprocess.check_output(['node',str(layers/'board.cjs')],input=js)
for name in ('mobilegallery','finishmobile','mobileart','mobiletex'):
    layer=stage(name)
    js=layer['apply_js'](js)
    if 'apply_css' in layer:css=layer['apply_css'](css)
check(js,'6d77086fa8cd253a622b769773d7c558553bf5ac5effd7b560cde9e9cbd54d3e')
anchor=b'mtMount(mtRun,l,u,e.signal)'
if js.count(anchor)!=1:raise ValueError('Missing diagram mount')
js=js.replace(anchor,b'mtMount(mtRun,lhTikzDocument(l),u,e.signal)')+b'\n'+(layers/'short.js').read_bytes()
(assets/'app.js').write_bytes(js)
(assets/'ui.css').write_bytes(css)
pins={'/'+f:sha((out/f.partition('?')[0]).read_bytes()) for f in ('assets/icon-192.png','assets/icon-512.png','manifest.webmanifest','assets/app.js?desk=1','assets/ui.css?desk=1')}
pins['/device.js?desk=1']='b9021da647baba11621de2a79d150cad404485c4d53432c205fb58a761ba5a0b'
table=json.dumps(pins)
sw=(layers/'sw.js').read_text('utf8').replace('@FILES@',table).replace('@VERSION@',sha(table.encode())[:24])
(out/'sw.js').write_bytes(sw.encode())
print('app.js',sha(js),'ui.css',sha(css),'sw.js',sha(sw.encode()))
