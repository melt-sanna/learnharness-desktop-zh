const fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const sha=s=>require('crypto').createHash('sha256').update(s).digest('hex')
const part=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n').trim()
function replace(s,a,b){
 assert.equal(s.split(a).length,2,'ambiguous or missing anchor '+a.slice(0,60))
 return s.replace(a,()=>b)
}
function checkBoard(s){
 const before='(v.answers>0||v.correct||v.incorrect||v.unknown)&&el("div",{style:{fontSize:12},children:"正确 "+fmt(v.correct)+" · 错误 "+fmt(v.incorrect)+" · 不知道 "+fmt(v.unknown)})'
 const after='(v.answers>0||v.correct>0||v.incorrect>0||v.unknown>0)&&el("div",{style:{fontSize:12},children:"正确 "+fmt(v.correct)+" · 错误 "+fmt(v.incorrect)+" · 不知道 "+fmt(v.unknown)+([v.answers,v.correct,v.incorrect,v.unknown].every(valid)&&v.answers>v.correct+v.incorrect+v.unknown?" · 未判分 "+fmt(v.answers-v.correct-v.incorrect-v.unknown):"")})'
 assert.equal(s.split(before).length,2,'mobile course result anchor')
 return s.replace(before,after)
}
function oldMobile(s){
 const start=s.indexOf('(()=>{\n const el=gt.jsx, group=gt.jsxs, muted="lh-stats-muted"')
 assert(start>0)
 const end=s.indexOf('})(),(0,gt.jsx)',start)
 const code=s.slice(start,end+4)
 assert.equal(sha(code),'b679c18612b6b988c6be6fd0e7bd741f6a2e698648708a738260bcd97868b66e','unexpected boardcheck phone component')
 return code
}
function mobileBoard(s){
 const code=oldMobile(s)
 return code.slice(0,code.indexOf(' const note='))+part('phone.inc').replace('/*CSS*/',JSON.stringify(part('phone.css')))
}
function mobileTransform(s){
 const board=mobileBoard(s)
 s=replace(s,oldMobile(s),board)
 s=replace(s,'const boardRef=Ea.useRef(null);','const boardRef=Ea.useRef(null),[expanded,expand]=Ea.useState("");')
 s=replace(s,'onClick:()=>i(key),children:name','onClick:()=>{i(key);boardRef.current?.scrollIntoView({block:"start"})},children:name')
 return s
}

process.stdout.write(mobileTransform(checkBoard(fs.readFileSync(0,'utf8'))))
