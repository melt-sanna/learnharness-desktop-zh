/* The mobile renderer exposes a bounded diagnostic, not a full TeX log.
   Require the exact numbered source line and reject ambiguous controls. */
const mathControls73=new Set("Bbb Bbbk Box Bumpeq Cap Cup Diamond Doteq EuFrak EuScript Finv Game Join Lleftarrow Lsh Rrightarrow Rsh Subset Supset Vdash Vvdash angle approxeq backepsilon backprime backsim backsimeq barwedge because beth between bigstar blacklozenge blacksquare blacktriangle blacktriangledown blacktriangleleft blacktriangleright bold boxdot boxminus boxplus boxtimes bumpeq centerdot checkmark circeq circlearrowleft circlearrowright circledR circledS circledast circledcirc circleddash complement curlyeqprec curlyeqsucc curlyvee curlywedge curvearrowleft curvearrowright daleth dasharrow dashleftarrow dashrightarrow diagdown diagup digamma divideontimes doteqdot dotplus doublebarwedge doublecap doublecup downdownarrows downharpoonleft downharpoonright eqcirc eqsim eqslantgtr eqslantless eth fallingdotseq frak geqq geqslant ggg gggtr gimel gnapprox gneq gneqq gnsim gtrapprox gtrdot gtreqless gtreqqless gtrless gtrsim gvertneqq hbar hslash intercal leadsto leftarrowtail leftleftarrows leftrightarrows leftrightharpoons leftrightsquigarrow leftthreetimes leqq leqslant lessapprox lessdot lesseqgtr lesseqqgtr lessgtr lesssim lhd llcorner lll llless lnapprox lneq lneqq lnsim looparrowleft looparrowright lozenge lrcorner ltimes lvertneqq maltese mathbb mathfrak mathscr measuredangle mho multimap nLeftarrow nLeftrightarrow nRightarrow nVDash nVdash ncong nexists ngeq ngeqq ngeqslant ngtr nleftarrow nleftrightarrow nleq nleqq nleqslant nless nmid nparallel nprec npreceq nrightarrow nshortmid nshortparallel nsim nsubseteq nsubseteqq nsucc nsucceq nsupseteq nsupseteqq ntriangleleft ntrianglelefteq ntriangleright ntrianglerighteq nvDash nvdash pitchfork precapprox preccurlyeq precnapprox precneqq precnsim precsim restriction rhd rightarrowtail rightleftarrows rightleftharpoons rightrightarrows rightsquigarrow rightthreetimes risingdotseq rtimes shortmid shortparallel smallfrown smallsetminus smallsmile sphericalangle sqsubset sqsupset square subseteqq subsetneq subsetneqq succapprox succcurlyeq succnapprox succneqq succnsim succsim supseteqq supsetneq supsetneqq therefore thickapprox thicksim triangledown trianglelefteq triangleq trianglerighteq twoheadleftarrow twoheadrightarrow ulcorner unlhd unrhd upharpoonleft upharpoonright upuparrows urcorner vDash varkappa varnothing varpropto varsubsetneq varsubsetneqq varsupsetneq varsupsetneqq vartriangle vartriangleleft vartriangleright veebar yen".split(" "))
const mtKnown=new Set("node draw path fill filldraw coordinate foreach in not ni to left right big Big frac sqrt cdot times pm mp le ge leq geq neq eq subset supset subseteq supseteq forall exists emptyset text mathrm mathbf mathit mathcal operatorname alpha beta gamma delta theta pi phi omega begin end".split(" "))
function mtCandidate(source,message){
 if(typeof message!=='string'||source.length>32768)return null
 const body=source.trim()
 if(/^TeX compilation failed: LaTeX Error: Missing \\begin\{document\}\./.test(message)){
  if(!/^\\begin\{tikzpicture\}[\s\S]+\\end\{tikzpicture\}$/.test(body))return null
  if((body.match(/\\(?:begin|end)\s*\{\s*(?:tikzpicture|document)\s*\}/g)||[]).length!==2)return null
  if(/\\(?:documentclass|usepackage|RequirePackage|endinput)\b|%[^\n]*\\end\{tikzpicture\}/.test(body))return null
  return "\\usepackage{tikz}\n\\begin{document}\n"+source+"\n\\end{document}"
 }
 const match=/^TeX compilation failed: (?:Undefined control sequence\.|LaTeX Error: Command \\([A-Za-z]+) not provided in base LaTeX2e\.) Line ([1-9][0-9]*): (.+)$/.exec(message)
 if(!match||source.includes("\\LHsymGuard")||/\\(?:usepackage|RequirePackage)(?:\[[^\]]*\])?\s*\{[^}]*\bamssymb\b/.test(source))return null
 const line=source.split(/\r\n?|\n/)[Number(match[2])-1]?.trim()
 if(!line||line!==match[3].trim())return null
 const names=Array.from(line.split('%')[0].matchAll(/\\([A-Za-z@]+|.)/g),m=>m[1])
 if(match[1]&&(!mathControls73.has(match[1])||!names.includes(match[1])))return null
 if(!names.some(n=>mathControls73.has(n))||names.some(n=>!mathControls73.has(n)&&!mtKnown.has(n)))return null
 const marker="\\begin{document}"
 if(source.split(marker).length!==2||!body.endsWith("\\end{document}")||!source.includes("\\begin{tikzpicture}"))return null
 const controls=new Set(),protect=new Set();
    for(const m of source.matchAll(/\\([A-Za-z@]+|[^\r\n])/g)){
      if(mathControls73.has(m[1]))controls.add(m[1]);
    }
    for(const m of source.matchAll(/\\(?:newcommand|renewcommand|providecommand|DeclareRobustCommand)\*?\s*\{?\s*\\([A-Za-z@]+)/g)){
      if(mathControls73.has(m[1]))protect.add(m[1]);
    }
    let before="",after="";
    for(const n of protect){
      const key="\\LHsymGuard"+n;
      before+="\\ifdefined\\"+n+"\\let"+key+"\\"+n+"\\let\\"+n+"\\LHsymGuardUnset\\fi";
      after+="\\ifdefined"+key+"\\let\\"+n+key+"\\fi";
    }
    let extra=before+"\\usepackage{amssymb}";
    if(controls.has("mathscr")||controls.has("EuScript")){
      extra+="\\usepackage{euscript}\\providecommand{\\mathscr}{\\EuScript}";
    }
    if(controls.has("EuFrak"))extra+="\\providecommand{\\EuFrak}{\\mathfrak}";
    extra+=after;
    
 if(names.some(n=>protect.has(n))||/\\(?:def|gdef|let|edef|catcode|csname)\b/.test(source))return null
 return source.replace(marker,()=>extra+"\n"+marker)
}
async function mtMount(run,source,signal,lesson){
 const deadline=performance.now()+10000
 try{return await run(source,signal)}
 catch(first){
  signal.throwIfAborted();lesson.throwIfAborted()
  const alt=mtCandidate(source,first?.message)
  if(!alt||performance.now()>=deadline||new TextEncoder().encode(alt).length>32768)throw first
  const once=new AbortController(),abort=()=>once.abort()
  const timer=setTimeout(abort,deadline-performance.now())
  signal.addEventListener('abort',abort,{once:true})
  lesson.addEventListener('abort',abort,{once:true})
  try{
   const result=await run(alt,once.signal)
   once.signal.throwIfAborted()
   return result
  }catch{
   signal.throwIfAborted();lesson.throwIfAborted()
   throw first
  }finally{
   clearTimeout(timer)
   signal.removeEventListener('abort',abort)
   lesson.removeEventListener('abort',abort)
  }
 }
}
