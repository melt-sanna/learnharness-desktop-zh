'use strict';

const route = '/api/plugins/flashcards/call';
const ops = Object.freeze({
  flashQuiz: '',
  flashQuizWrite: 'revision requestId action number choice',
  flashLibrary: '',
  flashNext: 'deckId cueIds',
  flashReveal: 'ticketId',
  flashRate: 'ticketId rating requestId',
  flashWrongSubjects: '',
  flashWrongSelection: 'subject deckId',
  flashWrongNext: 'subject deckId',
});
const object = value => value !== null && typeof value === 'object' &&
  Object.getPrototypeOf(value) === Object.prototype;
const exact = (value, keys) => object(value) && Reflect.ownKeys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const uuid = value => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const entityId = value => typeof value === 'string' && /^[A-Za-z0-9_:-]{1,128}$/.test(value);
const rating = value => [1, 2, 3, 4].includes(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const subjectName = s => typeof s === 'string' && s.length > 0 && s.length <= 128 &&
  s === s.trim() && !/[\x00-\x1f\x7f]/.test(s) && display(s) === s;
const ids = list => Array.isArray(list) && Reflect.ownKeys(list).length === list.length + 1 &&
  list.every(entityId) && new Set(list).size === list.length;
const singleDeck = list => ids(list) && list.length === 1;

function permit(path, method, body) {
  if (path !== route || method !== 'POST' || !exact(body, ['operation', 'input'])) return false;
  const { operation, input } = body;
  switch (operation) {
    case 'word-quiz-write':
      return exact(input,['revision','requestId','action','number','choice'])&&count(input.revision)&&uuid(input.requestId)&&
        (input.action==='draft'?count(input.number)&&input.number>0&&['a','b','known',''].includes(input.choice):
        ['next','list','confirm'].includes(input.action)&&input.number===0&&input.choice==='');
    case 'word-quiz':
    case 'get-state':
    case 'wrong-subjects':
      return exact(input, []);
    case 'wrong-selection':
      return (exact(input, ['subject']) ||
        (exact(input, ['subject', 'deckIds']) && singleDeck(input.deckIds))) && subjectName(input.subject);
    case 'next-review':
      if(Object.hasOwn(input,'cueIds'))return (exact(input,['cueIds','propositionIds'])||
       (exact(input,['cueIds','propositionIds','deckIds'])&&singleDeck(input.deckIds)))&&ids(input.cueIds)&&input.cueIds.length>0&&ids(input.propositionIds)&&input.propositionIds.length>0;
      return exact(input, []) || (exact(input, ['deckIds']) && singleDeck(input.deckIds)) ||
        ((exact(input, ['propositionIds']) ||
          (exact(input, ['propositionIds', 'deckIds']) && singleDeck(input.deckIds))) &&
          ids(input.propositionIds) && input.propositionIds.length > 0);
    case 'reveal-review':
      return exact(input, ['ticketId']) && uuid(input.ticketId);
    case 'rate-review':
      return exact(input, ['ticketId', 'rating', 'requestId']) &&
        uuid(input.ticketId) && rating(input.rating) && uuid(input.requestId);
    default:
      return false;
  }
}

function requireValue(condition, code = 'unavailable') {
  if (!condition) throw Object.assign(new Error(code), { code });
}

function display(value) {
  requireValue(typeof value === 'string' && value.length <= 1024 * 1024);
  return value
    .replace(/(^|[\s("'\x60])(?:file:\/\/|[a-z]:[\\/]|\\\\[^\\\s]+\\)[^\s<>"]+/gi, '$1[本机路径]')
    .replace(/(?:sk-[a-zA-Z0-9_-]{15,}|Bearer\s+[a-zA-Z0-9._~-]{10,})/gi, '[已隐藏]');
}

const stages = ['new', 'learning', 'review', 'relearning'];
function library(raw) {
  requireValue(object(raw) && count(raw.revision) && Array.isArray(raw.decks) &&
    Array.isArray(raw.propositions) && object(raw.statistics));
  const propositions = new Map();
  for (const proposition of raw.propositions) {
    requireValue(object(proposition) && entityId(proposition.id) && !propositions.has(proposition.id) &&
      typeof proposition.archived === 'boolean' && Array.isArray(proposition.cues) &&
      object(proposition.schedule) && count(proposition.schedule.state) && proposition.schedule.state < stages.length);
    const { id, archived, name, cues, schedule } = proposition;
    const cards = [];
    const seen = new Set();
    for (const cue of cues) {
      requireValue(object(cue) && entityId(cue.id) && !seen.has(cue.id) &&
        (cue.deleted === undefined || typeof cue.deleted === 'boolean'));
      seen.add(cue.id);
      if (!cue.deleted) cards.push({ focus:cue.focus===true,id: cue.id, question: display(cue.question), answer: display(cue.answer) });
    }
    propositions.set(id, { id, name: display(name), dueNow:proposition.dueNow===true,archived, state: schedule.state, cards });
  }
  const deckIds = new Set();
  const used = new Set();
  const decks = raw.decks.map(deck => {
    requireValue(object(deck) && entityId(deck.id) && !deckIds.has(deck.id) &&
      Array.isArray(deck.propositionIds) && deck.propositionIds.every(entityId) &&
      count(deck.newLimit) && count(deck.newToday) && count(deck.due));
    deckIds.add(deck.id);
    // Old stores can retain membership references to a proposition removed from the graph.
    const ids = [...new Set(deck.propositionIds)].filter(id => propositions.has(id));
    ids.forEach(id => used.add(id));
    return { id: deck.id, name: display(deck.name), propositionIds: ids, due: deck.due,
      newToday: deck.newToday, newLimit: deck.newLimit };
  });
  const { states, due, activity } = raw.statistics;
  requireValue(exact(states, stages) && stages.every(stage => count(states[stage])));
  function days(rows, length, overdue = false) {
    requireValue(Array.isArray(rows) && rows.length === length);
    return rows.map((row, index) => {
      requireValue(exact(row, ['day', 'count']) && count(row.count) &&
        (overdue && index === 0 ? row.day === null :
          typeof row.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.day)));
      return { day: row.day, count: row.count };
    });
  }
  return { focusIncomplete:raw.focusIncomplete===true,revision: raw.revision, decks, propositions: [...used].map(id => propositions.get(id)),
    statistics: { states: Object.fromEntries(stages.map(stage => [stage, states[stage]])),
      due: days(due, 9, true), activity: days(activity, 14) } };
}

function next(raw) {
  requireValue(object(raw) && count(raw.remaining));
  if (raw.ticket === null) {
    requireValue((exact(raw, ['ticket', 'remaining']) || exact(raw, ['ticket', 'remaining', 'nextDue'])) &&
      raw.remaining === 0 && (!Object.hasOwn(raw, 'nextDue') ||
        (count(raw.nextDue) && raw.nextDue > 0 && raw.nextDue <= 8.64e15)));
    return raw.nextDue === undefined ? { ticket: null, remaining: 0 } :
      { ticket: null, remaining: 0, nextDue: raw.nextDue };
  }
  const { ticket } = raw;
  requireValue(exact(raw, ['ticket', 'remaining']) && raw.remaining > 0 &&
    exact(ticket, ['id', 'propositionId', 'cueId', 'question', 'propositionName']) &&
    uuid(ticket.id) && entityId(ticket.propositionId) && entityId(ticket.cueId));
  return { ticket: { id: ticket.id, question: display(ticket.question),
    propositionName: display(ticket.propositionName) }, remaining: raw.remaining };
}

function reveal(raw) {
  requireValue(exact(raw, ['answer', 'intervals']) && exact(raw.intervals, ['1', '2', '3', '4']));
  const intervals = [1, 2, 3, 4].map(key => raw.intervals[key]);
  requireValue(intervals.every(count));
  return { answer: display(raw.answer), intervals };
}

// The original desktop keeps the schedule, version checks, and durable request receipts.
// Retain only enough adapter state to bind that desktop ticket to its authorized device.
const tickets = new Map();
const ticketLifetime = 2 * 60 * 60_000;

async function run(op, args, { json, signal, deviceId } = {}) {
  requireValue(typeof json === 'function' && entityId(deviceId), 'invalid');
  requireValue(!signal?.aborted, 'closed');
  const now = Date.now();
  for (const [key, ticket] of tickets) if (ticket.expires <= now && !ticket.pending) tickets.delete(key);
  async function call(operation, input, errorCode = 'unavailable') {
    const body = { operation, input };
    requireValue(permit(route, 'POST', body), 'invalid');
    let envelope;
    try { envelope = await json(route, body); }
    catch { requireValue(false, signal?.aborted ? 'closed' : errorCode); }
    requireValue(exact(envelope, ['result']), errorCode);
    return envelope.result;
  }
  async function subjects() {
    const names = await call('wrong-subjects', {});
    requireValue(Array.isArray(names) && names.every(subjectName));
    return [...new Set(names)];
  }
  async function selection() {
    requireValue((exact(args, ['subject']) || (exact(args, ['subject', 'deckId']) && entityId(args.deckId))) &&
      subjectName(args.subject), 'invalid');
    const { subject, deckId } = args;
    requireValue((await subjects()).includes(subject), 'stale');
    const scope = deckId ? { deckIds: [deckId] } : {};
    const result = await call('wrong-selection', { subject, ...scope });
    requireValue(exact(result, ['propositionIds', 'generateIds', 'reviewIds', 'stats', 'unmatched']) &&
      ids(result.propositionIds) && ids(result.generateIds) && ids(result.reviewIds));
    const { stats, unmatched, reviewIds } = result;
    const keys = ['negativeAttempts', 'matchedAttempts', 'unmatchedAttempts', 'ambiguousAttempts', 'unavailableSessions'];
    requireValue(exact(stats, keys) && keys.every(key => stats[key] === null || count(stats[key])) &&
      unmatched === stats.unmatchedAttempts);
    const points = new Set(result.propositionIds);
    requireValue(reviewIds.every(id => points.has(id)));
    return { scope, reviewIds, stats, unmatched };
  }
  switch (op) {
    case 'flashQuiz':
    case 'flashQuizWrite': {
      const q=await call(op==='flashQuiz'?'word-quiz':'word-quiz-write',args,'stale');
      if(q===null)return null;
      requireValue(exact(q,['revision','listNumber','batchNumber','done','abCount','remaining','words'])&&
        [q.revision,q.listNumber,q.batchNumber,q.abCount,q.remaining].every(count)&&typeof q.done==='boolean'&&
        Array.isArray(q.words)&&q.words.length===25);
      return {...q,words:q.words.map(w=>{
        requireValue(exact(w,['number','word','choice','meaning','details'])&&count(w.number)&&['','a','b','known'].includes(w.choice));
        return {number:w.number,word:display(w.word),choice:w.choice,meaning:q.done?display(w.meaning):'',details:q.done?display(w.details):''};
      })};
    }
    case 'flashWrongSubjects':
      requireValue(exact(args, []), 'invalid');
      return subjects();
    case 'flashWrongSelection': {
      const { reviewIds, stats, unmatched } = await selection();
      return { reviewIds, stats, unmatched };
    }
    case 'flashLibrary':
      requireValue(exact(args, []), 'invalid');
      return library(await call('get-state', {}));
    case 'flashWrongNext':
    case 'flashNext': {
      let input;
      if (op === 'flashWrongNext') {
        const { scope, reviewIds } = await selection();
        if (!reviewIds.length) return { ticket: null, remaining: 0 };
        input = { ...scope, propositionIds: reviewIds };
      } else {
        const has=Object.hasOwn(args,'cueIds')
        const keys=has?['cueIds']:[]
        requireValue((exact(args,keys)||(exact(args,[...keys,'deckId'])&&entityId(args.deckId)))&&(!has||ids(args.cueIds)),'invalid')
        const state=library(await call('get-state',{}))
        const members=new Set(state.decks.filter(d=>!args.deckId||d.id===args.deckId).flatMap(d=>d.propositionIds))
        const chosen=new Set(args.cueIds),cueIds=[],propositionIds=[]
        for(const p of state.propositions){
          if(p.archived||!members.has(p.id))continue
          const pick=p.cards.filter(c=>has?chosen.has(c.id):c.focus)
          if(pick.length){propositionIds.push(p.id);cueIds.push(...pick.map(c=>c.id))}
        }
        if(!cueIds.length)return {ticket:null,remaining:0}
        input={...(args.deckId?{deckIds:[args.deckId]}:{}),propositionIds,cueIds};
      }
      requireValue(tickets.size < 4096, 'busy');
      const raw = await call('next-review', input);
      const result = next(raw);
      if (result.ticket) {
        if(input.cueIds)requireValue(input.cueIds.includes(raw.ticket.cueId));
        if (op === 'flashWrongNext') requireValue(input.propositionIds.includes(raw.ticket.propositionId));
        requireValue(tickets.size < 4096 && !tickets.has(result.ticket.id), 'busy');
        tickets.set(result.ticket.id, { deviceId, expires: now + ticketLifetime, revealed: false });
      }
      return result;
    }
    case 'flashReveal': {
      requireValue(exact(args, ['ticketId']) && uuid(args.ticketId), 'invalid');
      const ticket = tickets.get(args.ticketId);
      requireValue(ticket?.deviceId === deviceId && !ticket.attempt, 'stale');
      const result = reveal(await call('reveal-review', args));
      ticket.revealed = true;
      return result;
    }
    case 'flashRate': {
      requireValue(exact(args, ['ticketId', 'rating', 'requestId']) && uuid(args.ticketId) &&
        rating(args.rating) && uuid(args.requestId), 'invalid');
      const ticket = tickets.get(args.ticketId);
      requireValue(ticket?.deviceId === deviceId && ticket.revealed, 'stale');
      if (ticket.attempt) {
        requireValue(ticket.attempt.rating === args.rating && ticket.attempt.requestId === args.requestId, 'conflict');
        if (ticket.saved) return { ok: true };
      }
      requireValue(!ticket.pending, 'busy');
      ticket.attempt = { rating: args.rating, requestId: args.requestId };
      ticket.pending = true;
      try {
        const result = await call('rate-review', args, 'unknown');
        requireValue(exact(result, ['ok']) && result.ok === true, 'unknown');
        ticket.saved = true;
        return { ok: true };
      } finally {
        ticket.pending = false;
      }
    }
    default:
      requireValue(false, 'unsupported');
  }
}

const writes = Object.freeze(['flashRate','flashQuizWrite']);
module.exports = { ops, writes, run, permit };
