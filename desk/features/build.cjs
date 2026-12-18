const assert=require('node:assert/strict')
function edit(source, from, to) {
  assert.equal(source.split(from).length, 2, from)
  return source.replace(from, () => to)
}
function flash(s) {
  s = edit(s,'let practiceIndex = 0;',`let practiceIndex = 0, round = 1, retryCards = [];
    // Session-local. Keep only the current and next rounds, including on host remount.
    function beginRetry() {
      practiceCards = retryCards;
      retryCards = [];
      practiceIndex = 0;
      round++;
    }`)
  s = edit(s,'advanceAction = null, revealed', 'advanceAction = null, repeatAction = null, revealed')
  s = edit(s,'advanceAction = null;', 'advanceAction = repeatAction = null;')
  s = edit(s,'const cs = reset(), index = practiceIndex',`if (practiceIndex >= practiceCards.length && retryCards.length) beginRetry();
        const cs = reset(), index = practiceIndex`)
  s = edit(s,'footer.append(el2("p", "fc-review-meta", "Practice complete."));',
    'footer.append(el2("p", "fc-review-meta", round === 1 ? "练习完成" : "复练完成 · 共 " + round + " 轮"));')
  s = edit(s,'`${remaining} ${remaining === 1 ? "card" : "cards"} remaining`',
    '(round === 1 ? "练习" : "第 " + round + " 轮") + " · " + (index + 1) + "/" + practiceCards.length + " · 待复练 " + retryCards.length')
  s = edit(s,'const remaining = practiceCards.length - index - 1;','')
  s = edit(s,'advanceAction = () => {', 'advanceAction = (repeat = false) => {')
  s = edit(s,'practiceIndex++;','if (repeat) retryCards.push(cue);\n            practiceIndex++;')
  s = edit(s,'control(actions, "Next", () => advanceAction?.(), cs, "Space", { variant: "outline" });',
    `const forward = advanceAction;
          repeatAction = () => forward(true);
          control(actions, "下一张", () => forward(), cs, "Space", { variant: "outline" });
          control(actions, "轮末再练", repeatAction, cs, "R", { variant: "outline" });`)
  s = edit(s,'} else if (!practice && revealed && /^[1-4]$/',`} else if (practice && revealed && /^[Rr]$/.test(event.key)) {
          event.preventDefault();
          repeatAction?.();
        } else if (!practice && revealed && /^[1-4]$/`)
  return edit(s,'Practice mode does not change your review schedule.', '轮末只重练你标记的卡片，关闭即结束。不影响复习计划。')
}
function drawing(s) {
  // X publishes synchronously. Install a unique empty array before calling it.
  s = edit(s,'Ie=()=>_()&&!!r.draft?.strokes.length,ze=()=>{Ie()&&X(r.draft.strokes.slice(0,-1))}',`savedClear=null,showingRestore=false,
    canRestore=()=>!!savedClear&&r.draft?.id===savedClear.id&&r.draft.strokes===savedClear.empty,
    Ie=()=>_()&&(!!r.draft.strokes.length||canRestore()),
    ze=()=>{
      if(!Ie())return;
      const strokes=canRestore()?savedClear.before:r.draft.strokes.slice(0,-1);
      savedClear=null;
      X(strokes)
    }`)
  s = edit(s,'T===void 0&&r.draft&&X([])',`if(!_()||!r.draft.strokes.length)return;
    savedClear={id:r.draft.id,before:r.draft.strokes,empty:[]};
    X(savedClear.empty);
    c.focus({preventScroll:true})`)
  return edit(s,'ie(jt,{disabled:m}),ie(zt,{disabled:m}),',`
    if(!canRestore())savedClear=null;
    if(showingRestore!==!!savedClear){
      showingRestore=!!savedClear;
      const label=showingRestore?"点撤销可恢复":"Clear";
      zt.update({label,title:label})
    }
    ie(jt,{disabled:!Ie()}),ie(zt,{disabled:m}),`)
}
module.exports={flash,drawing}
