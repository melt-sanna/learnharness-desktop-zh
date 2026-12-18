from pathlib import Path
import hashlib,json,runpy
root=Path(__file__).resolve().parent
server='resources/server/standalone/'
home=server+'.next/static/chunks/app/page-73240ac543fbdebb.js'
path=server+'optional-plugin-payload/learning-path/main.js'
graph=server+'optional-plugin-payload/learnharness-mastery/assets/graph-view.js'
pins={home:'6f76bd18c479ff22d2b3885e6384d1299647989f77668bbad965cb4f0fbba416',path:'d32b341cbcb4033434f4987107f511a6039400196f9fb2fd8d00b3b1e0abd3bf',graph:'1f8db68b2d96c52949e4ac6ec89cb8a47061a7820a77a824199e2a1601247aa5'}
def sha(data):return hashlib.sha256(data).hexdigest()
def inc(name):return (root/name).read_text('utf-8-sig').strip()+'\n'
def edit(s,x,y):
    if s.count(x)!=1:raise ValueError(x)
    return s.replace(x,y)
def transform(s):
    if 'lhNavigate(' in s: raise ValueError('already applied')
    anchor='fit(){if(!this.data||0===this.data.nodes.length||!this.worldBBox)return;'
    s=edit(s,anchor,inc('camera.inc')+anchor)
    a='function eL({isEmpty:e,query:t,onQuery:s,noMatch:n,importing:i,searchInputRef:r,onImportFiles:l,settings:a,changeSettings:o,onOpenChains:d}){'
    s=edit(s,a,a.replace('isEmpty:e','lhMap,lhVisible,isEmpty:e')+inc('graph.inc'))
    a='(0,f.jsx)(eL,{isEmpty:eA,query:b,onQuery:v,'
    s=edit(s,a,a.replace('isEmpty:eA','lhMap:L,lhVisible:U,isEmpty:eA'))
    a='ref:r,value:t,onChange:e=>s(e.target.value),placeholder:"搜索节点…"'
    s=edit(s,a,'ref:r,value:t,onKeyDown:lhKey,onChange:e=>{lhSet(null);s(e.target.value)},placeholder:"搜索节点…"')
    a='n&&(0,f.jsx)("div",{className:"px-1.5 pt-1 text-[11px] text-muted-foreground",children:"没有匹配的节点。"})'
    return edit(s,a,'lhTools,'+a)
def paths(s):
    if 'lhRoadmap' in s:raise ValueError('duplicate')
    s=edit(s,'${he}/${l.nodes.length} consolidated','已巩固 ${he}/${l.nodes.length}')
    a='function ze(){if(!d)return;let i=Z(t,"div","lp-roadmap");'
    s=edit(s,a,inc('path.inc')+a)
    s=edit(s,'w.append(Ee),i.append(w)}z.append(i)}function Ve()', 'w.append(Ee),i.append(w)}z.append(i);lhRoadmap(z,i,d,t,e)}function Ve()')
    a='function fe(i){s||e.aborted||(m=i,Y=i===null,i===null&&(ue="details"),$e(),je())}'
    return edit(s,a,'''function fe(i){
 if(s||e.aborted)return;
 const previous=m;
 m=i,Y=i===null,i===null&&(ue="details"),$e(),je();
 if(i===null&&previous!=null){
  const row=[...z.querySelectorAll(".lp-node-card")].find(card=>card.dataset.nodeId===previous);
  const target=row?.getClientRects().length?row:z.querySelector("input");
  target?.focus({preventScroll:true});target?.scrollIntoView({block:"nearest"})
 }
}''')
def mastery(s):
    lib=root.parent/'library/library.py'
    lines=s.splitlines()
    for start,(end,translated) in json.loads(inc('labels.json')).items():
        s=edit(s,'\n'.join(lines[int(start):end]),translated)
    s=runpy.run_path(str(lib))['transform'](s)
    for a,b in [('Refresh levels','刷新掌握等级'),('Export MD','导出 Markdown'),('Export JSON','导出 JSON'),('Override calibration','调整校准'),('Search learning nodes','搜索学习节点'),('nodes · ${day(Date.parse(snapshot.generatedAt))}', '个节点 · ${day(Date.parse(snapshot.generatedAt))}'),('Rubric facets, one per line','评分维度，每行一项'),('Prerequisite node IDs, one per line','先修节点编号，每行一个'),("'Folder'", "'文件夹'"),("'Save'", "'保存'"),("Node ID ${n.id}. Your rubric is kept: the tutor won't replace it. Changing the rubric restarts evidence for this node.","节点编号 ${n.id}。导师将保留你的评分标准。更改评分标准会重新开始收集本节点的证据。")]:
        s=edit(s,a,b)
    s=edit(s,'more.onclick=()=>{limits.set(name,limit+12);render(current)}', '''more.className='lhm-link';more.type='button';
          more.onclick=()=>{limits.set(name,limit+12);render(current);
            const next=Array.from(body.querySelectorAll('.lhm-node')).find(el=>el.dataset.nodeId===nodes[limit]?.id)
            next?.focus({preventScroll:true});next?.scrollIntoView({block:'nearest'})}''')
    s=edit(s,"search.placeholder = 'Search topics and nodes'", "search.placeholder = '搜主题、节点或编号'")
    s=edit(s,"el('span', 'Due for review')","el('span', '待复习')")
    s=edit(s,"'No matching nodes.' : 'No learning nodes yet. Start a session to begin.'","'没有匹配的节点，可清空筛选。' : '暂无学习节点。'")
    s=edit(s,"bar.append(search, dueLabel, status, tools);","""const reset=el('button','清空','lhm-link'); reset.type='button';reset.hidden=true;
  reset.onclick=()=>{search.value='';due.checked=false;filter();search.focus()};
  bar.append(search,dueLabel,reset,status,tools);""")
    s=edit(s,'const groups=groupsOf(snapshot)','reset.hidden=!searching;const groups=groupsOf(snapshot)')
    return s
def apply(data):
    if b'function eL({isEmpty:e,query:t' in data:return transform(data.decode()).encode()
    if sha(data)==pins[path]:return paths(data.decode()).encode()
    if sha(data)==pins[graph]:return mastery(data.decode()).encode()
    raise ValueError('unexpected source')
