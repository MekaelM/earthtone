// Rates the news, scores every country, and writes the files the page reads.
import { readFile, writeFile, mkdir, copyFile, access } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { build as bundle } from 'esbuild';
import { feature } from 'topojson-client';
import iso from 'i18n-iso-countries';
import { COUNTRIES } from './countries.mjs';
import { eventsByCountry, anglesOf, scoreOf, top, loadRatings, saveRatings } from './events.mjs';
import { wideView } from './wide.mjs';
import { CONTINENTS } from './places.mjs';
import { updateHistory, changesSince, dayFrom } from './history.mjs';
import { followStories } from './stories.mjs';
import { warnings } from './warnings.mjs';
import { writeSearch } from './search.mjs';
import { makePocketModel } from './pocket.mjs';
import { overlooked } from './overlooked.mjs';
import { keepMissed } from './missed.mjs';
import { worldMesh, centre, reach } from './map.mjs';

const MOODS = { 1: 'Calm', 2: 'Mostly calm', 3: 'Mixed', 4: 'Tense', 5: 'Severe' };
const HOUR = 3600_000;
const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));

export async function build({ rows, wide, spare = [] }, now = Date.now()) {
  const { weights, report } = await readJson('model/mood.json');
  await loadRatings(weights);
  const { world, about, links, week: worldWeek, day: worldDay } = wideView(wide, now);
  const agreement = await readJson('model/agreement.json').catch(() => null);
  const day = rows.filter((r) => now - r.at <= 24 * HOUR);
  const today = await eventsByCountry(day, weights);
  const quiet = new Set([...today].filter(([, events]) => !events.length).map(([code]) => code));
  const week = await eventsByCountry(rows.filter((r) => now - r.at > 24 * HOUR && r.countries.some((c) => quiet.has(c))), weights);
  const { leads, all, ...history } = await updateHistory(rows, wide, weights, now);

  const detailed = await readJson('node_modules/world-atlas/countries-50m.json');
  const codeOf = (f) => (f.id ? iso.numericToAlpha2(f.id) : f.properties.name === 'Kosovo' ? 'XK' : null) ?? null;
  const kashmir = await readJson('map/kashmir.json');
  const place = (shape) => { const c = centre(shape); return { ...c, r: reach(shape, c) }; };
  const places = new Map();
  for (const f of feature(detailed, detailed.objects.countries).features) {
    const code = codeOf(f), spot = place(f.geometry);
    if (!(places.get(code)?.r > spot.r)) places.set(code, spot); // some countries have outlying islands listed apart
  }
  places.set('TV', { lat: -8.52, lng: 179.2, r: 0.1 }); // too small for the map file
  places.set('XJ', place({ type: 'Polygon', coordinates: [kashmir] }));

  const publicEvent = (e, i) => {
    const angles = i < 3 ? anglesOf(e) : [];
    const { title, url, outlet, lang, at, first, mood, outlets } = e;
    return { title, url, outlet, lang, at, first, mood, outlets, ...(angles.length && { angles }) };
  };
  const countries = COUNTRIES.map(({ code, name }) => {
    if (!places.has(code)) throw new Error(`No map position for ${name}`);
    const older = quiet.has(code);
    const events = older ? week.get(code).slice(0, 5) : top(today.get(code));
    return { code, name, ...places.get(code), score: events.length ? scoreOf(events) : null, older: older && events.length > 0, ...about[code], events: events.map(publicEvent) };
  });

  const covered = countries.filter((c) => c.score);
  // A bad download should leave the last good page up, not publish a blank one.
  if (covered.length < 120) throw new Error(`Only ${covered.length} countries have news; keeping the previous data.`);

  await writeSite(worldMesh(detailed, codeOf, kashmir, countries));
  await writeFile('public/history.json', JSON.stringify(history));
  await writeFile('public/links.json', JSON.stringify(links));
  const continents = CONTINENTS.map(({ codes, ...c }) => {
    const scores = covered.filter((x) => codes.includes(x.code)).map((x) => x.score);
    return { ...c, codes, score: +(scores.reduce((a, b) => a + b) / scores.length).toFixed(1) };
  });
  const { scores: latest } = await dayFrom(day, weights);
  const changes = changesSince(history, latest);
  await writeFile('public/leads.json', JSON.stringify(leads));
  await writeFile('public/warnings.json', JSON.stringify(warnings(all, latest, Object.fromEntries(covered.filter((c) => !c.older).map((c) => [c.code, c.score])))));
  const { stories, blind } = await followStories(day, today, weights, spare.filter((r) => now - r.at <= 24 * HOUR));
  await writeFile('public/stories.json', JSON.stringify(stories));
  await writeFile('public/blind.json', JSON.stringify(blind));
  await writeFile('public/missed.json', JSON.stringify(await keepMissed(blind, now)));
  await writeSearch(today, weights);
  await writeFile('public/data.json', JSON.stringify({
    updatedAt: new Date(now).toISOString(), everyMinutes: 15, world: { ...world, headlines: day.length, headlineLanguages: new Set(day.map((r) => r.lang ?? 'en')).size, week: worldWeek, day: worldDay }, continents,
    moods: MOODS, accuracy: report, agreement, countries,
    changes, overlooked: overlooked(today),
  }));
  await saveRatings(weights);
  console.log(`${covered.length} of ${countries.length} countries have news (${covered.filter((c) => c.older).length} from earlier this week).`);
  console.log('No news found:', countries.filter((c) => !c.score).map((c) => c.name).join(', ') || 'none');
}

/** The parts of the page that only change when the code does: the globe, its map and the typeface. */
async function writeSite(mesh) {
  await mkdir('public/vendor', { recursive: true });
  await writeFile('public/vendor/world.bin.gz', gzipSync(mesh, { level: 9 }));
  await bundle({ entryPoints: ['web/globe.js', 'web/ask.js', 'web/clip.js', 'web/hand.js'], outdir: 'public/vendor', external: ['node:*'], bundle: true, minify: true, format: 'esm', legalComments: 'eof', logLevel: 'warning' });
  await bundle({ entryPoints: ['web/hand-worker.js'], outdir: 'public/vendor', bundle: true, minify: true, format: 'iife', legalComments: 'eof', logLevel: 'warning' });
  // The language model and its engine for "Ask". These only change when the model does.
  if (await access('public/vendor/ask.onnx.gz').then(() => false, () => true)) {
    await makePocketModel('.models/Xenova/paraphrase-multilingual-MiniLM-L12-v2', 'public/vendor/ask.onnx.gz', 'public/vendor/ask-words.json.gz');
    const engine = 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded';
    await writeFile('public/vendor/ort.wasm.gz', gzipSync(await readFile(`${engine}.wasm`), { level: 9 }));
    await copyFile(`${engine}.mjs`, 'public/vendor/ort-engine.js');
  }
  await mkdir('public/vendor/hand', { recursive: true });
  for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) await copyFile(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `public/vendor/hand/${f}`);
  await copyFile('model/hand_landmarker.task', 'public/vendor/hand/hand_landmarker.task').catch(() => {}); // without it, hand control stays hidden
  for (const part of ['latin', 'latin-ext']) await copyFile(`node_modules/@fontsource-variable/archivo/files/archivo-${part}-wdth-normal.woff2`, `public/vendor/archivo-${part}.woff2`);
}
