// Flags countries whose news is suddenly far tenser than their normal, then checks whether it stayed that way.
// The rule was fixed before it was first tested, and every flag counts, right or wrong.
export const RULE = { lookBack: 14, atLeast: 5, jump: 0.5, spread: 1.5, ahead: 3, held: 0.3, events: 5 };

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

/** A country's normal over the two weeks before, or null if there is too little news to say. */
function normal(days, dates, i, code) {
  const past = dates.slice(Math.max(0, i - RULE.lookBack), i).map((d) => days[d][code]).filter((x) => x && x[1] >= RULE.events).map((x) => x[0]);
  if (i < 7 || past.length < RULE.atLeast) return null;
  const usual = mean(past);
  return { usual, limit: usual + Math.max(RULE.jump, RULE.spread * Math.sqrt(mean(past.map((v) => (v - usual) ** 2)))) };
}

/**
 * days: every finished day's scores. now: the last 24 hours, from the same eight samples.
 * full: the last 24 hours from every headline. A live flag needs both, so one odd sample can't raise it.
 */
export function warnings(days, now, full) {
  const dates = Object.keys(days).sort(), codes = new Set(dates.flatMap((d) => Object.keys(days[d])));
  const flags = [], everyone = { tested: 0, held: 0 }, live = [];
  for (const code of codes) {
    let quietUntil = 0;
    dates.forEach((date, i) => {
      const n = normal(days, dates, i, code), today = days[date][code];
      if (!n || !today || today[1] < RULE.events) return;
      const next = dates.slice(i + 1, i + 1 + RULE.ahead).map((d) => days[d][code]?.[0]).filter(Boolean);
      const after = next.length === RULE.ahead ? mean(next) : null;
      const held = after === null ? null : after >= n.usual + RULE.held;
      if (held !== null) { everyone.tested++; everyone.held += held; }
      if (today[0] < n.limit || i < quietUntil) return;
      quietUntil = i + 1 + RULE.ahead; // one jump is one flag, not one a day
      // Too little news in the days after can leave a flag without an answer.
      const result = held === null ? (i + RULE.ahead < dates.length ? 'unknown' : 'open') : held ? 'held' : 'faded';
      flags.push({ code, date, usual: +n.usual.toFixed(1), score: today[0], result, ...(after && { after: +after.toFixed(1) }) });
    });
    const n = normal(days, dates, dates.length, code), today = now[code];
    if (n && today && today[1] >= RULE.events && today[0] >= n.limit && full[code] >= n.limit) live.push({ code, usual: +n.usual.toFixed(1), score: today[0] });
  }
  const tested = flags.filter((f) => f.result === 'held' || f.result === 'faded'), held = tested.filter((f) => f.result === 'held').length;
  const percent = (a, b) => (b ? Math.round((100 * a) / b) : null);
  return {
    live: live.sort((a, b) => b.score - b.usual - (a.score - a.usual)),
    flags: flags.sort((a, b) => b.date.localeCompare(a.date) || b.score - b.usual - (a.score - a.usual)),
    record: { from: dates[0], to: dates.at(-1), tested: tested.length, held, percent: percent(held, tested.length), usualPercent: percent(everyone.held, everyone.tested), countryDays: everyone.tested },
  };
}
