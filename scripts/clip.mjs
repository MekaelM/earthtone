// Records today's video with Chrome, unseen: node scripts/clip.mjs [--daily]
// Videos are kept in data/videos. --daily does nothing before 6 in the morning, or if today's video is already there.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { access, copyFile, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { tmpdir } from 'node:os';

const now = new Date(), two = (n) => String(n).padStart(2, '0');
const date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`, kept = `data/videos/${date}.mp4`;
const exists = (p) => access(p).then(() => true, () => false);
const publish = () => copyFile(kept, 'public/today.mp4').then(() => writeFile('public/today.json', JSON.stringify({ date })));
if (process.argv.includes('--daily')) {
  if (await exists(kept)) { await publish(); process.exit(0); }
  if (now.getHours() < 6) process.exit(0);
}
const browsers = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'];
let chrome; for (const b of browsers) if (b && !chrome && await exists(b)) chrome = b;
if (!chrome) { console.log('No video today: Google Chrome was not found.'); process.exit(0); }

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const root = join(process.cwd(), 'public/');
let finish, fail;
const done = new Promise((yes, no) => { finish = yes; fail = no; });
const server = createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/clip') {
    const parts = []; for await (const p of req) parts.push(p);
    res.writeHead(204).end(); finish(Buffer.concat(parts)); return;
  }
  if (req.method === 'POST') { let text = ''; for await (const p of req) text += p; res.writeHead(204).end(); fail(new Error(text)); return; }
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = normalize(join(root, path === '/' ? 'index.html' : path));
  const body = file.startsWith(root) && await readFile(file).catch(() => null);
  if (!body) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const profile = await mkdtemp(join(tmpdir(), 'earthtone-'));
const browser = spawn(chrome, ['--headless=new', '--mute-audio', '--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader', '--window-size=1280,900', `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/?record`], { stdio: 'ignore' });
browser.on('error', fail); browser.on('exit', () => fail(new Error('Chrome closed early')));
const limit = setTimeout(() => fail(new Error('Recording took longer than 15 minutes')), 15 * 60_000);
try {
  const video = await done;
  await mkdir('data/videos', { recursive: true });
  await writeFile(kept, video);
  await publish();
  // Keep a month of videos on a computer, and only the latest online.
  for (const old of (await readdir('data/videos')).sort().slice(0, process.env.CI ? -1 : -30)) await rm(join('data/videos', old));
  console.log(`Recorded ${kept} (${((await stat(kept)).size / 1e6).toFixed(1)} MB)`);
} catch (err) { console.error(`No video: ${err.message}`); process.exitCode = 1; }
clearTimeout(limit); browser.removeAllListeners('exit'); browser.kill(); server.close(); server.closeAllConnections();
await new Promise((r) => setTimeout(r, 500)); await rm(profile, { recursive: true, force: true }).catch(() => {});
