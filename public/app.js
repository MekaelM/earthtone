import { createModes } from './modes.js';
import { createExtras } from './extras.js';
import { createRadio } from './radio.js';
import { createOpening } from './opening.js';
import { count } from './count.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
const css = getComputedStyle(document.documentElement);
const token = (name) => css.getPropertyValue(name).trim();
const COLORS = [1, 2, 3, 4, 5].map((n) => token(`--mood-${n}`));
// Most scores fall between 3 and 4.5, so the heat scale has extra steps there.
const HEAT = [[1, COLORS[0]], [2, COLORS[1]], [3, COLORS[2]], [3.5, token('--mood-35')], [4, COLORS[3]], [4.5, token('--mood-45')], [5, COLORS[4]]];
const level = (score) => Math.round(score);
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
// Blend between the two nearest mood colours, so 3.4 and 3.6 look alike.
function color(score) {
  const i = Math.max(1, HEAT.findIndex(([n]) => n >= Math.min(score, 5)));
  const [low, from] = HEAT[i - 1], [high, to] = HEAT[i], t = (Math.min(score, 5) - low) / (high - low);
  const a = channels(from), b = channels(to);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
// How far from ordinary a country is, 0 to 1. Ordinary ones fade back.
const strength = (score) => Math.min(1, Math.abs(score - 3) / 1.3);
const mix = (hex, base, t) => { const a = channels(base), b = channels(hex); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
// The type carries the mood too: calm names are set wide and light, tense ones narrow and heavy.
function tense(node, score) {
  const t = Math.min(1, Math.max(0, (score - 2.2) / 2.6));
  node.style.fontStretch = `${Math.round(125 - 63 * t)}%`;
  node.style.fontWeight = Math.round(340 + 460 * t);
  return node;
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 60rem)');

let data, history, links, globe, flowing = false, side = 'about', selected = null, sort = 'tense', query = '', spinning = !reduced.matches, opener = null;

async function load(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

const scored = () => data.countries.filter((c) => c.score);

function dot(score) {
  const d = el('span', { className: 'dot' });
  d.style.setProperty('--mood', color(score));
  d.setAttribute('aria-hidden', 'true');
  return d;
}

function ago(iso) {
  const hours = Math.round((new Date(data.updatedAt) - new Date(iso)) / 3600000);
  if (hours < 1) return 'in the last hour';
  return hours < 36 ? `${hours}h before update` : `${Math.round(hours / 24)} days before update`;
}

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const matches = (c) => plain(c.name).includes(plain(query.trim()));
const named = (code) => data.countries.find((c) => c.code === code);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(1);

const NOTES = {
  changes: 'Last 24 hours against the week before. Plus means more tense.',
  overlooked: 'Events with five or more deaths, covered by five outlets or fewer in our sources.',
};

function renderList() {
  $('listNote').hidden = !NOTES[sort];
  $('listNote').textContent = NOTES[sort] ?? '';
  const rows = { changes: changeRows, overlooked: overlookedRows }[sort]?.() ?? countryRows();
  const empty = query.trim() ? 'No country here matches that name.' : 'Nothing to show right now.';
  $('list').replaceChildren(...(rows.length ? rows : [el('li', { className: 'empty', textContent: empty })]));
}

function row(c, note, num, label) {
  const value = el('span', { className: 'num', textContent: num });
  value.style.color = color(c.score);
  const b = el('button', { type: 'button', className: 'row' }, tense(el('span', { className: 'name', textContent: c.name }), c.score), el('span', { className: 'count', textContent: note }), value);
  b.dataset.code = c.code;
  b.setAttribute('aria-label', label);
  if (selected?.code === c.code) b.setAttribute('aria-current', 'true');
  b.onclick = () => select(c);
  b.onpointerenter = () => point(c);
  b.onpointerleave = () => point(null);
  return el('li', {}, b);
}

function countryRows() {
  const dir = sort === 'tense' ? -1 : 1;
  const reach = (c) => c.events.reduce((s, e) => s + e.outlets, 0);
  return data.countries.filter(matches)
    .sort((a, b) => !a.score - !b.score || dir * (a.score - b.score) || reach(b) - reach(a))
    .map((c) => {
      if (!c.score) return el('li', { className: 'row quiet' }, el('span', { className: 'name', textContent: c.name }), el('span', { className: 'count', textContent: 'No news found' }));
      const count = plural(c.events.length, 'event');
      return row(c, '', c.score.toFixed(1), `${c.name}, ${data.moods[level(c.score)]}, ${c.score.toFixed(1)} out of 5, ${count}`);
    });
}

function changeRows() {
  return data.changes.filter((x) => Math.abs(x.change) >= 0.2).map((x) => [x, named(x.code)]).filter(([, c]) => c.score && matches(c))
    .map(([x, c]) => row(c, `usually ${x.usual.toFixed(1)}`, signed(x.change), `${c.name}, ${Math.abs(x.change).toFixed(1)} ${x.change > 0 ? 'more' : 'less'} tense than its usual ${x.usual.toFixed(1)}`));
}

function overlookedRows() {
  return data.overlooked.map((e) => [e, named(e.code)]).filter(([, c]) => matches(c)).map(([e, c]) => {
    const go = tense(el('button', { type: 'button', textContent: c.name, onclick: () => select(c) }), c.score);
    go.dataset.code = c.code;
    return el('li', { className: 'story' }, go,
      el('a', { href: e.url, target: '_blank', rel: 'noopener noreferrer', textContent: e.title }),
      el('span', { className: 'meta', textContent: `${plural(e.outlets, 'outlet')} · ${site(e.outlet)} · ${ago(e.at)}` }));
  });
}

const site = (outlet) => outlet.replace(/^www\./, '');
const languages = new Intl.DisplayNames(['en'], { type: 'language' });
const regions = new Intl.DisplayNames(['en'], { type: 'region' });
function headline(h) {
  const n = el('span', { className: 'headline', textContent: h.title });
  if (h.lang) { n.lang = h.lang; n.dir = 'auto'; n.style.display = 'block'; }
  return n;
}
const article = (h, ...more) => el('a', { href: h.url, target: '_blank', rel: 'noopener noreferrer' }, headline(h), ...more);
const translate = (h) => (h.lang ? [el('a', { className: 'lang', target: '_blank', rel: 'noopener noreferrer', textContent: `Translate from ${languages.of(h.lang)}`, href: `https://translate.google.com/?${new URLSearchParams({ sl: { nb: 'no', he: 'iw', zh: 'auto' }[h.lang] ?? h.lang, tl: 'en', text: h.title, op: 'translate' })}` })] : []);

function story(h) {
  const meta = el('span', { className: 'meta' }, dot(h.mood), `${data.moods[h.mood]} · ${site(h.outlet)}${h.outlets > 1 ? ` and ${h.outlets - 1} more` : ''} · ${ago(h.at)}`);
  const li = el('li', {}, article(h, meta), ...translate(h));
  if (h.angles) {
    li.append(el('details', {}, el('summary', { textContent: `How ${plural(h.angles.length, 'other outlet')} told it` }),
      el('ul', {}, ...h.angles.map((a) => el('li', {},
        article(a, el('span', { className: 'meta' }, dot(a.mood), el('span', { className: 'from', textContent: named(a.from)?.name ?? regions.of(a.from) }), site(a.outlet))), ...translate(a))))));
  }
  return li;
}

/** A few plain sentences, built only from the numbers on the page. */
function briefing(c) {
  if (c.older) return 'No fresh headlines in the last 24 hours. These are from earlier this week.';
  const out = [];
  const x = data.changes.find((x) => x.code === c.code);
  // The comparison uses sampled scores, so only call it a change if the main score moved the same way.
  const moved = x && Math.abs(x.change) >= 0.2 && (c.score - x.usual) * x.change > 0 && Math.abs(c.score - x.usual) >= 0.2;
  // When the two measures disagree, say nothing rather than call a much higher score ordinary.
  if (x && (moved || Math.abs(c.score - x.usual) < 0.4)) out.push(moved ? `${x.change > 0 ? 'More' : 'Less'} tense than its average of ${x.usual.toFixed(1)} over the past week.` : 'About as tense as it was over the past week.');
  const hard = c.events.filter((e) => e.mood >= 4).length;
  if (c.events.length > 1) out.push(hard ? `${hard} of the ${c.events.length} most-covered events ${hard === 1 ? 'is' : 'are'} tense or severe.` : `None of the ${c.events.length} most-covered events are tense or severe.`);
  if (c.events[0].outlets >= 5) out.push(`The biggest story was carried by ${c.events[0].outlets} outlets.`);
  return out.join(' ');
}

const svg = (tag, attrs, ...kids) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};

function drawTrend(c) {
  const dates = Object.keys(history?.days ?? {}).sort();
  const points = dates.map((d, i) => ({ i, d, v: history.days[d][c.code]?.[0] })).filter((p) => p.v);
  $('trend').hidden = points.length < 5;
  if (points.length < 5) return;
  const W = 360, H = 132, left = 44, right = 8, top = 10, bottom = 22;
  const x = (i) => left + (i / (dates.length - 1)) * (W - left - right);
  const y = (v) => top + ((5 - v) / 4) * (H - top - bottom);
  const day = (d) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(d));
  let path = '', last = -2;
  for (const p of points) { path += `${p.i === last + 1 ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`; last = p.i; } // days without news leave a gap
  const end = points.at(-1);
  const marker = svg('circle', { r: 4, cx: x(end.i), cy: y(end.v), fill: color(end.v), stroke: token('--night'), 'stroke-width': 2 });
  const cross = svg('line', { class: 'cross', y1: top, y2: H - bottom, visibility: 'hidden' });
  const values = points.map((p) => p.v);
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Daily mood from ${day(dates[0])} to ${day(dates.at(-1))}: lowest ${Math.min(...values).toFixed(1)}, highest ${Math.max(...values).toFixed(1)}, latest ${end.v.toFixed(1)}` },
    ...[[1, 'Calm'], [3, 'Mixed'], [5, 'Severe']].flatMap(([v, t]) => [svg('line', { class: 'grid', x1: left, x2: W - right, y1: y(v), y2: y(v) }), svg('text', { x: 0, y: y(v) + 4 }, t)]),
    svg('text', { x: left, y: H - 4 }, day(dates[0])), svg('text', { x: W - right, y: H - 4, 'text-anchor': 'end' }, day(dates.at(-1))),
    cross, svg('path', { class: 'line', d: path }), marker);
  const tip = el('div', { className: 'tip', hidden: true });
  const at = (p) => { marker.setAttribute('cx', x(p.i)); marker.setAttribute('cy', y(p.v)); marker.setAttribute('fill', color(p.v)); };
  chart.onpointermove = (e) => {
    const box = chart.getBoundingClientRect(), px = ((e.clientX - box.left) / box.width) * W;
    const p = points.reduce((a, b) => (Math.abs(x(b.i) - px) < Math.abs(x(a.i) - px) ? b : a));
    at(p);
    cross.setAttribute('x1', x(p.i)); cross.setAttribute('x2', x(p.i)); cross.setAttribute('visibility', 'visible');
    tip.textContent = `${day(p.d)}: ${p.v.toFixed(1)}, ${data.moods[level(p.v)].toLowerCase()}`;
    tip.style.left = `${Math.min(82, Math.max(18, (x(p.i) / W) * 100))}%`;
    tip.hidden = false;
  };
  chart.onpointerleave = () => { at(end); cross.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  const table = el('table', { className: 'sr' }, el('caption', { textContent: `Daily mood, ${c.name}` }), ...points.map((p) => el('tr', {}, el('th', { textContent: day(p.d) }), el('td', { textContent: p.v.toFixed(1) }))));
  $('chart').replaceChildren(chart, tip, table);
}

const whole = new Intl.NumberFormat('en');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// GDELT's tone has its own scale: above the world average counts as calmer, below as tenser.
const toneScore = (tone) => clamp(3 - (tone - data.world.tone) * 0.9, 1, 5);
const toneWord = (tone) => { const gap = tone - data.world.tone; return gap > 0.5 ? 'brighter than average' : gap < -0.5 ? 'gloomier than average' : 'about average'; };

const LEVELS = [1, 2, 3, 4, 5];
function drawWorld() {
  const counts = LEVELS.map((n) => scored().filter((c) => level(c.score) === n).length);
  const calm = counts[0] + counts[1], hard = counts[3] + counts[4];
  const most = Math.max(calm, counts[2], hard);
  const [word, at] = most === counts[2] ? ['mixed', 3] : most === hard ? ['tense', 4.5] : ['calm', 2];
  tense($('worldMood'), at).textContent = `The world is mostly ${word}`;
  $('levels').replaceChildren(...LEVELS.map((n, i) => {
    const li = tense(el('li', {}, el('b', { textContent: counts[i] }), el('span', { textContent: data.moods[n] })), n);
    li.style.setProperty('--mood', COLORS[i]);
    return li;
  }));
  const w = data.world;
  $('coverage').textContent = `${whole.format(w.articles)} articles in ${w.languages} languages were read in the last 24 hours.`;
  drawSeismo();
}

/** World tone as a seismograph: how far each moment swings above or below the average of the span. */
let range = 'day';
function drawSeismo() {
  const time = (opts) => (at) => new Intl.DateTimeFormat('en', opts).format(new Date(at));
  const [points, when, span] = {
    day: [data.world.day, time({ weekday: 'short', hour: 'numeric', minute: '2-digit' }), 'past 24 hours'],
    week: [data.world.week, time({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' }), 'past 7 days'],
    month: [Object.entries(history?.tone ?? {}).sort(), time({ month: 'short', day: 'numeric', timeZone: 'UTC' }), 'past 30 days'],
  }[range];
  for (const b of document.querySelectorAll('[data-range]')) b.setAttribute('aria-pressed', String(b.dataset.range === range));
  $('seismo').replaceChildren(); $('seismoFrom').textContent = '';
  if (points.length < 4) { $('seismoNote').textContent = 'Not enough data for this span yet'; return; }
  const mean = points.reduce((s, p) => s + p[1], 0) / points.length;
  const swing = Math.max(...points.map((p) => Math.abs(p[1] - mean)), 0.05);
  const W = 1000, H = 100, step = W / points.length, y = (v) => H / 2 - ((v - mean) / swing) * (H / 2 - 4);
  const half = Math.max(1, Math.floor(points.length / 4)), avg = (a) => a.reduce((s, p) => s + p[1], 0) / a.length;
  const gap = avg(points.slice(-half)) - avg(points.slice(0, half));
  const rest = `World news tone, ${span}: ${gap > 0.08 ? 'getting brighter' : gap < -0.08 ? 'getting gloomier' : 'steady'}`;
  const bars = points.map(([, v], i) => svg('line', { x1: (i + 0.5) * step, x2: (i + 0.5) * step, y1: y(v), y2: H - y(v), stroke: color(clamp(3 - ((v - mean) / swing) * 2, 1, 5)), 'vector-effect': 'non-scaling-stroke' }));
  const trace = svg('path', { d: points.map(([, v], i) => `${i ? 'L' : 'M'}${((i + 0.5) * step).toFixed(1)} ${y(v).toFixed(1)}`).join(''), 'vector-effect': 'non-scaling-stroke' });
  const cross = svg('line', { class: 'cross', y1: 0, y2: H, visibility: 'hidden', 'vector-effect': 'non-scaling-stroke' });
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `${rest}. Latest ${signed2(points.at(-1)[1])}, average ${signed2(mean)}.` }, ...bars, trace, cross);
  chart.onpointermove = (e) => {
    const b = chart.getBoundingClientRect(), i = clamp(Math.floor(((e.clientX - b.left) / b.width) * points.length), 0, points.length - 1), x = (i + 0.5) * step;
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    $('seismoNote').textContent = `${when(points[i][0])}: tone ${signed2(points[i][1])}, ${points[i][1] >= mean ? 'brighter' : 'gloomier'} than average`;
  };
  chart.onpointerleave = () => { cross.setAttribute('visibility', 'hidden'); $('seismoNote').textContent = rest; };
  $('seismoNote').textContent = rest;
  $('seismoFrom').textContent = when(points[0][0]);
  $('seismo').append(chart);
}
const signed2 = (n) => (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(n).toFixed(2);

/** The ring: countries grouped by continent around the rim, each continent rising from calm to tense. */
const CLOCKWISE = ['Europe', 'Asia', 'Oceania', 'Africa', 'South America', 'North America'];
let rimClock = null, ringLayout = [];
function drawRing(scoreOf = (c) => c.score, average = true) {
  const groups = CLOCKWISE.map((n) => data.continents.find((c) => c.name === n)).map((c) => ({ c, list: c.codes.map(named).filter((x) => x?.score).sort((a, b) => a.score - b.score) }));
  const GAP = 0.07, step = (2 * Math.PI - GAP * groups.length) / groups.reduce((s, g) => s + g.list.length, 0);
  const spokes = [], marks = [];
  const at = (a, r) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
  let angle = GAP / 2;
  for (const { c, list } of groups) {
    const from = angle, to = angle + step * list.length, mid = (from + to) / 2;
    list.forEach((x, i) => spokes.push({ code: x.code, angle: from + (i + 0.5) * step, length: 0.02 + 0.15 * clamp(((scoreOf(x) ?? 1.8) - 1.8) / 2.8, 0, 1) }));
    angle = to + GAP;
    // Lettering on the lower half runs the other way, so it is never upside down.
    const low = mid > Math.PI / 2 && mid < 1.5 * Math.PI, r = low ? 135.5 : 131.5, wide_ = Math.max(0.6, (to - from) / 2);
    const id = `rim-${c.name.replace(' ', '')}`, [a, b] = low ? [mid + wide_, mid - wide_] : [mid - wide_, mid + wide_];
    const text = svg('textPath', { href: `#${id}`, startOffset: '50%' }, c.name, ...(average ? [svg('tspan', { dx: 2.5, fill: color(c.score) }, c.score.toFixed(1))] : []));
    const g = svg('g', { class: 'continent' }, svg('path', { id, d: `M${at(a, r)}A${r} ${r} 0 ${wide_ * 2 > Math.PI ? 1 : 0} ${low ? 0 : 1} ${at(b, r)}`, class: 'guide' }), svg('text', { 'text-anchor': 'middle' }, text));
    g.onclick = () => visit(c);
    marks.push(g, svg('path', { class: 'arc', d: `M${at(from, 106)}A106 106 0 0 1 ${at(to, 106)}` }));
  }
  const clockWas = rimClock?.getAttribute('stroke-dashoffset') ?? 1;
  rimClock = svg('circle', { class: 'sweep', r: 125.5, pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': clockWas, transform: 'rotate(-90)' });
  $('rim').replaceChildren(svg('circle', { class: 'track', r: 125.5 }), rimClock, ...marks);
  ringLayout = spokes.map(({ code, angle }) => ({ code, angle }));
  globe?.ring(spokes);
  $('continents').replaceChildren(...data.continents.map((c) => {
    const num = el('span', { className: 'num', textContent: c.score.toFixed(1) });
    num.style.color = color(c.score);
    const b = el('button', { type: 'button', onclick: () => visit(c) }, c.name, num);
    b.setAttribute('aria-label', `Turn the globe to ${c.name}, average score ${c.score.toFixed(1)}, ${data.moods[level(c.score)].toLowerCase()}`);
    return el('li', {}, b);
  }));
}
function visit(c) {
  if (selected) close();
  if (spinning) $('spin').click();
  globe?.visit(c);
  $('home').hidden = false;
  if (!wide.matches) scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
}

/** With no country chosen, the busiest news routes on Earth. */
let routesOn = true;
try { routesOn = localStorage.getItem('arrows') !== 'off'; } catch { /* private window */ }
const nameRoutes = () => { $('routes').textContent = routesOn ? 'Hide arrows' : 'Show arrows'; };
nameRoutes();
function drawRoutes() {
  if (opening.on || selected || modes.mode !== 'live') return;
  const rows = routesOn ? links?.world ?? [] : [];
  const most = Math.max(...rows.map((r) => r[2]));
  globe?.flow(rows.map(([from, to, n, tone]) => ({ from: named(from), to: named(to), color: color(toneScore(tone)), weight: Math.sqrt(n / most) * 0.7 })));
}

/** Arrows between a country and the countries it shares the most news with. */
function drawFlow() {
  const c = selected;
  if (!c) return;
  $('flowToggle').setAttribute('aria-pressed', String(flowing));
  $('flowToggle').textContent = flowing ? 'Hide arrows' : 'Show news flow';
  $('flowBody').hidden = !flowing;
  if (!flowing) { globe?.flow(null); return; }
  for (const b of document.querySelectorAll('[data-flow]')) b.setAttribute('aria-pressed', String(b.dataset.flow === side));
  const rows = (links?.[side][c.code] ?? []).map(([code, n, tone]) => ({ c: named(code), n, tone })).filter((r) => r.c);
  const thing = side === 'about' ? `articles mentioning ${c.name}` : `articles from outlets based in ${c.name}`;
  $('flowNote').textContent = rows.length ? `Countries with the most ${side === 'about' ? thing : `mentions in ${thing}`}, last 24 hours. Colour shows the tone.` : `Too few ${thing} to draw.`;
  $('flowList').replaceChildren(...rows.map((r) => {
    const b = el('button', { type: 'button' }, dot(toneScore(r.tone)), el('span', { className: 'name', textContent: r.c.name }), el('span', { className: 'count', textContent: toneWord(r.tone) }), el('span', { className: 'num', textContent: whole.format(r.n) }));
    b.setAttribute('aria-label', `${r.c.name}: ${plural(r.n, 'article')}, ${toneWord(r.tone)}`);
    b.disabled = !r.c.score;
    b.onclick = () => select(r.c);
    b.onpointerenter = () => point(r.c);
    b.onpointerleave = () => point(null);
    return el('li', {}, b);
  }));
  const most = Math.max(...rows.map((r) => r.n));
  globe?.flow(rows.map((r) => ({ from: side === 'about' ? r.c : c, to: side === 'about' ? c : r.c, color: color(toneScore(r.tone)), weight: Math.sqrt(r.n / most) })));
}

/** The time machine, story tracker and early warning, which borrow the globe and the ring. */
let painted = null, switching = false, meshFile = null;
const placeName = (code) => named(code)?.name ?? regions.of(code);
const THEME = () => ({ sea: token('--sea'), land: token('--land'), border: token('--border'), glow: token('--glow') });
const extras = createExtras({
  $, el, color, clamp, tense, article, translate, place: placeName, named, plural, site, load, unzip, reduced,
  stage: {
    nudge: (dx, dy) => { if (spinning) $('spin').click(); globe?.nudge(dx, dy); },
    letGo: () => globe?.letGo(),
    zoom: (by) => globe?.zoom(by),
    /** Everything the video needs to draw the same globe the page shows. */
    async scene() {
      const spokes = ringLayout.map((s) => ({ ...s, length: 0.02 + 0.15 * clamp((named(s.code).score - 1.8) / 2.8, 0, 1) }));
      return {
        mesh: (meshFile ??= await unzip('vendor/world.bin.gz')).slice(0), theme: THEME(), look, live: { looks: looks(), spokes },
        colors: { ink: token('--ink'), soft: token('--ink-soft'), night: token('--night'), hot: token('--mood-4') },
        date: new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(data.updatedAt)),
        hard: scored().filter((c) => level(c.score) >= 4).length, verdict: $('worldMood').textContent,
        seed: new Date(data.updatedAt).toDateString(),
      };
    },
  },
});
const modes = createModes({
  $, el, svg, color, clamp, tense, dot, article, translate, named, plural, signed, load, reduced, site, regions, extras, countries: () => data.countries,
  stage: {
    get moods() { return data.moods; },
    paint(scores) {
      painted = scores;
      globe?.paint(new Map([...scores].map(([code, s]) => [code, look(s)])));
      drawRing((c) => scores.get(c.code), false);
    },
    flow: (links) => globe?.flow(links),
    hover: (code) => globe?.hover(code),
    /** Fits the globe above the strip, once the strip has its words. */
    fit() { arrange(); globe?.clear(); },
    visit: (place) => globe?.visit(place),
    look(c) { if (!c) return; if (spinning) $('spin').click(); globe?.visit({ ...c, r: Math.max(c.r, 14) }); $('home').hidden = false; if (!wide.matches) scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' }); },
    open: (c) => c?.score && select(c),
    /** Back to the whole world, before another view takes over. */
    reset() {
      switching = true; close(); switching = false;
      $('home').hidden = true; painted = null;
      arrange();
      globe?.flow(null); globe?.clear();
      if (modes.mode === 'live') { globe?.paint(looks()); drawRing(); drawRoutes(); }
    },
  },
});
for (const b of document.querySelectorAll('[data-mode-to]')) b.onclick = () => { closeMenu(); modes.open(b.dataset.modeTo); };
for (const id of ['clipOpen', 'handToggle', 'how']) $(id).addEventListener('click', closeMenu);
function closeMenu() { $('menu').hidePopover?.(); }
addEventListener('hashchange', () => { opening.stop(); modes.open(location.hash.slice(1)); });

/** Points out one country everywhere at once: on the globe, on the ring and in the lists. */
let pointed = null;
function point(c, fromGlobe = false) {
  if (pointed === c) return;
  pointed = c;
  if (!fromGlobe) globe?.hover(c?.code);
}
function select(c) {
  $('home').hidden = true;
  selected = c;
  opener = c.code;
  const panel = $('brief');
  // The whole room takes on the colour of the country's news.
  const style = document.documentElement.style;
  style.setProperty('--room', mix(color(c.score), token('--night'), 0.2));
  style.setProperty('--panel', mix(color(c.score), token('--night'), 0.13));
  panel.style.setProperty('--mood', color(c.score));
  tense($('briefName'), c.score).textContent = c.name;
  $('briefScore').textContent = c.score.toFixed(1);
  tense($('briefMood'), c.score).textContent = data.moods[level(c.score)];
  $('briefText').textContent = briefing(c);
  drawTrend(c); drawFlow();
  follows(); radio.open(c);
  $('briefBasis').textContent = c.mentions ? `Mentioned in ${plural(c.mentions, 'article').replace(/^\d+/, (n) => whole.format(n))} worldwide in the last 24 hours, in all languages.` : '';
  $('briefCount').textContent = c.older ? 'Earlier this week' : 'Most-covered events, last 24 hours';
  $('stories').replaceChildren(...c.events.map(story));
  panel.inert = false;
  panel.scrollTop = 0;
  if (!wide.matches) scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
  panel.classList.add('open');
  $('briefName').focus({ preventScroll: true });
  $('tag').hidden = true;
  mark(); arrange();
  globe?.select(c, color(c.score), flowing);
}

const radio = createRadio({ $, load, named });
$('clipOpen').addEventListener('click', radio.stop);
function follows() {
  const on = modes.you.has(selected.code);
  $('follow').setAttribute('aria-pressed', String(on));
  $('follow').textContent = on ? 'Remove from my places' : 'Add to my places';
}
$('follow').onclick = () => { modes.you.toggle(selected.code); follows(); };

function close() {
  if (!selected) return;
  selected = null;
  document.documentElement.style.removeProperty('--room');
  document.documentElement.style.removeProperty('--panel');
  $('brief').classList.remove('open');
  $('brief').inert = true;
  mark(); arrange();
  document.querySelector(`[data-code="${opener}"]`)?.focus({ preventScroll: wide.matches });
  globe?.clear(); drawRoutes();
  if (modes.mode !== 'live' && !switching) modes.open(modes.mode);
  if (waiting) show(waiting);
}

function mark() {
  for (const b of document.querySelectorAll('button.row')) {
    if (b.dataset.code === selected?.code) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  }
}

// Tells the globe which part of the screen the panels leave free, so it can centre itself there.
function arrange(jump = false) {
  if (!globe) return;
  const stage = $('stage').getBoundingClientRect(), w = stage.width, h = stage.height;
  const free = opening.on ? (wide.matches ? { left: 0, right: w, top: 24, bottom: h * 0.68 } : { left: 0, right: w, top: 0, bottom: h }) : wide.matches
    ? { left: (modes.mode === 'live' ? $('rail') : $('side')).getBoundingClientRect().right, right: selected ? w - $('brief').offsetWidth : w, top: selected ? 0 : 52, bottom: (modes.mode === 'live' ? $('pulse') : $('deck')).getBoundingClientRect().top - (modes.mode === 'live' ? 0 : 16) }
    : { left: 0, right: w, top: 0, bottom: selected ? Math.max(160, innerHeight - $('brief').offsetHeight - $('stage').offsetTop) : h };
  globe.layout(w, h, free, jump);
}

const look = (score) => ({ color: mix(color(score), token('--land'), 0.8 + 0.2 * strength(score)), height: Math.max(0, (score - 3) / 2) });
const looks = () => new Map(scored().map((c) => [c.code, look(c.score)]));

async function unzip(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function drawGlobe() {
  const [{ createGlobe }, mesh] = await Promise.all([import('./vendor/globe.js'), unzip('vendor/world.bin.gz')]);
  const tag = $('tag'), canvas = $('globe');
  globe = createGlobe(canvas, mesh, {
    theme: THEME(),
    still: reduced.matches,
    onRim: ({ x, y, r, shown }) => {
      const rim = $('rim').style;
      rim.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(r / 100).toFixed(4)})`;
      rim.opacity = shown * (selected ? 0.35 : 1);
      rim.pointerEvents = shown > 0.6 ? '' : 'none';
    },
    onPick: (code) => { if (['time', 'stories', 'ask', 'blind'].includes(modes.mode)) modes.picked(code); else { const c = named(code); if (c?.score) select(c); } },
    onHover: (code, at) => {
      const c = code && named(code);
      canvas.style.cursor = c?.score ? 'pointer' : '';
      point(c?.score ? c : null, true);
      tag.hidden = !c;
      if (!c) return;
      const shown = painted ? painted.get(code) : c.score;
      tag.textContent = painted ? `${c.name}${shown ? ` ${shown.toFixed(1)}` : ''}` : c.score ? `${c.name} ${c.score.toFixed(1)}` : `${c.name}: no news found`;
      tag.style.transform = `translate(${Math.round(at.x + 16)}px, ${Math.round(at.y + 12)}px)`;
    },
  });
  // On phones, scrolling should scroll the page.
  canvas.addEventListener('wheel', (e) => { if (!wide.matches) return; e.preventDefault(); globe.zoom(Math.max(-60, Math.min(60, e.deltaY)) * 0.004); }, { passive: false });
  arrange(true);
  globe.paint(looks());
  drawRing(); drawRoutes();
  globe.spin(spinning, spinRate());
  // People with a list of their own land on it.
  live();
  const landing = location.hash.slice(1) || (modes.you.any && !location.search ? 'mine' : '');
  if (landing) modes.open(landing);
  else if (document.documentElement.classList.contains('opening')) opening.play();
  // The morning recording opens the page this way, unseen, and collects the video.
  if (location.search === '?record' && location.hostname === '127.0.0.1') {
    extras.record().then((v) => fetch('/clip', { method: 'POST', body: v }), (e) => fetch('/failed', { method: 'POST', body: String(e.stack ?? e) }));
  }
  let first = true;
  new ResizeObserver(() => { if (first) { first = false; return; } arrange(!selected); if (selected) globe.select(selected, color(selected.score), flowing); }).observe($('stage'));
  // Scrolled down to the lists, nobody can see the globe, so it stops drawing and leaves the phone free to scroll.
  new IntersectionObserver(([e]) => globe.rest(!e.isIntersecting)).observe($('stage'));
  canvas.classList.add('ready');
  window.globeStats = globe.stats; // handy when checking performance
}

/* The living globe: it breathes with the world's mood, and breaking stories send out ripples. */
let breaking = [], turnOf = 0, popping = 0;
function live() {
  const list = scored(), mood = list.reduce((n, c) => n + c.score, 0) / (list.length || 1);
  // From nine seconds a breath when the world is mostly calm to three when it is tense.
  const seconds = clamp(9 - (mood - 2.8) * 5, 3, 9);
  globe?.breathe?.(seconds);
  $('breathNote').textContent = `Right now that is one breath every ${seconds.toFixed(1)} seconds. `;
  const now = Date.parse(data.updatedAt), seen = new Set();
  breaking = data.countries.flatMap((c) => c.events.filter((e) => e.first && now - e.first <= 8 * 3600_000 && e.mood >= 4 && e.outlets >= 2 && !e.lang).map((e) => ({ c, e })))
    .sort((a, b) => b.e.outlets - a.e.outlets).filter(({ e }) => !seen.has(e.url) && seen.add(e.url)).slice(0, 30);
}
const settled = () => globe && spinning && !selected && !reduced.matches && !document.hidden && modes.mode === 'live' && !opening.on;
function rippleNext() {
  if (!settled() || !breaking.length) return;
  // The next breaking story on the side of the globe that faces us.
  for (let n = 0; n < breaking.length; n++) {
    const { c, e } = breaking[(turnOf + n) % breaking.length];
    if (globe.where(c.lat, c.lng).facing < 0.45) continue;
    turnOf = (turnOf + n + 1) % breaking.length;
    for (const wait of [0, 550, 1100]) setTimeout(() => globe?.ripple(c, color(e.mood), { strength: 0.9 - wait / 2200 }), wait);
    const pop = $('pop'), [name, title] = pop.children, since = Math.max(1, Math.round((Date.now() - e.first) / 60_000));
    name.textContent = `${c.name}, first seen ${since < 60 ? `${since} min` : `${Math.round(since / 60)}h`} ago`; title.textContent = e.title;
    pop.style.setProperty('--mood', color(e.mood));
    const mine = ++popping, until = performance.now() + 4600;
    const follow = (t) => {
      if (mine !== popping) return;
      const at = globe.where(c.lat, c.lng);
      if (t > until || !settled() || !$('tag').hidden || at.facing < 0.3) { pop.classList.remove('on'); return; }
      pop.style.transform = `translate(${clamp(at.x + 14, 8, $('stage').clientWidth - pop.offsetWidth - 8).toFixed(1)}px, ${(at.y - pop.offsetHeight - 10).toFixed(1)}px)`;
      pop.classList.add('on');
      requestAnimationFrame(follow);
    };
    requestAnimationFrame(follow);
    return;
  }
}
setInterval(rippleNext, 6000);

const opening = createOpening({
  $, named, countries: () => data.countries, color, clamp, tense, plural, load, globe: () => globe, home: () => modes.you.home(), total: () => data.world.headlines,
  onStart() { try { localStorage.setItem('opened', '1'); } catch { /* private window */ } scrollTo(0, 0); arrange(true); },
  onEnd: {
    paint: () => globe?.paint(looks()),
    done() {
      arrange(); globe?.flow(null); globe?.clear(); globe?.paint(looks()); drawRing(); drawRoutes();
      if (document.activeElement === $('openingSkip') || document.activeElement === document.body) $('openingSkip').blur();
      if (waiting) show(waiting);
    },
  },
});
$('openingPlay').onclick = async () => { closeMenu(); if (!spinning) $('spin').click(); await modes.open('live'); opening.play(); };

$('flowToggle').onclick = () => { flowing = !flowing; drawFlow(); if (selected) globe?.select(selected, color(selected.score), flowing); };
for (const b of document.querySelectorAll('[data-flow]')) b.onclick = () => { side = b.dataset.flow; drawFlow(); };
for (const b of document.querySelectorAll('[data-range]')) b.onclick = () => { range = b.dataset.range; drawSeismo(); };
$('routes').onclick = () => { routesOn = !routesOn; try { localStorage.setItem('arrows', routesOn ? 'on' : 'off'); } catch { /* private window */ } nameRoutes(); drawRoutes(); };
$('home').onclick = () => { $('home').hidden = true; globe?.clear(); drawRoutes(); $('more').focus({ preventScroll: true }); };
$('close').onclick = close;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { if (selected) close(); else if (!$('home').hidden) $('home').click(); } });
$('how').onclick = () => $('about').showModal();
$('spin').onclick = () => { spinning = !spinning; spinLabel(); globe?.spin(spinning); };
// The slider runs from a slow drift to a full turn in twelve seconds. Each step multiplies, so the slow end is as easy to set as the fast one.
function spinRate() { return 0.25 * 120 ** ($('pace').value / 100); }
function paceLabel() { const turn = 360 / spinRate(); $('pace').setAttribute('aria-valuetext', `One turn every ${turn < 90 ? `${Math.round(turn)} seconds` : `${Math.round(turn / 60)} minutes`}`); }
try { $('pace').value = localStorage.getItem('pace') ?? 30; } catch { /* private window */ }
paceLabel();
$('pace').oninput = () => {
  paceLabel(); try { localStorage.setItem('pace', $('pace').value); } catch { /* private window */ }
  spinning = true; spinLabel(); globe?.spin(true, spinRate());
};
function spinLabel() {
  $('spin').textContent = spinning ? 'Pause spin' : 'Spin globe';
}
$('sort').onchange = () => { sort = $('sort').value; renderList(); $('list').scrollTop = 0; };
$('search').oninput = (e) => { query = e.target.value; renderList(); };
spinLabel();

function stamp() {
  const when = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(data.updatedAt));
  $('stamp').textContent = `Updated ${when}`;
}

// New headlines arrive without a reload. An open briefing is left alone until it closes.
let waiting = null, checking = false, checked = 0;
function show([next, past, flows]) {
  waiting = null;
  [data, history, links] = [next, past, flows];
  modes.forget(); extras.forget(); modes.you.remember();
  stamp(); drawWorld(); renderList();
  live();
  if (modes.mode === 'live') { drawRing(); drawRoutes(); globe?.paint(looks()); } // the other views keep what is on screen
}
const fetchAll = () => Promise.all([load('data.json'), load('history.json').catch(() => null), load('links.json').catch(() => null)]);
async function check() {
  if (checking) return;
  checking = true; checked = Date.now(); tick();
  try {
    const next = await fetchAll();
    if (next[0].updatedAt !== (waiting ?? [data])[0].updatedAt) { if (selected || opening.on) waiting = next; else show(next); }
  } catch (err) { console.warn('Update check failed', err); }
  checking = false; tick();
}
$('next').onclick = check;

/** The countdown, once a second, in words and around the rim. */
function tick() {
  if (!data) return;
  const now = new Date(), every = data.everyMinutes * 60_000, left = Date.parse((waiting ?? [data])[0].updatedAt) + every - now;
  rimClock?.setAttribute('stroke-dashoffset', clamp(left / every, 0, 1));
  const seconds = Math.ceil(left / 1000);
  $('next').textContent = checking ? 'Checking for new headlines' : left > 0 ? `Next update in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : 'New headlines are on their way';
  if (left <= 0 && !checking && !document.hidden && now - checked > 60_000) check();
}
setInterval(tick, 1000);
setInterval(() => globe?.refreshSky(), 5 * 60_000);

try {
  [data, history, links] = await fetchAll();
  stamp(); drawWorld(); tick(); modes.you.remember();
  const acc = data.accuracy, human = data.agreement;
  $('aboutBy').textContent = `${human ? `A person rated ${human.headlines} headlines without seeing the model\'s answers. The model matched them exactly on ${human.exactPercent}% and within one step on ${human.withinOnePercent}%. ` : ''}Tested on labelled headlines it had not seen: ${acc.exactPercent}% matched exactly and ${acc.withinOnePercent}% were within one step.`;
  renderList();
} catch (err) {
  console.error(err);
  document.documentElement.classList.remove('opening');
  $('stamp').textContent = 'No headlines loaded';
  $('stageNote').hidden = false;
  $('stageNote').textContent = 'The headlines did not load. Run npm run update, then reload this page.';
}
if (data) {
  try { await drawGlobe(); } catch (err) {
    console.error(err);
    globe = null; document.documentElement.classList.remove('opening');
    $('stageNote').hidden = false;
    $('stageNote').textContent = 'This browser could not draw the 3D globe. The country list still works.';
  }
}

count((text) => {
  const note = el('p', { className: 'counted', textContent: text }); note.setAttribute('role', 'status');
  document.body.append(note); setTimeout(() => note.remove(), 6000);
});
