// Compare two countries, ask the globe, the daily video and hand control.
export function createExtras({ $, el, color, clamp, tense, article, translate, place, named, plural, site, load, unzip, stage, reduced }) {
  /* Compare: one story, two countries, side by side */
  const words = (t) => new Set(t.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
  const overlap = (a, b) => { const x = words(a), y = words(b); return [...x].filter((w) => y.has(w)).length / Math.max(1, Math.min(x.size, y.size)); };
  let stories = [], pairs = [], turn = 0, now = null;
  function findPairs() {
    pairs = [];
    for (const story of stories) {
      const told = story.path.filter((p) => p.count >= 3 && !p.lang && named(p.from));
      told.forEach((a, i) => told.slice(i + 1).forEach((b) => {
        // Same language, same story, told in different words. Tone hardly differs between countries, wording does.
        const same = overlap(a.title, b.title);
        if (same >= 0.15 && same <= 0.65) pairs.push({ story, a, b, worth: 1 - same + 0.01 * Math.min(20, a.count + b.count) });
      }));
    }
    pairs.sort((x, y) => y.worth - x.worth);
    // One pair per story at a time, so the button moves on to something new.
    const seen = new Map();
    pairs = pairs.map((p) => { const n = seen.get(p.story) ?? 0; seen.set(p.story, n + 1); return [n, p]; }).filter(([n]) => n < 3).sort((x, y) => x[0] - y[0]).map(([, p]) => p);
  }
  /** In the two main headlines, words that both use fade back, so each country's own words stand out. */
  function fadeShared(node, title, other) {
    const shared = words(other);
    node.replaceChildren(...title.split(/(\s+)/).map((w) => { const bare = w.toLowerCase().match(/\p{L}{4,}/u)?.[0]; return bare && shared.has(bare) ? el('span', { className: 'shared', textContent: w }) : w; }));
  }
  function half(node, p, other) {
    node.style.setProperty('--mood', color(p.tone));
    const show = (h, tag) => el(tag, {}, article(h), ...translate(h), el('span', { className: 'meta', textContent: site(h.outlet) }));
    node.replaceChildren(tense(el('h3', { textContent: place(p.from) }), p.tone),
      el('p', { className: 'half-tone' }, el('b', { textContent: p.tone.toFixed(1) }), ` average tone, ${plural(p.count, 'headline')}`),
      show(p, 'blockquote'), ...(p.more ?? []).map((m) => show(m, 'div')));
    if (!p.lang && !other.lang) fadeShared(node.querySelector('.headline'), p.title, other.title);
  }
  function draw() {
    const { story, a, b } = now, options = [...story.path].filter((p) => named(p.from)).sort((x, y) => place(x.from).localeCompare(place(y.from)));
    $('pairStory').replaceChildren(...stories.map((s, i) => el('option', { value: i, textContent: s.title, selected: s === story })));
    for (const [id, side] of [['pairA', a], ['pairB', b]]) $(id).replaceChildren(...options.map((p) => el('option', { value: p.from, textContent: place(p.from), selected: p === side })));
    half($('halfA'), a, b); half($('halfB'), b, a);
  }
  async function compare(story) {
    stories = await load('stories.json');
    findPairs();
    now = pairs.find((p) => story && p.story.url === story.url) ?? pairs[0] ?? { story: stories[0], a: stories[0].path[0], b: stories[0].path[1] };
    turn = pairs.indexOf(now);
    draw(); $('compare').showModal();
  }
  $('pairNext').onclick = () => { if (pairs.length) { turn = (turn + 1) % pairs.length; now = pairs[turn]; draw(); } };
  $('pairStory').onchange = (e) => { const story = stories[e.target.value]; now = pairs.find((p) => p.story === story) ?? { story, a: story.path[0], b: story.path[1] }; draw(); };
  const side = (key) => (e) => { now = { ...now, [key]: now.story.path.find((p) => p.from === e.target.value) }; draw(); };
  $('pairA').onchange = side('a'); $('pairB').onchange = side('b');

  /* Ask: search today's news by meaning */
  let asker = null, index = null;
  const TENSE = /\b(tens\w*|worst|severe|angr\w*|dark\w*|gloom\w*|bad|scar\w*)\b/i, CALM = /\b(calm\w*|best|good|bright\w*|happ\w*|hope\w*|positive)\b/i;
  const FILLER = /\b(where|which|what|who|is|are|the|in|on|of|about|news|most|countr(?:y|ies)|places?|world|today|now|right|happening|show|me|find|tell|talking|how|being|there|stor(?:y|ies)|headlines?|going|any)\b/gi;
  const ready = () => asker ??= (async () => {
    const [{ loadAsker }, items, vectors] = await Promise.all([import('./vendor/ask.js'), load('search.json'), fetch('search.bin').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })]);
    index ??= { items, vectors: new Int8Array(vectors) };
    return loadAsker(unzip);
  })().catch((e) => { asker = null; throw e; });
  /** Returns what the globe should show: countries with their tone on this topic, tensest, calmest or most covered first. */
  async function ask(question) {
    const toVector = await ready();
    const kind = TENSE.test(question) ? 'tense' : CALM.test(question) ? 'calm' : 'most';
    const topic = question.replace(TENSE, ' ').replace(CALM, ' ').replace(FILLER, ' ').replace(/[?!.,"“”]/g, ' ').replace(/\s+/g, ' ').trim() || question.trim();
    // "Earthquakes and floods" is two questions: a headline about either one counts.
    const asks = [];
    for (const part of new Set([topic, ...topic.split(/\s+(?:and|or)\s+|,/i)].map((t) => t.trim()).filter(Boolean).slice(0, 5))) asks.push(await toVector(part));
    const size = asks[0].length, { items, vectors } = index;
    const found = items.map((item, i) => { let like = 0; for (const v of asks) { let s = 0; for (let k = 0; k < size; k++) s += v[k] * vectors[i * size + k]; like = Math.max(like, s / 127); } return { ...item, like }; }).filter((x) => named(x.code));
    const best = found.reduce((m, x) => Math.max(m, x.like), 0), limit = Math.max(0.4, best * 0.7);
    const hits = found.filter((x) => x.like >= limit).sort((a, b) => b.like - a.like).slice(0, 80);
    const groups = new Map();
    for (const h of hits) groups.set(h.code, [...(groups.get(h.code) ?? []), h]);
    const list = [...groups].map(([code, hs]) => ({ code, hits: hs, tone: hs.reduce((s, h) => s + h.tone, 0) / hs.length, outlets: hs.reduce((s, h) => s + h.outlets, 0) }));
    const order = { tense: (a, b) => b.tone - a.tone, calm: (a, b) => a.tone - b.tone, most: (a, b) => b.hits[0].like - a.hits[0].like }[kind];
    list.sort((a, b) => order(a, b) || b.outlets - a.outlets);
    return { topic, kind, list, total: hits.length };
  }

  /* The daily video */
  let video = null;
  function play(url, name) {
    video = { url, name };
    $('clipVideo').src = url; $('clipVideo').hidden = false;
    $('clipSave').href = url; $('clipSave').download = name; $('clipSave').hidden = false;
    $('clipNote').textContent = '30 seconds with sound, sized for a LinkedIn or Instagram post. The music is made fresh each day, so it’s free to use.';
    if (!reduced.matches) $('clipVideo').play().catch(() => { /* the visitor can press play */ });
  }
  async function record(onProgress) {
    const { makeClip } = await import('./vendor/clip.js');
    await Promise.all(['850 90px Archivo', '560 46px Archivo'].map((f) => document.fonts.load(f)));
    const all = (await load('stories.json')).map((s) => ({ ...s, places: (s.brief?.places ?? []).map(named).filter(Boolean) })).filter((s) => s.places.length);
    if (!all.length) throw new Error('No story was told widely enough today');
    // The most widely told come first, with a little more weight for hard news than for pleasant news.
    const weight = (s) => { const n = s.path.reduce((m, p) => m + p.count, 0); return s.path.length * (s.path.reduce((m, p) => m + p.tone * p.count, 0) / n); };
    all.sort((a, b) => weight(b) - weight(a));
    const COLORS = ['--mood-5', '--mood-2', '--mood-4', '--mood-1', '--mood-45'].map((c) => getComputedStyle(document.documentElement).getPropertyValue(c).trim());
    // Five different parts of the world: a second story from the same place goes to the ticker.
    const top = all.filter((s, i) => !all.slice(0, i).some((o) => o.places[0] === s.places[0])).slice(0, 5);
    const stories = top.map((s, i) => {
      const told = s.path.map((p) => p.from).filter(named), from = s.places[0];
      return { ...s.brief, places: s.places, color: COLORS[i], told, links: told.map((c) => ({ from, to: named(c), color: COLORS[i], weight: 0.5 })) };
    });
    return makeClip({ ...(await stage.scene()), stories, also: all.filter((s) => !top.includes(s)).map((s) => s.brief.title) }, onProgress);
  }
  async function openClip() {
    $('clip').showModal();
    if (video) return;
    const day = new Date(), iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    const ours = await load('today.json').catch(() => null);
    if (ours?.date === iso) return play(`today.mp4?${iso}`, `earthtone-${iso}.mp4`);
    await make();
  }
  async function make() {
    $('clipAgain').disabled = true; $('clipVideo').hidden = $('clipSave').hidden = true;
    $('clipNote').textContent = 'Recording: 0%';
    try {
      const blob = await record((t) => { $('clipNote').textContent = `Recording: ${Math.round(t * 100)}%`; });
      play(URL.createObjectURL(blob), `earthtone-${new Date().toISOString().slice(0, 10)}.mp4`);
    } catch (err) { console.error(err); $('clipNote').textContent = 'This browser could not record the video. Chrome or Edge on a computer should work.'; }
    $('clipAgain').disabled = false;
  }
  $('clipOpen').onclick = openClip; $('clipAgain').onclick = make;
  $('clip').addEventListener('close', () => $('clipVideo').pause());

  /* Hand control */
  let stop = null, busy = false;
  const SAYS = { looking: 'Show your hand to the camera', ready: 'Pinch to grab the globe', holding: 'Move to turn it', zooming: 'Two hands: pull apart to zoom in' };
  async function hand() {
    if (busy) return;
    if (stop) { stop(); stop = null; $('cam').hidden = true; $('handToggle').textContent = 'Hand control'; return; }
    busy = true; $('cam').hidden = false; $('camNote').textContent = 'Starting the camera';
    try {
      const { startHand } = await import('./vendor/hand.js');
      stop = await startHand($('camVideo'), $('camSketch'), {
        turn: (dx, dy) => stage.nudge(dx * innerWidth * 1.4, dy * innerHeight * 1.4),
        letGo: () => stage.letGo(),
        zoom: (by) => stage.zoom(Math.log(by) * 1.3),
        state: (s) => { if ($('camNote').textContent !== SAYS[s]) $('camNote').textContent = SAYS[s]; },
      });
      $('handToggle').textContent = 'Stop hand control';
    } catch (err) {
      console.error(err);
      $('camNote').textContent = err.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in your browser to use this.' : err.name === 'NotFoundError' ? 'No camera was found.' : 'Hand control could not start.';
      setTimeout(() => { if (!stop) $('cam').hidden = true; }, 5000);
    }
    busy = false;
  }
  // Only offered where there is a camera to ask for and the tracking model is installed.
  if (navigator.mediaDevices?.getUserMedia) fetch('vendor/hand/hand_landmarker.task', { method: 'HEAD' }).then((r) => { $('handToggle').hidden = !r.ok; }, () => {});
  $('handToggle').onclick = hand;

  return { compare, ask, record, forget() { index = null; asker = null; } };
}
