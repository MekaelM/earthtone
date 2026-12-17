// Turns a pile of headlines into rated events and a score for every country.
import { COUNTRIES } from './countries.mjs';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { embed, dot, moodOf, manyKilled } from './model.mjs';
import { outletCountry } from './outlets.mjs';

const SAME_EVENT = 0.62;   // how alike two headlines must be to count as one event
const PER_COUNTRY = 120;   // headlines examined per country
const OTHER_LANGUAGES = 40; // of which at least this many non-English, where they exist
const EVENTS_USED = 10;    // events that decide the score
// A severe event counts eight times as much as an ordinary one, a tense one three times.
const SEVERITY = { 1: 1, 2: 1, 3: 1, 4: 3, 5: 8 };
// When several outlets carry an event, link to one of these if possible.
const PREFERRED = /(^|\.)(reuters|apnews|bbc|theguardian|aljazeera|dw|france24|npr|cnn|cbsnews|nbcnews|abcnews|euronews|politico|rnz|abc|cbc|channelnewsasia|straitstimes|thehindu|africanews|allafrica|premiumtimesng|dailymaverick|japantimes|kyivindependent|balkaninsight|timesofisrael|thenationalnews|aa|yna|swissinfo)\.(com|org|co\.uk|net|co\.nz|net\.au|ca|ng|co\.za|co\.jp|com\.tr|co\.kr|ch)$/;

/** Importance of one event: severity, times a gentle boost for wide coverage. */
export const weightOf = (e) => SEVERITY[e.mood] * Math.log2(1 + e.outlets);

// Every country starts with a little weight at "mixed", so one lone story can't decide its score.
const START = 8;
export function scoreOf(events) {
  const total = events.reduce((s, e) => s + weightOf(e), START);
  return +(events.reduce((s, e) => s + e.mood * weightOf(e), 3 * START) / total).toFixed(1);
}

/** Identical headlines become one row that remembers every outlet. */
function merge(rows) {
  const byTitle = new Map();
  for (const r of rows) {
    const key = r.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const m = byTitle.get(key);
    if (!m) byTitle.set(key, { ...r, first: r.at, outlets: new Set([r.outlet]) });
    else {
      m.outlets.add(r.outlet);
      m.at = Math.max(m.at, r.at); m.first = Math.min(m.first, r.at);
      if (PREFERRED.test(r.outlet) && !PREFERRED.test(m.outlet)) Object.assign(m, { url: r.url, outlet: r.outlet, title: r.title });
    }
  }
  return [...byTitle.values()].sort((a, b) => b.outlets.size - a.outlets.size || b.at - a.at);
}

export function groupEvents(items) {
  const groups = [];
  for (const it of items) {
    let best = null, like = SAME_EVENT;
    for (const g of groups) { const s = dot(it.vector, g.lead.vector); if (s > like) { like = s; best = g; } }
    if (best) best.items.push(it); else groups.push({ lead: it, items: [it] });
  }
  return groups.map(({ lead, items: all }) => {
    const moods = all.map((i) => i.mood).sort((a, b) => a - b);
    const english = all.filter((i) => !i.lang);
    const show = english.find((i) => PREFERRED.test(i.outlet)) ?? (lead.lang && english[0]) ?? lead;
    const outlets = new Set(all.flatMap((i) => [...i.outlets]));
    return {
      title: show.title, url: show.url, outlet: show.outlet, ...(show.lang && { lang: show.lang }), at: Math.max(...all.map((i) => i.at)), first: Math.min(...all.map((i) => i.first ?? i.at)),
      // Severe if at least a fifth of its headlines are; otherwise the middle rating,
      // so one odd headline can't swing it.
      mood: moods.filter((m) => m === 5).length >= moods.length / 5 ? 5 : moods[Math.floor(moods.length / 2)],
      outlets: outlets.size, vector: show.vector, items: all, home: all.every((i) => i.home),
    };
  }).sort((a, b) => b.outlets - a.outlets || b.mood - a.mood || b.at - a.at);
}

/** One headline per outlet country, so readers can compare how places told the same story. */
export function anglesOf(event, limit = 6) {
  const picked = new Map();
  const add = (it, from) => { if (from && !picked.has(from) && it.title !== event.title) picked.set(from, { from, title: it.title, url: it.url, outlet: it.outlet, mood: it.mood, ...(it.lang && { lang: it.lang }) }); };
  for (const it of event.items) if (it.lang) add(it, outletCountry(it.outlet)); // other languages first
  for (const it of event.items) add(it, outletCountry(it.outlet));
  return picked.size >= 2 ? [...picked.values()].slice(0, limit) : [];
}

// headline -> { vector, mood }. Kept on disk between runs, so each update only rates headlines it hasn't seen.
const rated = new Map(), used = new Set();
const CACHE = 'data/ratings.bin', SIZE = 384;
const versionOf = (weights) => createHash('sha1').update(JSON.stringify(weights) + moodOf + manyKilled).digest('hex');

export async function loadRatings(weights) {
  const file = await readFile(CACHE).catch(() => null);
  if (!file) return;
  const size = file.readUInt32LE(0), head = JSON.parse(file.subarray(4, 4 + size));
  if (head.version !== versionOf(weights)) return; // the model changed: rate everything again
  head.titles.forEach((title, i) => {
    const small = new Int8Array(file.buffer, file.byteOffset + 4 + size + i * SIZE, SIZE);
    rated.set(title, { vector: Float32Array.from(small, (v) => v / 127), mood: head.moods[i] });
  });
}
export async function saveRatings(weights) {
  const titles = [...used], body = new Int8Array(titles.length * SIZE);
  titles.forEach((t, i) => body.set(Array.from(rated.get(t).vector, (v) => Math.round(v * 127)), i * SIZE));
  const head = Buffer.from(JSON.stringify({ version: versionOf(weights), titles, moods: titles.map((t) => rated.get(t).mood) }));
  const size = Buffer.alloc(4); size.writeUInt32LE(head.length);
  await writeFile(CACHE, Buffer.concat([size, head, Buffer.from(body.buffer)]));
}

export async function rate(items, weights) {
  const fresh = [...new Set(items.map((i) => i.title))].filter((t) => !rated.has(t));
  if (fresh.length) {
    const vectors = await embed(fresh);
    fresh.forEach((t, i) => rated.set(t, { vector: vectors[i], mood: moodOf(weights, vectors[i], t) }));
  }
  for (const it of items) { used.add(it.title); Object.assign(it, rated.get(it.title)); }
}

/** Events per country from a list of headlines. Each country's most-covered events come first. */
export async function eventsByCountry(rows, weights) {
  const lists = new Map(COUNTRIES.map((c) => [c.code, []]));
  for (const r of rows) for (const c of r.countries) lists.get(c)?.push(r);
  for (const [code, list] of lists) {
    const named = merge(list.filter((r) => !r.home));
    const other = named.filter((r) => r.lang).slice(0, OTHER_LANGUAGES);
    const picked = [...new Set([...named.slice(0, PER_COUNTRY), ...other])];
    // National outlets fill in where few headlines name the country.
    if (picked.length < 15) picked.push(...merge(list.filter((r) => r.home)).slice(0, 25));
    lists.set(code, picked);
  }
  await rate([...new Set([...lists.values()].flat())], weights);
  return new Map([...lists].map(([code, list]) => [code, groupEvents(list.filter((i) => i.mood))]));
}

export const top = (events) => events.slice(0, EVENTS_USED);
