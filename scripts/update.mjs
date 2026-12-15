// Collect, rate and rebuild. This is the whole job, run every 15 minutes.
import { mkdir, writeFile, rm, stat } from 'node:fs/promises';
import { collect } from './collect.mjs';
import { build } from './build.mjs';
import { refreshRadio } from './radio.mjs';

// Two updates at once would overwrite each other. A lock older than an hour is left over from a crash.
const LOCK = 'data/updating';
await mkdir('data', { recursive: true });
if (Date.now() - (await stat(LOCK).then((s) => s.mtimeMs, () => 0)) < 3600_000) {
  console.log('Another update is already running.');
  process.exit(0);
}
await writeFile(LOCK, String(process.pid));
try {
  await build(await collect());
  await refreshRadio().catch((e) => console.warn(e.message)); // the page works without radio
} finally { await rm(LOCK, { force: true }); }
