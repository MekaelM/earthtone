// Step 1: keep a rolling week of world headlines in data/pool.json.
// Source: the GDELT Project (https://www.gdeltproject.org/), which indexes news
// from around the world every 15 minutes and is free to reuse with credit.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { countriesIn } from './countries.mjs';
import { LANGUAGES, countriesInForeign } from './languages.mjs';
import { mentionsIn } from './places.mjs';
import { summarise, trimWide } from './wide.mjs';
import { likelyCountry, outletCountry } from './outlets.mjs';

const HOUR = 3600_000, QUARTER = HOUR / 4;
export const KEEP_DAYS = 7;
// Scores are compared over time using one file every three hours, so every day is measured alike.
export const sampled = (ms) => ms % (3 * HOUR) === 0;
const stampOf = (ms) => new Date(ms).toISOString().replace(/\D/g, '').slice(0, 14);

// Country names that are also people, shops or US places. The article must mention
// places in that country (GDELT's own codes), and for STRICT ones more than anywhere else.
const CONFIRM = { GE: 'GG', JO: 'JO', TD: 'CD', GN: 'GV', DM: 'DO', NE: 'NG', ML: 'ML', LB: 'LE', CU: 'CU', PA: 'PM', MC: 'MN', GD: 'GJ', PE: 'PE', CL: 'CI', BS: 'BF', CV: 'CV', MT: 'MT', VC: 'VC', WS: 'WS', IS: 'IC' };
const STRICT = new Set(['GE', 'JO', 'TD', 'NE', 'IS']);
const SMALL = new Set(['with', 'from', 'over', 'into', 'after', 'amid', 'about', 'than', 'that', 'this']);
function confirmed(code, title, outlet, locations) {
  if (!CONFIRM[code]) return true;
  const n = {};
  for (const l of locations.split(';')) { const c = l.split('#')[2]; if (c) n[c] = (n[c] ?? 0) + 1; }
  const here = n[CONFIRM[code]] ?? 0;
  if (!here) return false;
  if (!STRICT.has(code)) return true;
  // "Jordan Love signs...": a capital after the name in a sentence-style headline is a surname.
  const sentence = (title.match(/(?<= )[a-z]{4,}/g) ?? []).filter((w) => !SMALL.has(w)).length >= 2;
  if (sentence && /\b(?:Jordan|Chad|Georgia) [A-Z][a-z]+/.test(title)) return false;
  if (code === 'IS' && /\.co\.uk$|retail/.test(outlet) && !/Icelandic|Icelanders|Reykjavik/.test(title)) return false;
  return here === Math.max(...Object.values(n)) || /\b(?:Chad|Niger|Jordan)['’]s\b/.test(title);
}
// These always have plenty of stories that name them, so stories that don't can be skipped.
const PLENTY = new Set(['US', 'GB', 'IL', 'CA', 'AU', 'IN', 'IE', 'NZ', 'FR', 'ES', 'MX', 'AR', 'CO', 'DE', 'IT', 'RU', 'CN', 'BR', 'TR', 'UA', 'JP', 'KR', 'VN', 'GR', 'RO']);
// State propaganda, junk aggregators and tabloids of invented stories.
const SKIP = /(^|\.)(rt\.com|ria\.ru|tass\.(?:ru|com)|iz\.ru|rg\.ru|vesti\.ru|1tv\.ru|tsargrad\.tv|rtarabic\.com|actualidad-rt\.com|sputnik\w*\.\w+|pravda[\w-]*\.\w+|news-pravda\.com|infowars\.com|naturalnews\.com|thegatewaypundit\.com|globalresearch\.ca|beforeitsnews\.com|islamicinvitationturkey\.com|iheart\.com|menafn\.com|openpr\.com|prnewswire\.com|globenewswire\.com|businesswire\.com)$/;

const entities = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>' };
function cleanTitle(raw) {
  let t = raw
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10ffff)))
    .replace(/&(amp|quot|apos|nbsp|lt|gt);/g, (_, n) => entities[n])
    .replace(/\s+/g, ' ').trim();
  t = t.split(/ [|·»] | :: /).sort((a, b) => b.length - a.length)[0].trim(); // drop "| Site name"
  for (let i = 0; i < 2; i++) { // some sites add their name twice
    const cut = t.match(/^(.{25,})\s+[-–—]\s+([^–—]{2,45})$/) ?? t.match(/^(.{30,})-(Xinhua|China Economic Net)$/);
    if (cut && cut[2].split(' ').length <= 6) t = cut[1].trim();
  }
  return t.replace(/^(Urgent|Breaking|Update|1st LD-Writethru|WATCH|VIDEO)\s*:\s*/i, '');
}

// Some scripts say more in fewer characters.
const SHORTEST = { zh: 10, ja: 12, ko: 14, ar: 18, ur: 18, fa: 18, he: 18 };
const SCRIPT = { ar: 'Arabic', ur: 'Arabic', fa: 'Arabic', ru: 'Cyrillic', uk: 'Cyrillic', bg: 'Cyrillic', mk: 'Cyrillic', mn: 'Cyrillic', el: 'Greek', he: 'Hebrew', zh: 'Han', ja: 'Han}\\p{Script=Hiragana}\\p{Script=Katakana', ko: 'Hangul', th: 'Thai', hi: 'Devanagari', mr: 'Devanagari', gu: 'Gujarati', ka: 'Georgian', hy: 'Armenian' };
const written = Object.fromEntries(Object.entries(SCRIPT).map(([lang, name]) => [lang, new RegExp(`[\\p{Script=${name}}]{3}`, 'u')]));
function usable(title, lang) {
  if (title.length < (SHORTEST[lang] ?? 25) || title.length > 180 || /â€|Ã[\u0080-\u00bf]|\uFFFD|\?\w{2,}\?|\(…\)/.test(title)) return false;
  if (written[lang]) return written[lang].test(title);
  if (lang === 'sr') return true; // written in both alphabets
  return title.replace(/[\x20-\x7e\u00a1-\u024f\u1e00-\u1eff\u2010-\u2026\u20ac]/g, '').length < 4;
}

/** Headlines become rows when they name a country. The rest go to `spare`, with the places their article mentions: a country must not be called quiet on a story only because its headline named no place. */
function parse(table) {
  const rows = [], spare = [];
  for (const col of table) {
    const raw = col[26]?.match(/<PAGE_TITLE>(.*?)<\/PAGE_TITLE>/)?.[1];
    if (!raw || !/^https?:\/\//.test(col[4]) || SKIP.test(col[3]) || /\.gov(\.|$)/.test(col[3])) continue;
    const source = col[25]?.match(/srclc:(\w+)/)?.[1]; // set only in the non-English feed
    const lang = source && LANGUAGES[source];
    if (source && !lang) continue;
    const title = cleanTitle(raw);
    if (!usable(title, lang)) continue;
    const [, y, mo, d, h, mi] = col[1].match(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)/), at = Date.UTC(y, mo - 1, d, h, mi);
    const keep = () => { if (outletCountry(col[3])) spare.push({ title, outlet: col[3], at, about: [...mentionsIn(col[10] ?? '').keys()] }); };
    let named = lang ? countriesInForeign(title, lang, mentionsIn(col[10] ?? '')) : countriesIn(title).filter((c) => confirmed(c, title, col[3], col[10]));
    if (named.length > 3) { keep(); continue; } // round-ups are not about one place
    if (named.length > 1 && named[0] !== 'US') named = named.filter((c) => c !== 'US');
    named = named.slice(0, 2);
    let home = null;
    if (!named.length) {
      home = likelyCountry(col[3]);
      if (!home || PLENTY.has(home)) { keep(); continue; }
    }
    rows.push({ title, url: col[4], outlet: col[3], at, countries: home ? [home] : named, ...(home && { home: true }), ...(lang && { lang }) });
  }
  return { rows, spare };
}

/** Reads a list of GDELT files. Names look like "20261215000000" or "20261215000000.translation". */
export async function readFiles(names, onRows) {
  const queue = [...names], done = [];
  async function worker() {
    for (let name; (name = queue.shift()); ) {
      try {
        const res = await fetch(`https://data.gdeltproject.org/gdeltv2/${name}.gkg.csv.zip`, { signal: AbortSignal.timeout(120_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const [csv] = Object.values(unzipSync(new Uint8Array(await res.arrayBuffer())));
        const table = strFromU8(csv).split('\n').map((line) => line.split('\t'));
        const { rows, spare } = parse(table);
        onRows(rows, name, summarise(table), spare);
        done.push(name);
      } catch { /* newest files can lag; the next run tries again */ }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return done;
}

export const feeds = (ms) => [stampOf(ms), `${stampOf(ms)}.translation`];

/** The newest file of each feed. Asking for one too early makes the server remember it as missing, so look first. */
async function newest() {
  const read = async (list) => {
    const res = await fetch(`https://data.gdeltproject.org/gdeltv2/${list}.txt?t=${Date.now()}`, { signal: AbortSignal.timeout(30_000) });
    const stamp = res.ok && (await res.text()).match(/(\d{14})(?:\.translation)?\.gkg/)?.[1];
    if (!stamp) throw new Error('GDELT did not say which files are ready.');
    return stamp;
  };
  return Promise.all([read('lastupdate'), read('lastupdate-translation')]);
}

const SPARE = 2;  // raise this when more outlets are recognised, to read the last day again
const FORMAT = 2; // raise this when rows change shape, to read the week again
export async function collect(now = Date.now()) {
  const empty = { format: FORMAT, files: [], rows: [], wide: {} };
  const saved = await readFile('data/pool.json', 'utf8').then(JSON.parse, () => empty);
  const pool = saved.format === FORMAT ? saved : empty;
  const ready = await newest();
  const oldest = now - KEEP_DAYS * 24 * HOUR;
  // Spare headlines are only kept for a day. Without any yet, the last day is read again.
  const aDayAgo = now - 24 * HOUR, fresh = pool.spareFormat === SPARE, spare = (fresh ? pool.spare : []).filter((r) => r.at > aDayAgo);
  const done = new Set(pool.files.filter((s) => s > stampOf(oldest) && (fresh || s < stampOf(aDayAgo))));
  const wide = Object.fromEntries(Object.entries(pool.wide).filter(([s]) => s > stampOf(oldest)));
  const wanted = [];
  // Files are named for the end of their quarter hour, so the newest can be slightly ahead of the clock.
  for (let t = (Math.floor(now / QUARTER) + 1) * QUARTER; t > oldest; t -= QUARTER) {
    // Every file from the last day; for older days, the eight files a day that history uses.
    if (now - t > 24 * HOUR && !sampled(t)) continue;
    wanted.push(...feeds(t).filter((f, i) => stampOf(t) <= ready[i] && !done.has(f)));
  }
  const byUrl = new Map(pool.rows.filter((r) => r.at > oldest && (now - r.at <= 24 * HOUR || sampled(r.at))).map((r) => [r.url, r]));
  const read = await readFiles(wanted, (rows, name, totals, others) => {
    for (const r of others) if (r.at > aDayAgo) spare.push(r);
    wide[name] = totals;
    for (const r of rows) if (!byUrl.has(r.url)) byUrl.set(r.url, r);
  });
  const rows = [...byUrl.values()];
  if (!rows.length) throw new Error('No headlines could be downloaded.');
  trimWide(wide, now);
  await mkdir('data', { recursive: true });
  // Written in full before it replaces the old one, so stopping halfway never leaves a broken file.
  await writeFile('data/pool.json.new', JSON.stringify({ format: FORMAT, files: [...done, ...read], rows, wide, spare, spareFormat: SPARE }));
  await rename('data/pool.json.new', 'data/pool.json');
  console.log(`Read ${read.length} new files (${wanted.length - read.length} unavailable). Pool: ${rows.length} headlines.`);
  return { rows, wide, spare };
}
