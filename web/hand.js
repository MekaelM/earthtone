// Steers the globe with a hand in front of the camera. Every picture is read and forgotten on this computer.
const THUMB = 4, INDEX = 8, WRIST = 0, PALM = [0, 5, 9, 13, 17];
const gap = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 0.75);

/** Calms a trembling signal: steady when it barely moves, quick when it really does (the "One Euro" filter). */
function calm(still = 1.1, eager = 9) {
  let value, slope = 0;
  const share = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
  return (next, dt) => {
    if (value === undefined) return (value = next);
    slope += ((next - value) / dt - slope) * share(1, dt);
    return (value += (next - value) * share(still + eager * Math.abs(slope), dt));
  };
}

/** Calls back: turn(dx, dy) as a share of the picture, let go(), zoom(factor), state('looking' | 'ready' | 'holding' | 'zooming'). */
export async function startHand(video, sketch, { turn, letGo, zoom, state }) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, frameRate: { ideal: 60 }, facingMode: 'user' }, audio: false });
  let running = true;
  const worker = new Worker(new URL('vendor/hand-worker.js', document.baseURI));
  const stop = () => { running = false; letGo(); stream.getTracks().forEach((t) => t.stop()); worker.terminate(); video.srcObject = null; };
  try {
    video.srcObject = stream; await video.play();
    await new Promise((yes, no) => {
      worker.onmessage = ({ data }) => (data.ready ? yes() : no(new Error(data.error)));
      worker.onerror = (e) => no(new Error(e.message));
      worker.postMessage({ folder: new URL('vendor/hand', document.baseURI).href });
    });
  } catch (err) { stop(); throw err; }

  const g = sketch.getContext('2d');
  let tracks = [], busy = false, seen = -1, moving = null, spread = null, settle = calm();
  worker.onmessage = ({ data }) => { busy = false; if (running) read(data.hands, data.at); };
  function read(hands, now) {
    // Follow each hand from picture to picture. One that vanishes for a moment keeps its grip.
    const free = new Set(tracks);
    for (const h of hands) {
      const raw = { x: 1 - PALM.reduce((s, i) => s + h[i].x, 0) / 5, y: PALM.reduce((s, i) => s + h[i].y, 0) / 5 };
      let t = [...free].sort((a, b) => gap(a.raw, raw) - gap(b.raw, raw))[0];
      if (!t || gap(t.raw, raw) > 0.3) { t = { held: false, votes: 0, at: now - 33, fx: calm(), fy: calm() }; tracks.push(t); }
      free.delete(t);
      const dt = Math.max(0.008, (now - t.at) / 1000);
      // The palm is far steadier than the fingertips, so it does the steering and the pinch only holds.
      Object.assign(t, { raw, x: t.fx(raw.x, dt), y: t.fy(raw.y, dt), at: now, h });
      const pinch = gap(h[THUMB], h[INDEX]) / (gap(h[WRIST], h[9]) || 1), wants = pinch < (t.held ? 0.6 : 0.36);
      t.votes = wants === t.held ? 0 : t.votes + 1;
      if (t.votes >= (t.held ? 4 : 2)) { t.held = wants; t.votes = 0; }
    }
    tracks = tracks.filter((t) => now - t.at < 300);
    draw(now);
    const held = tracks.filter((t) => t.held);
    if (held.length === 2) {
      if (moving) letGo();
      const wide = settle(gap(held[0], held[1]), 0.033);
      if (spread && wide > 0.03) zoom(spread / wide);
      spread = wide; moving = null; state('zooming');
    } else {
      if (spread) { spread = null; settle = calm(); }
      const [t] = held;
      if (t) { if (moving?.t === t) turn(t.x - moving.x, t.y - moving.y); moving = { t, x: t.x, y: t.y }; state('holding'); }
      else { if (moving) letGo(); moving = null; state(tracks.length ? 'ready' : 'looking'); }
    }
  }
  function draw(now) {
    g.clearRect(0, 0, sketch.width, sketch.height);
    for (const t of tracks) if (t.at === now) {
      g.fillStyle = t.held ? '#ffd23f' : '#35c9ff';
      for (const p of t.h) { g.beginPath(); g.arc((1 - p.x) * sketch.width, p.y * sketch.height, t.held ? 4 : 3, 0, 7); g.fill(); }
    }
  }
  async function look() {
    if (!running) return;
    if (!busy && video.currentTime !== seen) {
      busy = true; seen = video.currentTime;
      try { const picture = await createImageBitmap(video); worker.postMessage({ picture, at: performance.now() }, [picture]); } catch { busy = false; }
    }
    requestAnimationFrame(look);
  }
  look();
  return stop;
}
