// Once a week: a few working radio stations for each country, news and talk first.
// Source: Radio Browser (https://www.radio-browser.info/), a free public directory kept by volunteers.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { COUNTRIES } from './countries.mjs';

const FILE = 'public/radio.json', WEEK = 7 * 24 * 3600_000, KEEP = 4;
const SERVERS = ['de1', 'de2', 'fi1', 'at1', 'nl1'].map((s) => `https://${s}.api.radio-browser.info`);
// Names are trusted more than tags, which anyone can add. Letters of any script count, so no \b here.
const word = (list) => new RegExp(`(?<!\\p{L})(${list})(?!\\p{L})`, 'iu');
const NEWS = word('news|newstalk|current affairs|noticias|notícias|nachrichten|actualité|actualités|actualidad|info|aktuell|новости|вести|haber|haberler|jornal|lbc|times radio|bbc|npr|rfi|dw|cnn');
const TALK = word('talk|public radio|information|nacional|national|radio 1|radio one|politics|debate');
const MUSIC = word("music|música|musica|pop|rock|hits|jazz|dance|80s|90s|70s|chill|lounge|oldies|classical|hip hop|country|metal|house|love|comedy|anime|games?|film");
const NEVER = word('adult|xxx|porn|erotic|sex|test|replay news');
const UNSURE = new Set(['XJ', 'KP']); // no reliable entries: Kashmir has no code of its own, and North Korea's are not from there
// Places below this score are kept for their music.
const score = (s) => { const tags = s.tags.replaceAll(',', ' , '); return (NEWS.test(s.name) ? 4 : 0) + (NEWS.test(tags) ? 2 : 0) + (TALK.test(`${s.name} , ${tags}`) ? 1 : 0) - (MUSIC.test(s.name) ? 4 : 0) - (MUSIC.test(tags) ? 1 : 0); };
const headers = { 'user-agent': 'Earthtone/1.0' };

async function ask(path) {
  for (const server of SERVERS) {
    try {
      const res = await fetch(server + path, { headers, signal: AbortSignal.timeout(20_000) });
      if (res.ok) return await res.json();
    } catch { /* that server is down: try the next */ }
  }
  throw new Error('No radio directory answered.');
}

/** A station counts only if sound really arrives from it. */
async function plays(url) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 8000);
  try {
    const res = await fetch(url, { headers: { ...headers, range: 'bytes=0-' }, signal: stop.signal });
    if (!res.ok || !res.url.startsWith('https:') || !/^audio\/(mpeg|mp3|aac|aacp|x-aac|mp4)|^application\/octet/i.test(res.headers.get('content-type') ?? '')) return false;
    let got = 0;
    for await (const part of res.body) { got += part.length; if (got > 16_000) return true; }
    return false;
  } catch { return false; } finally { clearTimeout(timer); stop.abort(); }
}

async function stationsOf(code) {
  const list = await ask(`/json/stations/search?countrycode=${code}&hidebroken=true&is_https=true&order=votes&reverse=true&limit=80`);
  const seen = new Set(), found = [];
  const ranked = list.filter((s) => s.lastcheckok && !s.hls && /^(MP3|AAC\+?)$/.test(s.codec) && s.url_resolved.startsWith('https:') && !NEVER.test(`${s.name} ${s.tags}`))
    .map((s) => ({ name: s.name.replace(/[\p{Extended_Pictographic}\uFE0F*_|]/gu, ' ').replace(/\s+/g, ' ').replace(/\s*[([].*$|\s*\b\d+\s?k(bps)?\b.*$/i, '').trim().slice(0, 48).replace(/[\s,.-]+$/, ''), url: s.url_resolved, rank: Math.max(0, score(s)), votes: s.votes }))
    .sort((a, b) => b.rank - a.rank || b.votes - a.votes);
  for (const s of ranked) {
    const key = s.name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 12);
    if (!key || seen.has(key)) continue;
    if (!(await plays(s.url))) continue;
    seen.add(key); found.push({ name: s.name, url: s.url, ...(s.rank >= 2 && { news: true }) });
    if (found.length === KEEP) break;
  }
  return found;
}

export async function refreshRadio(force = false) {
  const old = await readFile(FILE, 'utf8').then(JSON.parse, () => null);
  if (!force && old && Date.now() - Date.parse(old.checkedAt) < WEEK) return;
  const stations = {}, queue = COUNTRIES.map((c) => c.code).filter((c) => !UNSURE.has(c));
  await Promise.all(Array.from({ length: 12 }, async () => {
    for (let code; (code = queue.shift());) { const list = await stationsOf(code).catch(() => old?.stations[code] ?? []); if (list.length) stations[code] = list; }
  }));
  // A station filed under many countries belongs to none of them.
  const filed = new Map();
  for (const x of Object.values(stations).flat()) filed.set(x.name, (filed.get(x.name) ?? 0) + 1);
  for (const [code, list] of Object.entries(stations)) { stations[code] = list.filter((x) => filed.get(x.name) < 3); if (!stations[code].length) delete stations[code]; }
  const count = Object.keys(stations).length;
  if (count < 100) throw new Error(`Radio for only ${count} countries; keeping the old list.`);
  await writeFile(`${FILE}.new`, JSON.stringify({ checkedAt: new Date().toISOString(), stations }));
  await rename(`${FILE}.new`, FILE);
  console.log(`Radio: ${Object.values(stations).flat().length} working stations in ${count} countries.`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await refreshRadio(true);
