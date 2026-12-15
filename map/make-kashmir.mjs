// Builds kashmir.json: the whole disputed region as one outline, merged from the pieces in
// Natural Earth's public-domain "disputed areas" map. Only needed again if that map changes:
//   node map/make-kashmir.mjs <ne_10m_admin_0_disputed_areas.geojson>
import { readFile, writeFile } from 'node:fs/promises';
import clip from 'polygon-clipping';

const PIECES = ['Jammu and Kashmir', 'Azad Kashmir', 'Gilgit-Baltistan', 'Siachen Glacier', 'Aksai Chin', 'Shaksam Valley', 'Demchok'];
const world = JSON.parse(await readFile(process.argv[2], 'utf8'));
const found = world.features.filter((f) => PIECES.includes(f.properties.BRK_NAME));
if (found.length !== PIECES.length) throw new Error(`Expected ${PIECES.length} pieces, found ${found.length}`);
const merged = clip.union(...found.map((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)));
const size = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0));
const outline = merged.map((p) => p[0]).sort((a, b) => size(b) - size(a))[0]; // drop hairline gaps between pieces
const thin = outline.filter((p, i) => i % 3 === 0 || i === outline.length - 1).map((p) => p.map((v) => +v.toFixed(3)));
await writeFile(new URL('kashmir.json', import.meta.url), JSON.stringify(thin));
console.log(`${outline.length} points thinned to ${thin.length}`);
