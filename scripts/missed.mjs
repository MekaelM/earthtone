// Once a day, keeps the world stories that the most countries' news left out, for the weekly recap.
import { readFile, writeFile } from 'node:fs/promises';

const BIG = 20; // countries that told a story, below which it is hardly world news
const DAY = 24 * 3600_000, FILE = 'missed.json';
const LATE = 3 * 3600_000; // blind spots cover the last 24 hours, so soon after midnight they describe the day that just ended

/** The day's three stories with the most quiet countries. "judged" is how many countries could be called quiet or not. */
export function mostMissed({ read, stories }) {
  return stories.map((s) => ({ title: s.title, url: s.url, outlet: s.outlet, places: s.places, told: s.told.length, quiet: s.quiet.length, judged: Object.keys(read).filter((c) => !s.places.includes(c)).length }))
    .filter((s) => s.quiet && s.told >= BIG).sort((a, b) => b.quiet / b.judged - a.quiet / a.judged || b.told - a.told).slice(0, 3);
}

export async function keepMissed(blind, now) {
  const days = await readFile(FILE, 'utf8').then(JSON.parse, () => ({}));
  const midnight = Math.floor(now / DAY) * DAY, date = new Date(midnight - DAY).toISOString().slice(0, 10);
  if (!days[date] && now - midnight < LATE) {
    days[date] = mostMissed(blind);
    const recent = Object.entries(days).sort(([a], [b]) => a.localeCompare(b)).slice(-30);
    await writeFile(FILE, `{\n${recent.map(([d, s]) => `"${d}":${JSON.stringify(s)}`).join(',\n')}\n}\n`);
    return Object.fromEntries(recent);
  }
  return days;
}
