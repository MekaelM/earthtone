// The two personal views: your own list of places, and the big stories your country's news left out.
// Everything a visitor chooses is kept in their own browser. Nothing is sent anywhere, and nobody else sees it.
import { zoneCountry } from './zones.js';

const AWAY = 30 * 60_000; // coming back sooner than this still counts as the same visit

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

export const the = (name) => (/^(United|Netherlands|Philippines|Bahamas|Maldives|Gambia|Comoros|Seychelles|Marshall|Solomon|Republic|Central African|Dominican|Czech Rep|DR Congo)/.test(name) ? `the ${name}` : name);
const capital = (t) => t[0].toUpperCase() + t.slice(1);

export function createYou({ $, el, color, tense, article, translate, plural, signed, named, site, stage, line, note, get, redraw, countries }) {
  let mine = read('places', []);
  if (!Array.isArray(mine)) mine = [];
  let visit = read('visit', null), away = null;
  const guess = () => { try { const zone = zoneCountry(); return named(zone) ? zone : new Intl.Locale(navigator.language).maximize().region; } catch { return null; } };

  /** Remembers every country's score now, to say next time what moved. A quick reload keeps the older one to compare with. */
  function remember() {
    const now = { at: Date.now(), scores: Object.fromEntries(countries().filter((c) => c.score).map((c) => [c.code, c.score])) };
    if (!away && visit?.last?.at) away = now.at - visit.last.at > AWAY ? visit.last : visit.before ?? { none: true };
    away ??= { none: true };
    visit = { last: now, ...(!away.none && { before: away }) };
    write('visit', visit);
  }
  const since = () => (away?.scores ? away : null);
  function agoWords(ms) {
    const hours = Math.round(ms / 3600_000);
    return hours < 1 ? 'under an hour ago' : hours < 36 ? `${plural(hours, 'hour')} ago` : `${plural(Math.round(hours / 24), 'day')} ago`;
  }
  const list = (names) => new Intl.ListFormat('en').format(names);

  function toggle(code) {
    mine = mine.includes(code) ? mine.filter((c) => c !== code) : [...mine, code];
    write('places', mine);
  }

  /** A box that finds a country by name, as a plain select so it works everywhere. */
  function picker(label, choices, chosen, onPick) {
    const s = el('select', { className: 'pick' }, ...(chosen ? [] : [el('option', { value: '', textContent: label })]), ...choices.map((c) => el('option', { value: c.code, textContent: c.name, selected: c.code === chosen })));
    s.setAttribute('aria-label', label);
    s.onchange = () => { if (s.value) onPick(s.value); };
    return s;
  }
  const byName = (a, b) => a.name.localeCompare(b.name);

  /* My places */
  async function places() {
    $('player').hidden = true; $('deckExtra').replaceChildren(); $('deckHead').textContent = '';
    const change = (code) => { toggle(code); redraw(); };
    const open = countries().filter((c) => !mine.includes(c.code)).sort(byName);
    const top = $('sideTop');
    top.replaceChildren(picker('Add a country', open, '', change));
    const chosen = mine.map(named).filter(Boolean).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    if (!chosen.length) {
      const busy = countries().filter((c) => c.score && c.code !== guess()).sort((a, b) => (b.mentions ?? 0) - (a.mentions ?? 0)).slice(0, 5);
      top.append(el('div', { className: 'chips' }, ...[named(guess()), ...busy].filter(Boolean).map((c) => el('button', { type: 'button', textContent: c.name, onclick: () => change(c.code) }))));
      note('Your list is saved in this browser only. There is no account, and nobody else sees it.');
      $('sideList').replaceChildren();
      tense($('deckTitle'), 3).textContent = 'Choose your places';
      $('deckText').textContent = 'Earthtone will open on them next time, and tell you what changed while you were away.';
      stage.paint(new Map()); stage.flow(null); stage.fit();
      return;
    }
    const then = since(), scored = chosen.filter((c) => c.score);
    const moved = new Map(then ? scored.filter((c) => then.scores[c.code]).map((c) => [c.code, +(c.score - then.scores[c.code]).toFixed(1)]) : []);
    note('Saved in this browser only. Choose a name to open its briefing.');
    $('sideList').replaceChildren(...chosen.map((c) => {
      const drop = el('button', { type: 'button', className: 'drop', textContent: 'Remove', onclick: () => change(c.code) });
      drop.setAttribute('aria-label', `Remove ${c.name} from my places`);
      if (!c.score) return el('li', { className: 'told' }, el('div', { className: 'told-head' }, el('span', { className: 'name', textContent: c.name }), el('span', { className: 'count', textContent: 'No news found' })), drop);
      const by = moved.get(c.code), [first] = c.events;
      const li = line(c.code, c.score, c.score.toFixed(1), first, by === undefined ? '' : Math.abs(by) < 0.1 ? 'no change' : `${signed(by)} since last visit`);
      li.querySelector('button').onclick = () => stage.open(c);
      const added = then ? c.events.slice(1).filter((e) => Date.parse(e.at) > then.at).slice(0, 2) : [];
      for (const e of added) li.append(article(e), ...translate(e));
      li.append(drop);
      return li;
    }));
    const hard = scored.filter((c) => c.score >= 3.5), average = scored.reduce((s, c) => s + c.score, 0) / (scored.length || 1);
    tense($('deckTitle'), average || 3).textContent = !hard.length ? 'None of your places are tense' : hard.length === 1 ? `${capital(the(hard[0].name))} is tense` : `${hard.length} of your ${chosen.length} places are tense`;
    const changed = [...moved].filter(([, by]) => Math.abs(by) >= 0.2).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4);
    $('deckHead').textContent = then ? `Since you were last here, ${agoWords(Date.now() - then.at)}` : 'Your first look';
    $('deckExtra').replaceChildren(el('p', { className: 'since', textContent: !then ? 'Come back later and this will say what changed.' : changed.length ? `${capital(list(changed.map(([code, by]) => `${the(named(code).name)} is ${by > 0 ? 'more' : 'less'} tense (${signed(by)})`)))}.` : 'None of your places moved by much.' }));
    $('deckText').textContent = '';
    stage.paint(new Map(scored.map((c) => [c.code, c.score])));
    stage.flow(scored.slice(0, 8).map((c) => ({ from: c, to: c, color: color(c.score), weight: 1 })));
    stage.fit();
    const lead = scored[0];
    if (lead) stage.visit({ lat: Math.min(35, Math.max(-25, lead.lat)), lng: lead.lng, r: 70 });
  }

  /* Blind spots */
  let home = read('home', null), shown = null;
  async function blind() {
    $('player').hidden = true;
    const { read: sources, stories } = await get('blind');
    if (!stories.length) throw new Error('No big stories right now');
    const choices = Object.keys(sources).map(named).filter(Boolean).sort(byName);
    if (!choices.length) throw new Error('No country has enough news');
    const guessed = !sources[home];
    const code = !guessed ? home : sources[guess()] ? guess() : sources.US ? 'US' : choices[0].code, c = named(code);
    $('sideTop').replaceChildren(el('label', { className: 'pick-label' }, 'News from', picker('Country', choices, code, (next) => { home = next; write('home', next); shown = null; redraw(); })));
    const barely = (s) => s.barely?.[code], missed = [...stories.filter((s) => s.quiet.includes(code)), ...stories.filter(barely)], { headlines, sites } = sources[code];
    const whole = new Intl.NumberFormat('en');
    note(`We read ${whole.format(headlines)} headlines from ${sites} outlets based in ${the(c.name)} in the last 24 hours and looked for today’s big stories. Other outlets there may have covered them.`);
    const rows = missed.map((s) => {
      const go = tense(el('button', { type: 'button', className: 'name missed', textContent: s.title, onclick: () => show(s) }), s.tone);
      const li = el('li', { className: 'told' }, go, el('span', { className: 'meta', textContent: `${barely(s) ? `At most ${barely(s)} of ${sites} outlets` : `None of ${sites} outlets`} · told in ${s.told.length} countries` }),
        el('a', { className: 'lang', href: s.url, target: '_blank', rel: 'noopener noreferrer', textContent: `Read it at ${site(s.outlet)}` }));
      return li;
    });
    $('sideList').replaceChildren(...(rows.length ? rows : [el('li', { className: 'empty', textContent: 'Nothing big is missing today.' })]));
    tense($('deckTitle'), 3.6).textContent = missed.length ? `${capital(the(c.name))} ${missed.some(barely) ? 'barely covered' : 'is quiet on'} ${missed.length} of ${stories.length} big stories` : `${capital(the(c.name))} has covered every big story`;
    $('deckText').textContent = guessed ? `We guessed ${the(c.name)} from your device’s time zone or language. You can pick another country.` : 'Big stories are ones told in 12 or more countries today.';
    function show(s) {
      shown = s.title;
      rows.forEach((li, i) => li.firstChild.setAttribute('aria-pressed', String(missed[i] === s)));
      const told = s.told.filter(([x]) => named(x));
      $('deckHead').textContent = s.title;
      $('deckExtra').replaceChildren(el('p', { className: 'since', textContent: `On the globe: the ${told.length} countries whose outlets told it, coloured by how tense they made it sound. ${barely(s) ? `In ${the(c.name)}, at most ${barely(s)} of the ${sites} outlets we read did.` : `${capital(the(c.name))}, in the centre, stays dark.`}` }));
      stage.paint(new Map(told));
      stage.flow([{ from: c, to: c, color: '#f6f6ff', weight: 1 }]);
      stage.fit();
      stage.visit({ lat: Math.min(35, Math.max(-30, c.lat)), lng: c.lng, r: 90 });
    }
    if (missed.length) show(missed.find((s) => s.title === shown) ?? missed[0]);
    else { $('deckHead').textContent = ''; $('deckExtra').replaceChildren(); stage.paint(new Map()); stage.flow(null); stage.fit(); }
  }

  return {
    /** The visitor's country: the one they chose, or a guess. */
    home: () => (home ? { code: home, guessed: false } : { code: guess(), guessed: true }),
    places, blind, remember, has: (code) => mine.includes(code), toggle, get any() { return mine.length > 0; },
    /** Picking a country on the globe looks at its blind spots, without changing which one is yours. */
    async picked(code) {
      const { read: sources } = await get('blind');
      if (!sources[code]) { $('deckText').textContent = `We read too few outlets in ${named(code)?.name ?? 'that country'} to say what it left out.`; return; }
      const mineWas = home; home = code; shown = null;
      try { await blind(); } finally { home = mineWas; }
    },
  };
}
