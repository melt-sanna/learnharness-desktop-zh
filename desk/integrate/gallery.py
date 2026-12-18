"""Attach the inspector to the existing session component, with exact anchor checks."""
from pathlib import Path
import json
P=Path(__file__).resolve().parent
def sub(s,a,b):
    if s.count(a)!=1: raise ValueError(f'expected one gallery anchor {a[:64]} ({s.count(a)})')
    return s.replace(a,b,1)
def apply(data):
    s=data.decode('utf8')
    if 'function LHInspector(' in s:raise ValueError('gallery already present')
    css=(P/'gallery.css').read_text(encoding='utf8')
    js=(P/'gallery.js').read_text(encoding='utf8').replace('__INSPECTOR_CSS__',json.dumps(css,ensure_ascii=False))
    # A completed visual can be a custom top-level turn with no ordinary speaker.
    if s.count("function x({output:e,messageId:t,initialInverted:n=!1})")!=1:
        raise ValueError("visual output contract")
    s=sub(s,'"data-testid":"visual-card",children:', '"data-testid":"visual-card","data-lh-visual-id":t||void 0,children:')
    s=sub(s,'image:{...t,path:e.path,caption:e.caption}', 'image:{...t,path:e.path,caption:e.caption,snapshotId:e.snapshotId}')
    s=sub(s,'"data-testid":"image-card",children:', '"data-testid":"image-card","data-lh-snapshot-id":e.snapshotId||void 0,children:')
    s=sub(s,'"data-testid":"plugin-problem-submitted",className:', '"data-testid":"plugin-problem-submitted","data-lh-submission-id":e.problemId||void 0,className:')
    s=sub(s,'label:"你的思路",text:e.thinking,images:e.images?.thinking,inCard:!0','testId:"your-thinking",label:"你的思路",text:e.thinking,images:e.images?.thinking,inCard:!0')
    # Translate known stock labels only. All layouts use the same measured text.
    labels=(P/'labels.js').read_text(encoding='utf8')
    start=s.index('function h({item:e,context:t,captureContext:n,className:i,iconOnly:')
    end=s.index('let m={placement:"sidebar",surface:"sidebar"}',start)
    old=s[start:end]
    if old.count('e.action.name')!=4:raise ValueError('action labels changed')
    s=sub(s,old,'\n'+labels+'\n'+old.replace('e.action.name','LHActionName(e)'))
    s=sub(s,'children:e.action.name})]},e.key))}),s.slice(0,N)','children:LHActionName(e)})]},e.key))}),s.slice(0,N)')
    head='function LHReadingIndex({chatId,scopeRef,scrollContextRef})'
    s=sub(s,head,'\n'+js+'\n'+head)
    # No new service. The original owner supplies the conversation and scroll references.
    anchor='return(0,rC.qd)(\x60/chat/\x24{encodeURIComponent(e)}\x60,r2),'
    s=sub(s,anchor,'let lhShelf=LHUseInspector(e,ej,eq,nb.state);'+anchor)
    read='(0,r.jsx)(LHReadingIndex,{chatId:e,scopeRef:ej,scrollContextRef:eq},e)'
    s=sub(s,read,'(0,r.jsx)(LHInspectorButton,{shelf:lhShelf}),'+read)
    main='ref:ej,className:"relative flex min-h-0 flex-1",children:['
    s=sub(s,main,'ref:ej,className:"relative flex min-h-0 min-w-0 flex-1",children:[')
    loc='nb.state?.mode==="panel"&&(0,r.jsx)(rp,{'
    s=sub(s,loc,'lhShelf.open&&(0,r.jsx)(LHInspector,{shelf:lhShelf,scopeRef:ej,scrollContextRef:eq,side:nb.state,threads:nb.threads,onSide:nj,mic:t6.active},e),'+loc)
    return s.encode('utf8')
