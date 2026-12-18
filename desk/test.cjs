'use strict'
// Only local source fragments run here. No installer, browser, or service.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8')
async function tests(){
 const catalog=JSON.parse(read('symbols/catalog.json'))
 const names=Object.values(catalog).flatMap(v=>Array.isArray(v)?v:Object.keys(v))
 assert.equal(new Set(names).size,names.length)
 assert.equal(catalog.amssymb.length,204)
 let calls=[]
 const tex=read('symbols/compat.js').replace('__LH_CATALOG__',JSON.stringify(names.join(' ')))
 const compile=Function('Lr','je',tex+'\nreturn compileWithSymbols73')((s,x='')=>x+s,async s=>{
   calls.push(s)
   if(calls.length===1)throw {texLog:'! Undefined control sequence.\nl.2 '+s+'\n'}
   return s
 })
 assert.match(await compile('\\circlearrowleft'),/usepackage\{amssymb\}/)
 assert.equal(calls.length,2)
 calls=[]
 await assert.rejects(compile('\\nonexistent'))
 assert.equal(calls.length,1)
 const wrap=Function(read('integrate/short.js')+'\nreturn lhTikzDocument')()
 const short='\\begin{tikzpicture}x\\end{tikzpicture}'
 assert.match(wrap(short),/^\\usepackage\{tikz\}/)
 assert.equal(wrap(wrap(short)),wrap(short))
 assert.equal(wrap(short+short),short+short)

 const hooks={useId:()=>1,useRef:current=>({current}),useState:x=>[typeof x==='function'?x():x,()=>{}],useEffect(){},useLayoutEffect(){}}
 const [index,shelf]=Function('i',read('integrate/gallery.js').replace('__INSPECTOR_CSS__','""')+'\nreturn [LHInspectIndex,LHUseInspector]')(hooks)
 const question={dataset:{lhPlace:'m1',lhUserId:'m1'},querySelectorAll:()=>[],querySelector:()=>({textContent:'What is 2+2?'}),closest:q=>q.startsWith('[data-lh-place]')?question:null}
 const image={dataset:{},localName:'img',getAttribute:()=> 'data:image/png;base64,AA==',closest:question.closest}
 const ignored={...image,getAttribute:()=> 'external'}
 const items=index({querySelectorAll:()=>[question,image,ignored]},[])
 assert.equal(items.notes[0].text,'What is 2+2?')
 assert.equal(items.images.length,1)
 let stop=0
 const view={scrollTop:100,contains:()=>true,getBoundingClientRect:()=>({top:5}),querySelectorAll:()=>[question],scrollTo({top}){this.scrollTop=top}}
 question.getBoundingClientRect=()=>({top:120-view.scrollTop,bottom:150-view.scrollTop})
 const ctx={scrollRef:{current:view},stopScroll(){stop++}}
 const panel=shelf('synthetic',{}, {current:ctx})
 panel.remember();view.scrollTop=330;panel.undo()
 assert.equal(view.scrollTop,100);assert.equal(stop,1)

 const row={at:new Date(2024,0,2,12).getTime(),ticketId:'t',requestId:'r',propositionId:'p',cueId:'c',rating:3,introduced:false}
 let recap
 const store={get:()=>({reviews:[row,row],decks:[],propositions:{}})}
 Function('store','graphNow','register','fail',read('dailydata/recap.inc'))(store,()=>({propositions:[]}),(_,fn)=>recap=fn,msg=>{throw Error(msg)})
 const result=recap({year:2024})
 assert.equal(result.days[0].reviews,1)
 assert.equal(result.days[0].date,'2024-01-02')
 assert.throws(()=>recap({year:2024,extra:true}))
 let rev=0,change=false
 const mock=async url=>({ok:true,json:async()=>url.endsWith('call')?{result}:{conflicts:[],plugins:[{id:'flashcards',origin:'core',status:'active',enabled:true,revision:change?String(++rev):'stable'}]}})
 const month=Function('fetch',read('official/calendar.js')+'\nreturn LHMonth')(mock)
 assert.equal((await month(2024)).get('2024-01-02').unique,1)
 change=true;await assert.rejects(month(2024))
 const [activity,lessons]=Function('fetch',read('official/calendar.js')+'\nreturn [LHActivity,LHLessons]')(async url=>({ok:true,json:async()=>{
  if(url==='/api/chats')return {chats:[{id:'a',title:'课'},{id:'a'},{id:'..'}]}
  assert.equal(url,'/api/chats/a')
  return {id:'a',messages:sample}
 }}))
 const ts=new Date(2024,0,2,0,0,0).getTime()
 const sample=[
  {id:'u',role:'user',content:'text',timestamp:ts-1},
  {id:'u',role:'user',content:'duplicate',timestamp:ts-1},
  {id:'a',role:'assistant',timestamp:ts},
  {id:'r',role:'toolResult',toolName:'explain',toolCallId:'q',isError:false,details:{kind:'explain',answers:[],dontKnow:false},timestamp:ts},
  {id:'no',role:'toolResult',toolName:'quiz',toolCallId:'q',isError:false,details:null,timestamp:ts},
  {id:'p',role:'custom',customType:'practice-thinking',details:{text:'working'},timestamp:ts},
  {id:'t',role:'user',timestamp:ts+1,content:'future'}
 ]
 const split=activity(sample,ts)
 assert.equal(split.get('2024-01-01').speech,1)
 assert.deepEqual(split.get('2024-01-02'),{speech:0,answers:1,practice:1,last:ts})
 const daily=await lessons(new AbortController().signal)
 assert.equal(daily.failed,1);assert.equal(daily.lessons.length,1)
 assert.equal(daily.days.get('2024-01-01')[0].title,'课')
 assert.equal((await lessons(new AbortController().signal,true)).days.size,0)
 const camera=Function('return ({'+read('desktopmap/camera.inc')+'})')()
 assert.equal(camera.lhNavigate.call({canvas:{clientWidth:10,clientHeight:5}},null),false)
 console.log('PASS symbols, TikZ, image and message indexing, reading return, daily totals, revision drift, local midnight, lessons, map bounds')
}
tests().catch(e=>{console.error(e);process.exitCode=1})
