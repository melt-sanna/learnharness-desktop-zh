import React from 'react'
import {LessonBlock} from './lesson-blocks'
import {withStructures} from './structure'
import {fromMarkdown} from 'mdast-util-from-markdown'
import {math} from 'micromark-extension-math'
import {mathFromMarkdown} from 'mdast-util-math'
import katex from 'katex'
import {transformMathDelimiters} from './src/core/math-delims'
import {MarkdownStrong,MarkdownCode,MarkdownTable,MarkdownBlockquote,MathDisplay} from './components/md-blocks'
import {cn} from './lib/utils'
import {memo} from 'react'
import {gfmTable} from 'micromark-extension-gfm-table'
import {gfmTableFromMarkdown} from 'mdast-util-gfm-table'
function SafeBody({className,children}){
 return <div className={className}>{format(children,false)}</div>
}
export const MessageResponse = memo(
  ({ className, children, ...props }: {children:string,className?:string}) => {
    // Legacy backslash delimiters are converted in a single linear scan;
    // native dollar math passes through to SafeBody unchanged. Incomplete
    // legacy spans are left for a later render when their closer arrives.
    const content = children;
    return (
      <SafeBody
        className={cn(
          // Source Sans 3 + emphasis-color tokens on every markdown surface
          // (labels stay JetBrains Mono). Unlayered plain CSS wins over text-sm.
          "lh-prose size-full [&>*:first-child]:mt-0 [&>*:last-child]:mb-0",
          className
        )}
      >
        {content}
      </SafeBody>
    );
  },
  (prevProps, nextProps) =>
    prevProps.children === nextProps.children &&
    nextProps.isAnimating === prevProps.isAnimating
);


// Fixed KaTeX renderer with untrusted commands disabled.
function formula(source,display,key){
 const fallback=<code key={key}>{source}</code>
 if(source.length>1500||/\\(?:html|href|url|includegraphics|def|gdef|newcommand|renewcommand|require|class|style|color|unicode|global|let)/i.test(source))return fallback
 try{
 const html=katex.renderToString(source,{output:'html',displayMode:display,trust:false,throwOnError:true,maxExpand:150,maxSize:10,strict:'ignore'})
 return <span key={key} data-tex={source} className={display?'lh-equation block':'lh-equation'} dangerouslySetInnerHTML={{__html:html}}/>
 }catch{return fallback}
}
function scripts(value){
 return value.split(/(\^[^\s^]{1,32}\^|~[^\s~]{1,32}~)/g).map((x,i)=>i%2?(x[0]==='^'?<sup key={i}>{x.slice(1,-1)}</sup>:<sub key={i}>{x.slice(1,-1)}</sub>):x)
}
function format(source,inline){
 if(!source||source.length>64000)return source
 try{
 let budget=4000,formulas=64
 let part=""
 function render(x,k,depth=0){
 if(depth>30||--budget<0)throw Error('size')
 const children=()=>x.children?.map((y,i)=>render(y,i,depth+1))
 switch(x.type){
 case 'text':return /[~^]/.test(x.value)?scripts(x.value):x.value
 case 'html':return x.value
 case 'break':return <br key={k}/>
 case 'inlineCode':return <MarkdownCode key={k}>{x.value}</MarkdownCode>
 case 'code':{
   let language=x.lang?.toLowerCase()||''
   const code=x.value.trim()
   if(/^(?:(?:la)?tex|text|plaintext|tikzpicture)?$/.test(language)&&/^\\(?:documentclass|usepackage|usetikzlibrary|tikzset|begin\{document\}|begin\{tikzpicture\})/.test(code)&&code.includes("\\begin{tikzpicture}")&&/\\end\{tikzpicture\}\s*(?:\\end\{document\})?$/.test(code))language='tikz'
   if(!inline && ['tikz','abc','smiles'].includes(language)){
     const raw=part.slice(x.position.start.offset,x.position.end.offset)
     const marker=raw.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
     const last=raw.slice(raw.lastIndexOf('\n')+1).trim()
     if(marker && last.startsWith(marker) && [...last].every(c=>c===marker[0]))
       return <LessonBlock key={k} language={language} source={x.value}>
         <MarkdownCode data-block="">{x.value}</MarkdownCode>
       </LessonBlock>
   }
 } return inline?<code key={k}>{x.value}</code>:
   <MarkdownCode key={k} data-block="" className={x.lang==='mermaid'?'language-mermaid':undefined}>{x.value}</MarkdownCode>
 case 'blockquote':return inline?<span key={k}>{children()}</span>:<MarkdownBlockquote key={k}>{children()}</MarkdownBlockquote>
 case 'table':{
  // Use the parsed range so copying preserves escapes, alignment, code and TeX.
  const raw=part.slice(x.position.start.offset,x.position.end.offset)
  if(inline)return <span key={k}>{raw}</span>
  const rows=x.children.map((row,r)=><tr key={r} data-streamdown="table-row">
   {row.children.map((cell,c)=>{
    const Cell=r===0?'th':'td'
    return <Cell key={c} data-streamdown={r===0?'table-header':'table-cell'}
      style={{textAlign:x.align[c]||'start'}}>{render(cell,c,depth+2)}</Cell>
   })}
  </tr>)
  return <MarkdownTable key={k} source={raw}><thead>{rows[0]}</thead><tbody>{rows.slice(1)}</tbody></MarkdownTable>
 }

 case 'inlineMath':case 'math':return formulas-->0?formula(x.value,x.type==='math'||x.position?.start.line!==x.position?.end.line,k):x.value
 case 'strong':return <MarkdownStrong key={k}>{children()}</MarkdownStrong>
 case 'emphasis':return <em key={k}>{children()}</em>
 case 'paragraph':return inline?<span key={k}>{children()}</span>:<p key={k}>{children()}</p>
 case 'heading':return <MarkdownStrong key={k}>{children()}</MarkdownStrong>
 case 'list':return inline?<span key={k}>{children()}</span>:x.ordered?<ol key={k} start={x.start}>{children()}</ol>:<ul key={k}>{children()}</ul>
 case 'listItem':return inline?<span key={k}> · {children()}</span>:<li key={k}>{children()}</li>
 case 'image':case 'imageReference':return x.alt||''
 case 'definition':return null
 default:return <React.Fragment key={k}>{children()}</React.Fragment>
 }
 }
 return withStructures(source,raw=>{
   part=transformMathDelimiters(raw)
   return render(fromMarkdown(part,{extensions:inline?[math()]:[math(),gfmTable()],mdastExtensions:inline?[mathFromMarkdown()]:[mathFromMarkdown(),gfmTableFromMarkdown()]}),0)
 })
 }catch{return source}
}
export const Rich=React.memo(function Rich({children,inline=false}){
 if(typeof children!=='string')return null
 return inline?<span className="lh-prose lh-rich">{format(children,true)}</span>:<MessageResponse className="lh-rich">{children}</MessageResponse>
})
