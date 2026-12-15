// Local web server for public/. While it runs, it also refreshes the news every 15 minutes.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { labelling } from '../training/label.mjs';
import { spawn } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('..', import.meta.url));
const root = join(project, 'public/');
const port = Number(process.env.PORT) || 4173;
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.json': 'application/json', '.woff2': 'font/woff2', '.gz': 'application/gzip', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

createServer(async (req, res) => {
  try {
    if (await labelling(req, res, port)) return; // the rating tool, only ever on this computer
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(root, path === '/' ? 'index.html' : path));
    if (!file.startsWith(root)) throw new Error('outside public');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Earthtone: http://localhost:${port}`));

// After an update, record today's video if it is past 6 in the morning and there isn't one yet.
let filming = false, filmed = 0;
function morningVideo() {
  if (filming || Date.now() - filmed < 3600_000) return;
  filming = true; filmed = Date.now();
  spawn(process.execPath, ['scripts/clip.mjs', '--daily'], { cwd: project, stdio: 'inherit' }).on('error', () => { filming = false; }).on('exit', () => { filming = false; });
}

let running = false, tried = 0;
async function refreshIfOld() {
  if (running || Date.now() - tried < 3 * 60_000) return; // after a failure, wait a little before trying again
  const last = await readFile(join(root, 'data.json'), 'utf8').then((t) => Date.parse(JSON.parse(t).updatedAt) || 0, () => 0);
  if (Date.now() - last < 15 * 60_000) return;
  running = true; tried = Date.now();
  spawn(process.execPath, ['scripts/update.mjs'], { cwd: project, stdio: 'inherit' })
    .on('error', (e) => { console.error(e.message); running = false; })
    
    .on('exit', () => { running = false; morningVideo(); });
}
// NO_UPDATES=1 only serves the page, for trying out changes.
if (!process.env.NO_UPDATES) refreshIfOld();
if (!process.env.NO_UPDATES) setInterval(refreshIfOld, 30_000);
