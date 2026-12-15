// The searchable index behind "Ask": each country's most-covered events today, with the meaning of each headline as numbers.
import { writeFile } from 'node:fs/promises';
import { toneOf } from './model.mjs';

const PER_COUNTRY = 30;

export async function writeSearch(today, weights) {
  const items = [...today].flatMap(([code, events]) => events.filter((e) => !e.home).slice(0, PER_COUNTRY).map((e) => ({ code, e })));
  const size = items[0].e.vector.length, body = new Int8Array(items.length * size);
  items.forEach(({ e }, i) => body.set(Array.from(e.vector, (v) => Math.round(v * 127)), i * size));
  await writeFile('public/search.bin', body);
  await writeFile('public/search.json', JSON.stringify(items.map(({ code, e: { title, url, outlet, lang, outlets, vector } }) => ({ code, title, url, outlet, tone: toneOf(weights, vector, title), outlets, ...(lang && { lang }) }))));
}
