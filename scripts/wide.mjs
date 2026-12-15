// The wide view: every article GDELT reads, in every language it translates, boiled down to counts and tone.
// Headline ratings (model.mjs) decide a country's score. This adds how much is written about it, and by whom.
import { mentionsIn } from './places.mjs';
import { likelyCountry } from './outlets.mjs';

const HOUR = 3600_000;
const add = (box, key, tone) => { const v = (box[key] ??= [0, 0]); v[0]++; v[1] += tone; };

/** Boils one 15-minute file down to totals: { n, tone, langs, about, flow }. Tone values are sums. */
export function summarise(lines) {
  const s = { n: 0, tone: 0, langs: {}, about: {}, flow: {} };
  for (const col of lines) {
    const tone = parseFloat(col[15]);
    if (Number.isNaN(tone)) continue;
    s.n++; s.tone += tone;
    const lang = col[25]?.match(/srclc:(\w+)/)?.[1] ?? 'eng';
    s.langs[lang] = (s.langs[lang] ?? 0) + 1;
    const from = likelyCountry(col[3]);
    for (const code of mentionsIn(col[10] ?? '').keys()) {
      add(s.about, code, tone);
      if (from && from !== code) add(s.flow, `${from}>${code}`, tone);
    }
  }
  const round = (box) => { for (const v of Object.values(box)) v[1] = +v[1].toFixed(1); };
  s.tone = +s.tone.toFixed(1); round(s.about); round(s.flow);
  return s;
}

const timeOf = (name) => Date.UTC(name.slice(0, 4), name.slice(4, 6) - 1, name.slice(6, 8), name.slice(8, 10), name.slice(10, 12));

/** Files older than a day only keep their world totals, for the trend line. */
export function trimWide(files, now) {
  for (const [name, s] of Object.entries(files)) if (now - timeOf(name) > 24 * HOUR && s.flow) files[name] = { n: s.n, tone: s.tone };
  return files;
}

const FEW = 4; // fewer articles than this say nothing about a link between two countries

/** What the page needs from the last 24 hours, plus a week of world tone. */
export function wideView(files, now) {
  const about = {}, flow = {}, langs = {};
  let n = 0, tone = 0;
  const join = (into, from) => { for (const [k, v] of Object.entries(from)) { const t = (into[k] ??= [0, 0]); t[0] += v[0]; t[1] += v[1]; } };
  const points = new Map(), quarters = new Map();
  for (const [name, s] of Object.entries(files)) {
    const at = timeOf(name);
    if (now - at <= 24 * HOUR) { const q = quarters.get(at) ?? { feeds: 0, n: 0, tone: 0 }; q.feeds++; q.n += s.n; q.tone += s.tone; quarters.set(at, q); }
    if (at % (3 * HOUR) === 0) { const p = points.get(at) ?? { feeds: 0, n: 0, tone: 0 }; p.feeds++; p.n += s.n; p.tone += s.tone; points.set(at, p); }
    if (!s.flow || now - at > 24 * HOUR) continue;
    n += s.n; tone += s.tone;
    join(about, s.about); join(flow, s.flow);
    for (const [l, c] of Object.entries(s.langs)) langs[l] = (langs[l] ?? 0) + c;
  }
  const links = { about: {}, covers: {} };
  for (const [key, [count, sum]] of Object.entries(flow)) {
    if (count < FEW) continue;
    const [from, to] = key.split('>'), mean = +(sum / count).toFixed(2);
    (links.about[to] ??= []).push([from, count, mean]);
    (links.covers[from] ??= []).push([to, count, mean]);
  }
  for (const side of [links.about, links.covers]) for (const k of Object.keys(side)) side[k] = side[k].sort((a, b) => b[1] - a[1]).slice(0, 10);
  // The busiest routes, at most four per country so one giant doesn't hide the rest.
  const ends = {}, routes = [];
  for (const [key, [count, sum]] of Object.entries(flow).sort((a, b) => b[1][0] - a[1][0])) {
    const [from, to] = key.split('>');
    if ((ends[from] ?? 0) >= 4 || (ends[to] ?? 0) >= 4) continue;
    ends[from] = (ends[from] ?? 0) + 1; ends[to] = (ends[to] ?? 0) + 1;
    if (routes.push([from, to, count, +(sum / count).toFixed(2)]) === 36) break;
  }
  links.world = routes;
  // Only moments with both the English and the translated file, so every point is measured alike.
  const line = (map) => [...map].filter(([, p]) => p.feeds === 2).sort(([a], [b]) => a - b).map(([at, p]) => [at, +(p.tone / p.n).toFixed(2)]);
  return {
    world: { articles: n, languages: Object.keys(langs).length, tone: +(tone / n).toFixed(2) },
    about: Object.fromEntries(Object.entries(about).map(([k, [c, sum]]) => [k, { mentions: c, tone: +(sum / c).toFixed(2) }])),
    links,
    week: line(points), day: line(quarters),
  };
}
