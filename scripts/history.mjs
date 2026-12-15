// Daily scores, kept in history.json so moods can be followed over time.
import { readFile, writeFile } from 'node:fs/promises';
import { eventsByCountry, scoreOf, weightOf, top } from './events.mjs';
import { sampled, feeds } from './collect.mjs';

const DAY = 24 * 3600_000;
const FILE = 'history.json', LEADS = 'leads.json';
const ENOUGH = 5; // fewer events than this is too little news to compare

/**
 * One day, always from the same eight files. scores: { CN: [4.2, 10], ... }, score and number of events.
 * leads: the one event that weighed most on each score, so a past day can explain itself.
 */
export async function dayFrom(rows, weights) {
  const events = [...await eventsByCountry(rows.filter((r) => sampled(r.at)), weights)].filter(([, e]) => e.length);
  return {
    scores: Object.fromEntries(events.map(([code, e]) => [code, [scoreOf(top(e)), top(e).length]])),
    leads: Object.fromEntries(events.map(([code, e]) => {
      const { title, url, outlet, outlets, mood, lang } = top(e).reduce((a, b) => (weightOf(b) > weightOf(a) ? b : a));
      return [code, { title, url, outlet, outlets, mood, ...(lang && { lang }) }];
    })),
  };
}

export const loadHistory = () => readFile(FILE, 'utf8').then((t) => ({ tone: {}, ...JSON.parse(t) }), () => ({ days: {}, tone: {} }));
export async function saveHistory(history) {
  const inOrder = (o) => Object.entries(o).sort(([a], [b]) => a.localeCompare(b));
  // One day per line, so the file stays readable and each day is a one-line change.
  await writeFile(FILE, `{"tone":${JSON.stringify(Object.fromEntries(inOrder(history.tone)))},\n"days":{\n${inOrder(history.days).map(([d, s]) => `"${d}":${JSON.stringify(s)}`).join(',\n')}\n}}\n`);
}

export const loadLeads = () => readFile(LEADS, 'utf8').then(JSON.parse, () => ({}));
export async function saveLeads(leads) {
  const recent = Object.entries(leads).sort(([a], [b]) => a.localeCompare(b)).slice(-30);
  await writeFile(LEADS, `{\n${recent.map(([d, s]) => `"${d}":${JSON.stringify(s)}`).join(',\n')}\n}\n`);
}

/** Average tone of all world news on one day, from the same sixteen files every day. */
export function dayTone(wide, start) {
  const files = Array.from({ length: 8 }, (_, i) => feeds(start + (i * DAY) / 8)).flat().map((f) => wide[f]).filter(Boolean);
  if (files.length < 15) return null;
  return +(files.reduce((s, f) => s + f.tone, 0) / files.reduce((s, f) => s + f.n, 0)).toFixed(2);
}

/** Adds any finished day (UTC) that the rolling week of headlines fully covers. */
export async function updateHistory(rows, wide, weights, now) {
  const history = await loadHistory(), leads = await loadLeads();
  const midnight = Math.floor(now / DAY) * DAY;
  let added = 0;
  for (let start = midnight - 6 * DAY; start < midnight; start += DAY) {
    const date = new Date(start).toISOString().slice(0, 10);
    if (history.days[date] && history.tone[date] !== undefined && leads[date]) continue;
    const day = rows.filter((r) => r.at >= start && r.at < start + DAY && sampled(r.at));
    if (new Set(day.map((r) => r.at)).size < 8) continue; // part of the day is missing
    const tone = dayTone(wide, start);
    if (tone === null) continue;
    const { scores, leads: lead } = await dayFrom(day, weights);
    history.days[date] = scores; leads[date] = lead;
    history.tone[date] = tone;
    added++;
  }
  if (added) { await saveHistory(history); await saveLeads(leads); }
  const recent = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)).slice(-30));
  return { days: recent(history.days), tone: recent(history.tone), leads: recent(leads), all: history.days };
}

/** Countries whose last 24 hours differ most from their average over the seven days before. */
export function changesSince(history, now) {
  const before = Object.values(history.days).slice(-7);
  return Object.entries(now).flatMap(([code, [score, events]]) => {
    const usual = before.map((d) => d[code]).filter((d) => d && d[1] >= ENOUGH).map((d) => d[0]);
    if (events < ENOUGH || usual.length < 4) return [];
    const average = usual.reduce((a, b) => a + b) / usual.length;
    return [{ code, score, usual: +average.toFixed(1), change: +(score - average).toFixed(1) }];
  }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
}
