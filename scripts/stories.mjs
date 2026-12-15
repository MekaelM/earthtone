// Follows the day's most widely told stories: which countries' outlets picked them up, when, and in what words.
import { rate } from './events.mjs';
import { dot, toneOf } from './model.mjs';
import { outletCountry } from './outlets.mjs';

const SAME_STORY = 0.68;  // stricter than grouping events, because one wrong match puts a country on the map
const CORE = 0.76;
const SAME_SEED = 0.5;    // two stories this alike are told once
const SEEDS = 160, STORIES = 12, COUNTRIES = 6;

const key = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 40);
const alike = (a, b) => key(a) === key(b);

function centreOf(vectors) {
  const sum = new Float64Array(vectors[0]?.length ?? 0);
  for (const v of vectors) for (let i = 0; i < sum.length; i++) sum[i] += v[i];
  const size = Math.hypot(...sum) || 1;
  return sum.map((v) => v / size);
}

// For the daily video: the clearest plain English headline, a second one that adds something, and where it happened.
const wordsOf = (t) => new Set(t.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
const shared = (a, b) => { const x = wordsOf(a), y = wordsOf(b); return [...x].filter((w) => y.has(w)).length / Math.max(1, Math.min(x.size, y.size)); };
const VAGUE = /\?|[|…]|\.\.\.|\blive\b|\bopinion\b|\bwatch\b|\banalysis\b|\bexplain|\bnews\b|what we know|here's|\bhow\b|\bwhy\b|\bwhat\b|\beditorial\b|\bprospects\b|\bpolitics\b|\blessons\b|\bchallenges?:|\ball about\b|\bsecret\b|\bbehind\b|\bmust\b|\bshould\b|\bhighlights\b|\bor no\b|\bcan avoid\b|\bcould\b|\bmyth\b|\btruth\b|\breally\b|\bother\b|\bphotos?\b|\bvideo\b/i;
// Reports something that happened, rather than somebody's view of it.
// Two counts of the same thing from different hours would look like a mistake side by side.
const counts = (t) => new Set(t.match(/(?<![\w.,])\d[\d,.]*(?!\w)/g) ?? []);
const disagree = (a, b) => { const x = counts(a), y = counts(b); return x.size > 0 && y.size > 0 && ![...x].some((n) => y.has(n)); };
const FACT = /\d|\b(kill|dead|die|injur|hurt|arrest|charge|jail|sentence|convict|sign|agree|announce|appoint|name|elect|win|won|resign|quit|sack|fine|ban|block|reject|approve|pass|vote|launch|fire|strike|struck|attack|hit|bomb|intercept|seize|capture|release|free|pardon|sever|cut|suspend|impose|lift|raise|lower|close|open|start|begin|began|end|stage|hold|meet|met|visit|warn|condemn|rebuke|accuse|claim|deny|denies|order|plan|expel|evacuat|collapse|crash|collide|explode|erupt|flood|rescue|sue|rule|delay|cancel|strengthen|adopt|says?|get|gets)(s|es|ed|d|ned|ing|ies)?\b/i;
const ENGLISH = /\b(the|of|to|in|on|for|and|with|after|over|from|at|as|by|is|are|says?|signs?|will|first|including|people|president|minister|government|killed|deal|war|new|against|following)\b/i; // some headlines slip past the language check
const clarity = (t) => -(VAGUE.test(t) ? 0.3 : 0) - (/[:;]/.test(t) ? 0.06 : 0) - (/^['"‘“]/.test(t) ? 0.05 : 0) - (t.length < 35 || t.length > 90 ? 0.12 : 0) - (/\p{Lu}{5,}/u.test(t) ? 0.05 : 0) - (/[.!]/.test(t.slice(0, -1).replace(/\b(U\.S|U\.N|U\.K|St|Mr|Dr|\d)\./g, '')) ? 0.1 : 0);
function briefOf(near, middle, pool) {
  const inEnglish = (list) => list.filter((x) => !x.r.lang && ENGLISH.test(x.r.title) && FACT.test(x.r.title) && !VAGUE.test(x.r.title)).map((x) => ({ ...x, good: dot(x.r.vector, middle) + clarity(x.r.title) })).sort((a, b) => b.good - a.good);
  let said = inEnglish(near);
  const named = new Map();
  for (const { r } of near) for (const c of r.countries) named.set(c, (named.get(c) ?? 0) + 1);
  const home = [...named].sort((a, b) => b[1] - a[1])[0]?.[0];
  // Told mostly in other languages: look a little wider for English headlines about the same country.
  if (!said[0]) {
    const stems = (t) => new Set((t.toLowerCase().match(/\p{L}{5,}/gu) ?? []).map((w) => w.slice(0, 5)));
    const local = pool.filter((x) => !x.r.lang && x.r.countries.includes(home)), common = new Map(), topic = new Map();
    const titles = new Set(local.map((x) => x.r.title)); // each headline once, however many outlets ran it
    for (const t of titles) for (const w of stems(t)) common.set(w, (common.get(w) ?? 0) + 1);
    for (const x of near) if (!x.r.lang) for (const w of stems(x.r.title)) topic.set(w, (topic.get(w) ?? 0) + 1);
    // They must share a word with the story, other than the country's own name.
    const wide = local.filter((x) => dot(x.r.vector, middle) > 0.5 && [...stems(x.r.title)].some((w) => topic.has(w) && common.get(w) < titles.size * 0.7)), times = new Map();
    const newest = wide.reduce((m, x) => Math.max(m, x.r.at), 0);
    for (const { r } of wide) times.set(r.title, (times.get(r.title) ?? 0) + 1);
    // Being further out, these are judged on how many outlets ran them and on whether they give facts.
    said = inEnglish(wide).map((x) => ({ ...x, good: x.good + Math.min(0.2, 0.04 * Math.log2(times.get(x.r.title))) + (/\d/.test(x.r.title) ? 0.12 : 0) - Math.min(0.1, (newest - x.r.at) / 864e6) })).sort((a, b) => b.good - a.good);
  }
  const main = said[0]?.r;
  if (!main) return null;
  const extra = said.filter((x) => shared(x.r.title, main.title) < 0.6 && !disagree(x.r.title, main.title) && x.r.outlet !== main.outlet).map((x) => ({ ...x, good: x.good - 0.2 * shared(x.r.title, main.title) + (/\d/.test(x.r.title) ? 0.06 : 0) })).sort((a, b) => b.good - a.good)[0]?.r;
  const places = [...named].sort((a, b) => b[1] - a[1]).filter(([, n], i, all) => n >= all[0][1] * 0.4).slice(0, 2).map(([code]) => code);
  const pick = (r) => ({ title: r.title.replace(/^(first thing|breaking|update|just in|exclusive)\s*:\s*/i, ''), outlet: r.outlet, url: r.url });
  return { ...pick(main), ...(extra && { extra: pick(extra) }), places };
}

/** rows: the last 24 hours. today: events per country, already rated. Gives the stories told in the most countries, and which countries were quiet on them. */
export async function followStories(rows, today, weights, spare) {
  // Only headlines that name a country and come from an outlet whose home is certain.
  const told = rows.filter((r) => !r.home).map((r) => ({ r, from: outletCountry(r.outlet) })).filter((x) => x.from);
  await rate(told.map((x) => x.r), weights);
  const pool = told.filter((x) => x.r.mood);

  const seeds = [];
  for (const e of [...today.values()].flat().filter((e) => !e.home).sort((a, b) => b.outlets - a.outlets)) {
    if (seeds.some((s) => dot(s.vector, e.vector) > SAME_SEED)) continue;
    seeds.push(e);
    if (seeds.length === SEEDS) break;
  }

  const begins = rows.reduce((m, r) => Math.min(m, r.at), Infinity);
  const stories = seeds.map((seed) => {
    const firsts = new Map();
    // Two passes: find the story, then keep only headlines close to its centre, which drops look-alikes.
    const rough = pool.filter((x) => dot(x.r.vector, seed.vector) > SAME_STORY);
    const middle = centreOf(rough.map((x) => x.r.vector));
    const near = rough.filter((x) => dot(x.r.vector, middle) > CORE).sort((a, b) => a.r.at - b.r.at);
    const name = near.filter((x) => !x.r.lang).reduce((a, b) => (!a || dot(b.r.vector, middle) > dot(a.r.vector, middle) ? b : a), null)?.r ?? seed;
    for (const { r, from } of near) {
      const known = firsts.get(from);
      if (known) { known.outlets.add(r.outlet); known.tones.push(toneOf(weights, r.vector, r.title)); if (known.more.length < 2 && ![known, ...known.more].some((m) => alike(m.title, r.title))) known.more.push({ title: r.title, url: r.url, outlet: r.outlet, mood: r.mood, ...(r.lang && { lang: r.lang }) }); continue; }
      firsts.set(from, { from, at: r.at, title: r.title, url: r.url, outlet: r.outlet, mood: r.mood, ...(r.lang && { lang: r.lang }), outlets: new Set([r.outlet]), tones: [toneOf(weights, r.vector, r.title)], more: [] });
    }
    const path = [...firsts.values()].map(({ tones, more, ...f }) => ({ ...f, outlets: f.outlets.size, count: tones.length, tone: +(tones.reduce((a, b) => a + b) / tones.length).toFixed(2), ...(more.length && { more }) }));
    return {
      title: name.title, url: name.url, outlet: name.outlet, ...(name.lang && { lang: name.lang }), headlines: near.length,
      // Already told when our 24 hours began, so we can't say where it started.
      middle, titles: near.map((x) => x.r.title),
      running: path.length > 0 && path[0].at - begins < 45 * 60_000, brief: briefOf(near, middle, pool), path,
    };
  });
  const ranked = stories.filter((s) => s.path.length >= COUNTRIES).sort((a, b) => b.path.length - a.path.length);
  const blind = await blindSpots(ranked, rows, spare, weights);
  return { stories: ranked.slice(0, STORIES).map(({ middle, titles, ...s }) => s), blind };
}

const BIG = 12;          // countries that must have told a story before anyone can be called quiet on it
const LOOSE = 0.55;      // far looser than matching a story, so a country only counts as quiet when nothing comes near
const ENOUGH = 80;       // headlines a day, below which silence says nothing
const ENOUGH_SITES = 4;
const MANY = 100, HARDLY = 0.01; // with this many outlets, a story that one in a hundred ran was barely covered
const RARE = 0.005;      // a name in fewer headlines than this points to one story

/** For each big world story: the countries with plenty of news of their own, and no headline close to it. */
async function blindSpots(ranked, rows, spare, weights) {
  const local = new Map();
  for (const r of [...rows, ...spare]) { const from = outletCountry(r.outlet); if (!from) continue; if (!local.has(from)) local.set(from, []); local.get(from).push(r); }
  const read = new Map();
  for (const [code, list] of local) {
    const sites = new Set(list.map((r) => r.outlet)).size;
    if (list.length >= ENOUGH && sites >= ENOUGH_SITES) read.set(code, { headlines: list.length, sites });
  }
  const big = ranked.filter((s) => s.path.length >= BIG && s.brief), places = new Set(big.flatMap((s) => s.brief.places));
  // A rare name in common, such as "Raoni" or "JFK", is enough for a headline that is only loosely similar.
  const tokens = (t) => new Set((t.match(/[\p{Lu}][\p{L}\d-]{2,}/gu) ?? []).map((w) => w.toLowerCase().replace(/-.*/, '')));
  const inAll = new Map();
  for (const r of rows) for (const w of tokens(r.title)) inAll.set(w, (inAll.get(w) ?? 0) + 1);
  const namesOf = new Map(big.map((s) => {
    const heard = new Map();
    for (const t of s.titles) for (const w of tokens(t)) heard.set(w, (heard.get(w) ?? 0) + 1);
    return [s, new Set([...heard].filter(([w, n]) => n >= s.titles.length * 0.2 && inAll.get(w) < rows.length * RARE).map(([w]) => w))];
  }));
  const rare = new Set([...namesOf.values()].flatMap((n) => [...n]));
  // Headlines that name no country only matter when they share such a name, or their article mentions the place a story is about.
  for (const code of read.keys()) local.set(code, local.get(code).filter((r) => !r.about || r.about.some((c) => places.has(c)) || [...tokens(r.title)].some((w) => rare.has(w))));
  await rate([...read.keys()].flatMap((c) => local.get(c)), weights);
  const stories = big.map((s) => {
    const names = namesOf.get(s);
    // The headline on show can come from a wider search, so whatever is close to it counts as well.
    const shown = rows.find((r) => r.url === s.brief.url && r.vector)?.vector;
    const near = (r) => { const like = r.vector ? dot(r.vector, s.middle) : 0; return like > LOOSE || (shown && r.vector && dot(r.vector, shown) > LOOSE) || (like > 0.25 && [...tokens(r.title)].some((w) => names.has(w))); };
    const told = new Set([...s.path.map((p) => p.from), ...s.brief.places]), quiet = [], barely = {};
    for (const code of read.keys()) {
      if (s.brief.places.includes(code)) continue;
      const ran = new Set(local.get(code).filter(near).map((r) => r.outlet)).size, { sites } = read.get(code);
      if (!ran && !told.has(code)) quiet.push(code);
      else if (sites >= MANY && ran && ran <= sites * HARDLY) barely[code] = ran;
    }
    const main = s.path.reduce((n, p) => n + p.count, 0), tone = s.path.reduce((n, p) => n + p.tone * p.count, 0) / main;
    return { title: s.brief.title, url: s.brief.url, outlet: s.brief.outlet, places: s.brief.places, tone: +tone.toFixed(2), told: s.path.map((p) => [p.from, p.tone]), quiet, barely };
  });
  return { read: Object.fromEntries(read), stories };
}
