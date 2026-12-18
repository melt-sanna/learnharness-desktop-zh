const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const read=(f)=>fs.readFileSync(path.resolve(__dirname,f)),sha=b=>crypto.createHash('sha256').update(b).digest('hex')
function transform(s){
 const sub=(a,b)=>{assert.equal(s.split(a).length,2,a);s=s.replace(a,()=>b)}
 sub('async function loadCards(y){',read('verify.inc').toString().trim()+'\n\tasync function loadCards(y){')
 sub('const response=await fetch("/api/plugins/flashcards/call",','const initialRevision=await checkSource(entry.controller.signal);\n\t\t\tconst response=await fetch("/api/plugins/flashcards/call",')
 sub('entry.days=days;','if(initialRevision!==await checkSource(entry.controller.signal)) throw Error();\n\t\t\tentry.days=days;')
 sub('async function load() {','let epoch=0;\n\tasync function load() {\n\t\tconst request=++epoch;\n\t\tclearTimeout(reloadTimer);')
 sub('if (!alive) return;\n\t\t\tdata = result;','if (!alive || request!==epoch) return;\n\t\t\tif(!Array.isArray(result?.events)||!Array.isArray(result?.sessions)) throw Error();\n\t\t\tdata = result;')
 sub('if (!alive) return;\n\t\t\tstatus.hidden = false;\n\t\t\tstatus.textContent = "课程记录暂不可用，请重新打开热力图。";',
 'if (!alive || request!==epoch) return;\n\t\t\tdata=null; filtered=[]; repaint=pick=null; resetYears(); body.replaceChildren(); tooltip.hidden=true;\n\t\t\tstatus.hidden=false; status.textContent="课程记录暂不可用。 ";\n\t\t\tbutton(status,"hm-btn","重新加载",load);')
 sub('if (event && event.type === "turn-settled") scheduleReload();','if (event?.type==="plugins-changed") { resetYears(); repaint?.(); load(); } else if (event?.type==="turn-settled") scheduleReload();')
 return s
}

module.exports={transform}
