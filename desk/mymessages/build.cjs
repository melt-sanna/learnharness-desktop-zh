const assert=require('node:assert/strict')
function transform(s){
 const edit=(a,b)=>{assert.equal(s.split(a).length,2,a);s=s.replace(a,()=>b)}
 assert(!s.includes('"data-lh-user-id":'),'mymessages already applied')
 const line='borderInlineStart:"2px solid var(--primary)",paddingInlineStart:"0.9rem",overflowWrap:"anywhere",minWidth:0,scrollMarginBlock:"1.5rem"'
 const focus='tabIndex:-1,'
 edit('"data-testid":"user-message","data-lh-place":t.id||void 0,','"data-testid":"user-message","data-lh-place":t.id||void 0,"data-lh-user-id":t.id||void 0,'+focus+'style:{'+line+'},')
 edit('my-2 w-full border-l-[calc(3ch-14px)] border-muted-foreground/30 bg-card py-1 pl-[14px] pr-4 font-ui text-xs','my-2 w-full font-ui text-sm')
 edit('className:"font-medium uppercase tracking-wide text-muted-foreground",children:"你"','className:"mb-1 font-medium text-muted-foreground",children:"你"')
 edit('"data-testid":"answered-card","data-question-layout":L?', '"data-testid":"answered-card","data-lh-answer-id":n||void 0,'+focus+'style:{overflowWrap:"anywhere",minWidth:0,scrollMarginBlock:"1.5rem"},"data-question-layout":L?')
 edit('s.text&&(0,r.jsxs)("div",{className:"lh-prose mt-2 whitespace-pre-wrap",children:["“",(0,r.jsx)(R.b,{text:s.text}),"”"]})', '(s.text||s.images?.answer?.length>0)&&(0,r.jsxs)("div",{className:"mt-2",style:{'+line+'},children:[(0,r.jsx)("div",{className:"mb-1 font-ui text-sm font-medium text-muted-foreground",children:"你的回答"}),s.text&&(0,r.jsx)("div",{"data-lh-answer-text":"",className:"lh-prose whitespace-pre-wrap",children:(0,r.jsx)(R.b,{text:s.text})})]})')
 edit('"data-testid":"answered-other",className:', '"data-testid":"answered-other","data-lh-answer-text":"",className:')
 edit('children:[T,O&&(s.dontKnow?', 'children:[({Question:"提问",Check:"练习",Prediction:"预测",Probe:"探究",Recall:"回忆",Explain:"解释"})[T]??T,O&&(s.dontKnow?')
 edit('{"data-answered-option-label":"",className:(0,C.cn)(!t&&"text-muted-foreground"),children:[(0,r.jsx)(A.rA,{children:e.label})','{"data-answered-option-label":"",style:{minWidth:0,overflowWrap:"anywhere"},className:(0,C.cn)(!t&&"text-muted-foreground"),children:[t&&(0,r.jsx)("span",{className:"mr-2 font-ui text-xs font-medium text-foreground",children:"你选了"}),(0,r.jsx)("span",{"data-lh-picked":t?"":void 0,children:(0,r.jsx)(A.rA,{children:e.label})})')
 edit('{"data-testid":"user"===e.role?"side-learner-message":"side-helper-message",className:"user"===e.role?"ml-auto flex w-fit max-w-[70%] flex-col gap-1.5 rounded-xl bg-muted px-3 py-2 text-sm [overflow-wrap:anywhere]"','{"data-testid":"user"===e.role?"side-learner-message":"side-helper-message",..."user"===e.role?{"data-lh-side-id":e.id,'+focus+'style:{'+line+'}}:{},className:"user"===e.role?"flex w-full flex-col gap-1.5 text-sm"')
 edit('children:[e.quotes?.map((t,n)=>(0,r.jsx)(ra,','children:["user"===e.role&&(0,r.jsx)("span",{className:"font-ui text-xs text-muted-foreground",children:"你"}),e.quotes?.map((t,n)=>(0,r.jsx)(ra,')
 edit('"whitespace-pre-wrap font-medium",children:e.text','"lh-prose whitespace-pre-wrap text-foreground",children:e.text')
 edit('lh-card-enter my-2 w-full border-l-[calc(3ch-14px)] border-muted-foreground/30 py-1 pl-[14px] pr-4 font-ui text-xs",f?"":"bg-card")','my-2 w-full font-ui text-sm"),style:{'+line+'}')
 edit('children:[e,(0,r.jsx)(i.A,{className:(0,o.cn)("size-4 shrink-0 transition-transform",h?', 'children:[(0,r.jsx)("span",{className:"shrink-0",children:e}),!h&&t&&(0,r.jsx)("span",{className:"min-w-0 truncate text-foreground",style:{textTransform:"none",letterSpacing:"normal",fontWeight:400},children:t}),!h&&n?.length>0&&(0,r.jsxs)("span",{className:"shrink-0",children:[n.length," 张图"]}),(0,r.jsx)(i.A,{className:(0,o.cn)("size-4 shrink-0 transition-transform",h?')
 edit('lh-prose mt-1.5 block whitespace-pre-wrap text-[15px] italic text-foreground/50','lh-prose mt-1.5 block whitespace-pre-wrap text-foreground')
 edit('testId:"reading-thinking-block",label:"你的思路",text:s.readingThinking','testId:"reading-thinking-block",label:"阅读思路",text:s.readingThinking')
 edit('?(0,r.jsx)(i.Fragment,{children:t.parts.map((t,n)=>{switch(t.type){case"data-graph-context"', '?(0,r.jsx)(t.parts.some(p=>p.type==="data-practice-thinking")?"div":i.Fragment,{...t.parts.some(p=>p.type==="data-practice-thinking")?{"data-lh-thinking-id":t.id,'+focus+'style:{minWidth:0,scrollMarginBlock:"1.5rem"}}:{},children:t.parts.map((t,n)=>{switch(t.type){case"data-graph-context"')
 return s
}

module.exports={transform}
