// Compares the model with a person's ratings from /label: npm run agreement
import { readFile, writeFile } from 'node:fs/promises';
import { embed, moodOf } from '../scripts/model.mjs';

const at = (p) => new URL(p, import.meta.url);
const items = JSON.parse(await readFile(at('human.json'), 'utf8').catch(() => '[]')).filter((x) => x.mood !== null);
if (items.length < 50) {
  console.log(`Only ${items.length} headlines rated. Rate at least 50 at http://localhost:4173/label first.`);
  process.exit(1);
}
const { weights } = JSON.parse(await readFile(at('../model/mood.json'), 'utf8'));
const vectors = await embed(items.map((x) => x.title));
const guesses = items.map((x, i) => moodOf(weights, vectors[i], x.title));
const pairs = items.map((x, i) => [x.mood, guesses[i]]);
const news = pairs.filter(([person]) => person > 0);
const percent = (n) => Math.round((100 * n) / news.length);
const report = {
  headlines: items.length, notNews: items.length - news.length,
  exactPercent: percent(news.filter(([a, b]) => a === b).length),
  withinOnePercent: percent(news.filter(([a, b]) => b > 0 && Math.abs(a - b) <= 1).length),
  // What you would score by always answering "mixed". The model should beat this.
  alwaysMixedExactPercent: percent(news.filter(([a]) => a === 3).length),
};
console.log(report);
console.log('Rows are your rating, columns the model (0 to 5):');
for (let a = 0; a <= 5; a++) console.log(a, [0, 1, 2, 3, 4, 5].map((b) => String(pairs.filter(([x, y]) => x === a && y === b).length).padStart(4)).join(''));
await writeFile(at('../model/agreement.json'), JSON.stringify(report));
console.log('Saved. The page shows this after its next update.');
