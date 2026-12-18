"""Strict edits for the v0.8.0 Turbopack desktop. See compose and answer."""
from pathlib import Path

def protect(s):
    def edit(old,new,count=1):
        nonlocal s
        if s.count(old)!=count:
            raise ValueError('unexpected anchor count for '+old[:80])
        s=s.replace(old,new)

    # Do not intercept Shift+Enter or finish an IME composition as a send.
    blocked='X.defaultPrevented||X.isComposing||X.nativeEvent?.isComposing||X.keyCode===229||X.nativeEvent?.keyCode===229'
    def enter(call,tail):
        old='(X.preventDefault(),'+call+'())'+tail
        edit(old,'!('+blocked+')&&(X.preventDefault(),!X.repeat&&'+call+'())'+tail)
    enter('ey','}},placeholder:eh,autoFocus:ec')
    enter('eM','}},placeholder:"Work here, think out loud."')
    enter('e5','}},placeholder:"Type your answer…')
    enter('e5','}},placeholder:"Why this answer?')
    enter('e5',')},placeholder:tp,className:tf')
    edit('if(null===tv||!e0)return;X.preventDefault(),e5()',
         'if(null===tv||!e0||'+blocked+')return;X.preventDefault(),!X.repeat&&e5()')
    edit('if("Enter"!==X.key||X.defaultPrevented||(0,ex.j)(X)',
         'if("Enter"!==X.key||X.repeat||X.isComposing||X.keyCode===229||X.defaultPrevented||(0,ex.j)(X)')
    edit('!X.nativeEvent.isComposing&&(0,eA.m)(eD.current,eN)&&("Enter"===X.key&&(!X.shiftKey||X.metaKey||X.ctrlKey)?(X.preventDefault(),X.stopPropagation(),ez())',
         '!('+blocked+')&&(0,eA.m)(eD.current,eN)&&("Enter"===X.key&&(!X.shiftKey||X.metaKey||X.ctrlKey)?(X.preventDefault(),X.stopPropagation(),!X.repeat&&ez())')
    keys='onKeyDown:e=>{if(e.repeat&&e.key==="Enter")e.preventDefault()},'
    for target in ['type:"submit","aria-label":X&&!el?"Stop":"Send",','type:"submit",disabled:!e0||ev||eu,']:
        edit(target,target+keys+'onClick:e=>{if(e.detail>1)e.preventDefault()},')
    edit('||ec||eo,onClick:()=>eM(),className:', '||ec||eo,'+keys+'onClick:e=>{if(e.detail<=1)eM()},className:')

    # Save into the question-scoped map already cleared by the original client.
    a='e4.current={sel:eO,other:eH,confIdx:eX},'
    edit(a,a+'(0,Q.useLayoutEffect)(()=>{eh?.({selection:{...eO,selected:new Set(eO.selected)},thinking:eL,other:eH,text:eV,confidenceIndex:eX})},[eO,eL,eH,eV,eX]),')
    edit('onReadingThinking:X=>{r8(X),rL&&(t_(rL).readingThinking=X)}',
         'onReadingThinking:X=>{r8(X),rL?t_(rL).readingThinking=X:rH&&t0(rH.key,{readingThinking:X})}')

    # An ambiguous response is not authorization to replay an answer or upload.
    a='et=await ee();if("plugin-question-answer"===X.type'
    edit(a,'et=await ee();if("answer"===X.type||"thinking"===X.type||"text"===X.type&&X.images?.length||"plugin-question-answer"===X.type')
    edit('return!0===(await Z.json()).turnInFlight}catch{return null}',
         'let state=(await Z.json()).turnInFlight;return typeof state==="boolean"?state:null}catch{return null}')
    edit('es&&"answer"===X.type)try{let Z=await this.readRecord',
         'es&&("answer"===X.type||"thinking"===X.type&&X.occurrence))try{let Z=await this.readRecord')
    # Validate the retry receipt before readRecord adopts it into the UI.
    edit('let Z=await this.readRecord({signal:eh.signal,allowInFlight:!0,isCurrent:()=>this.consumeAbort===eh})',
         'let Z=await this.readRecord({signal:eh.signal,allowInFlight:!0,confirmAnswer:!0,isCurrent:()=>this.consumeAbort===eh})')
    edit('let et=JSON.parse(Z);if(!Array.isArray(et.messages))throw Error("Could not sync the saved session.")',
         'let et=JSON.parse(Z);if(!et||et.id!==this.chatId||!Array.isArray(et.messages)||typeof et.turnInFlight!=="boolean")throw Error(X.confirmAnswer?"无法确认上次作答状态，请先核对当前题目。":"未能同步课程记录，请稍后重试。")')
    edit('if(this.consumeAbort!==eh||!Z)return ea();if(!Array.isArray(Z.messages)||"boolean"!=typeof Z.turnInFlight)throw Error("An error occurred.")',
         'if(this.consumeAbort!==eh)return ea();if(!Z||!Array.isArray(Z.messages)||"boolean"!=typeof Z.turnInFlight)throw Error("无法确认上次作答状态，请先核对当前题目。")')
    edit('let J=(0,Q.E)(Z.messages);if(J?.toolCallId!==X.toolCallId||void 0!==eu&&J.key!==eu)',
         'let J=(0,Q.E)(Z.messages),target="thinking"===X.type&&(0,Q.T)(Z.messages);if("thinking"===X.type?!target||!(0,er.S)(target,X.occurrence):J?.toolCallId!==X.toolCallId||void 0!==eu&&J.key!==eu)')
    edit('if(409===Q.status)throw en(),Error("A turn is already running — try again in a moment.")',
         'if(409===Q.status)throw en(),Error("answer"===X.type||"thinking"===X.type?"作答状态待确认，未自动重发。再次提交前会先同步。":ed?"图片状态待确认，未自动重发，请核对课堂记录。":"A turn is already running — try again in a moment.")')
    edit('return this.setError(ee.message),this.setStatus("error"),ed&&!ep',
         'return this.setError(!ep&&("answer"===X.type||"thinking"===X.type)&&ee instanceof TypeError?"网络中断，作答状态待确认。再次提交前会先同步。":ee.message),this.setStatus("error"),ed&&!ep')

    target=(Path(__file__).resolve().parents[1]/'navigate/target.js').read_text('utf8')
    a='function lS(X){for(let Z=X.length-1;Z>=0;Z--)'
    edit(a,target+'\n'+a)
    a='return(0,eo.jsx)(lc.S.Provider,{value:et.id,children:(0,eo.jsxs)("div",{ref:ee,"data-testid":"plan-popup"'
    edit(a,'const lhTarget=LHPlanTarget(Q,J,es,en,eu,ed.zoom);'+a)
    a='(0,eo.jsx)(lo.f,{label:"Zoom out",side:"bottom",children:(0,eo.jsx)("button",{type:"button","aria-label":"Zoom out",onClick:()=>e$(.8)'
    edit(a,'lhTarget&&(0,eo.jsx)("button",{type:"button","data-testid":"plan-popup-current",title:"居中并放大当前步骤",onClick:()=>{ef.current=!0;eh(lhTarget)},className:"pointer-events-auto rounded-md border bg-card px-2 text-xs",children:"当前步骤"}),'+a)
    return s
