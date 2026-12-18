// Only unrecognised, bundled TeX controls trigger one retry. No package names
// are derived from submitted TeX. je retains the original host worker deadline.
const mathControls73=new Set(__LH_CATALOG__.split(" "));
function missingControl73(source,log){
  const placeholder=/^! LaTeX Error: Command \\([A-Za-z]+) not provided in base LaTeX2e\./.exec(log);
  const missing=/^! Undefined control sequence\.\r?\n([^\n]+)\n/.exec(log);
  if(!placeholder&&!missing)return null;
  const name=placeholder?.[1]||/\\([a-zA-Z]+)\s*$/.exec(missing[1])?.[1];
  if(!mathControls73.has(name))return null;
  const literal=new RegExp("\\\\"+name+"(?![a-zA-Z@])");
  if(!literal.test(source))return null;
  const line=/(?:^|\n)l\.(\d+)\s/.exec(log);
  if(!line)return null;
  const content=source.split(/\r\n?|\n/)[Number(line[1])-2]||"";
  if(!literal.test(content)&&!/^\\[A-Za-z@]+ *->/.test(missing?.[1]||""))return null;
  return name;
}
async function compileWithSymbols73(source,resources){
  const run=tex=>je(tex,{showConsole:!1},resources);
  try{return await run(Lr(source))}
  catch(first){
    const cause=missingControl73(source,first?.texLog||"");
    if(!cause||source.includes("\\LHsymGuard"))throw first;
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
    const retry=Lr(source,extra);
    if(!retry.includes(extra))throw first;
    try{return await run(retry)}catch{throw first}
  }
}
