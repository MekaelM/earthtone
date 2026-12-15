// Records the daily news video, frame by frame, from the same globe and the same data the page shows.
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec } from 'mediabunny';
import { createGlobe } from './globe.js';
import { makeTrack, BEAT, BAR } from './music.js';

const W = 1080, H = 1350, FPS = 30, TOTAL = BAR * 12, OPEN = BAR, END = BAR, EDGE = 64;
const CARD = 846, TICKER = 1282, WIPE = 0.28;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (v) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
const out = (v) => 1 - (1 - clamp(v, 0, 1)) ** 4;

/** scene: { mesh, theme, colors, look(score), live, stories: [{ title, outlet, extra, places, told, links }], also: [titles], date, seed, hard, verdict } */
export async function makeClip(scene, onProgress = () => {}) {
  const VIDEO = { width: W, height: H, bitrate: 8e6 };
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], VIDEO);
  if (!codec) throw new Error('This browser cannot record video');
  const { stories } = scene, EACH = (TOTAL - OPEN - END) / stories.length, starts = stories.map((_, i) => OPEN + i * EACH), outro = TOTAL - END;
  const track = await makeTrack(scene.seed, TOTAL, [0, ...starts, outro]);
  const voice = await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: 48000, bitrate: 192e3 });

  const world = document.createElement('canvas'), globe = createGlobe(world, scene.mesh, { theme: scene.theme, manual: true, onHover() {}, onPick() {} });
  globe.layout(W, H, { left: 10, right: W - 10, top: 130, bottom: CARD + 20 }, true);
  globe.paint(scene.live.looks); globe.ring(scene.live.spokes);
  const flat = document.createElement('canvas'); flat.width = W; flat.height = H;
  const g = flat.getContext('2d');
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const source = new CanvasSource(flat, { codec, bitrate: VIDEO.bitrate, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: FPS });
  const sound = voice && new AudioBufferSource({ codec: voice, bitrate: 192e3 });
  if (sound) output.addAudioTrack(sound);
  await output.start();
  if (sound) { await sound.add(track); sound.close(); }

  const { ink, soft, night } = scene.colors;
  const font = (px, weight, stretch = 'normal') => { g.font = `${weight} ${px}px Archivo, sans-serif`; g.fontStretch = stretch; };
  /** Breaks text into lines no wider than `room`, shrinking until it fits in `most` lines. */
  function fitText(text, px, weight, { stretch, room = W - 2 * EDGE, most = 3, least = 30 } = {}) {
    for (; ; px -= 2) {
      font(px, weight, stretch);
      const lines = [''];
      for (const word of text.split(/\s+/)) { const next = `${lines.at(-1)} ${word}`.trim(); if (g.measureText(next).width > room && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next; }
      if (lines.length <= most || px <= least) return { lines: lines.slice(0, most), px, weight, stretch };
    }
  }
  /** Draws fitted lines, each sliding up into place from behind its own edge. Returns the y below them. */
  function say(t, x, y, color, since = 9, leading = 1.04) {
    font(t.px, t.weight, t.stretch); g.fillStyle = color;
    t.lines.forEach((line, i) => {
      const k = out((since - i * 0.07) / 0.45), base = y + i * t.px * leading;
      if (k <= 0) return;
      g.save(); g.beginPath(); g.rect(0, base - t.px * 0.86, W, t.px * 1.12); g.clip();
      g.fillText(line, x, base + (1 - k) * t.px * 1.1); g.restore();
    });
    return y + t.lines.length * t.px * leading;
  }
  const one = (text, px, weight, stretch, room) => fitText(text, px, weight, { stretch, room, most: 1, least: 20 });
  const mix = (hex, part) => `color-mix(in srgb, ${hex} ${part}%, ${night})`;

  // Everything that has to be measured is measured once.
  const cards = stories.map((s) => {
    // Two big lines where they fit, or three smaller ones.
    let title = fitText(s.title, 92, 820, { stretch: 'condensed', most: 2, least: 72 });
    font(title.px, title.weight, title.stretch); if (title.lines.join(' ') !== s.title.trim().replace(/\s+/g, ' ') || title.px <= 72) title = fitText(s.title, 72, 820, { stretch: 'condensed', most: 3, least: 48 });
    return { ...s, title, extra: s.extra && fitText(s.extra.title, 38, 560, { most: 2, least: 32 }), source: one(`Headlines: ${[s.outlet, s.extra?.outlet].filter(Boolean).join(', ')}`, 26, 520), where: s.places.map((p) => p.name).join(' and ') };
  });
  const hello = fitText('Today’s news in 30 seconds', 124, 850, { stretch: 'extra-condensed', most: 2, room: 720 });
  const verdict = fitText(scene.verdict, 112, 840, { stretch: 'extra-condensed', most: 2 });
  font(30, 560); const line = scene.also.length ? `${scene.also.join('     •     ')}     •     ` : '', lineWide = line ? g.measureText(line).width : 0;

  const bare = scene.live.spokes.map((s) => ({ ...s, length: 0.018 }));
  let act = -1, phase = 0, drawn = 0;
  for (let f = 0; f < TOTAL * FPS; f++) {
    const t = f / FPS, at = t >= outro ? stories.length : starts.findLastIndex((s) => t >= s), since = t - (at < 0 ? 0 : at === stories.length ? outro : starts[at]);
    const story = cards[at];
    if (at !== act) {
      act = at; phase = 1; drawn = 0; globe.flow(null);
      if (story) {
        const [p] = story.places;
        globe.ring(bare); globe.paint(new Map(story.places.map((c) => [c.code, { color: story.color, height: 0.9 }])));
        globe.jump({ lat: p.lat * 0.6, lng: p.lng - 50 }); globe.visit({ lat: p.lat, lng: p.lng, r: clamp(p.r * 1.7, 18, 48) }, 1.5);
      } else if (at >= 0) { globe.paint(scene.live.looks); globe.ring(scene.live.spokes); globe.visit({ lat: 12, lng: stories.at(-1).places[0].lng - 40, r: 90 }, 1.8); }
    }
    if (story) {
      // Second half: pull back, and draw a line to every country whose outlets told it.
      const spread = since - EACH * 0.45;
      if (spread >= 0) {
        if (phase === 1) { phase = 2; const [p] = story.places; globe.visit({ lat: clamp(p.lat, -25, 35) * 0.7, lng: p.lng, r: 90 }, 1.1); }
        const now = Math.round(story.told.length * smooth(spread / 1.5));
        if (now !== drawn) {
          drawn = now;
          const told = new Set(story.told.slice(0, now)), home = new Set(story.places.map((c) => c.code));
          globe.paint(new Map([...[...told].map((c) => [c, { color: mix2(story.color, scene.theme.land, 0.55), height: 0.35 }]), ...[...home].map((c) => [c, { color: story.color, height: 0.9 }])]));
          globe.ring(scene.live.spokes.map((s) => ({ ...s, length: told.has(s.code) ? 0.1 : 0.018 })));
          globe.flow(story.links.slice(0, now));
        }
      }
    }
    const beat = t >= BAR && t < outro ? Math.exp(-((t % BEAT) / BEAT) * 5) : 0;
    globe.beat(beat * 0.45);
    globe.step(1 / FPS, at < 0 ? 46 * (1 - t / OPEN) + 6 : 4);

    /* Behind the globe: a glow in the story's colour, and its number, huge. */
    const tint = story?.color ?? scene.colors.hot;
    g.fillStyle = night; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W / 2, 495, 120, W / 2, 495, 740);
    glow.addColorStop(0, mix(tint, 46 + beat * 10)); glow.addColorStop(0.55, mix(tint, 14)); glow.addColorStop(1, night);
    g.fillStyle = glow; g.fillRect(0, 0, W, CARD + 20);
    if (story) {
      const n = String(at + 1); font(980, 900, 'extra-condensed'); g.textAlign = 'right';
      g.fillStyle = mix(tint, 62); g.fillText(n, W - 10, 800 + (1 - out(since / 0.7)) * 160); g.textAlign = 'left';
    }
    g.drawImage(world, 0, 0, W, H);

    /* Where it happened, pinned to the globe until the camera pulls back. */
    if (story) {
      const shown = Math.min(smooth((since - 0.8) / 0.3), 1 - smooth((since - EACH * 0.45) / 0.25));
      if (shown > 0) for (const p of story.places) {
        const s = globe.where(p.lat, p.lng); if (!s.front || s.y > CARD - 60 || s.y < 190) continue;
        const ring = (t % (BEAT * 2)) / (BEAT * 2);
        g.globalAlpha = shown * (1 - ring); g.strokeStyle = ink; g.lineWidth = 5; g.beginPath(); g.arc(s.x, s.y, 12 + ring * 60, 0, 7); g.stroke();
        g.globalAlpha = shown; g.fillStyle = ink; g.beginPath(); g.arc(s.x, s.y, 10, 0, 7); g.fill();
        font(36, 700); const wide = g.measureText(p.name).width + 36, x = clamp(s.x + 24, 20, W - wide - 20);
        g.fillStyle = night; g.beginPath(); g.roundRect(x, s.y - 66, wide, 56, 10); g.fill(); g.fillStyle = ink; g.fillText(p.name, x + 18, s.y - 26); g.globalAlpha = 1;
      }
    }

    /* Top: progress, then the date or the count. */
    const part = (W - 2 * EDGE - 12 * (stories.length - 1)) / stories.length;
    stories.forEach((_, i) => {
      const x = EDGE + i * (part + 12), full = clamp((t - starts[i]) / EACH, 0, 1);
      g.fillStyle = mix(ink, 28); g.beginPath(); g.roundRect(x, 44, part, 10, 5); g.fill();
      if (full) { g.fillStyle = ink; g.beginPath(); g.roundRect(x, 44, Math.max(10, part * full), 10, 5); g.fill(); }
    });
    if (!story) say(one(scene.date, 44, 600), EDGE, 118, ink);
    else {
      say(one(story.where, 60, 800, 'condensed', 620), EDGE, 130, ink, since - 0.15);
      if (phase === 2) {
        font(150, 880, 'extra-condensed'); g.fillStyle = ink; g.fillText(String(drawn), EDGE, 752);
        say(one(drawn === 1 ? 'country reporting it' : 'countries reporting it', 38, 650), EDGE, 800, ink, since - EACH * 0.45);
      }
    }

    /* The card: solid colour, dark words. */
    const card = story?.color ?? ink, lift = 1;
    g.fillStyle = card; g.fillRect(0, CARD, W, H - CARD);
    if (story) {
      const size = story.title.lines.length * story.title.px * 1.0;
      let y = say(story.title, EDGE, CARD + 44 + story.title.px * 0.74, night, since - 0.18, 1.0);
      if (story.extra && since > 1.3) say(story.extra, EDGE, Math.max(y + 12, CARD + 44 + size + 34), night, since - 1.3, 1.16);
      g.globalAlpha = 0.85; say(story.source, EDGE, TICKER - 22, night, since - 0.6); g.globalAlpha = 1;
    } else if (at < 0) say(hello, EDGE, CARD + 150, night, 9, 0.98);
    else {
      const y = say(verdict, EDGE, CARD + 130, night, since - 0.15, 0.98);
      say(one(`${scene.hard} countries have tense or severe news today`, 40, 620), EDGE, y - 22, night, since - 0.45);
      say(one('Made by Earthtone with news data from the GDELT Project', 28, 540), EDGE, TICKER - 22, night, since - 0.7);
    }

    /* Ticker: the other stories. */
    g.fillStyle = night; g.fillRect(0, TICKER, W, H - TICKER);
    if (line) {
      font(30, 560); g.fillStyle = soft;
      for (let x = 210 - ((t * 120) % lineWide); x < W; x += lineWide) g.fillText(line, x, TICKER + 45);
      g.fillStyle = night; g.fillRect(0, TICKER, 200, H - TICKER); font(30, 800); g.fillStyle = ink; g.fillText('Also today', 30, TICKER + 45);
    }

    /* Between stories, the next colour sweeps up over everything, and on off the top. */
    const cut = [...starts, outro].find((c) => Math.abs(t - c) < WIPE);
    if (cut !== undefined) {
      const k = (t - cut) / WIPE, next = cards[starts.indexOf(cut)]?.color ?? ink;
      g.fillStyle = next;
      if (k < 0) { const top = CARD * (1 - smooth(k + 1)) + (H - CARD) * 0; g.fillRect(0, top, W, H - top); } else g.fillRect(0, 0, W, CARD * (1 - smooth(k)));
    }
    await source.add(f / FPS, 1 / FPS);
    if (f % 5 === 0) { onProgress(f / (TOTAL * FPS)); await new Promise((r) => setTimeout(r)); }
  }
  await output.finalize();
  globe.close();
  return new Blob([output.target.buffer], { type: 'video/mp4' });
}
/** Blends two #rrggbb colours. */
function mix2(a, b, part) { const n = (h, i) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16); return `#${[0, 1, 2].map((i) => Math.round(n(a, i) * part + n(b, i) * (1 - part)).toString(16).padStart(2, '0')).join('')}`; }
