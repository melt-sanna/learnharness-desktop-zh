"""Pure offline overlays. Read only reviewed local inputs, never stage release files."""
from pathlib import Path
import hashlib


def sha(data):
    return hashlib.sha256(data).hexdigest()

def once(s, a, b):
    if s.count(a) != 1:
        raise ValueError('Missing or ambiguous anchor: ' + a[:72])
    return s.replace(a,b)

def quiz(src):
    start, end, digest = (('function openQuiz(', ')(toolbar,input=>', 'a338a9c06659264a25f6d1681bf850c97c116086436c1b385ab3a9f7e736f4cf'))
    if src.count(start)!=1:
        raise ValueError(start)
    i=src.index(start)
    old=src[i:src.index(end,i)]
    if sha(old.encode()) != digest:
        raise ValueError('Unexpected quiz module')
    q=old
    q=once(q,'box-sizing:border-box;width:min','margin:auto;box-sizing:border-box;width:min')
    q=once(q,'b.onclick=()=>{if(!busy)fn()}','b.onclick=e=>{if(!busy && e.detail<2 && b.isConnected)fn()}')
    q=once(q,'let busy=false,review=false',"""let busy=false,review=false,filter='all',uncertain=null
  const status=el(panel,'div','','padding:0 14px;overflow-wrap:anywhere')
  status.setAttribute('role','status')
  panel.insertBefore(status,body)
  panel.oncancel=e=>{if(busy)e.preventDefault()}""")
    q=once(q,"panel.setAttribute('aria-busy','true')","""panel.setAttribute('aria-busy','true')
    status.textContent=input?'等待保存结果…':'正在核对进度…'""")
    q=once(q,"if(panel.isConnected)render(result,input?.action==='draft')","""if(!panel.isConnected)return
      if(input && input.action!=='draft')filter='all'
      review=false
      status.textContent=''
      if(!input && uncertain && result){
        const {action,number,choice,batch,list}=uncertain
        const current=result.words.find(w=>w.number===number)
        if(action==='draft' && result.batchNumber===batch && result.listNumber===list && current){
          status.textContent='已读回第 '+number+' 词，'+(current.choice===choice?'与上次选择一致。':'与上次选择不同，请核对后手动修改。')
          filter='all'
          render(result,false,number)
          head.append(status)
          uncertain=null
          return
        }
        status.textContent='已重新读取，请核对批次与完成状态。未重复提交。'
      }
      uncertain=null
      render(result,input?.action==='draft')""")
    q=once(q,'    }catch{',"""    }catch{
      if(!panel.isConnected)return
      review=false
      status.textContent=uncertain?.action==='draft'?'第 '+uncertain.number+' 词的保存结果未知。':'未能核对进度。'""")
    q=once(q,'function render(q,keep=false)', 'function render(q,keep=false,jump=null)')
    q=once(q,'const y=panel.scrollTop',"""const y=panel.scrollTop
    if(review)status.textContent=''
    panel.insertBefore(status,body)""")
    q=once(q,"head.replaceChildren();body.replaceChildren()\n      button(head", "panel.insertBefore(status,body)\n      head.replaceChildren();body.replaceChildren()\n      button(head")
    q=once(q,"review=false\n      run({revision", """if(busy||!panel.isConnected)return
      uncertain={action,number,choice,batch:q.batchNumber,list:q.listNumber}
      review=false
      run({revision""")
    q=once(q,"if(done){\n      if(q.remaining", """if(!review&&!done){
      filter='all'
      const missing=words.find(w=>!w.choice)
      if(missing)button(head,'定位未选 · '+count(''),()=>render(q,false,missing.number))
    }else{
      const choices=[['all','全部 '+words.length],['ab','易错 A/B '+(count('a')+count('b'))],['a','A '+count('a')],['b','B '+count('b')]]
      const select=el(head,'select','','font:inherit;min-height:40px;max-width:100%;margin:2px;color:inherit;background:Canvas;border-radius:8px')
      select.setAttribute('aria-label','筛选本批单词')
      for(const [key,label] of choices)el(select,'option',label).value=key
      select.value=filter
      select.onchange=()=>{if(!busy){filter=select.value;render(q)}}
    }
    if(done){
      if(q.remaining""")
    q=once(q,"button(head,'确认提交反馈',()=>save('confirm'),true)", """const agree=el(body,'label','','display:flex;align-items:center;gap:8px;padding:8px 0;cursor:pointer')
        const box=el(agree,'input','','flex:none;width:20px;height:20px')
        box.type='checkbox'
        el(agree,'span','已核对整批 '+words.length+' 词，含 A/B '+(count('a')+count('b'))+' 词')
        const confirm=button(body,'确认提交反馈',()=>{if(box.checked&&!count(''))save('confirm')},true)
        confirm.disabled=true
        confirm.style.opacity='.5'
        box.onchange=()=>{confirm.disabled=!box.checked;confirm.style.opacity=box.checked?'1':'.5'}""")
    q=once(q,'for(const w of words){',"""const visible=words.filter(w=>filter==='all'||(filter==='ab'?['a','b'].includes(w.choice):filter===w.choice))
    if(!visible.length)el(body,'p','本批没有符合筛选条件的词。')
    let destination
    for(const w of visible){""")
    q=once(q,"if(done||review)el(row,'span',labels[w.choice]||'未选择')","""if(jump===w.number)destination=row
      if(done||review){
        el(row,'span',labels[w.choice]||'未选择')
        if(review)button(row,'修改第 '+w.number+' 词',()=>{review=false;render(q,false,w.number)})
      }""")
    q=once(q,'panel.scrollTop=keep?y:0',"""panel.scrollTop=keep?y:0
    if(destination){
      destination.tabIndex=-1
      destination.focus({preventScroll:true})
      destination.style.outline='2px solid currentColor'
      destination.style.outlineOffset='-2px'
      panel.scrollTop+=destination.getBoundingClientRect().top-head.getBoundingClientRect().bottom-6
    }""")
    return once(src,old,q)

def desktop(data:bytes)->bytes:
    return quiz(data.decode()).encode()

