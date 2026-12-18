const assert=require('node:assert/strict')
function transform(s){
 assert(s.includes('!e.repeat&&E()')&&s.includes('!e.repeat&&N()'),'apply compose first')
 function edit(a,b,count=1){
  assert.equal(s.split(a).length-1,count,a)
  s=s.replaceAll(a,()=>b)
 }
 // Native answers and attached images must not be replayed from a stale request body.
 edit('s=await i();if("plugin-question-answer"===e.type','s=await i();if("answer"===e.type||"thinking"===e.type||"text"===e.type&&e.images?.length||"plugin-question-answer"===e.type')
 edit('return!0===(await t.json()).turnInFlight}catch{return null}', 'let n=(await t.json()).turnInFlight;return typeof n==="boolean"?n:null}catch{return null}')
 edit('if(this.consumeAbort!==m||!t)return o();if(!Array.isArray(t.messages)||"boolean"!=typeof t.turnInFlight)throw Error("An error occurred.")','if(this.consumeAbort!==m)return o();if(!t||!Array.isArray(t.messages)||"boolean"!=typeof t.turnInFlight)throw Error("未能确认上次作答状态，请核对当前题目后再提交。")')
 edit('if(409===n.status)throw s(),Error("A turn is already running — try again in a moment.")','if(409===n.status)throw s(),Error("answer"===e.type||"thinking"===e.type?"作答状态待确认，未自动重发。请核对题目，再次提交前会先同步。":h?"图片提交状态待确认，未自动重发。请先核对会话记录。":"A turn is already running — try again in a moment.")')
 edit('this.setError(i.message),this.setStatus("error"),h&&!x','this.setError(!x&&("answer"===e.type||"thinking"===e.type)&&i instanceof TypeError?"网络中断，作答状态待确认。再次提交前会先同步。":i.message),this.setStatus("error"),h&&!x')
 edit('d&&"answer"===e.type)try{let t=await this.readRecord','d&&("answer"===e.type||"thinking"===e.type&&e.occurrence))try{let t=await this.readRecord')
 edit('let n=(0,a.NAP)(t.messages);if(n?.toolCallId!==e.toolCallId||void 0!==p&&n.key!==p)', 'let n=(0,a.NAP)(t.messages),target="thinking"===e.type&&(0,a.koD)(t.messages);if("thinking"===e.type?!target||!(0,a.zFY)(target,e.occurrence):n?.toolCallId!==e.toolCallId||void 0!==p&&n.key!==p)')
 edit('(e.preventDefault(),j())}},placeholder:"在这里作答','(e.preventDefault(),!e.repeat&&j())}},placeholder:"在这里作答')
 edit('||f||u,onClick:()=>j(),className:', '||f||u,onClick:e=>{if(e.detail<=1)j()},onKeyDown:e=>{e.repeat&&e.key==="Enter"&&e.preventDefault()},className:')
 edit('children:d?"Submit":"Submit thinking"', 'children:u?"正在准备…":d?"Submit":"提交思路"')
 // The existing in-memory map is pruned by forgetResolvedDrafts. Do not keep resolved questions.
 edit('H.current={sel:R,other:P,confIdx:F},(0,i.useLayoutEffect)', 'H.current={sel:R,other:P,confIdx:F},(0,i.useLayoutEffect)(()=>{h?.({selection:{...R,selected:new Set(R.selected)},thinking:$,other:P,text:z,confidenceIndex:F})},[R,$,P,z,F]),(0,i.useLayoutEffect)')
 edit('onReadingThinking:e=>{tI(e),e8&&(z(e8).readingThinking=e)}','onReadingThinking:e=>{tI(e),e8?z(e8).readingThinking=e:ts&&eu(ts.key,{readingThinking:e})}')
 edit('if("Enter"!==e.key||e.defaultPrevented||(0,eu.V7)(e)','if("Enter"!==e.key||e.repeat||e.isComposing||229===e.keyCode||e.defaultPrevented||(0,eu.V7)(e)')
 edit('if(null===et||!W)return;e.preventDefault(),J()', 'if(null===et||!W||e.defaultPrevented||e.isComposing||229===e.keyCode)return;e.preventDefault(),!e.repeat&&J()')
 edit('(e.preventDefault(),J())','(e.preventDefault(),!e.repeat&&J())',3)
 edit('type:"submit",disabled:!W||x||p,className:', 'type:"submit",disabled:!W||x||p,onClick:e=>{e.detail>1&&e.preventDefault()},onKeyDown:e=>{e.repeat&&e.key==="Enter"&&e.preventDefault()},className:')
 edit('children:"提交答案"})]})]})})]})}function tn','children:p?"正在准备…":"提交答案"})]})]})})]})}function tn')
 edit('className:"max-w-full truncate",children:d??"Dictate"', 'className:d?"max-w-full truncate text-foreground":"max-w-full truncate",role:d?"alert":void 0,children:d??"Dictate"')
 // Fail closed only for the submission waiting for this recording. Keep final segments.
 edit('G=(0,i.useCallback)((e=!0)=>{let t,n=++F.current','G=(0,i.useCallback)((e=!0,issue)=>{let t,n=++F.current')
 edit('for(let e of(V.current=!1,B.current=t,t&&T(', 'for(let e of(V.current=!1,B.current=t,issue&&T(issue),t&&T(')
 edit('W.current.splice(0)))t?e.reject(t.error):e.resolve()', 'W.current.splice(0)))t||issue?e.reject(t?.error??Error(issue)):e.resolve()')
 edit('let c=navigator.mediaDevices.getUserMedia','try{if(!navigator.mediaDevices?.getUserMedia)throw Error("无法使用麦克风，请改用键盘输入。");let c=navigator.mediaDevices.getUserMedia')
 edit('autoGainControl:!0}});try{if(n=await c','autoGainControl:!0}});if(n=await c')
 edit('if(1e3===t.code)return void G();U.current<1?', 'if(1e3===t.code)return void G(!0,K.current.length?null:"未识别到语音，请检查输入后再试。");if("stopping"===p.current)return void G(!0,"听写中断，请核对已识别的内容。");U.current<1?')
 edit('catch{G();return}_.current=setTimeout(()=>{e===F.current&&G()},3e3)}else G()', 'catch{G(!0,"听写中断，请核对已识别的内容。");return}_.current=setTimeout(()=>{e===F.current&&G(!0,"听写超时，请核对已识别的内容。")},3e3)}else G(!0,"听写尚未连接，请检查输入后再试。")')
 edit('l===F.current&&J(l,i,t)','if(l===F.current)try{J(l,i,t)}catch{G(!0,"无法连接听写服务，请改用键盘输入。")}')
 edit('children:d??"Dictate"', 'children:x?"配置语音密钥":d==="Microphone permission denied"?"请允许麦克风访问":d??"Dictate"')
 edit('B.current?t(B.current.error):e()', 'B.current?(t(B.current.error),B.current=null):e()')
 edit('B.current=t,issue&&T(issue)', 'B.current=W.current.length?null:t,issue&&T(issue)')
 edit('o?.active&&await o.finish(),!(0,ec.GA)(k.current,g)', 'o?.active&&!await o.finish().then(()=>!0,()=>!1)||!(0,ec.GA)(k.current,g)')
 for(const cb of ['X','d','y','()=>{tS.current()}']){
  const text='(0,el.B$)().then('+cb+')'
  edit(text,'(0,el.B$)().then('+cb+',()=>{})',cb.startsWith('()')?2:1)
 }
 return s
}

module.exports={transform}
