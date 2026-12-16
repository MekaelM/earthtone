// The three other ways to look at the globe: time machine, story tracker and early warning.
import { createYou } from './you.js';

const DAY = 86_400_000;

export function createModes({ $, el, svg, color, clamp, tense, dot, article, translate, named, plural, signed, load, stage, reduced, site, regions, extras, countries }) {
  let mode = 'live', files = {}, playing = 0, at = 0, steps = 1, draw = () => {}, pace = 1000;
  const get = (name) => (files[name] ??= load(`${name}.json`).catch((e) => { delete files[name]; throw e; }));
  const place = (code) => named(code)?.name ?? regions.of(code);
  const day = (d, opts = { month: 'short', day: 'numeric' }) => new Intl.DateTimeFormat('en', { ...opts, timeZone: 'UTC' }).format(new Date(d));
  const clock = new Intl.DateTimeFormat('en', { weekday: 'short', hour: 'numeric', minute: '2-digit' });

  /* The strip at the bottom: a title, a play button and a track to drag along. */
  function stop() { clearInterval(playing); playing = 0; label(); }
  function label() { $('play').textContent = playing ? 'Pause' : at >= steps - 1 ? 'Play again' : 'Play'; }
  function play() {
    if (playing) return stop();
    if (at >= steps - 1) go(0);
    playing = setInterval(() => { if (at >= steps - 1) stop(); else go(at + 1); }, pace);
    label();
  }
  function go(n) { at = clamp(n, 0, steps - 1); $('scrub').value = at; draw(at); if (!playing) label(); }
  $('play').onclick = play;
  $('scrub').oninput = (e) => { if (playing) stop(); go(+e.target.value); };

  function track(count, marks, name) {
    steps = count;
    Object.assign($('scrub'), { min: 0, max: count - 1, step: 1 });
    $('scrub').setAttribute('aria-label', name);
    $('deckChart').replaceChildren(svg('svg', { viewBox: `0 0 ${count} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ...marks));
    $('player').hidden = false;
    $('deckExtra').replaceChildren();
  }
  const dim = (n) => { for (const m of $('deckChart').querySelectorAll('[data-at]')) m.style.opacity = +m.dataset.at <= n ? 1 : 0.22; };
  const note = (text) => { $('sideNote').textContent = text; };

  function line(code, score, value, h, extra = '') {
    const num = el('span', { className: 'num', textContent: value });
    num.style.color = color(score);
    const go = tense(el('button', { type: 'button', className: 'name', textContent: place(code), onclick: () => stage.look(named(code)) }), score);
    go.onpointerenter = () => stage.hover(code); go.onpointerleave = () => stage.hover(null);
    const li = el('li', { className: 'told' }, el('div', { className: 'told-head' }, go, el('span', { className: 'count', textContent: extra }), num));
    li.dataset.place = code;
    if (h) li.append(article(h), ...translate(h));
    return li;
  }

  const you = createYou({ $, el, color, tense, article, translate, plural, signed, named, site, stage, line, note, get, countries, redraw: () => run(VIEWS[mode]) });

  /* Time machine */
  async function time() {
    const [{ days }, leads] = await Promise.all([get('history'), get('leads')]);
    const dates = Object.keys(days).filter((d) => leads[d]).sort();
    if (dates.length < 2) throw new Error('No past days yet');
    const ENOUGH = 3; // a day with fewer events than this says too little about a country
    const scores = dates.map((d) => new Map(Object.entries(days[d]).filter(([c, [, n]]) => n >= ENOUGH && named(c)).map(([c, [s]]) => [c, s])));
    const hard = scores.map((m) => [...m.values()].filter((s) => s >= 3.5).length), most = Math.max(...hard);
    track(dates.length, hard.map((n, i) => svg('rect', { x: i + 0.12, width: 0.76, y: 100 - (96 * n) / most, height: (96 * n) / most, fill: 'var(--mood-4)', 'data-at': i })), 'Day');
    pace = 1300;
    $('deckFrom').textContent = day(dates[0]); $('deckTo').textContent = day(dates.at(-1));
    note('One score a day per country, from eight samples of that day’s news. Grey countries had too little. Days run on UTC.');
    draw = (i) => {
      const map = scores[i], list = [...map].sort((a, b) => b[1] - a[1]);
      tense($('deckTitle'), 3.2).textContent = day(dates[i], { weekday: 'long', month: 'long', day: 'numeric' });
      $('scrub').setAttribute('aria-valuetext', day(dates[i]));
      $('deckHead').textContent = `${hard[i]} countries tense or severe`;
      const big = Object.entries(leads[dates[i]]).filter(([c, h]) => !h.lang && named(c)).sort((a, b) => b[1].outlets - a[1].outlets)[0];
      $('deckText').replaceChildren(...(big ? [el('a', { href: big[1].url, target: '_blank', rel: 'noopener noreferrer', textContent: big[1].title }), ` ${place(big[0])}, ${plural(big[1].outlets, 'outlet')}`] : []));
      dim(i);
      stage.paint(map);
      // Beacons mark the five tensest places of the day.
      stage.flow(list.slice(0, 5).filter(([, s]) => s >= 4).map(([c, s]) => ({ from: named(c), to: named(c), color: color(s), weight: 1 })));
      $('sideList').replaceChildren(...list.slice(0, 15).map(([c, s]) => line(c, s, s.toFixed(1), leads[dates[i]][c])));
    };
    go(0);
    stage.fit();
    if (!reduced.matches) play();
  }

  /* Weekly recap */
  async function week() {
    const [{ days }, leads, missed] = await Promise.all([get('history'), get('leads'), get('missed').catch(() => ({}))]);
    const dates = Object.keys(days).sort(), now = dates.slice(-7), before = dates.slice(-14, -7);
    if (before.length < 7) throw new Error('Not two full weeks yet');
    const EVENTS = 5, DAYS = 5; // too little news on too many days says nothing about a week
    const average = (span, code) => {
      const s = span.map((d) => days[d][code]).filter((x) => x && x[1] >= EVENTS).map((x) => x[0]);
      return s.length >= DAYS ? s.reduce((a, b) => a + b) / s.length : null;
    };
    const all = countries().flatMap(({ code }) => { const s = average(now, code), was = average(before, code); return s === null || was === null ? [] : [{ code, score: s, was, change: s - was }]; });
    if (!all.length) throw new Error('No country has enough news');
    // The headline most outlets ran, among the week's leading ones that fit how the week went.
    const headline = (code, fits) => { const l = now.map((d) => leads[d]?.[code]).filter(Boolean), best = Math.min(...l.map((h) => fits(h.mood))); return l.filter((h) => fits(h.mood) === best).sort((a, b) => b.outlets - a.outlets)[0]; };
    const by = (f, n) => [...all].sort(f).slice(0, n);
    const hard = by((a, b) => b.score - a.score, 5), calm = by((a, b) => a.score - b.score, 5);
    const up = by((a, b) => b.change - a.change, 3).filter((c) => c.change >= 0.1), down = by((a, b) => a.change - b.change, 3).filter((c) => c.change <= -0.1);
    const span = `${day(now[0])} to ${day(now.at(-1))}`;
    const quiet = now.flatMap((d) => (missed[d] ?? []).map((s) => ({ ...s, date: d }))).sort((a, b) => b.quiet / b.judged - a.quiet / a.judged);
    const title = (text) => el('li', { className: 'side-title', textContent: text });
    const score = (fits) => (c) => line(c.code, c.score, c.score.toFixed(1), headline(c.code, fits));
    const moved = (fits) => (c) => line(c.code, c.score, signed(c.change), headline(c.code, fits), `${c.was.toFixed(1)} to ${c.score.toFixed(1)}`);
    const tenseOnes = (m) => +(m < 4), calmOnes = (m) => Math.max(m, 2); // lower fits better
    const kept = now.filter((d) => missed[d]);
    const gaps = quiet.slice(0, 3).map((s) => el('li', { className: 'told' }, article(s), el('span', { className: 'meta', textContent: `${day(s.date)}. Told in ${s.told} countries, no sign of it in ${s.quiet} of the ${s.judged} we can judge.` })));
    $('player').hidden = true;
    note(`Average scores for ${span}, out of 5, from ${all.length} countries with enough news. This is the mood of the coverage, not how safe a place is.`);
    $('sideList').replaceChildren(title('Tensest news'), ...hard.map(score(tenseOnes)), title('Calmest news'), ...calm.map(score(calmOnes)),
      ...(up.length ? [title('Got tenser since the week before'), ...up.map(moved(tenseOnes))] : []), ...(down.length ? [title('Calmed down since the week before'), ...down.map(moved(calmOnes))] : []),
      title('World stories the most countries missed'), ...(gaps.length ? gaps : [el('li', { className: 'empty', textContent: 'None saved for these days yet.' })]),
      ...(kept.length < 7 ? [el('li', { className: 'fine', textContent: `Saved for ${kept.length} of these 7 days so far. One day is added each night.` })] : []));
    const top = hard[0], low = calm[0];
    tense($('deckTitle'), top.score).textContent = `${place(top.code)} had the tensest news this week`;
    $('deckText').textContent = `${place(low.code)} had the calmest.${up.length ? ` ${place(up[0].code)} got tenser the fastest.` : ''}`;
    $('deckHead').textContent = `Weekly recap, ${span}`;
    const text = [`The world’s news this week, ${span}:`, '', `Tensest: ${place(top.code)} (${top.score.toFixed(1)} out of 5)`, `Calmest: ${place(low.code)} (${low.score.toFixed(1)})`,
      ...(up.length ? [`Got tenser the fastest: ${place(up[0].code)} (${up[0].was.toFixed(1)} to ${up[0].score.toFixed(1)})`] : []),
      ...(quiet.length ? [`Most missed story: “${quiet[0].title}” (told in ${quiet[0].told} countries, no sign of it in ${quiet[0].quiet} of the ${quiet[0].judged} we can judge)`] : []),
      '', 'Scores rate the mood of news coverage, not how safe a place is.', 'https://mekaelm.github.io/earthtone/#week'].join('\n');
    const copy = el('button', { type: 'button', className: 'btn', textContent: 'Copy recap' });
    copy.onclick = async () => { try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch { copy.textContent = 'Could not copy'; } setTimeout(() => { copy.textContent = 'Copy recap'; }, 2000); };
    $('deckExtra').replaceChildren(copy);
    stage.paint(new Map(all.map((c) => [c.code, c.score])));
    stage.flow(hard.map((c) => ({ from: named(c.code), to: named(c.code), color: color(c.score), weight: 1 })));
    stage.fit();
    const c = named(top.code);
    stage.visit({ lat: clamp(c.lat, -20, 30), lng: c.lng, r: 90 });
  }

  /* Story tracker */
  async function stories(pick) {
    const all = await get('stories');
    if (!all.length) throw new Error('No widely told stories right now');
    if (!pick) pick = all.find((s) => !s.running) ?? all[0];
    told = pick;
    const path = pick.path.filter((p) => named(p.from)), SLOT = 15 * 60_000;
    const start = Math.floor(path[0].at / SLOT) * SLOT, count = Math.max(2, Math.floor((path.at(-1).at - start) / SLOT) + 1);
    const slot = (p) => Math.floor((p.at - start) / SLOT), stack = new Map();
    for (const p of path) stack.set(slot(p), (stack.get(slot(p)) ?? 0) + 1);
    const tall = Math.max(6, ...stack.values()), used = new Map();
    track(count, path.map((p) => { const s = slot(p), n = used.get(s) ?? 0; used.set(s, n + 1); return svg('rect', { x: s + 0.1, width: 0.8, y: 100 - ((n + 1) * 96) / tall, height: (96 / tall) * 0.84, fill: color(p.mood), 'data-at': s }); }), 'Time');
    pace = clamp(14_000 / count, 90, 500);
    $('deckFrom').textContent = clock.format(start); $('deckTo').textContent = clock.format(path.at(-1).at);
    note(`The ${all.length} stories told in the most countries in the last 24 hours. Headlines are matched by an AI model, so a few will be wrong.`);
    const chooser = el('ul', { className: 'chooser' }, ...all.map((s) => {
      const b = el('button', { type: 'button', onclick: () => { stop(); run(() => stories(s)); } }, el('span', { textContent: s.title, ...(s.lang && { lang: s.lang }) }), el('b', { textContent: s.path.length }));
      b.setAttribute('aria-label', `${s.title}, told in ${s.path.length} countries`);
      b.setAttribute('aria-pressed', String(s === pick));
      return el('li', {}, b);
    }));
    const first = path[0], rows = path.map((p) => {
      const mins = Math.round((p.at - first.at) / 60_000), after = p === first ? (pick.running ? 'already running' : 'seen first') : `+${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
      const li = line(p.from, p.mood, stage.moods[p.mood], p, after);
      li.append(el('span', { className: 'meta', textContent: `${site(p.outlet)}${p.outlets > 1 ? ` and ${p.outlets - 1} more` : ''}` }));
      return li;
    });
    $('sideList').replaceChildren(el('li', {}, chooser), el('li', { className: 'side-title', textContent: 'How each country told it' }), ...rows);
    tense($('deckTitle'), path.reduce((s, p) => s + p.mood, 0) / path.length).textContent = pick.title;
    $('deckText').textContent = pick.running
      ? 'It was already being told when our 24 hours began, so we can’t say where it started.'
      : `First seen in ${place(first.from)}. Lines show the order we saw it in, not who copied whom.`;
    $('deckHead').textContent = ' ';
    stage.fit();
    stage.visit({ lat: 22, lng: named(first.from).lng, r: 90 });
    draw = (i) => {
      const told = path.filter((p) => slot(p) <= i);
      $('deckHead').textContent = `${clock.format(start + i * SLOT)}: told in ${told.length} of ${path.length} countries`;
      $('scrub').setAttribute('aria-valuetext', $('deckHead').textContent);
      dim(i);
      rows.forEach((li, n) => li.classList.toggle('later', slot(path[n]) > i));
      stage.paint(new Map(told.map((p) => [p.from, p.mood])));
      // With no known starting point there are no lines, only a beacon where it has just appeared.
      stage.flow(told.map((p) => ({ from: named(pick.running ? p.from : first.from), to: named(p.from), color: color(p.mood), weight: 0.5 })).filter((l, n) => !pick.running || slot(told[n]) > i - 4));
    };
    go(0);
    if (reduced.matches) go(count - 1); else play();
  }

  /* Early warning */
  async function warnings() {
    const { live, flags, record: r } = await get('warnings');
    $('player').hidden = true;
    note('A country is flagged when its news is far tenser than its own normal over the two weeks before.');
    const RESULT = { held: 'Stayed tense', faded: 'Faded', open: 'Too early to say', unknown: 'Not enough news to say' };
    const now = live.filter((f) => named(f.code)).map((f) => {
      const c = named(f.code);
      const li = line(f.code, f.score, signed(f.score - f.usual), c.events.reduce((a, b) => (b.mood > a.mood ? b : a)), `usually ${f.usual.toFixed(1)}, now ${f.score.toFixed(1)}`);
      li.querySelector('button').onclick = () => stage.open(c);
      return li;
    });
    const past = flags.filter((f) => named(f.code)).map((f) => {
      const li = line(f.code, f.score, RESULT[f.result], null, `${day(f.date)}, ${f.usual.toFixed(1)} to ${f.score.toFixed(1)}`);
      li.classList.add('flag', f.result);
      return li;
    });
    $('sideList').replaceChildren(el('li', { className: 'side-title', textContent: 'Flagged right now' }), ...(now.length ? now : [el('li', { className: 'empty', textContent: 'No country is far above its normal right now.' })]),
      el('li', { className: 'side-title', textContent: 'Every past flag' }), ...past);
    tense($('deckTitle'), live.length ? 4 : 2.5).textContent = live.length ? `${live.length} ${live.length === 1 ? 'country is' : 'countries are'} far tenser than normal` : 'No warnings right now';
    $('deckText').textContent = '';
    if (r.tested) {
      const bar = (name, pct, hot) => { const b = el('div', { className: `odds${hot ? ' hot' : ''}` }, el('b', { textContent: `${pct}%` }), el('span', { textContent: name }), el('i')); b.lastChild.style.width = `${Math.max(1, pct)}%`; return b; };
      $('deckHead').textContent = 'How often were the flags right?';
      $('deckExtra').replaceChildren(bar(`of flags stayed tense: ${r.held} of ${r.tested}`, r.percent, true), bar('would pass the same test on any ordinary day', r.usualPercent, false),
        el('p', { className: 'fine', textContent: `Checked on ${day(r.from)} to ${day(r.to)}. A flag counts as right if the country’s news stays at least 0.3 above its normal, on average, for the next three days. Most flags fade. This follows the news, so it can’t predict events.` }));
    } else { $('deckHead').textContent = 'No flags have been checked yet'; $('deckExtra').replaceChildren(); }
    stage.paint(new Map(live.map((f) => [f.code, f.score])));
    stage.flow(live.filter((f) => named(f.code)).map((f) => ({ from: named(f.code), to: named(f.code), color: color(f.score), weight: 1 })));
    stage.fit();
    if (now.length) { const c = named(live[0].code); stage.visit({ lat: clamp(c.lat, -20, 30), lng: c.lng, r: 90 }); }
  }

  /* Ask */
  const EXAMPLES = ['Where is news about elections most tense?', 'Earthquakes and floods', 'Good news about climate', 'Protests against the government', 'Artificial intelligence'];
  let asked = '';
  async function ask() {
    $('player').hidden = true; $('deckExtra').replaceChildren(); $('sideList').replaceChildren();
    $('deckHead').textContent = ''; stage.paint(new Map());
    $('askChips').replaceChildren(...EXAMPLES.map((q) => el('button', { type: 'button', textContent: q, onclick: () => { $('askText').value = q; answer(q); } })));
    note('The first question downloads about 30 MB, once. Questions stay in your browser.');
    tense($('deckTitle'), 3).textContent = 'Ask the globe';
    $('deckText').textContent = 'It looks for headlines that mean the same thing as your words, in any language.';
    stage.fit();
    if (!matchMedia('(pointer: coarse)').matches) $('askText').focus({ preventScroll: true });
  }
  async function answer(question) {
    if (!question.trim()) return;
    const mine = ++turn; asked = question;
    $('deckHead').textContent = ''; tense($('deckTitle'), 3).textContent = 'Searching today’s headlines';
    $('deckText').textContent = '';
    let found;
    try { found = await extras.ask(question); } catch (err) { console.error(err); if (mine === turn) { $('deckTitle').textContent = 'Search could not load'; $('deckText').textContent = 'Check your connection and ask again.'; } return; }
    if (mine !== turn || mode !== 'ask') return;
    const { list, total, kind, topic } = found, lead = list[0];
    stage.paint(new Map(list.map((x) => [x.code, x.tone])));
    if (!lead) {
      stage.flow(null); $('sideList').replaceChildren();
      tense($('deckTitle'), 3).textContent = 'Nothing close enough today'; $('deckText').textContent = 'Try other words, or a wider topic.'; stage.fit(); return;
    }
    const few = total < 4 ? ' Only a few headlines matched, so treat this lightly.' : '';
    tense($('deckTitle'), lead.tone).textContent = kind === 'tense' ? (lead.tone >= 3.5 ? `Most tense: ${place(lead.code)}` : 'Nothing tense on this today') : kind === 'calm' ? (lead.tone < 2.7 ? `Calmest: ${place(lead.code)}` : 'Nothing very bright on this today') : `In the news in ${plural(list.length, 'country').replace('countrys', 'countries')}`;
    $('deckHead').textContent = `${plural(total, 'headline')} in ${list.length} ${list.length === 1 ? 'country' : 'countries'} close to “${topic}”`;
    $('deckText').textContent = `${kind === 'most' ? `Closest match: ${place(lead.code)}` : `${kind === 'tense' ? 'Highest' : 'Lowest'}: ${place(lead.code)}, ${lead.tone.toFixed(1)} out of 5`}. Colours show the tone of these headlines only.${few}`;
    stage.flow(list.slice(0, 5).map((x) => ({ from: named(x.code), to: named(x.code), color: color(x.tone), weight: 1 })));
    $('sideList').replaceChildren(...list.map((x) => {
      const li = line(x.code, x.tone, x.tone.toFixed(1), x.hits[0], plural(x.hits.length, 'match').replace('matchs', 'matches'));
      for (const h of x.hits.slice(1, 3)) li.append(article(h), ...translate(h));
      return li;
    }));
    $('sideList').scrollTop = 0;
    stage.fit();
    const c = named(lead.code);
    stage.visit({ lat: clamp(c.lat, -35, 50), lng: c.lng, r: Math.max(c.r, 40) });
  }
  $('askForm').onsubmit = (e) => { e.preventDefault(); answer($('askText').value); };

  let turn = 0, told = null;
  $('pairOpen').onclick = () => { stop(); extras.compare(told).catch((e) => { console.error(e); $('sideError').hidden = false; }); };
  async function run(view) {
    const mine = ++turn;
    $('sideError').hidden = true;
    try { await view(); if (mine !== turn) return; $('side').scrollTop = 0; $('sideList').scrollTop = 0; } catch (err) {
      if (mine !== turn) return;
      console.error(err);
      stop(); $('player').hidden = true; $('sideList').replaceChildren(); $('deckExtra').replaceChildren(); $('deckHead').textContent = $('deckText').textContent = '';
      tense($('deckTitle'), 3).textContent = 'Nothing to show yet';
      note(''); $('sideError').hidden = false;
    }
  }
  const VIEWS = { mine: you.places, blind: you.blind, week, time, stories, warnings, ask };
  return {
    you,
    get mode() { return mode; },
    async open(next) {
      if (!VIEWS[next]) next = 'live';
      stop(); turn++;
      mode = next;
      document.body.dataset.mode = mode;
      for (const b of document.querySelectorAll('[data-mode-to]')) b.setAttribute('aria-pressed', String(b.dataset.modeTo === mode));
      const tab = document.querySelector(`.modes [data-mode-to="${mode}"]`);
      if (tab) tab.parentNode.scrollLeft = tab.offsetLeft - tab.parentNode.offsetLeft - 40;
      $('rail').hidden = $('pulse').hidden = $('continents').hidden = $('routes').hidden = mode !== 'live';
      $('side').hidden = $('deck').hidden = mode === 'live';
      $('sideTop').replaceChildren();
      $('more').textContent = { week: 'Weekly recap', time: 'Time machine', warnings: 'Warnings' }[mode] ?? 'More'; $('more').setAttribute('aria-pressed', String($('more').textContent !== 'More'));
      $('askForm').hidden = mode !== 'ask'; $('pairOpen').hidden = mode !== 'stories';
      window.history.replaceState(null, '', mode === 'live' ? location.pathname : `#${mode}`);
      stage.reset();
      if (mode !== 'live') await run(VIEWS[mode]);
    },
    /** New files are out: forget the old ones, and use them the next time a view opens. */
    forget() { files = {}; },
    /** A country was picked on the globe. */
    picked(code) {
      if (mode === 'blind') { you.picked(code).catch(console.error); return; }
      const row = $('sideList').querySelector(`[data-place="${code}"]`);
      row?.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'auto' : 'smooth' });
      row?.animate?.([{ background: 'rgb(255 255 255 / .2)' }, { background: 'transparent' }], 1200);
    },
  };
}
