// Writes the video's music from scratch: a new track each day, made of plain waves, so there is nothing to license.
export const BEAT = 60 / 96, BAR = BEAT * 4;
const CHORDS = [ // steps above the key note, one chord per bar
  [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]],
  [[0, 3, 7], [5, 8, 12], [8, 12, 15], [10, 14, 17]],
  [[0, 3, 7], [10, 14, 17], [8, 12, 15], [10, 14, 17]],
  [[0, 3, 7], [3, 7, 10], [10, 14, 17], [5, 8, 12]],
];
const RUNS = [[0, 1, 2, 3, 2, 1, 4, 2], [0, 2, 1, 3, 4, 3, 2, 1], [0, 2, 4, 2, 3, 1, 2, 4], [4, 3, 2, 1, 2, 3, 0, 2]];
export function dice(seed) { let s = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261); return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** seed: today's date. cuts: the times, in seconds, when a new story starts. Resolves to an AudioBuffer. */
export async function makeTrack(seed, seconds, cuts) {
  const RATE = 48000, roll = dice(seed), ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const root = 45 + Math.floor(roll() * 6), chords = CHORDS[Math.floor(roll() * 4)], run = RUNS[Math.floor(roll() * 4)];
  const hz = (note) => 440 * 2 ** ((note - 69) / 12);
  const out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 4; out.attack.value = 0.004; out.release.value = 0.16;
  const main = ctx.createGain(); main.connect(out); out.connect(ctx.destination);
  // Everything but the drums ducks a little on each kick, which makes it pump.
  const duck = ctx.createGain(); duck.connect(main);
  const room = ctx.createConvolver(), tail = ctx.createBuffer(2, RATE * 1.8, RATE);
  for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (roll() * 2 - 1) * (1 - i / d.length) ** 3; }
  room.buffer = tail; const wet = ctx.createGain(); wet.gain.value = 0.22; room.connect(wet); wet.connect(main);
  const hiss = ctx.createBuffer(1, RATE * 3, RATE); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = roll() * 2 - 1; }

  function voice({ at, length, note, type = 'sawtooth', level, attack = 0.005, cut = 1800, cutEnd = cut, q = 0.7, pan = 0, detune = 0, send = 0, to = duck }) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    o.type = type; o.frequency.value = hz(note); o.detune.value = detune; f.Q.value = q; p.pan.value = pan;
    f.frequency.setValueAtTime(cut, at); f.frequency.exponentialRampToValueAtTime(cutEnd, at + length);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(level, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(f).connect(g).connect(p).connect(to);
    if (send) { const s = ctx.createGain(); s.gain.value = send; p.connect(s); s.connect(room); }
    o.start(at); o.stop(at + length + 0.02);
  }
  function noise({ at, length, level, type = 'highpass', from, till = from, rise = false, send = 0 }) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = hiss; f.type = type; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(till, at + length);
    g.gain.setValueAtTime(rise ? 0.0001 : level, at); g.gain.exponentialRampToValueAtTime(rise ? level : 0.0001, at + length);
    s.connect(f).connect(g).connect(main); if (send) { const w = ctx.createGain(); w.gain.value = send; g.connect(w); w.connect(room); }
    s.start(at, roll()); s.stop(at + length);
  }
  function thump(at, level, from, to, length) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + length * 0.35);
    g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(main); o.start(at); o.stop(at + length);
  }

  const bars = Math.floor(seconds / BAR), end = bars - 1;
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * BAR, last = bar === end, chord = last ? chords[0] : chords[bar % 4], drums = bar > 0 && !last;
    // Wide, soft chord underneath.
    for (const [i, n] of chord.entries()) for (const side of [-1, 1]) {
      voice({ at: t0, length: last ? BAR : BAR * 1.15, note: root + 12 + n, level: 0.05, attack: 0.25, cut: last ? 2200 : 700, cutEnd: last ? 300 : 1500, pan: side * 0.6, detune: side * (6 + i * 2), send: 0.5 });
    }
    if (last) { voice({ at: t0, length: BAR, note: root - 12 + chord[0], type: 'triangle', level: 0.35, cut: 400 }); continue; }
    // The quick running pattern that carries the news feel.
    for (let i = 0; i < 16; i++) {
      const k = run[i % 8], n = chord[k % 3] + 12 * Math.floor(k / 3), strong = i % 4 === 0;
      voice({ at: t0 + (i * BEAT) / 4, length: 0.2, note: root + 24 + n, type: 'square', level: strong ? 0.075 : 0.045, cut: 1400 + bar * 180, cutEnd: 500, q: 3, pan: i % 2 ? 0.35 : -0.35, send: 0.35 });
    }
    for (let i = 0; i < 8; i++) if (bar) voice({ at: t0 + (i * BEAT) / 2, length: 0.27, note: root - 12 + chord[0] % 12, level: i % 2 ? 0.2 : 0.14, cut: 650, cutEnd: 160, q: 2 });
    if (!drums) continue;
    for (const b of [0, 1, 2, 3]) {
      const at = t0 + b * BEAT;
      thump(at, 0.75, 150, 44, 0.3);
      duck.gain.setValueAtTime(0.55, at); duck.gain.linearRampToValueAtTime(1, at + BEAT * 0.55);
      if (b % 2) { noise({ at, length: 0.17, level: 0.3, type: 'bandpass', from: 1900, send: 0.4 }); noise({ at, length: 0.09, level: 0.12, from: 5000 }); }
    }
    for (let i = 0; i < 16; i++) noise({ at: t0 + (i * BEAT) / 4, length: i % 4 === 2 ? 0.1 : 0.035, level: i % 4 === 2 ? 0.09 : 0.04, from: 8000 });
  }
  // Each new story lands on a deep hit, with a whoosh leading into it.
  for (const at of cuts) {
    thump(at, 0.8, 95, 30, 1.1); noise({ at, length: 1.3, level: 0.16, from: 3500, till: 900, send: 0.6 });
    if (at > 0.6) noise({ at: at - 0.6, length: 0.6, level: 0.16, type: 'bandpass', from: 500, till: 7000, rise: true });
  }
  main.gain.setValueAtTime(1, seconds - 1.1); main.gain.linearRampToValueAtTime(0, seconds - 0.02);
  const track = await ctx.startRendering();
  // Round off the drum peaks, so the whole track can sit at the loudness of other videos.
  for (let c = 0; c < 2; c++) { const d = track.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * 3.2); }
  let peak = 0; for (let c = 0; c < 2; c++) for (const v of track.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  for (let c = 0; c < 2; c++) { const d = track.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= 0.84 / peak; }
  return track;
}
