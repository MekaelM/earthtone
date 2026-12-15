// Events with five or more deaths that very few outlets have covered.
import { dot, manyKilled } from './model.mjs';

const FEW = 5;        // at most this many outlets
const TOLD = 0.5;     // this alike to a widely covered event means it is probably the same story

export function overlooked(byCountry, limit = 20) {
  const all = [...byCountry].flatMap(([code, events]) => events.map((e) => ({ code, e })));
  const wide = all.filter(({ e }) => e.outlets > FEW);
  const picked = [];
  const candidates = all.filter(({ e }) => manyKilled(e.title) && e.outlets <= FEW && !e.home && !e.lang)
    .sort((a, b) => a.e.outlets - b.e.outlets || b.e.at - a.e.at);
  for (const { code, e } of candidates) {
    if (wide.some((w) => dot(w.e.vector, e.vector) > TOLD) || picked.some((p) => dot(p.e.vector, e.vector) > TOLD)) continue;
    picked.push({ code, e });
    if (picked.length === limit) break;
  }
  return picked.map(({ code, e }) => ({ code, title: e.title, url: e.url, outlet: e.outlet, outlets: e.outlets, at: e.at }));
}
