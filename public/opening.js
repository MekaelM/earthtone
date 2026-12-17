// The opening: the globe starts dark, today's biggest story lights up country by country,
// then it flies to the visitor's own country and shows a story its news left out.
import { the } from './you.js';

const DARK = '#151a3c', WHITE = '#f6f6ff', SKIP = Symbol('skip');
const capital = (t) => t[0].toUpperCase() + t.slice(1);

export function createOpening({ $, named, countries, color, clamp, tense, plural, load, globe, home, total, onStart, onEnd }) {
  let running = false, cancel = null;
  const nap = (seconds) => new Promise((ok, no) => { const t = setTimeout(ok, seconds * 1000); cancel = () => { clearTimeout(t); no(SKIP); }; });

  /** Swaps the words on screen: a small line, a headline and a line below it. */
  async function say(kicker, title, below = '', score = 3) {
    $('openingText').classList.remove('on');
    await nap(0.35);
    $('openingKicker').textContent = kicker; $('openingBelow').textContent = below;
    tense($('openingTitle'), score).textContent = title;
    $('openingText').classList.add('on');
  }
  /** Lights up some countries and leaves the rest of the world dark. lit: Map of code to score. */
  const light = (lit, extra = []) => globe().paint(new Map([...countries().map((c) => [c.code, { color: DARK, height: 0 }]), ...[...lit].map(([code, s]) => [code, { color: color(s), height: clamp((s - 2) / 2.6, 0.12, 1) }]), ...extra]), DARK);
  /** The middle of a group of countries, leaning towards the one where the story began. */
  function centre(from, list) {
    const r = Math.PI / 180; let x = 0, y = 0;
    for (const c of [...Array(Math.ceil(list.length / 2)).fill(from), ...list]) { x += Math.cos(c.lng * r); y += Math.sin(c.lng * r); }
    return { lat: clamp(from.lat, 5, 30), lng: Math.atan2(y, x) / r, r: 90 };
  }

  async function show([stories, blind]) {
    const told = stories.filter((s) => s.brief && named(s.brief.places[0]));
    // A story that began today can be shown spreading; one already running can't.
    const fresh = told.filter((s) => !s.running), story = fresh.find((s) => s.brief.places.length === 1) ?? fresh[0] ?? told[0];
    if (!story) return;
    const from = named(story.brief.places[0]), path = story.path.filter((p) => named(p.from)), score = path.reduce((n, p) => n + p.mood, 0) / path.length;
    const g = globe();
    g.visit({ lat: 12, lng: from.lng - 75, r: 90 }, 0.01);
    await say('', `${new Intl.NumberFormat('en').format(total())} headlines from around the world in the last 24 hours`);
    await nap(2.9);

    g.visit({ lat: clamp(from.lat, -35, 45), lng: from.lng, r: 46 }, 2.4);
    await say('One of today’s biggest stories', story.brief.title, '', score);
    await nap(1.1);
    const lit = new Map([[from.code, Math.max(score, 3.6)]]);
    light(lit);
    for (let i = 0; i < 3; i++) { g.ripple(from, color(score), { strength: 1, reach: 0.8 }); await nap(0.45); }
    g.visit(centre(from, path.map((p) => named(p.from))), 6);
    const links = [];
    for (const [i, p] of path.entries()) {
      const c = named(p.from);
      lit.set(c.code, p.mood); light(lit);
      if (c !== from && links.length < 70) { links.push({ from, to: c, color: color(p.mood), weight: 0.4 }); g.flow(links); }
      $('openingBelow').textContent = `Told in ${i + 1} ${i ? 'countries' : 'country'}`;
      await nap(clamp(6.5 / path.length, 0.1, 0.45));
    }
    await nap(1.6);

    const { code, guessed } = home(), c = named(code), read = blind.read[code];
    if (c && read) {
      const place = the(c.name), barely = (s) => s.barely?.[code];
      const all = blind.stories.filter((s) => s.quiet.includes(code) || barely(s)).sort((a, b) => b.told.length - a.told.length);
      // Best of all is the story just shown, if this country hardly told it.
      const missed = all.find((s) => s.title === story.brief.title) ?? all[0];
      g.flow(null); light(new Map(), [[code, { color: WHITE, height: 0.5 }]]);
      g.visit({ lat: clamp(c.lat, -40, 55), lng: c.lng, r: Math.max(c.r * 1.5, 24) }, 2.6);
      await say(guessed ? 'Where we think you are' : 'Your country', c.name);
      await nap(2.5);
      if (missed) {
        const there = missed.told.filter(([x]) => named(x));
        g.visit({ lat: clamp(c.lat, -25, 32), lng: c.lng, r: 90 }, 2.2);
        light(new Map(there.filter(([x]) => x !== code))); g.flow([{ from: c, to: c, color: WHITE, weight: 1 }]);
        await say(`${barely(missed) ? `At most ${barely(missed)}` : 'None'} of the ${plural(read.sites, 'outlet')} we read in ${place} ran this`, missed.title, `It was told in ${there.length} countries`, missed.tone);
        await nap(5.6);
      } else { await say('', `${capital(place)} covered every big story today`); await nap(3); }
    }
    g.flow(null); g.dim(0); onEnd.paint();
    g.visit({ lat: 18, lng: (c ?? from).lng, r: 90 }, 2.6);
    await say('', 'What is your news leaving out?');
    await nap(2.9);
  }

  async function play() {
    if (running || !globe()) return;
    running = true;
    globe().dim(1, true); globe().flow(null); light(new Map()); // before the first picture is drawn
    document.documentElement.classList.add('opening');
    onStart();
    $('openingSkip').focus({ preventScroll: true });
    let failed = null;
    try { await show(await Promise.all([load('stories.json'), load('blind.json')])); } catch (err) { if (err !== SKIP) failed = err; }
    cancel = null; running = false;
    $('openingText').classList.remove('on');
    document.documentElement.classList.remove('opening');
    globe().dim(0);
    onEnd.done();
    if (failed) console.error(failed);
  }
  const stop = () => cancel?.();
  $('openingSkip').onclick = stop;
  addEventListener('keydown', (e) => { if (running && e.key === 'Escape') { e.stopImmediatePropagation(); stop(); } }, true);
  return { play, stop, get on() { return running; } };
}
