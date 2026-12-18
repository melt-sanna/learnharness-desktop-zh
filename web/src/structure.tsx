import React from 'react'

// Only extract complete lines. Never pass a diagram through Markdown's indentation rules.
const vertical=/[║│┃|‖∥]/
const horizontal=/[-—–─━−=≡]/
const diagramLine=/^[\t \u00a0\u3000A-Za-z0-9₀-₉()（）║│┃|‖∥—–─━−=≡-]+$/
const group=/^(?:[A-Z][a-z]?[₀-₉0-9]*)+$/
const isDrawing=lines=>lines.some(l=>/^[\s║│┃|‖∥]+$/.test(l)&&vertical.test(l))&&
 lines.some(l=>horizontal.test(l)&&/[A-Z]/.test(l)&&!vertical.test(l))
const units=s=>s.replace(/\u3000/g,'  ').replace(/\t/g,'    ')
const words=line=>Array.from(units(line).matchAll(/\S+/g),m=>({text:m[0],start:m.index,end:m.index+m[0].length-1}))

// Only these neutral groups have an unambiguous attachment point here.
// Unknown groups are never evidence in favour of moving a bond.
function valence(label:string){
 const text=label.replace(/[₀-₉]/g,n=>String(n.charCodeAt(0)-0x2080))
 if(/^(H|Cl|F|I|Br|OH)$/.test(text))return 1
 if(text==='O')return 2
 const carbon=/^C(?:H([123])?)?$/.exec(text)
 if(carbon)return text==='C'?4:4-Number(carbon[1]||1)
}
const order=s=>!s?0:s==='≡'?3:/^(=|║|‖|∥|\|\|)$/.test(s)?2:1

// A horizontal chain and one or two pairs of (vertical bonds, groups).
function layout(lines:string[]){
 const row=lines.findIndex(l=>horizontal.test(l))
 if(![0,2].includes(row)||![0,2].includes(lines.length-row-1)||lines.some(l=>l.length>512))return
 const chain=units(lines[row]),cells=[]
 let start=0
 for(const [i,text] of chain.split(/([-—–─━−=≡])/).entries()){
  const label=text.trim()
  if(!label||(!(i%2)&&!group.test(label)))return
  const left=start+text.indexOf(label)
  cells.push({text:label,start:left,end:left+label.length-1,col:i+1,row:row+1})
  start+=text.length
 }
 if(cells.length<3||cells.length>127)return
 const chainCells=cells.slice()
 const atoms=chainCells.filter((_,i)=>i%2===0)
 const remaining=atoms.map((a,i)=>{
  const v=valence(a.text)
  return v==null?null:v-order(chainCells[i*2-1]?.text)-order(chainCells[i*2+1]?.text)
 })
 if(remaining.some(v=>v!=null&&v<0))return
 for(const offset of [-1,1]){
  if(lines[row+offset]==null)continue
  const bonds=words(lines[row+offset]),branches=words(lines[row+offset*2])
  if(!bonds.length||bonds.length!==branches.length)return
  const used=new Set()
  for(const [i,bond] of bonds.entries()){
   const branch=branches[i]
   if(!/^(?:[║│┃|‖∥]|\|\|)$/.test(bond.text)||!group.test(branch.text))return
   const x=(bond.start+bond.end)/2
   const at=chainCells.findIndex(a=>x>=a.start&&x<=a.end)
   const need=order(bond.text)
   if(at<0||x<branch.start||x>branch.end||valence(branch.text)!==need)return
   let index=at/2
   if(at%2){
    // A source column can be one space off, directly over a horizontal bond.
    // Only its two endpoints are candidates. Never search the rest of the chain.
    const adjacent=[(at-1)/2,(at+1)/2]
    if(adjacent.some(j=>remaining[j]==null))return
    const possible=adjacent.filter(j=>remaining[j]>=need)
    if(possible.length!==1||remaining[possible[0]]!==need)return
    index=possible[0]
   }
   const target=atoms[index]
   if(used.has(target.col)||remaining[index]==null||remaining[index]<need)return
   remaining[index]-=need
   used.add(target.col)
   cells.push({...bond,col:target.col,row:row+offset+1},{...branch,col:target.col,row:row+offset*2+1})
  }
 }
 return {cells:cells.sort((a,b)=>a.row-b.row||a.col-b.col),mainRow:row+1}
}

function Structure({lines}){
 const raw=lines.join('\n')
 const grid=layout(lines)
 if(!grid)return <span className="lh-structure lh-original">{raw}</span>
 return <span className="lh-structure" role="img" aria-label={raw}>
  <span className="lh-bonds">{grid.cells.map(({text,row,col})=>{
   const link=col%2===0
   const branch=row!==grid.mainRow&&/^CH[₀-₉0-9]$/.test(text)
   const head=vertical.test(text)?text:text[0]
   return <span key={row+'-'+col} className={link?'lh-link':branch?'lh-branch':undefined}
      style={{gridColumn:col,gridRow:row}}>
     {link?text:<><span className="lh-anchor">{head}</span>{text.slice(head.length)}</>}
   </span>
  })}</span>
 </span>
}

export function withStructures(source,render){
 if(typeof source!=='string'||source.length>64000||!vertical.test(source)||!source.includes('\n'))return render(source)
 const lines=source.split(/\r?\n/),parts=[]
 let pending=0
 for(let i=0;i<lines.length;){
  const start=i,open=lines[i].match(/^[ \t]{0,3}(\x60{3,}|~{3,})/)
  let body
  if(open){
   const marker=open[1]
   i++
   while(i<lines.length){
    const close=lines[i].trim()
    if(close.startsWith(marker)&&!close.split('').some(c=>c!==marker[0]))break
    i++
   }
   body=lines.slice(start+1,i)
   if(i<lines.length)i++
   if(!body.every(l=>!l.trim()||diagramLine.test(l)))continue
  }else{
   if(!lines[i].trim()||!diagramLine.test(lines[i])){i++;continue}
   while(i<lines.length&&lines[i].trim()&&diagramLine.test(lines[i]))i++
   body=lines.slice(start,i)
  }
  if(!isDrawing(body))continue
  if(parts.length>=128)return <span className="lh-structure lh-original">{source}</span>
  if(start>pending)parts.push(<React.Fragment key={'p'+pending}>{render(lines.slice(pending,start).join('\n'))}</React.Fragment>)
  parts.push(<Structure key={start} lines={body}/>)
  pending=i
 }
 if(!parts.length)return render(source)
 if(pending<lines.length)parts.push(<React.Fragment key={'p'+pending}>{render(lines.slice(pending).join('\n'))}</React.Fragment>)
 return parts
}
