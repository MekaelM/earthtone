// Live radio from the country being read about. Once it is on, opening another country tunes to a station there.
export function createRadio({ $, load, named }) {
  let file = null, sound = null, on = null, at = 0, tries = 0, timer = 0, shown = null;
  const stations = async (code) => { file ??= load('radio.json').catch((e) => { file = null; throw e; }); return (await file).stations[code] ?? []; };

  function draw(note = '') {
    const here = on && shown?.code === on.code;
    $('listen').textContent = here ? 'Stop radio' : 'Listen live';
    $('listen').setAttribute('aria-pressed', String(Boolean(here)));
    $('listenNote').hidden = !note; $('listenNote').textContent = note;
    $('another').hidden = !here || on.list.length < 2;
    $('tuned').hidden = !on;
    if (on) { $('tunedName').textContent = on.list[at].name; $('tunedPlace').textContent = named(on.code).name; }
  }
  function quiet() { clearTimeout(timer); if (sound) { sound.onplaying = sound.onerror = null; sound.pause(); sound.removeAttribute('src'); sound.load(); sound = null; } }
  function stop() { quiet(); on = null; draw(); }

  function tune() {
    quiet();
    const { name, url, news } = on.list[at];
    draw(`Tuning in to ${name}`);
    sound = new Audio(url);
    sound.onplaying = () => { clearTimeout(timer); tries = 0; draw(`${name}, live${news ? '' : '. It isn’t listed as a news station, so it may play music'}`); };
    // A silent station is skipped, until every one has been tried.
    const skip = () => { if (++tries >= on.list.length) { const { code } = on; stop(); if (shown?.code === code) draw('No station here is answering right now.'); return; } at = (at + 1) % on.list.length; tune(); };
    sound.onerror = skip; timer = setTimeout(skip, 12_000);
    sound.play().catch((e) => { if (e.name === 'NotAllowedError') { stop(); draw('Your browser blocked the sound. Press Listen live again.'); } });
  }
  async function start(c) {
    const list = await stations(c.code);
    if (!list.length) return;
    on = { code: c.code, list }; at = tries = 0; tune();
  }

  $('listen').onclick = () => { if (on?.code === shown?.code) stop(); else start(shown); };
  $('another').onclick = () => { tries = 0; at = (at + 1) % on.list.length; tune(); };
  $('tunedStop').onclick = stop;
  return {
    stop,
    async open(c) {
      shown = c; draw(on?.code === c.code ? `${on.list[at].name}, live` : '');
      $('listen').hidden = true;
      const list = await stations(c.code).catch(() => []);
      if (shown !== c) return;
      $('listen').hidden = !list.length;
      if (on && on.code !== c.code) { if (list.length) start(c); else { stop(); draw('We have no working station for this country.'); } }
    },
  };
}
