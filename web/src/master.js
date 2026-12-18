// LearnHarness-styled Mastery view: closed topic folders, node rows, detail panel.
const SVG = 'http://www.w3.org/2000/svg';
const ICONS = {
  chevron: ['M9 18l6-6-6-6'],
  book: ['M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20'],
  bookOpen: ['M12 7v14', 'M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z'],
  refresh: ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16', 'M8 16H3v5'],
  fileText: ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z', 'M14 2v4a2 2 0 0 0 2 2h4', 'M10 9H8', 'M16 13H8', 'M16 17H8'],
  braces: ['M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1', 'M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1'],
  close: ['M18 6 6 18', 'm6 6 12 12'],
  dot: [],
};
function icon(name, cls = 'lhm-icon') {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', cls);
  if (name === 'dot') { const c = document.createElementNS(SVG, 'circle'); c.setAttribute('cx', '12'); c.setAttribute('cy', '12'); c.setAttribute('r', '3'); svg.append(c); }
  for (const d of ICONS[name]) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); svg.append(p); }
  return svg;
}
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const day = v => (v === null || v === undefined || !Number.isFinite(v)) ? '—' : new Date(v).toISOString().slice(0, 10);
const LABELS = ['', 'Novice', 'Developing', 'Competent', 'Proficient', "熟练掌握"];
const LEVELS_ZH = ['', '入门', '进阶中', '胜任', '熟练', '熟练掌握'];
const levelText = n => n.level == null ? '未评估' : `${n.level}/5 ${LEVELS_ZH[n.level] || n.label || LABELS[n.level]}`;
const displayFolder = folder => !folder || folder === 'Ungrouped' ? '未分组' : folder;

const REASON_ZH = {
  'Every rubric facet has at least four independent successes on distinct tasks and days over 21+ days, in two or more modes, with a 7+ day retention gap and recent success.': '每项评分维度均在至少 21 天内独立答对至少四次，分布在不同日期和任务，覆盖至少两种评估方式，并有间隔至少七天后的近期成功记录。',
  'Review due: reassess stale evidence or repair a miss; this is not proof of forgetting.': '待复习。请重新评估较早的答题证据，或巩固错题。仅凭此状态无法判断是否遗忘。',
  'Repeated independent successes over at least a week; level 5 needs longer spacing, more distinct tasks and two assessment modes.': '至少一周内多次独立答对。达到第 5 级需要更长间隔、更多不同任务和两种评估方式。',
  'No eligible scored learner evidence for the current rubric. Coverage is not mastery.': '当前评分标准暂无符合要求的答题证据。已学习的内容仍需评估掌握度。',
  'More independent checks on distinct days and tasks are needed for every rubric facet.': '每项评分维度都需要在不同日期和任务中增加独立检验。',
};
function displayReason(reason) {
  const prefix = 'Automatic tutor-estimated level, not certification. ';
  if (!reason) return '';
  if (!reason.startsWith(prefix)) return REASON_ZH[reason] || reason;
  const detail = reason.slice(prefix.length);
  return '等级由导师自动估算，仅供参考。' + (REASON_ZH[detail] || detail);
}
function displayEvidence(summary) {
  if (summary === 'No scored learner evidence.') return '暂无可评分的答题证据。';
  if (summary?.startsWith('No scored learner evidence yet. This node was added after the last tutor turn')) {
    return '暂无可评分的答题证据。此节点在该会话上次导师回复后新增，继续会话可评估已保存的答案，或进行一次新的检验。';
  }
  const match = /^(\d+) tutor-estimated facet checks(?: \((\d+) older checks archived\))?; (\d+) human reviewed \(informational\)\. Not machine verified\.$/.exec(summary);
  if (!match) return summary;
  const [, checks, archived, reviewed] = match;
  return `导师估算 ${checks} 次维度检验${archived ? `（其中 ${archived} 次已归档）` : ''}，人工复核 ${reviewed} 次。仅供参考，未经机器验证。`;
}

const MODES = { recall: "回忆", application: "应用", explanation: "讲解", transfer: "迁移应用", composition: "综合作答", diagnosis: "诊断" };

export function mountGraphView(ctx, container, signal) {
  const page = el('section', undefined, 'lh-mastery');
  const bar = el('div', undefined, 'lhm-bar');
  const search = el('input'); search.type = 'search'; search.placeholder = "搜索主题和节点"; search.setAttribute('aria-label', "搜索学习节点");
  const dueLabel = el('label', undefined, 'lhm-toggle'), due = el('input'); due.type = 'checkbox'; due.name = 'due';
  dueLabel.append(due, el('span', "待复习"));
  const status = el('span', '', 'lhm-status'); status.setAttribute('role', 'status');
  const tools = el('div', undefined, 'lhm-tools');
  bar.append(search, dueLabel, status, tools);
  const layout = el('div', undefined, 'lhm-layout');
  const table = el('div', undefined, 'lhm-table');
  const header = el('div', undefined, 'lhm-header');
  header.append(el('span', "名称", 'lhm-grow'), el('span', "熟练掌握", 'lhm-cell lhm-w-mastery'), el('span', "节点", 'lhm-cell lhm-w-count'), el('span', "上次学习", 'lhm-cell lhm-w-date'));
  const body = el('div', undefined, 'lhm-body');
  table.append(header, body);
  const legend = el('p', "1 入门 · 2 进阶中 · 3 胜任 · 4 熟练 · 5 熟练掌握。等级由导师自动估算，仅供参考。— 表示未评估。", 'lhm-legend');
  layout.append(table);
  page.append(bar, layout, legend);
  container.append(page);

  let alive = !signal.aborted, current = null, generation = 0, selected = null;
  const expanded = new Set(), folded=new Set(), limits=new Map();
  function filter(){
    folded.clear();limits.clear();selected=null;
    if(current)render(current)
  }
  function back(){
    const id=selected;selected=null;render(current)
    const row=Array.from(body.querySelectorAll('.lhm-node')).find(x=>x.dataset.nodeId===id)
    row?.focus({preventScroll:true});row?.scrollIntoView({block:'nearest'})
  }
  const urls = new Set();
  const fail = error => { if (alive) status.textContent = String(error?.message || error); };

  async function refresh() {
    const version = ++generation;
    try { const snapshot = await ctx.call('graph-report', {}); if (alive && version === generation) { render(snapshot); if (snapshot?.notice) status.textContent = String(snapshot.notice); } }
    catch (error) { if (version === generation) fail(error); }
  }
  const tool = (label, iconName, fn) => {
    const b = el('button', undefined, 'lhm-iconbtn'); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label;
    b.append(icon(iconName));
    b.addEventListener('click', async () => {
      if (!alive || b.disabled) return; b.disabled = true;
      try { await fn(); } catch (error) { fail(error); } finally { if (alive) b.disabled = false; }
    });
    tools.append(b); return b;
  };
  tool("刷新掌握等级", 'refresh', refresh);
  search.addEventListener('input', filter);
  due.addEventListener('change', filter);

  function groupsOf(snapshot) {
    const query = search.value.trim().toLowerCase();
    const groups = new Map();
    for (const n of snapshot.nodes) {
      if (due.checked && !n.reviewDue) continue;
      if (query && !`${n.title} ${n.folder} ${n.id}`.toLowerCase().includes(query)) continue;
      const name = n.folder || 'Ungrouped';
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(n);
    }
    return [...groups].sort(([a], [b]) => a.localeCompare(b));
  }
  function folderSummary(nodes) {
    const assessed = nodes.filter(n => Number.isInteger(n.level));
    const avg = assessed.length ? (assessed.reduce((s, n) => s + n.level, 0) / assessed.length).toFixed(1) : '—';
    const latest = nodes.reduce((m, n) => Number.isFinite(n.lastStudiedAt) && n.lastStudiedAt > m ? n.lastStudiedAt : m, -Infinity);
    return { avg, assessed: assessed.length, latest: latest === -Infinity ? null : latest };
  }
  const cell = (name, text, width, title) => { const c = el('span', text, `lhm-cell ${width}`); c.dataset.cell = name; if (title) c.title = title; return c; };

  function render(snapshot) {
    current = snapshot;
    const byId = new Map(snapshot.nodes.map(n => [n.id, n]));
    if (selected && !byId.has(selected)) selected = null;
    if(!snapshot.nodes.length){search.value='';due.checked=false;expanded.clear();folded.clear();limits.clear()}
    const searching = due.checked||search.value.trim() !== '';
    const groups=groupsOf(snapshot), total=groups.reduce((a,[,ns])=>a+ns.length,0)
    if(selected&&!groups.some(([,ns])=>ns.some(x=>x.id===selected)))selected=null
    const rows = [];
    for (const [name, nodes] of groups) {
      const open = searching ? !folded.has(name) : expanded.has(name);
      const group = el('div', undefined, 'lhm-group'); group.dataset.folder = name;
      const row = el('div', undefined, 'lhm-row lhm-folder');
      const toggle = el('button', undefined, 'lhm-disclosure'); toggle.type = 'button';
      toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', `${open ? '收起' : '展开'} ${displayFolder(name)}`);
      const chevron = icon('chevron', 'lhm-icon lhm-chevron'); if (open) chevron.classList.add('lhm-open');
      toggle.append(chevron, icon(open ? 'bookOpen' : 'book', 'lhm-icon lhm-muted'), el('span', displayFolder(name), 'lhm-name lhm-grow'));
      const s = folderSummary(nodes);
      row.append(toggle,
        cell('mastery', s.avg, 'lhm-w-mastery', `已评估 ${s.assessed}/${nodes.length} 个节点的平均等级`),
        cell('count', String(nodes.length), 'lhm-w-count'),
        cell('date', day(s.latest), 'lhm-w-date'));
      toggle.addEventListener('click', () => {
        if(searching){if(open)folded.add(name);else folded.delete(name)}else
        if (expanded.has(name)) expanded.delete(name); else expanded.add(name);
        if(selected&&nodes.some(n=>n.id===selected))selected=null;render(current);
      });
      group.append(row);
      if (open) {
        const list = el('div', undefined, 'lhm-children');
        const limit=limits.get(name)||12;
        for (const n of nodes.slice(0,limit)) {
          const r = el('div', undefined, 'lhm-row lhm-node'); r.dataset.nodeId = n.id;
          r.setAttribute('role', 'button'); r.tabIndex = 0;
          if (n.id === selected) r.classList.add('lhm-selected');
          const name = el('span', undefined, 'lhm-grow lhm-nodename');
          const mark = icon('dot', `lhm-icon lhm-level-${n.level ?? 0}`);
          const label = el('span', n.title, 'lhm-name'); label.title = n.title;
          name.append(mark, label);
          if (n.reviewDue) name.append(el('span', "复习", 'lhm-tag'));
          r.append(name,
            cell('mastery', Number.isInteger(n.level) ? String(n.level) : '—', 'lhm-w-mastery', levelText(n)),
            cell('count', '', 'lhm-w-count'),
            cell('date', day(n.lastStudiedAt), 'lhm-w-date'));
          const choose = () => { selected = selected === n.id ? null : n.id; render(current);
            const panel=layout.querySelector('.lhm-detail')
            panel?.scrollIntoView({block:'nearest'});panel?.querySelector('button')?.focus({preventScroll:true}) };
          r.addEventListener('click', choose);
          r.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
          list.append(r);
        }
        if(nodes.length>limit){
          const more=el('button','再显示 '+Math.min(12,nodes.length-limit)+' 个 · 共 '+nodes.length+' 个','lib-action')
          more.onclick=()=>{limits.set(name,limit+12);render(current)}
          list.append(more)
        }
        group.append(list);
      }
      rows.push(group);
    }
    if (!rows.length) rows.push(el('p', snapshot.nodes.length ? "没有匹配的节点。" : "暂无学习节点。请先开始一个会话。", 'lhm-empty'));
    body.replaceChildren(...rows);
    layout.querySelector('.lhm-detail')?.remove();
    if (selected) layout.append(detail(byId.get(selected), byId));
    status.textContent = searching ? `匹配 ${total}/${snapshot.nodes.length}` : `${snapshot.nodes.length} 个节点 · ${day(Date.parse(snapshot.generatedAt))}`;
  }

  function section(title, ...children) { const s = el('section', undefined, 'lhm-section'); s.append(el('h3', title), ...children); return s; }
  function detail(n, byId) {
    const panel = el('aside', undefined, 'lhm-detail'); panel.dataset.detail = n.id;
    const head = el('div', undefined, 'lhm-detail-head');
    const close = el('button', undefined, 'lhm-iconbtn'); close.type = 'button'; close.setAttribute('aria-label', "关闭详情"); close.append(icon('close'));
    close.addEventListener('click', back);
    head.append(el('h2', n.title), close);
    const level = el('div', undefined, 'lhm-level');
    level.append(el('span', levelText(n), `lhm-badge lhm-level-${n.level ?? 0}`));
    if (Number.isInteger(n.level)) level.append(el('span', "估算", 'lhm-tag'));
    if (n.reviewDue) level.append(el('span', "待复习", 'lhm-tag'));
    panel.append(head, level, el('p', displayReason(n.reason), 'lhm-reason'));

    const facts = el('dl', undefined, 'lhm-facts');
    const fact = (k, v) => facts.append(el('dt', k), el('dd', v));
    fact("文件夹", displayFolder(n.folder));
    fact("上次学习", day(n.lastStudiedAt));
    fact("上次评估", day(n.lastAssessedAt));
    fact("答题证据", displayEvidence(n.evidenceSummary));
    const cal = n.calibration || {};
    fact("校准", cal.source === 'auto' ? `自动拟定 · ${day(cal.at)} · 首次评估前导师可调整` : cal.source ? `${cal.source === 'tutor' ? '导师校准' : cal.source === 'user' ? '用户校准' : cal.source} · ${day(cal.at)}` : "尚未校准。系统可在后台拟定评分标准，导师也可在首次评估时设置。");
    panel.append(facts);

    const facetList = el('ul', undefined, 'lhm-list');
    const status = new Map((n.facetStatus || []).map(f => [f.facet, f]));
    for (const facet of n.facets || []) {
      const f = status.get(facet) || {};
      const state = f.repairing ? "错后巩固" : f.masteryReady ? "已有掌握证据" : f.proficient ? "熟练" : (f.independentChecks ? "积累中" : "暂无证据");
      const li = el('li'); li.append(el('span', facet, 'lhm-name'), el('span', `${f.independentChecks ?? 0} 次检验 · ${state} · 最近 ${day(f.lastSuccessAt)}`, 'lhm-muted'));
      facetList.append(li);
    }
    panel.append(section("评分标准", (n.facets || []).length ? facetList : el('p', "暂无评分标准。", 'lhm-muted')));

    const pre = el('ul', undefined, 'lhm-list');
    for (const id of n.prerequisites || []) {
      const target = byId.get(id); const li = el('li');
      const link = el('button', target ? target.title : id, 'lhm-link'); link.type = 'button';
      link.addEventListener('click', () => { if (!target) return; const folder=target.folder||'Ungrouped'
        if(!groupsOf(current).some(([,ns])=>ns.some(n=>n.id===id))){search.value='';due.checked=false}
        const list=groupsOf(current).find(([key])=>key===folder)?.[1]||[]
        limits.set(folder,Math.max(limits.get(folder)||12,list.findIndex(n=>n.id===id)+1))
        folded.delete(folder);expanded.add(folder);selected=id;render(current)
        layout.querySelector('.lhm-detail button')?.focus() });
      li.append(link, el('span', target ? levelText(target) : "节点缺失", 'lhm-muted')); pre.append(li);
    }
    panel.append(section("先修知识", (n.prerequisites || []).length ? pre : el('p', "尚未设置先修知识。", 'lhm-muted')));

    const ev = el('ul', undefined, 'lhm-list');
    for (const e of (n.events || []).slice(0, 15)) {
      const li = el('li');
      const flags = [e.correct ? "答对" : "答错", e.independent ? "独立作答" : "有提示作答", MODES[e.mode] || e.mode, e.prerequisiteOf ? "来自进阶任务" : null].filter(Boolean).join(' · ');
      li.append(el('span', `${day(e.at)} · ${e.facet}`, 'lhm-name'), el('span', flags, 'lhm-muted'));
      if (e.source?.chatId) {
        const open = el('button', "打开会话", 'lhm-link'); open.type = 'button';
        open.addEventListener('click', () => { if (alive) ctx.app.openSession(e.source.chatId); });
        li.append(open);
      }
      ev.append(li);
    }
    panel.append(section("近期答题证据", (n.events || []).length ? ev : el('p', "暂无评估记录。", 'lhm-muted')));

    return panel;
  }

  const onKey = e => { if (e.key === 'Escape' && selected && alive) { back(); } };
  page.addEventListener('keydown', onKey);
  if (alive) void refresh();
  const abort = () => { alive = false; };
  signal.addEventListener('abort', abort, { once: true });
  return () => {
    alive = false; signal.removeEventListener('abort', abort); page.removeEventListener('keydown', onKey);
    for (const url of urls) URL.revokeObjectURL(url); urls.clear(); page.remove();
  };
}


export function activate(ctx) {
  ctx.registerView({id:'mastery',name:"熟练掌握",mount:(container,signal)=>mountGraphView(ctx,container,signal)});
  ctx.registerAction({id:'open',name:"打开知识掌握度",run:()=>ctx.app.openView('mastery')});
  ctx.placeAction({id:'sidebar-open',actionId:'open',location:'sidebar'});
}