// Makes a pocket edition of the language model, small enough to run inside the page for "Ask".
// Most of the full model is a table with one row for each of 250,000 word pieces, in 50 languages.
// Only common Latin-letter pieces and those English news really uses are kept (model/ask-pieces.json). Nothing else in the model changes,
// and headlines in every language still share its sense of meaning.
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const TABLE = 'embeddings.word_embeddings.weight_quantized';
const PLAIN = /^[▁\x21-\x7e]+$/;

// Just enough of the protobuf format to walk an ONNX file.
function readInt(b, p) { let v = 0, m = 1, x; do { x = b[p++]; v += (x & 127) * m; m *= 128; } while (x & 128); return [v, p]; }
function writeInt(v) { const out = []; do { const low = v % 128; v = Math.floor(v / 128); out.push(v ? low | 128 : low); } while (v); return Buffer.from(out); }
function* fields(b, p, end) {
  while (p < end) {
    const start = p; let key, size;
    [key, p] = readInt(b, p);
    if ((key & 7) === 0) [size, p] = readInt(b, p);
    else if ((key & 7) === 2) { [size, p] = readInt(b, p); p += size; yield { n: key >>> 3, start, from: p - size, end: p }; continue; }
    else p += (key & 7) === 5 ? 4 : 8;
    yield { n: key >>> 3, start, end: p, value: size };
  }
}
const block = (n, body) => Buffer.concat([writeInt(n * 8 + 2), writeInt(body.length), body]);

export async function makePocketModel(from, modelOut, wordsOut) {
  const vocab = JSON.parse(await readFile(`${from}/tokenizer.json`, 'utf8')).model.vocab;
  const kept = JSON.parse(await readFile('model/ask-pieces.json', 'utf8'));
  const b = await readFile(`${from}/onnx/model_quantized.onnx`);
  const out = [];
  let found = false;
  for (const f of fields(b, 0, b.length)) {
    if (f.n !== 7) { out.push(b.subarray(f.start, f.end)); continue; }
    const graph = [];
    for (const g of fields(b, f.from, f.end)) {
      const parts = g.n === 5 ? [...fields(b, g.from, g.end)] : [];
      if (!parts.some((q) => q.n === 8 && b.toString('latin1', q.from, q.end) === TABLE)) { graph.push(b.subarray(g.start, g.end)); continue; }
      const dims = parts.filter((q) => q.n === 1).map((q) => q.value), raw = parts.find((q) => q.n === 9);
      if (dims.length !== 2 || raw.end - raw.from !== dims[0] * dims[1]) throw new Error('The model file is not laid out as expected');
      const rows = Buffer.concat(kept.map((i) => b.subarray(raw.from + i * dims[1], raw.from + (i + 1) * dims[1])));
      graph.push(block(5, Buffer.concat([writeInt(8), writeInt(kept.length), writeInt(8), writeInt(dims[1]), ...parts.filter((q) => q.n !== 1 && q.n !== 9).map((q) => b.subarray(q.start, q.end)), block(9, rows)])));
      found = true;
    }
    out.push(block(7, Buffer.concat(graph)));
  }
  if (!found) throw new Error('The word table was not found in the model file');
  await writeFile(modelOut, gzipSync(Buffer.concat(out), { level: 9 }));
  await writeFile(wordsOut, gzipSync(JSON.stringify({ pieces: kept.map((i) => vocab[i][0]), scores: kept.map((i) => +vocab[i][1].toFixed(4)) }), { level: 9 }));
}
