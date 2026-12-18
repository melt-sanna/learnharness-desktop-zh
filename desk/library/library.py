from pathlib import Path

def transform(source):
    s=source
    def edit(a,b,count=1):
        nonlocal s
        if s.count(a)!=count: raise ValueError(a)
        s=s.replace(a,b)
    if 'export function mountGraphView(' in s:
        edit('const expanded = new Set();',"""const expanded = new Set(), folded=new Set(), limits=new Map();
  function filter(){
    folded.clear();limits.clear();selected=null;
    if(current)render(current)
  }
  function back(){
    const id=selected;selected=null;render(current)
    const row=Array.from(body.querySelectorAll('.lhm-node')).find(x=>x.dataset.nodeId===id)
    row?.focus({preventScroll:true});row?.scrollIntoView({block:'nearest'})
  }""")
        edit('() => { if (current) render(current); }','filter',2)
        edit("const searching = search.value.trim() !== '';","""if(!snapshot.nodes.length){search.value='';due.checked=false;expanded.clear();folded.clear();limits.clear()}
    const searching = due.checked||search.value.trim() !== '';
    const groups=groupsOf(snapshot), total=groups.reduce((a,[,ns])=>a+ns.length,0)
    if(selected&&!groups.some(([,ns])=>ns.some(x=>x.id===selected)))selected=null""")
        edit('of groupsOf(snapshot))','of groups)')
        edit('searching || expanded.has(name)','searching ? !folded.has(name) : expanded.has(name)')
        edit('if (searching) return;','if(searching){if(open)folded.add(name);else folded.delete(name)}else')
        edit('        render(current);\n      });\n      group.append(row);','        if(selected&&nodes.some(n=>n.id===selected))selected=null;render(current);\n      });\n      group.append(row);')
        edit('for (const n of nodes) {','const limit=limits.get(name)||12;\n        for (const n of nodes.slice(0,limit)) {')
        edit('group.append(list);',"""if(nodes.length>limit){
          const more=el('button','再显示 '+Math.min(12,nodes.length-limit)+' 个 · 共 '+nodes.length+' 个','lib-action')
          more.onclick=()=>{limits.set(name,limit+12);render(current)}
          list.append(more)
        }
        group.append(list);""")
        edit('selected = selected === n.id ? null : n.id; render(current);',"""selected = selected === n.id ? null : n.id; render(current);
            const panel=layout.querySelector('.lhm-detail')
            panel?.scrollIntoView({block:'nearest'});panel?.querySelector('button')?.focus({preventScroll:true})""")
        edit("selected = id; expanded.add(target.folder || 'Ungrouped'); render(current);","""const folder=target.folder||'Ungrouped'
        if(!groupsOf(current).some(([,ns])=>ns.some(n=>n.id===id))){search.value='';due.checked=false}
        const list=groupsOf(current).find(([key])=>key===folder)?.[1]||[]
        limits.set(folder,Math.max(limits.get(folder)||12,list.findIndex(n=>n.id===id)+1))
        folded.delete(folder);expanded.add(folder);selected=id;render(current)
        layout.querySelector('.lhm-detail button')?.focus()""")
        edit("close.addEventListener('click', () => { selected = null; render(current); });","close.addEventListener('click', back);")
        edit("&& alive) { selected = null; render(current); }","&& alive) { back(); }")
        edit('status.textContent = `${snapshot.nodes.length}',"status.textContent = searching ? `匹配 ${total}/${snapshot.nodes.length}` : `${snapshot.nodes.length}")
    else: raise ValueError("unexpected graph source")
    return s
