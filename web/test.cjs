const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const crypto=require('node:crypto'),cp=require('node:child_process')
const read=f=>fs.readFileSync('public/'+f,'utf8')
const expected=require('./expected.json')
const files=fs.readdirSync('public',{recursive:true,withFileTypes:true})
 .filter(f=>f.isFile()).map(f=>require('node:path').relative('public',require('node:path').join(f.parentPath,f.name)).replaceAll('\\','/')).sort()
assert.deepEqual(files,Object.keys(expected))
if(!process.argv.includes("--edit"))for(const file of files)assert.equal(crypto.createHash('sha256').update(fs.readFileSync('public/'+file)).digest('hex'),expected[file],file)
const app=read('assets/app.js')
cp.execFileSync(process.execPath,['--input-type=module','--check'],{input:app})
for(const f of ['photo-worker.js','sw.js','pictures.js'])new vm.Script(read(f))
console.log('PASS',files.length,'files and syntax',process.argv.includes('--edit')?'(edited build)':'including release hashes')
const slice=(a,b)=>{
 const i=app.indexOf(a),j=app.indexOf(b,i+a.length)
 assert(i>=0&&j>i,a)
 return app.slice(i,j)
}
const index=vm.runInNewContext(slice('function mgIndex(','function mgIcon(')+';mgIndex')
const rec={messages:[{id:'a',role:'user',media:['p'],text:'one'},
 {id:'b',role:'card',card:{media:['q'],options:[{index:1,label:'A'}],answer:{selected:[1],media:['r'],thinkingMedia:['s']}}},
 {id:'c',role:'assistant',figure:{kind:'visual'}},{id:'d',role:'system',media:['ignored']}],
 sideChats:[{anchorMessageId:'a',messages:[{id:'e',role:'user',text:'side',media:['p']}]}]}
const {pics,mine}=index(rec)
assert.deepEqual(Array.from(mine,x=>x.text),['A','side','one'])
assert.equal(mine[1].branch,0)
assert.equal(pics.length,6)
assert.equal(new Set(pics.map(p=>p.key)).size,6)
assert.equal(index({messages:[]}).pics.length,0)
console.log('PASS gallery, answers and side messages')
const board=slice(' const el=gt.jsx, group=gt.jsxs, muted="lh-stats-muted"','})(),(0,gt.jsx)')
const h='2026-01-07',course={kind:'teach',title:'lesson',id:'sample',answers:3,correct:1,incorrect:0,unknown:1}
const s={days:[{date:h,courses:[course],flash:{date:h,reviews:2,ratingCounts:[0,1,1,0]}}],flashAvailable:true}
const jsx=(tag,props)=>({tag,...props})
function render(a){
 const tree=vm.runInNewContext('(()=>{'+board+'})()',{gt:{jsx,jsxs:jsx},s,h,a,d:h,m:h,v:'2026-01-01',E:[h],x:new Map(),k:{},boardRef:{},expanded:'',x0:String,F$:(_,n)=>'2026-01-0'+(7+n)})
 return JSON.stringify(tree)
}
assert.match(render('all'),/未判分 1/)
assert.match(render('all'),/闪卡复习/)
assert.doesNotMatch(render('practice'),/未判分 1|闪卡复习/)
s.flashAvailable=false
assert.match(render('all'),/闪卡统计暂不可用/)
console.log('PASS calendar, filtering, pending grades and flash availability')
const row={dataset:{message:'a'}},elements=[],opened=[]
const root={querySelector:()=>({children:[row],querySelectorAll:()=>elements})}
const art=vm.runInNewContext(slice('const maBlocks=new WeakMap()','function maRemember(')+';({maCollect,maView,maBlocks})',{
 Yt:{createElement:jsx},m0:()=>({openLayer:(_,w,h)=>opened.push([w,h])}),vm:'chart',Cde:'diagram',JF:()=>({w:20,h:10})
})
for(const kind of ['mermaid','tikz','abc','smiles']){
 const el={isConnected:true,closest:q=>q==='.lesson-row'?row:null}
 elements.push(el)
 art.maBlocks.set(el,{kind,result:kind==='mermaid'?'<svg/>':{width:20,height:10}})
}
elements.push({})
elements.at(-1).closest=()=>row
const gallery=art.maCollect(root)
assert.equal(gallery.length,4)
for(const entry of gallery){
 const button=art.maView({entry})
 assert.equal(button['data-art'],entry.token.kind)
 button.onClick()
 entry.el.isConnected=false
 button.onClick()
 assert.equal(art.maView({entry}),null)
}
assert.deepEqual(opened,Array(4).fill([20,10]))
const wrap=vm.runInNewContext(app.slice(app.lastIndexOf('function lhTikzDocument('))+';lhTikzDocument',{TextEncoder})
const pic='\\begin{tikzpicture}x\\end{tikzpicture}'
assert.match(wrap(pic),/usepackage/)
assert.equal(wrap(wrap(pic)),wrap(pic))
assert.equal(wrap('text'), 'text')
console.log('PASS four diagram types, stale entries and TikZ wrapping')
async function testCache(){
 const handlers={},origin='https://fixture.invalid',store=new Map()
 const put=(url,value)=>store.set(url,value),match=url=>store.get(url)
 function response(url){
  const route=url.slice(origin.length),file=route.split('?')[0].slice(1)
  return {url,status:200,redirected:false,clone(){return this},arrayBuffer:()=>fs.readFileSync('public/'+file)}
 }
 const context={self:{location:{origin},addEventListener:(k,v)=>handlers[k]=v,skipWaiting(){}},importScripts(){},URL,
  caches:{open:async()=>({match,put})},crypto:crypto.webcrypto,fetch:async()=>{throw Error('offline')}}
 vm.runInNewContext(read('sw.js'),context)

 function request(route,headers=new Headers()){
  let answer
  handlers.fetch({request:{method:'GET',url:origin+route,headers},respondWith:p=>answer=p})
  return answer
 }
 const route='/assets/app.js?desk=1'
 store.set(origin+route,response(origin+route))
 assert.equal((await request(route)).url,origin+route)
 assert.equal(request(route,new Headers({authorization:'fixture'})),undefined)
 assert.equal(request('/api/example'),undefined)
 assert.equal(request('/assets/app.js'),undefined)
 store.get(origin+route).arrayBuffer=()=>new Uint8Array([1])
 await assert.rejects(request(route),/offline/)
 console.log('PASS cached program, changed bytes, route and header exclusions')
}
testCache().catch(e=>{console.error(e);process.exitCode=1})

