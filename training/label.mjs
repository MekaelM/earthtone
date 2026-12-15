// Serves the rating tool at /label and saves answers to training/human.json.
import { readFile, writeFile } from 'node:fs/promises';

const at = (p) => new URL(p, import.meta.url);
const SAMPLE = 200;

async function loadItems() {
  const saved = await readFile(at('human.json'), 'utf8').catch(() => null);
  if (saved) return JSON.parse(saved);
  // A plain random sample of English headlines the page is showing, leaving out any the model learned from.
  const { countries } = JSON.parse(await readFile(at('../public/data.json'), 'utf8'));
  const learned = new Set(JSON.parse(await readFile(at('labels.json'), 'utf8')).map((l) => l.title));
  const titles = [...new Set(countries.flatMap((c) => c.events.filter((e) => !e.lang).map((e) => e.title)))].filter((t) => !learned.has(t));
  for (let i = titles.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [titles[i], titles[j]] = [titles[j], titles[i]]; }
  const items = titles.slice(0, SAMPLE).map((title) => ({ title, mood: null }));
  await writeFile(at('human.json'), JSON.stringify(items, null, 1));
  return items;
}

/** Returns true if it answered the request. */
export async function labelling(req, res, port) {
  const { pathname } = new URL(req.url, 'http://x');
  if (!pathname.startsWith('/label')) return false;
  const send = (status, type, body) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(body); return true; };
  if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(req.headers.host)) return send(403, 'text/plain', 'Local use only');
  if (pathname === '/label' && req.method === 'GET') return send(200, 'text/html; charset=utf-8', await readFile(at('label.html')));
  if (pathname === '/label/items' && req.method === 'GET') return send(200, 'application/json', JSON.stringify(await loadItems()));
  if (pathname === '/label/items' && req.method === 'POST' && req.headers['content-type'] === 'application/json') {
    let body = '';
    for await (const part of req) { body += part; if (body.length > 1000) return send(413, 'text/plain', 'Too long'); }
    const { index, mood } = JSON.parse(body);
    const items = await loadItems();
    if (!items[index] || !(mood === null || [0, 1, 2, 3, 4, 5].includes(mood))) return send(400, 'text/plain', 'Not a valid rating');
    items[index].mood = mood;
    await writeFile(at('human.json'), JSON.stringify(items, null, 1));
    return send(200, 'application/json', '{}');
  }
  return send(404, 'text/plain', 'Not found');
}
