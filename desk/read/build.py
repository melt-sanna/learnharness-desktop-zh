from pathlib import Path
from hashlib import sha256
import json,sys
here=Path(__file__).resolve().parent
def digest(data):return sha256(data).hexdigest()
def apply(data):
    s=data.decode()
    if 'LHReadingIndex' in s:raise ValueError('already applied')
    for x in ['function nq({scopeRef:e,scrollContextRef:t})','rh&&(0,r.jsx)(N.C,{label:n8?"关闭学习计划"', 'function nR(e,t,n){let r="startContainer"in e?e.startContainer:e,i=n?.scrollRef.current;', '(0,r.jsx)(nq,{scopeRef:ej,scrollContextRef:eq})','"data-testid":"answered-card"','"data-testid":"user-message"','ref:f,className:"mb-3 font-medium",children:(0,r.jsx)(A.rA,{children:s.questionText','lh-transcript-column mx-auto w-full px-6 flex']:
        if s.count(x)!=1:raise ValueError(x)
    return s.replace('function nq({scopeRef:e,scrollContextRef:t})',(here/'reader.js').read_text('utf-8-sig')+'function nq({scopeRef:e,scrollContextRef:t})').replace('rh&&(0,r.jsx)(N.C,{label:n8?"关闭学习计划"','(0,r.jsx)(LHReadingIndex,{scopeRef:ej,scrollContextRef:eq},e),rh&&(0,r.jsx)(N.C,{label:n8?"关闭学习计划"').encode()
