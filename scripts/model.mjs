// The free, local stand-in for an AI API: a small open model (paraphrase-multilingual-MiniLM-L12-v2)
// turns each headline into numbers, and weights learned from training/labels.json
// turn those numbers into a mood.
import { pipeline, env } from '@huggingface/transformers';
import { fileURLToPath } from 'node:url';

env.cacheDir = fileURLToPath(new URL('../.models', import.meta.url));
let extractor;

export async function embed(titles) {
  extractor ??= await pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2', { dtype: 'q8' });
  const out = [];
  for (let i = 0; i < titles.length; i += 64) {
    const batch = await extractor(titles.slice(i, i + 64), { pooling: 'mean', normalize: true });
    // Plain number arrays take several times the memory, too much when a whole week is rated at once.
    const { data, dims: [count, size] } = batch;
    for (let k = 0; k < count; k++) out.push(Float32Array.from(data.subarray(k * size, (k + 1) * size)));
  }
  return out;
}

export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

export function probabilities(weights, x) {
  const z = weights.map((w) => dot(x, w) + w[x.length]);
  const top = Math.max(...z), e = z.map((v) => Math.exp(v - top)), sum = e.reduce((a, b) => a + b);
  return e.map((v) => v / sum);
}

// One fixed rule on top of the model: a headline reporting five or more deaths is severe.
const COUNT = '(\\d+(?:,\\d{3})*|dozens|scores|hundreds|thousands)';
const DEATHS = [
  new RegExp(`\\b${COUNT}\\b(?!-|,|\\.\\d)(?! (?:years?|days?|hours?|months?))[^.:;]{0,30}\\b(?:killed|dead|die|died)\\b`, 'i'),
  new RegExp(`\\b(?:kills?|killed|killing)\\b(?: (?:at least|more than|about|over|nearly|some|up to|as many as))? ${COUNT}\\b(?!(?:-year|th\\b| years?| days?))`, 'i'),
];
const NOT_PEOPLE = /\b(hippos?|birds?|cattle|fish|dogs?|cats?|elephants?|whales?|animals?|livestock|chickens?|sheep|goats?|cows?|pigs?|turtles?|dolphins?|seals?|bees|poultry|aged?)\b/i;
export function manyKilled(title) {
  if (NOT_PEOPLE.test(title)) return false;
  return DEATHS.some((re) => {
    const n = title.match(re)?.[1].replace(/,/g, '');
    return n && (!/^\d/.test(n) || (+n >= 5 && !(+n >= 1900 && +n <= 2100)));
  });
}

/** The same rating before it is rounded to a level, for comparing headlines closely. */
export function toneOf(weights, x, title = '') {
  if (manyKilled(title)) return 5;
  const [junk, ...moods] = probabilities(weights, x);
  return +(moods.reduce((s, p, i) => s + p * (i + 1), 0) / (1 - junk)).toFixed(2);
}

/** 0 = not world news (sport, celebrity, adverts); otherwise a mood from 1 to 5. */
export const JUNK_LIMIT = 0.4;
export function moodOf(weights, x, title = '') {
  if (manyKilled(title)) return 5;
  const [junk, ...moods] = probabilities(weights, x);
  if (junk > JUNK_LIMIT) return 0;
  return Math.round(moods.reduce((s, p, i) => s + p * (i + 1), 0) / (1 - junk));
}
