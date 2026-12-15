// Splits a question into the model's word pieces: the likeliest way to cut each word (a unigram tokenizer).
const START = 0, END = 2, UNKNOWN = 3;

export function tokenizer({ pieces, scores }) {
  const id = new Map(pieces.map((p, i) => [p, i])), longest = pieces.reduce((m, p) => Math.max(m, p.length), 0);
  const floor = scores.reduce((m, s) => Math.min(m, s), 0) - 10;
  return (text) => {
    // The pocket model only knows plain letters, so "é" is read as "e".
    const plain = text.normalize('NFKD').replace(/\p{M}/gu, '').trim();
    const out = [START];
    for (const word of plain.split(/\s+/).filter(Boolean).slice(0, 40)) {
      const s = `▁${word}`, best = [{ score: 0 }];
      for (let end = 1; end <= s.length; end++) {
        for (let from = Math.max(0, end - longest); from < end; from++) {
          if (!best[from]) continue;
          let piece = id.get(s.slice(from, end));
          if (piece === undefined || piece < 4) { if (end - from > 1) continue; piece = UNKNOWN; }
          const score = best[from].score + (piece === UNKNOWN ? floor : scores[piece]);
          if (!best[end] || score > best[end].score) best[end] = { score, from, piece };
        }
      }
      const cut = [];
      for (let at = s.length; at; at = best[at].from) cut.unshift(best[at].piece);
      out.push(...cut);
    }
    return [...out, END];
  };
}
