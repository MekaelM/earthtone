// Learns the mood weights from labels.json, and reports how well they do on
// headlines held back from training. Run with `npm run train`.
import { readFile, writeFile } from 'node:fs/promises';
import { embed, dot, probabilities, moodOf } from '../scripts/model.mjs';

const at = (p) => new URL(p, import.meta.url);
const labels = JSON.parse(await readFile(at('labels.json'), 'utf8'));
const X = await embed(labels.map((l) => l.title));
const y = labels.map((l) => l.mood);
const CLASSES = 6, FOLDS = 10;

function train(rows) {
  const d = X[0].length, n = rows.length;
  const W = Array.from({ length: CLASSES }, () => new Array(d + 1).fill(0));
  const count = new Array(CLASSES).fill(0);
  rows.forEach((i) => count[y[i]]++);
  for (let step = 0; step < 400; step++) {
    const G = W.map(() => new Float64Array(d + 1));
    for (const i of rows) {
      const p = probabilities(W, X[i]);
      const balance = Math.sqrt(n / (CLASSES * count[y[i]])); // rare moods still matter
      for (let k = 0; k < CLASSES; k++) {
        const err = ((p[k] - (y[i] === k ? 1 : 0)) * balance) / n;
        for (let j = 0; j < d; j++) G[k][j] += err * X[i][j];
        G[k][d] += err;
      }
    }
    for (let k = 0; k < CLASSES; k++) for (let j = 0; j <= d; j++) W[k][j] -= 2 * (G[k][j] + (j < d ? 0.001 * W[k][j] : 0));
  }
  return W;
}

// Headlines about the same event share a fold, so the test never sees a near copy.
const parent = labels.map((_, i) => i);
const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
for (let i = 0; i < X.length; i++) for (let j = 0; j < i; j++) if (dot(X[i], X[j]) > 0.6) parent[root(i)] = root(j);
const fold = labels.map((_, i) => (root(i) * 7919) % FOLDS);
const all = labels.map((_, i) => i);

const t = { news: 0, exact: 0, near: 0, severe: 0, severeSeen: 0, junk: 0, junkCaught: 0, newsDropped: 0 };
for (let f = 0; f < FOLDS; f++) {
  const W = train(all.filter((i) => fold[i] !== f));
  for (const i of all.filter((i) => fold[i] === f)) {
    const guess = moodOf(W, X[i], labels[i].title);
    if (y[i] === 0) { t.junk++; t.junkCaught += guess === 0; continue; }
    if (guess === 0) { t.newsDropped++; continue; }
    t.news++;
    t.exact += guess === y[i];
    t.near += Math.abs(guess - y[i]) <= 1;
    if (y[i] === 5) { t.severe++; t.severeSeen += guess >= 4; }
  }
}
const report = {
  headlines: labels.length,
  exactPercent: Math.round((100 * t.exact) / t.news),
  withinOnePercent: Math.round((100 * t.near) / t.news),
  severeSeenAsTenseOrWorse: `${t.severeSeen} of ${t.severe}`,
  junkCaught: `${t.junkCaught} of ${t.junk}`,
  newsWronglyDropped: t.newsDropped,
};
console.log(report);
const weights = train(all).map((w) => w.map((v) => +v.toFixed(4)));
await writeFile(at('../model/mood.json'), JSON.stringify({ report, weights }));
