import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Search } from 'lucide-react';
import { Rich } from '@/rich';

type Card = { focus:boolean; id: string; question: string; answer: string };
type Topic = { dueNow:boolean; id: string; name: string; archived: boolean; state: number; cards: Card[] };
type Deck = { id: string; name: string; propositionIds: string[]; due: number; newToday: number; newLimit: number };
type Day = { day: string | null; count: number };
type BrowseEntry = { topic: Topic; card: Card };
type Library = { focusIncomplete:boolean; revision: number; decks: Deck[]; propositions: Topic[]; statistics: {
  states: Record<string, number>; due: Day[]; activity: Day[];
} };
type Queue = { ticket: { id: string; question: string; propositionName: string } | null; remaining: number; nextDue?: number };
type Reveal = { answer: string; intervals: number[] };
type Attempt = { ticketId: string; rating: number; requestId: string };
type WrongScope = { subject: string; deckId?: string };
type Selection = { reviewIds: string[]; unmatched: number | null; stats: Record<string, number | null> };
type Scope = WrongScope | string | null;
type Call = {
  (op: 'flashWrongSubjects', args: Record<string, never>): Promise<string[]>;
  (op: 'flashWrongSelection', args: WrongScope): Promise<Selection>;
  (op: 'flashWrongNext', args: WrongScope): Promise<Queue>;
  (op: 'flashLibrary', args: Record<string, never>): Promise<Library>;
  (op: 'flashNext', args: { deckId?: string; cueIds:string[] }): Promise<Queue>;
  (op: 'flashReveal', args: { ticketId: string }): Promise<Reveal>;
  (op: 'flashRate', args: Attempt): Promise<{ ok: true }>;
};

const ratings = ['重来', '困难', '良好', '简单'];
const stages = [['new', '新卡'], ['learning', '学习中'], ['review', '复习中'], ['relearning', '重新学习']];

function FlashIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M7 4h12a1 1 0 0 1 1 1v12" /><rect x="3" y="8" width="14" height="13" rx="2" />
    <path d="M6 12h8M6 16h5" />
  </svg>;
}

function interval(ms: number) {
  const units: [number, string][] = [[86400000, '天'], [3600000, '小时'], [60000, '分钟'], [1000, '秒']];
  const [duration, unit] = units.find(([n]) => ms >= n) ?? units[3];
  return Math.max(1, Math.round(ms / duration)) + ' ' + unit;
}

function Chart({ title, rows }: { title: string; rows: Day[] }) {
  const peak = Math.max(1, ...rows.map(row => row.count));
  return <figure className="lh-flash-chart">
    <figcaption>{title}</figcaption>
    <ol>
      {rows.map(({ day, count }) => <li key={day ?? 'overdue'}>
        <span>{day ? day.slice(5).replace('-', '/') : '逾期'}</span>
        <div className="lh-flash-track" aria-hidden="true"><i style={{ width: 100 * count / peak + '%' }} /></div>
        <span>{count}</span>
      </li>)}
    </ol>
  </figure>;
}

function Progress({ value }: { value: Library['statistics'] }) {
  return <div className="lh-flash-progress">
    <dl>{stages.map(([stage, label]) => <div key={stage} data-stage={stage}>
      <dt>{label}</dt><dd>{value.states[stage]}</dd>
    </div>)}</dl>
    <Chart title="未来 8 天到期" rows={value.due} />
    <Chart title="最近 14 天复习记录" rows={value.activity} />
  </div>;
}

function Face({ label, text }: { label: string; text: string }) {
  return <div className="lh-flash-face"><div className="lh-flash-muted">{label}</div><Rich>{text}</Rich></div>;
}

export default function FlashView({ call }: { call: Call; go: (route: string) => void; back: () => void }) {
  const quizLife = useRef<AbortController | null>(null)
  useEffect(()=>()=>quizLife.current?.abort(),[])
  const [library, setLibrary] = useState<Library | null>(null);
  const [tab, setTab] = useState<'decks' | 'wrong' | 'progress'>('decks');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [group, setGroup] = useState('');
  const [selected, setSelected] = useState<Selection | null>(null);
  const [deckId, setDeckId] = useState<string | null>(null);
  const [expanded, expand]=useState(false)
  const [checks,check]=useState<string[]>([])
  const [query, setQuery] = useState('');
  useEffect(()=>check([]),[deckId,tab,query,expanded])
  const [preview, setPreview] = useState<{ entries: BrowseEntry[]; index: number; flipped: boolean } | null>(null);
  const [review, setReview] = useState<{ scope: Scope; queue: Queue | null; reveal?: Reveal; saved?: boolean } | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const live = useRef(false);
  const lock = useRef(false);
  const api = useRef(call);
  api.current = call;
  const scroll = useRef<HTMLElement>(null);

  async function refresh() {
    const value = await api.current('flashLibrary', {});
    if (live.current) setLibrary(current => !current || value.revision >= current.revision ? value : current);
    return value;
  }

  useEffect(() => {
    live.current = true;
    void refresh().catch(() => {
      if (live.current) setError('无法读取闪卡库，请检查电脑连接后重试。');
    });
    return () => { live.current = false; };
  }, []);

  useEffect(() => { scroll.current?.scrollTo(0, 0); }, [tab, deckId, preview?.index, review?.queue?.ticket?.id, !!review]);

  async function action(work: () => Promise<unknown>, message: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try { await work(); }
    catch { if (live.current) setError(message); }
    finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }

  function openWrong(name = subject, id = group) {
    void action(async () => {
      setTab('wrong');
      setQuery('');
      setSelected(null);
      setSubject(name);
      setGroup(id);
      const [names, current] = await Promise.all([api.current('flashWrongSubjects', {}), refresh()]);
      if (!live.current) return;
      setSubjects(names);
      if (!name || !names.includes(name)) {
        setSubject('');
        setGroup('');
        return;
      }
      if (id && !current.decks.some(deck => deck.id === id)) {
        setSubject('');
        setGroup('');
        throw Error('stale');
      }
      const result = await api.current('flashWrongSelection', { subject: name, ...(id ? { deckId: id } : {}) });
      if (live.current) setSelected(result);
    }, '无法更新筛选，请检查电脑连接和学科、卡组后重试。');
  }

  function loadNext(scope: Scope) {
    void action(async () => {
      setAttempt(null);
      setReview({ scope, queue: null });
      const queue = scope && typeof scope === 'object'
        ? await api.current('flashWrongNext', scope)
        : await api.current('flashNext', { ...(scope?{deckId:scope}:{}),cueIds:target.map(x=>x.card.id) });
      if (live.current) setReview({ scope, queue });
    }, '无法获取复习队列，请检查连接后重试。');
  }

  function showAnswer() {
    const ticketId = review?.queue?.ticket?.id;
    if (!review || !ticketId || review.reveal) return;
    void action(async () => {
      const reveal = await api.current('flashReveal', { ticketId });
      if (live.current) setReview({ ...review, reveal });
    }, '无法显示答案。可以重试，或重新读取复习队列。');
  }

  function saveRating(value: number) {
    const ticketId = review?.queue?.ticket?.id;
    if (!review?.reveal || !ticketId || review.saved || lock.current || (attempt && attempt.rating !== value)) return;
    const submission = attempt ?? { ticketId, rating: value, requestId: crypto.randomUUID() };
    setAttempt(submission);
    void action(async () => {
      await api.current('flashRate', submission);
      if (live.current) setReview({ ...review, saved: true });
      void refresh().catch(() => {});
    }, '暂未确认保存。可重试同一评分，原版只会记录一次。');
  }

  function exitReview() {
    setReview(null);
    setAttempt(null);
    setError('');
    if (tab === 'wrong') return openWrong();
    void refresh().catch(() => {});
  }

  const deck = library?.decks.find(item => item.id === deckId);
  const topicsById = new Map(library?.propositions.map(topic => [topic.id, topic]));
  const terms = query.trim().toLocaleLowerCase();
  const matches = (topic?: Topic) => !!topic && (!terms || topic.name.toLocaleLowerCase().includes(terms) ||
    topic.cards.some(card => card.question.toLocaleLowerCase().includes(terms) || card.answer.toLocaleLowerCase().includes(terms)));
  const wrong = tab === 'wrong';
  const allowed = group ? new Set(library?.decks.find(d => d.id === group)?.propositionIds) : null;
  const filtered = (selected?.reviewIds ?? []).filter(id => {
    const topic = topicsById.get(id);
    return topic && !topic.archived && topic.cards.length && (!allowed || allowed.has(id));
  });
  const groups=(library?.decks??[]).filter(d=>!deck||deck.id===d.id).map(d=>{
    const byName=d.name.toLocaleLowerCase().includes(terms)
    const list=d.propositionIds.flatMap(id=>{
      const p=topicsById.get(id)
      if(!p)return []
      const cards=p.cards.filter(c=>byName||p.name.toLocaleLowerCase().includes(terms)||[c.question,c.answer].some(t=>t.toLocaleLowerCase().includes(terms)))
      return cards.length?[{...p,cards}]:[]
    })
    const cards=list.flatMap(t=>t.cards)
    const focus=cards.filter(c=>c.focus).length
    const due=list.filter(t=>!t.archived&&t.dueNow&&t.cards.some(c=>expanded||c.focus)).length
    return {...d,list,focus,others:cards.length-focus,due,byName}
  })
  const decks=groups.filter(d=>d.byName||d.list.length)
  const unique=new Map<string,BrowseEntry>()
  for(const d of decks)for(const topic of d.list)for(const card of topic.cards)unique.set(card.id,{topic,card})
  const all=[...unique.values()]
  const count=all.filter(x=>x.card.focus).length
  const topics=wrong?filtered.flatMap(id=>{
    const p=topicsById.get(id);return p&&matches(p)?[p]:[]
  }):(decks[0]?.list??[]).map(t=>({...t,cards:t.cards.filter(c=>expanded||c.focus)})).filter(t=>t.cards.length)
  const entries = topics.flatMap(topic => topic.cards.map(card => ({ topic, card })));
  const visible=all.filter(x=>!x.topic.archived&&(expanded||x.card.focus))
  const picked=new Set(checks)
  const target=checks.length?visible.filter(x=>picked.has(x.card.id)):visible
  const hasCards=target.length>0
  const activeCard = review?.queue?.ticket;
  const browse = preview?.entries[preview.index];

  return <section className="lh-flash" ref={scroll} aria-label="闪卡库">
    <div className="lh-flash-content">
      {error && <p className="lh-flash-error" role="alert">{error}</p>}
      {!library && (error ?
        <button type="button" disabled={busy} onClick={() => void action(refresh, '无法读取闪卡库，请检查电脑连接后重试。')}>重新读取</button> :
        <p className="lh-flash-muted" role="status">正在读取闪卡库…</p>)}
      {library && (review ? <>
        <div className="lh-flash-toolbar">
          <button type="button" disabled={busy} onClick={exitReview}><ArrowLeft aria-hidden="true" />结束复习</button>
          {activeCard && <span className="lh-flash-muted">剩余 {Math.max(0, review.queue!.remaining - (review.saved ? 1 : 0))}</span>}
        </div>
        {wrong && <p className="lh-flash-muted">曾答错或不会 · {subject} · {group ? library.decks.find(d => d.id === group)?.name : '全部卡组'}</p>}
        {activeCard ? <>
          <h2>{activeCard.propositionName}</h2>
          <article className="lh-flash-card">
            <Face label="正面" text={activeCard.question} />
            {review.reveal && <Face label="背面" text={review.reveal.answer} />}
          </article>
          {review.saved ? <div className="lh-flash-actions">
            <span role="status">评分已保存</span>
            <button type="button" data-primary disabled={busy} onClick={() => loadNext(review.scope)}>下一张</button>
          </div> : review.reveal ? <>
            <div className="lh-flash-ratings" aria-label="复习评分">
              {ratings.map((label, index) => <button key={label} type="button" data-rating={index + 1}
                disabled={busy || (!!attempt && attempt.rating !== index + 1)} onClick={() => saveRating(index + 1)}>
                <strong>{attempt?.rating === index + 1 && error ? '重试 · ' : ''}{label}</strong>
                <small>{interval(review.reveal!.intervals[index])}</small>
              </button>)}
            </div>
            {attempt && error && <button type="button" disabled={busy} onClick={() => loadNext(review.scope)}>重新读取复习队列</button>}
          </> : <div className="lh-flash-actions">
            <button type="button" data-primary disabled={busy} onClick={showAnswer}>显示答案</button>
            {error && <button type="button" disabled={busy} onClick={() => loadNext(review.scope)}>重新读取复习队列</button>}
          </div>}
        </> : review.queue ? <div className="lh-flash-empty">
          <FlashIcon /><p>当前没有可复习的卡片。</p>
          {review.queue.nextDue && <p className="lh-flash-muted">
            下次可复习时间 <time dateTime={new Date(review.queue.nextDue).toISOString()}>{new Date(review.queue.nextDue).toLocaleString('zh-CN')}</time>
          </p>}
          <button type="button" disabled={busy} onClick={() => loadNext(review.scope)}>检查队列</button>
        </div> : busy ? <p role="status" className="lh-flash-muted">正在读取复习队列…</p> :
          <button type="button" onClick={() => loadNext(review.scope)}>重试读取队列</button>}
      </> : preview && browse ? <>
        <div className="lh-flash-toolbar">
          <button type="button" onClick={() => setPreview(null)}><ArrowLeft aria-hidden="true" />{wrong ? '返回筛选' : '返回卡组'}</button>
          <span className="lh-flash-muted">{preview.index + 1} / {preview.entries.length}</span>
        </div>
        <h2>{browse.topic.name}</h2>
        <article className="lh-flash-card"><Face label={preview.flipped ? '背面' : '正面'} text={preview.flipped ? browse.card.answer : browse.card.question} /></article>
        <div className="lh-flash-actions">
          <button type="button" disabled={preview.index === 0} onClick={() => setPreview({ ...preview, index: preview.index - 1, flipped: false })}>上一张</button>
          <button type="button" data-primary aria-pressed={preview.flipped} onClick={() => setPreview({ ...preview, flipped: !preview.flipped })}>翻面</button>
          <button type="button" disabled={preview.index + 1 === preview.entries.length} onClick={() => setPreview({ ...preview, index: preview.index + 1, flipped: false })}>下一张</button>
        </div>
      </> : <>
        {deck ? <div className="lh-flash-toolbar">
          <button type="button" onClick={() => { setDeckId(null); setQuery(''); }}><ArrowLeft aria-hidden="true" />全部卡组</button>
          <button type="button" data-primary disabled={!hasCards} onClick={() => loadNext(deck.id)}>复习{checks.length?'选中':'当前'} {target.length} 张</button>
        </div> : <div className="lh-flash-toolbar">
          <div className="lh-flash-tabs" role="group" aria-label="闪卡视图">
            <button type="button" disabled={busy} onClick={()=>{
              quizLife.current?.abort()
              quizLife.current=new AbortController()
              openQuiz(scroll.current,(input:any)=>(api.current as any)(input?'flashQuizWrite':'flashQuiz',input||{}),()=>void refresh().catch(()=>setError('请刷新闪卡库')),quizLife.current.signal)
            }}>单词提问</button>
            <button type="button" disabled={busy} aria-pressed={tab === 'decks'} onClick={() => { setTab('decks'); setError(''); if (wrong) setQuery(''); }}>卡组</button>
            <button type="button" disabled={busy} aria-pressed={wrong} onClick={() => openWrong()}>曾答错或不会</button>
            <button type="button" disabled={busy} aria-pressed={tab === 'progress'} onClick={() => {
              if (wrong) setQuery('');
              setTab('progress');
              void action(refresh, '无法更新复习进度。');
            }}>进度</button>
          </div>
          {tab === 'decks' && hasCards && <button type="button" data-primary onClick={() => loadNext(null)}>复习当前 {target.length} 张</button>}
        </div>}
         {deck && <h2>{deck.name}</h2>}
        {tab==='decks'&&<section style={{padding:12,borderRadius:14,background:'color-mix(in srgb,currentColor 6%,transparent)'}}>
          <strong>重点卡 {count} 张 · 当前 {visible.length} 张</strong>
          <p className="lh-flash-muted">曾答错、明确有疑问或不会、单词确认 A/B{library.focusIncomplete?' · 部分历史不可用':''}</p>
          <div className="lh-flash-toolbar" style={{flexWrap:'wrap'}}>
            <button type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?'收起':'展开'}其他 {all.length-count} 张</button>
            <button type="button" disabled={!visible.length} onClick={()=>check(checks.length?[]:visible.map(x=>x.card.id))}>{checks.length?'取消全选':'全选当前'}</button>
            <button type="button" disabled={!hasCards} onClick={()=>setPreview({entries:target,index:0,flipped:false})}>练习{checks.length?'选中':'当前'} {target.length} 张</button>
          </div>
        </section>}
        {!deck && tab === 'progress' ? <Progress value={library.statistics} /> : <>
          {wrong && <div className="lh-flash-filter">
            <label>学科<select value={subject} disabled={busy} onChange={e => openWrong(e.target.value, '')}>
              <option value="">请选择学科</option>
              {subjects.map(name => <option key={name}>{name}</option>)}
            </select></label>
            <label>卡组<select value={group} disabled={busy || !subject} onChange={e => openWrong(subject, e.target.value)}>
              <option value="">全部卡组</option>
              {library.decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select></label>
            <div className="lh-flash-toolbar">
              <button type="button" disabled={busy} onClick={() => openWrong()}>刷新</button>
              <button type="button" data-primary disabled={busy || !subject || !filtered.length}
                onClick={() => loadNext({ subject, ...(group ? { deckId: group } : {}) })}>复习筛选结果</button>
            </div>
            <p role="status">{busy ? '正在更新…' : error ? '' : !subjects.length ? '暂无可选学科。' : !subject ?
              '请选择学科，后来答对的知识点也会保留。' : filtered.length ?
              '已匹配 ' + filtered.length + ' 个知识点，按原排期复习。' : '当前范围没有匹配的已有卡片。'}</p>
            {!!selected?.unmatched && <p>本学科有 {selected.unmatched} 次作答未定位到知识点，已跳过。</p>}
            {!!selected?.stats.unavailableSessions && <p>有 {selected.stats.unavailableSessions} 个会话暂时无法读取，结果可能不完整。</p>}
            <p className="lh-flash-muted">这里只复习已有卡片。要补充新卡，请在电脑闪卡中选择「曾答错或不会」和学科，确认后生成。</p>
          </div>}
          {(wrong ? !!filtered.length : !!(deck?.propositionIds.length || library.decks.length)) && <label className="lh-flash-search">
            <Search aria-hidden="true" /><input type="search" placeholder={deck || wrong ? '搜索卡片' : '搜索卡组和卡片'}
              aria-label={deck || wrong ? '搜索卡片' : '搜索卡组和卡片'} value={query} onChange={event => setQuery(event.target.value)} />
          </label>}
          {wrong && !filtered.length ? null : deck || wrong ? (topics.length ? topics.map(topic => <section className="lh-flash-list" key={topic.id}>
            <h3>{topic.name}{topic.archived && <small>已归档</small>}</h3>
            {topic.cards.map(card => <div key={card.id} style={{display:'flex',alignItems:'center',gap:8}}>
              {!wrong&&!topic.archived&&<input style={{width:20,height:20,flexShrink:0}} type="checkbox" aria-label={'选择 '+card.question} checked={picked.has(card.id)} onChange={e=>check(e.target.checked?[...checks,card.id]:checks.filter(id=>id!==card.id))}/>}
              <button style={{minWidth:0,flex:1}} className="lh-flash-row" type="button" key={card.id}
              onClick={() => setPreview({ entries, index: entries.findIndex(entry => entry.card === card), flipped: false })}>
              <span>{expanded&&!wrong&&card.focus&&<small>重点</small>}{card.question}</span><ChevronRight aria-hidden="true" />
            </button></div>)}
          </section>) : <p className="lh-flash-empty">{terms ? '没有找到匹配的卡片。' : '当前没有卡片，可展开其他卡查看。'}</p>) :
            decks.length ? <div className="lh-flash-list">{decks.map(item => <button className="lh-flash-row"
              type="button" key={item.id} onClick={() => { setDeckId(item.id); setQuery(''); }}>
              <FlashIcon /><span>{item.name}<small>
                重点 {item.focus} 张 · 其他 {item.others} 张 ·
                待复习 {item.due} · 全组今日新学 {item.newToday}/{item.newLimit}
              </small></span><ChevronRight aria-hidden="true" />
            </button>)}</div> : <div className="lh-flash-empty"><FlashIcon /><p>{terms ? '没有找到匹配的卡组。' : '闪卡库暂无卡组。'}</p></div>}
        </>}
      </>)}
    </div>
  </section>;
}

function openQuiz(host,call,refresh,signal){
  const doc=host.ownerDocument
  function el(parent,tag,text,style=''){
    const node=doc.createElement(tag)
    node.textContent=text
    node.style.cssText=style
    parent.append(node)
    return node
  }
  const panel=el(host,'dialog','','box-sizing:border-box;width:min(94vw,680px);max-height:90dvh;overflow:auto;border:1px solid #8998aa66;border-radius:16px;padding:0;color:inherit;background:Canvas;color:CanvasText;font:inherit')
  panel.setAttribute('aria-label','单词提问')
  const head=el(panel,'div','','position:sticky;top:0;background:Canvas;border-bottom:1px solid #8998aa55;padding:12px;z-index:1')
  const body=el(panel,'div','','padding:0 14px 16px')
  let busy=false,review=false
  function button(parent,text,fn,selected=false){
    const b=el(parent,'button',text,'cursor:pointer;font:inherit;font-size:14px;padding:8px;margin:2px;border:1px solid #8097a988;border-radius:9px;min-height:40px;'+(selected?'background:#126452;color:white':'background:transparent;color:inherit'))
    b.type='button'
    b.onclick=()=>{if(!busy)fn()}
    return b
  }
  function close(){panel.close();panel.remove()}
  signal?.addEventListener('abort',close,{once:true})
  panel.onclose=()=>{signal?.removeEventListener('abort',close);panel.remove();if(!signal?.aborted)refresh()}
  panel.showModal()
  async function run(input){
    if(busy)return
    busy=true
    panel.setAttribute('aria-busy','true')
    try{
      const result=await call(input)
      if(panel.isConnected)render(result,input?.action==='draft')
    }catch{
      head.replaceChildren();body.replaceChildren()
      button(head,'返回闪卡',close)
      el(body,'p','进度可能已变化或连接中断，请重新读取核对。')
      button(body,'重新读取',()=>run(null))
    }finally{busy=false;panel.removeAttribute('aria-busy')}
  }
  function render(q,keep=false){
    const y=panel.scrollTop
    head.replaceChildren();body.replaceChildren()
    button(head,'返回闪卡',close)
    button(head,'刷新进度',()=>{review=false;run(null)})
    if(!q){el(body,'p','尚未导入本机单词进度。');return}
    const {words,revision,done,abCount}=q
    function save(action,number=0,choice=''){
      review=false
      run({revision,requestId:crypto.randomUUID(),action,number,choice})
    }
    const count=k=>words.filter(w=>w.choice===k).length
    el(head,'div','List '+q.listNumber+' · 第 '+q.batchNumber+' 批 · '+(done?'已完成':'已选 '+(25-count(''))+'/25')+' · 累计 A/B '+abCount+'/10','margin:6px 2px;font-weight:600')
    el(head,'div','A '+count('a')+'　B '+count('b')+'　会了 '+count('known')+'　剩余 '+q.remaining+' 词','font-size:14px;margin:4px 2px')
    if(done){
      if(q.remaining>=25)button(head,abCount>=10?'开启下一 List':'继续下一批',()=>save(abCount>=10?'list':'next'),true)
      else el(head,'small','剩余不足一批，已暂停。')
    }else{
      if(review){
        el(body,'p','确认后，A/B 将加入工作台·英语，已有卡保留原排期。')
        button(head,'返回修改',()=>{review=false;render(q)})
        button(head,'确认提交反馈',()=>save('confirm'),true)
      }else if(!count(''))button(head,'复核整批反馈',()=>{review=true;render(q)},true)
      else el(body,'p','逐词选择，草稿自动保存。再点一次可取消。未选择的词不会计作会了。')
    }
    const labels={known:'会了',a:'A · 眼熟忘义',b:'B · 完全忘记'}
    for(const w of words){
      const row=el(body,'article','','border-bottom:1px solid #8998aa55;padding:12px 0;overflow-wrap:anywhere')
      el(row,'strong',w.number+'. '+w.word,'display:block;font-size:18px;margin-bottom:6px')
      if(done||review)el(row,'span',labels[w.choice]||'未选择')
      else for(const [k,label] of Object.entries(labels)){
        const active=w.choice===k
        const b=button(row,label,()=>save('draft',w.number,active?'':k),active)
        b.setAttribute('aria-pressed',String(active))
      }
      if(done)el(row,'div',[w.meaning,w.details].filter(Boolean).join('\n'),'white-space:pre-wrap;line-height:1.6;margin-top:6px')
    }
    panel.scrollTop=keep?y:0
  }
  el(body,'p','正在读取单词进度…')
  run(null)
}
