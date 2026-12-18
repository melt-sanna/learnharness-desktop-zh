  // The activity calendar uses local midnight, independent of FSRS dayStart.
  register("daily-recaps", (input) => {
    const { year } = input;
    if (Reflect.ownKeys(input).length !== 1 || !Object.hasOwn(input, "year") ||
        !Number.isInteger(year) || year < 1970 || year > 9998) fail("Invalid recap year.");
    const s = store.get(), now = Date.now(), days = new Map(), seen = new Map();
    if (s.reviews.length > 1000000) fail("Review history too large.");
    const members = new Set(s.decks.flatMap(d => d.propositionIds));
    const live = new Map(graphNow().propositions.map(p => [p.id, p]));
    const names = new Map();
    function topic(id, cueId) {
      if (!members.has(id) || !Object.hasOwn(s.propositions, id)) return;
      const p = s.propositions[id];
      if (!names.has(id)) {
        const node = isLocal(p) ? p : live.get(id);
        const name = node?.name;
        const cues = new Set();
        if (node && !p.deleted && !node.deleted && !node.hidden && !node.private && node.visible !== false &&
            typeof name === "string" && name.length <= 512 &&
            !/[\\/@<>\x00-\x1f\x7f]|(?:token|secret|password|bearer|api[_-]?key|sk-|[a-z0-9_-]{24,})/i.test(name) &&
            !p.cues.some(c => c.question?.trim() === name.trim() || c.answer?.trim() === name.trim())) {
          for (const cue of p.cues) if (!cue.deleted) cues.add(cue.id);
        }
        names.set(id, { cues, name: cues.size ? Array.from(name.trim()).slice(0, 32).join("") : "" });
      }
      const entry = names.get(id);
      if (entry.cues.has(cueId)) return entry.name;
    }
    for (const row of s.reviews) {
      const { at, requestId, propositionId, cueId, rating, introduced } = row;
      if (!Number.isSafeInteger(at) || at < 0 || at > 8640000000000000 ||
          ![requestId, propositionId, cueId].every(v => typeof v === "string" && v.length && v.length <= 512) ||
          ![1, 2, 3, 4].includes(rating) || typeof introduced !== "boolean") fail("Invalid review history.");
      const prior = seen.get(requestId);
      if (prior) {
        if (prior.ticketId !== row.ticketId || prior.rating !== rating ||
            prior.propositionId !== propositionId || prior.cueId !== cueId) fail("Conflicting review history.");
        continue;
      }
      seen.set(requestId, row);
      const local = new Date(at);
      if (at > now || local.getFullYear() !== year) continue;
      const date = [year, String(local.getMonth()+1).padStart(2,"0"), String(local.getDate()).padStart(2,"0")].join("-");
      if (!days.has(date)) days.set(date, { date, reviews: 0, ids: new Set(), introduced: 0, ratingCounts: [0,0,0,0], names: new Map() });
      const day = days.get(date);
      day.reviews++;
      day.ids.add(propositionId);
      day.introduced += Number(introduced);
      day.ratingCounts[rating - 1]++;
      const name = topic(propositionId, cueId);
      if (name) day.names.set(name, (day.names.get(name) || 0) + 1);
    }
    return { year, days: [...days.values()].sort((a,b) => a.date.localeCompare(b.date))
      .map(({date, reviews, ids, introduced, ratingCounts, names}) => ({
        date, reviews, unique: ids.size, introduced, ratingCounts,
        topics: [...names].sort((a,b) => b[1]-a[1]).slice(0,8).map(([name,count]) => ({name,count})),
        more: Math.max(0, names.size - 8)
      })) };
  });
