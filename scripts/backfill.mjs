// Fills in past days of history.json from GDELT's archive: node scripts/backfill.mjs [days]
// Downloads 16 files a day (about 130 MB), so a month takes a while. Safe to stop and rerun.
import { readFile } from 'node:fs/promises';
import { readFiles, feeds } from './collect.mjs';
import { dayFrom, dayTone, loadHistory, saveHistory, loadLeads, saveLeads } from './history.mjs';

const DAY = 24 * 3600_000, STEP = DAY / 8;
const { weights } = JSON.parse(await readFile('model/mood.json', 'utf8'));
const midnight = Math.floor(Date.now() / DAY) * DAY;
for (let back = 1; back <= (Number(process.argv[2]) || 30); back++) {
  const start = midnight - back * DAY, date = new Date(start).toISOString().slice(0, 10);
  const had = await loadHistory();
  if (had.days[date] && had.tone[date] !== undefined && (await loadLeads())[date]) continue;
  const byUrl = new Map(), wide = {};
  const files = Array.from({ length: 8 }, (_, i) => feeds(start + i * STEP)).flat();
  const read = await readFiles(files, (rows, name, totals) => { wide[name] = totals; for (const r of rows) byUrl.set(r.url, r); });
  if (read.length < 15) { console.log(`${date}: only ${read.length} of 16 files, skipped`); continue; }
  const { scores, leads: lead } = await dayFrom([...byUrl.values()], weights);
  const history = await loadHistory();
  history.days[date] = scores;
  history.tone[date] = dayTone(wide, start);
  await saveHistory(history);
  await saveLeads({ ...(await loadLeads()), [date]: lead });
  console.log(`${date}: ${byUrl.size} headlines, ${Object.keys(scores).length} countries`);
}
