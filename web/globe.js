// The 3D globe. The world is one pre-built mesh; colours, heights and the spotlight are
// worked out on the graphics card, so nothing is rebuilt when you hover, select or fly.
import {
  BufferGeometry, Color, DataTexture, FloatType, GLSL3, InterleavedBuffer, InterleavedBufferAttribute, LineSegments, Mesh,
  NearestFilter, PerspectiveCamera, Sphere, Vector2, RawShaderMaterial, RGBAFormat, Scene, SphereGeometry, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget,
  InstancedBufferAttribute, InstancedBufferGeometry, BackSide, DoubleSide, BufferAttribute, CustomBlending, OneFactor, OneMinusSrcAlphaFactor,
} from 'three';
import { skyAt } from './sky.js';

const RAD = Math.PI / 180, FOV = 34, HALF = Math.tan((FOV / 2) * RAD), OCEAN = 255;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const direction = (lat, lng, v = new Vector3()) => v.set(Math.cos(lat * RAD) * Math.sin(lng * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lng * RAD));
const turn = (from, to) => ((to - from + 540) % 360 + 360) % 360 - 180; // shortest way round
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

// Breaking stories send ripples over land and sea.
const WAVES = `
  uniform vec4 uWave[4], uWaveTint[4]; // where a ripple began and how far it has spread; its colour and strength
  float ripple(vec3 dir, int i) { if (uWave[i].w < 0.) return 0.; float x = (acos(clamp(dot(dir, uWave[i].xyz), -1., 1.)) - uWave[i].w) / .028; return exp(-x * x) * uWaveTint[i].a; }`;

// Two small tables hold one entry per country: [red, green, blue, height] and [spotlit, hovered, linked by news flow, 0].
const PLACE = `
  precision highp float; precision highp sampler2D;${WAVES}
  in vec3 position; in vec2 tag;
  uniform mat4 projectionMatrix, viewMatrix;
  uniform sampler2D uLook, uState; uniform float uRise, uLift, uBreath;
  out vec3 vDir; out vec3 vColor; out float vLevel; out float vHeat; out vec3 vState; flat out float vId;
  void main() {
    ivec2 at = ivec2(int(tag.x + .5), 0);
    vec4 look = texelFetch(uLook, at, 0);
    vState = texelFetch(uState, at, 0).xyz;
    vDir = normalize(position); vColor = look.rgb; vLevel = tag.y; vId = tag.x; vHeat = clamp(look.a / .045, 0., 1.);
    float top = .004 + uRise * (look.a * (1. + .4 * uBreath) + .022 * vState.x + .006 * vState.y) + (tag.y > 1.5 ? .004 : 0.) + uLift;
    for (int i = 0; i < 4; i++) top += .016 * ripple(vDir, i);
    gl_Position = projectionMatrix * viewMatrix * vec4(vDir * (1. + top * min(tag.y, 1.)), 1.);
  }`;
const LIGHT = `
  precision highp float;
  uniform vec3 uLight, uFocus, uSun; uniform float uSpot, uReach, uBreath, uDark;${WAVES}
  vec3 waves(vec3 dir) { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += uWaveTint[i].rgb * ripple(dir, i); return c; }
  // Everything outside the pool of light falls into the dark when a country is selected.
  float pool(vec3 dir) { float a = acos(clamp(dot(dir, uFocus), -1., 1.)); return 1. - smoothstep(uReach, uReach * 1.35 + .16, a); }
  float lit(vec3 dir) { return (.82 + .4 * max(dot(dir, uLight), 0.)) * mix(.72, 1.1, smoothstep(-.12, .12, dot(dir, uSun))); } // darker where it is night now`;

const LAND = `${LIGHT}
  in vec3 vDir; in vec3 vColor; in float vLevel; in float vHeat; in vec3 vState; out vec4 color;
  void main() {
    float strata = fract(vLevel * 5.), wall = vLevel >= .999 ? 1. : mix(.38, .74, vLevel) * (strata < .22 ? .6 : 1.); // raised land shows its layers
    float dim = mix(1., mix(mix(.17, .5, pool(vDir)), 1.12, max(vState.x, vState.z * .82)), uSpot);
    vec3 c = vColor * mix(lit(vDir), 1.12, vHeat * .8) * wall * dim * (1. + .22 * vHeat * uBreath) + waves(vDir) * wall * .75; // tense land glows, even at night
    color = vec4(mix(c, vec3(1., .97, .9), .16 * vState.y), 1.);
  }`;
const BORDER = `${LIGHT}
  in vec3 vDir; in vec3 vColor; in float vLevel; in vec3 vState; uniform vec3 uBorder; out vec4 color;
  void main() {
    float dim = mix(1., mix(.3, .7, pool(vDir)), uSpot);
    color = vec4(mix(uBorder * dim * (1. - .5 * uDark), vec3(1., .97, .9), max(max(vState.x, vState.y * .8), vState.z * .35)), 1.);
  }`;
const SEA_AT = `
  precision highp float;
  in vec3 position; uniform mat4 projectionMatrix, viewMatrix; out vec3 vDir;
  void main() { vDir = normalize(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const SEA = `${LIGHT}
  in vec3 vDir; uniform vec3 uSea, uTone, uEye; out vec4 color;
  float grid(float deg) { float g = abs(fract(deg / 15. - .5) - .5) * 15.; return 1. - smoothstep(0., fwidth(deg) * 1.2, g); }
  void main() {
    float lat = degrees(asin(clamp(vDir.y, -1., 1.))), lng = degrees(atan(vDir.x, vDir.z));
    float lines = max(grid(lat), abs(lat) < 75. && abs(lng) < 179. ? grid(lng) : 0.);
    float rim = pow(1. - max(dot(vDir, normalize(uEye - vDir)), 0.), 3.);
    float p = pool(vDir);
    float sun = dot(vDir, uSun), dusk = 1. - smoothstep(0., fwidth(sun) * 1.4, abs(sun)); // the line between day and night
    vec3 c = uSea * (.6 + 1.1 * max(dot(vDir, uLight), 0.)) * mix(.62, 1.1, smoothstep(-.12, .12, sun)) + .035 * lines + uTone * .4 * dusk;
    c = mix(c, c * mix(.35, 1.1, p) + uTone * .22 * p, uSpot);
    color = vec4((c + uTone * rim * .95 * max(dot(vDir, uLight) + .35, 0.)) * (1. - .72 * uDark) + waves(vDir) * .6, 1.);
  }`;
const HALO = `
  precision highp float; in vec3 vDir; uniform vec3 uTone, uEye, uLight; uniform float uBreath, uDark; out vec4 color;
  void main() {
    vec3 ray = normalize(vDir * 1.16 - uEye);
    float miss = length(uEye - dot(uEye, ray) * ray); // how close this line of sight passes to the centre
    float a = pow(clamp((1.16 - miss) / .16, 0., 1.), 2.2) * (.14 + .62 * max(dot(vDir, uLight) + .3, 0.)) * (1. + .5 * uBreath) * (1. - .5 * uDark);
    color = vec4(uTone * a, a * .6);
  }`;
// News flow: ribbons that rise off the globe, with light travelling from one country to the other.
const ARC_AT = `
  precision highp float;
  in vec2 position; in vec3 aFrom, aTo, aColor, aShape; // aShape: width, phase, moment it appeared
  uniform mat4 projectionMatrix, viewMatrix; uniform vec2 uScreen; uniform float uTime, uStill;
  out vec3 vColor; out float vAlong; out float vSide; out float vPhase; out float vGrow; out float vBeam;
  vec4 at(float t) {
    if (vBeam > .5) return projectionMatrix * viewMatrix * vec4(aFrom * (1.01 + t * .34), 1.); // a beacon, straight up
    float a = acos(clamp(dot(aFrom, aTo), -1., 1.)), s = max(sin(a), .001);
    vec3 dir = normalize((sin((1. - t) * a) * aFrom + sin(t * a) * aTo) / s);
    float up = 1.03 + (.03 + .11 * a) * 4. * t * (1. - t);
    return projectionMatrix * viewMatrix * vec4(dir * up, 1.);
  }
  void main() {
    vBeam = distance(aFrom, aTo) < .0001 ? 1. : 0.;
    vGrow = mix(clamp((uTime - aShape.z) / 1.1, 0., 1.), 1., uStill); vGrow = 1. - pow(1. - vGrow, 3.);
    float t = position.x * vGrow;
    vec4 here = at(t), next = at(t + .01);
    vec2 way = normalize((next.xy / next.w - here.xy / here.w) * uScreen + 1e-6);
    here.xy += vec2(-way.y, way.x) / uScreen * position.y * aShape.x * here.w;
    vColor = aColor; vAlong = t; vSide = position.y; vPhase = aShape.y;
    gl_Position = here;
  }`;
const ARC = `
  precision highp float;
  in vec3 vColor; in float vAlong, vSide, vPhase, vGrow, vBeam; uniform float uTime, uStill; out vec4 color;
  void main() {
    float behind = fract(uTime * .32 + vPhase - vAlong);      // distance behind the travelling light
    float spark = mix(exp(-behind * 8.), .35, uStill);
    float soft = 1. - smoothstep(.35, 1., abs(vSide));
    float a = soft * (.3 + .7 * spark) * smoothstep(0., .03, vAlong) * vGrow;
    a = mix(a, soft * vGrow * pow(1. - vAlong, 1.4) * (.75 + .25 * sin(uTime * 3. + vPhase * 6.)), vBeam);
    color = vec4(mix(vColor, vec3(1., .98, .93), spark * .55) * a, a);
  }`;
// The ring: one spoke per country around the rim of the globe, as long as its news is tense.
const SPOKE_AT = `
  precision highp float; precision highp sampler2D;
  in vec2 position; in vec3 aSpoke; // country number, angle, length
  uniform sampler2D uLook, uState; uniform vec2 uScreen; uniform vec3 uDisc; uniform float uSpot, uRise, uRing;
  out vec4 vColor;
  void main() {
    ivec2 at = ivec2(int(aSpoke.x + .5), 0);
    vec3 state = texelFetch(uState, at, 0).xyz;
    float on = max(state.x, state.y), width = max(1.1, uDisc.z * .0078) * (1. + .7 * on);
    vec2 out_ = vec2(sin(aSpoke.y), cos(aSpoke.y)), side = vec2(out_.y, -out_.x);
    float r = uDisc.z * (1.075 + position.y * uRise * (aSpoke.z + .05 * on));
    vec2 px = uDisc.xy + out_ * r + side * position.x * width;
    vec3 c = texelFetch(uLook, at, 0).rgb;
    vColor = vec4(mix(c, vec3(1., .97, .9), .75 * on), uRing * mix(1., mix(.22, 1., max(on, state.z)), uSpot));
    gl_Position = vec4(px / uScreen, 0., 1.);
  }`;
const SPOKE = `precision highp float; in vec4 vColor; out vec4 color; void main() { color = vec4(vColor.rgb * vColor.a, vColor.a); }`;
const WHO = `precision highp float; flat in float vId; out vec4 color; void main() { color = vec4(vId / 255., 0., 0., 1.); }`;
const NOBODY = `precision highp float; out vec4 color; void main() { color = vec4(1., 0., 0., 1.); }`;

export function createGlobe(canvas, buffer, { theme, still = false, manual = false, onHover, onPick, onRim }) {
  const size = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const number = new Map(head.codes.map((c, i) => [c, i]));
  let offset = 4 + size;
  const corners = (count) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new InterleavedBufferAttribute(new InterleavedBuffer(new Int16Array(buffer, offset, count * 4), 4), 3, 0, true));
    g.setAttribute('tag', new InterleavedBufferAttribute(new InterleavedBuffer(new Uint8Array(buffer, offset, count * 8), 8), 2, 6, false));
    offset += count * 8;
    return g;
  };
  const landShape = corners(head.land);
  landShape.setIndex(new BufferAttribute(new Uint32Array(buffer, offset, head.triangles), 1));
  offset += head.triangles * 4;
  const borderAt = offset, borderShape = corners(head.borders);

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let sharpness = manual ? 1 : Math.min(devicePixelRatio, 2);
  renderer.setClearColor(0, 0);

  const table = () => { const t = new DataTexture(new Float32Array(256 * 4), 256, 1, RGBAFormat, FloatType); t.minFilter = t.magFilter = NearestFilter; return t; };
  const look = table(), state = table(), lookTo = new Float32Array(256 * 4), stateTo = new Float32Array(256 * 4);
  const rgb = (hex) => { const c = new Color().setStyle(hex, ''); return new Vector3(c.r, c.g, c.b); };
  const u = {
    uLook: { value: look }, uState: { value: state }, uRise: { value: still ? 1 : 0 }, uLift: { value: 0 },
    uLight: { value: new Vector3() }, uEye: { value: new Vector3() }, uFocus: { value: new Vector3(0, 0, 1) }, uSun: { value: new Vector3(0, 0, 1) }, uSpot: { value: 0 }, uReach: { value: 0.1 },
    uSea: { value: rgb(theme.sea) }, uTone: { value: rgb(theme.glow) }, uBorder: { value: rgb(theme.border) }, uBreath: { value: 0 }, uDark: { value: 0 },
    uWave: { value: Array.from({ length: 4 }, () => new Vector4(0, 0, 1, -1)) }, uWaveTint: { value: Array.from({ length: 4 }, () => new Vector4()) },
  };
  const material = (vertexShader, fragmentShader, more = {}) => new RawShaderMaterial({ glslVersion: GLSL3, uniforms: { ...u, ...more.uniforms }, vertexShader, fragmentShader, ...more.options });
  const scene = new Scene(), pickScene = new Scene();
  const ball = new SphereGeometry(1, 160, 96);
  const land = new Mesh(landShape, material(PLACE, LAND, { options: { side: DoubleSide } }));
  const border = new LineSegments(borderShape, material(PLACE, BORDER, { uniforms: { uLift: { value: 0.0006 } } }));
  const halo = new Mesh(new SphereGeometry(1.16, 96, 64), material(SEA_AT, HALO, { options: { side: BackSide, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } }));
  scene.add(halo, new Mesh(ball, material(SEA_AT, SEA)), land, border);
  const strip = [], order = [], STEPS = 72, ARCS = 80;
  for (let i = 0; i <= STEPS; i++) {
    strip.push(i / STEPS, -1, i / STEPS, 1);
    if (i < STEPS) order.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
  }
  const arcShape = new InstancedBufferGeometry();
  arcShape.setAttribute('position', new BufferAttribute(new Float32Array(strip), 2)); arcShape.setIndex(order);
  const arcParts = Object.fromEntries([['aFrom', 3], ['aTo', 3], ['aColor', 3], ['aShape', 3]].map(([name, n]) => {
    const part = new InstancedBufferAttribute(new Float32Array(ARCS * n), n);
    arcShape.setAttribute(name, part);
    return [name, part];
  }));
  arcShape.instanceCount = 0;
  const overlay = { depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
  const flowing = { uScreen: { value: new Vector2(1, 1) }, uTime: { value: 10 }, uStill: { value: still ? 1 : 0 } };
  const arcs = new Mesh(arcShape, material(ARC_AT, ARC, { uniforms: flowing, options: { ...overlay, side: DoubleSide } }));
  arcs.visible = false;

  const spokeShape = new InstancedBufferGeometry();
  spokeShape.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 1, 0, 1, 1, -1, 1]), 2)); spokeShape.setIndex([0, 1, 2, 0, 2, 3]);
  const spokes = new InstancedBufferAttribute(new Float32Array(256 * 3), 3);
  spokeShape.setAttribute('aSpoke', spokes); spokeShape.instanceCount = 0;
  let ringOrder = [];
  const lengthTo = new Float32Array(256 * 3);
  const ringing = { uScreen: flowing.uScreen, uDisc: { value: new Vector3(0, 0, 1) }, uRing: { value: 0 } };
  const setSky = () => { const { sun } = skyAt(Date.now()); direction(sun.lat, sun.lng, u.uSun.value); };
  setSky();
  scene.add(arcs, new Mesh(spokeShape, material(SPOKE_AT, SPOKE, { uniforms: ringing, options: { ...overlay, side: DoubleSide, depthTest: false } })));
  pickScene.add(new Mesh(ball, material(SEA_AT, NOBODY)), new Mesh(landShape, material(PLACE, WHO, { options: { side: DoubleSide } })));
  for (const s of [scene, pickScene]) for (const o of s.children) { o.frustumCulled = false; o.geometry.boundingSphere ??= new Sphere(); }

  const camera = new PerspectiveCamera(FOV, 1, 0.1, 30), pickCamera = camera.clone();
  const pixel = new WebGLRenderTarget(1, 1), seen = new Uint8Array(4);

  let W = 1, H = 1, free = { left: 0, top: 0, right: 1, bottom: 1 };
  const view = { lat: 18, lng: 20, d: 5, x: 0, y: 0 };
  const speed = { lat: 0, lng: 0 };
  let dTo = null, flight = null, steer = null, spinRate = 1.05, selected = null, hovered = OCEAN, spinning = false, drag = null, spotTo = 0;
  const toneTo = rgb(theme.glow);
  let breath = 0, inhale = 0, darkTo = 0, nextWave = 0;
  const waves = Array.from({ length: 4 }, () => null);

  // Distances that make the globe, or one country, fit the part of the screen that is free.
  const room = () => Math.min(free.right - free.left, free.bottom - free.top) / H;
  const whole = () => 1 / Math.sin(Math.atan(0.745 * room() * HALF)); // leaves room for the ring
  const fit = (r) => clamp(Math.cos(r * RAD) + Math.sin(r * RAD) / (0.58 * room() * HALF), 1.62, whole());
  const middle = () => ({ x: (free.left + free.right - W) / 2, y: (free.top + free.bottom - H) / 2 });

  function fly(to, seconds) {
    const from = { ...view }, turnLng = turn(view.lng, to.lng);
    const far = Math.hypot(turnLng * Math.cos(((view.lat + to.lat) / 2) * RAD), to.lat - view.lat);
    speed.lat = speed.lng = 0; dTo = null;
    const start = u.uSpot.value < 0.05 ? direction(view.lat, view.lng) : u.uFocus.value.clone();
    flight = {
      t: 0, length: still ? 0.001 : seconds ?? clamp(0.95 + far / 130, 1, 2), from, to: { ...from, ...to }, turnLng, start, reachFrom: u.uReach.value,
      // Pull back mid-flight on long trips, so it feels like travelling rather than sliding.
      arc: far > 25 ? Math.max(0, (whole() - Math.max(from.d, to.d)) * clamp(far / 90, 0, 0.85)) : 0,
    };
    wake();
  }

  function advance(dt) {
    let moving = false;
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.length);
      const { from, to, turnLng, arc } = flight, k = ease(flight.t);
      view.lat = from.lat + (to.lat - from.lat) * k;
      view.lng = from.lng + turnLng * k;
      view.d = from.d + (to.d - from.d) * k + arc * Math.sin(Math.PI * k);
      view.x = from.x + (to.x - from.x) * k;
      view.y = from.y + (to.y - from.y) * k;
      if (flight.focus) {
        // The light leads the camera slightly.
        const s = ease(Math.min(1, flight.t * 1.2));
        u.uFocus.value.copy(flight.start).lerp(flight.focus, s).normalize();
        u.uReach.value = flight.reachFrom + (flight.reach - flight.reachFrom) * s;
      }
      if (flight.t === 1) flight = null;
      moving = true;
    } else {
      if (steer) {
        // Hand steering arrives in jumps, a camera picture at a time. Spend each one over the next few drawn frames.
        // They arrive like a weight on a damped spring, so neither the place nor the speed ever jumps.
        const w = 17, fall = Math.exp(-w * dt), glide = (left, rate) => { const k = (w * left - rate) * dt; return [(left + k) * fall, (rate + w * k) * fall]; };
        const [lngLeft, lngRate] = glide(steer.lng, steer.lngRate), [latLeft, latRate] = glide(steer.lat, steer.latRate);
        const lng = steer.lng - lngLeft, lat = steer.lat - latLeft;
        steer.lng = lngLeft; steer.lat = latLeft; steer.lngRate = lngRate; steer.latRate = latRate;
        view.lng += lng; view.lat = clamp(view.lat + lat, -80, 80);
        const ease = 1 - Math.exp(-dt * 9);
        speed.lng = clamp(speed.lng + (lng / dt - speed.lng) * ease, -90, 90); speed.lat = clamp(speed.lat + (lat / dt - speed.lat) * ease, -60, 60);
        moving = true;
      }
      if (dTo !== null) {
        view.d += (dTo - view.d) * (1 - Math.exp(-dt * 10));
        if (Math.abs(dTo - view.d) < 0.001) dTo = null;
        moving = true;
      }
      if (!drag && !steer) {
        const fade = Math.exp(-dt * 3.2);
        speed.lat *= fade;
        if (spinning && selected === null) { speed.lng += (-spinRate - speed.lng) * (1 - Math.exp(-dt * 2.5)); moving = true; } else speed.lng *= fade;
        if (Math.abs(speed.lng) + Math.abs(speed.lat) > 0.05) { view.lng += speed.lng * dt; view.lat = clamp(view.lat + speed.lat * dt, -80, 80); moving = true; }
      }
    }
    if (u.uRise.value < 1) { u.uRise.value = Math.min(1, u.uRise.value + dt / 1.1); moving = true; }
    // Breathing rests whenever the spin is paused, so one button stops all of it.
    if (breath && spinning && !still) { inhale += (dt / breath) * 2 * Math.PI; u.uBreath.value = (1 - Math.cos(inhale)) / 2; moving = true; }
    else if (u.uBreath.value > 0) { u.uBreath.value = Math.max(0, u.uBreath.value - dt); inhale = 0; moving = true; }
    waves.forEach((w, i) => {
      if (!w) return;
      w.t += dt / 3;
      if (w.t >= 1) { waves[i] = null; u.uWave.value[i].w = -1; } else { u.uWave.value[i].w = w.reach * (1 - (1 - w.t) ** 1.7); u.uWaveTint.value[i].w = w.strength * (1 - w.t) ** 1.4; }
      moving = true;
    });
    if (Math.abs(darkTo - u.uDark.value) > 0.002) { u.uDark.value += (darkTo - u.uDark.value) * (still ? 1 : 1 - Math.exp(-dt * 2.2)); moving = true; } else u.uDark.value = darkTo;
    if (arcs.visible) { flowing.uTime.value += dt; if (!still) moving = true; }
    const soft = still ? 1 : 1 - Math.exp(-dt * 5), quick = still ? 1 : 1 - Math.exp(-dt * 16);
    // The second channel can move at its own pace: in the state texture it is the pointer's highlight.
    const approach = (now, goal, rate, second = rate) => {
      let busy = false;
      for (let i = 0; i < now.length; i++) { const gap = goal[i] - now[i]; if (gap) { now[i] = Math.abs(gap) < 0.002 ? goal[i] : now[i] + gap * (i % 4 === 1 ? second : rate); busy = true; } }
      return busy;
    };
    let growing = false;
    for (let i = 2; i < ringOrder.length * 3; i += 3) { const gap = lengthTo[i] - spokes.array[i]; if (gap) { spokes.array[i] = Math.abs(gap) < 0.001 ? lengthTo[i] : spokes.array[i] + gap * soft; growing = true; } }
    if (growing) { spokes.needsUpdate = true; moving = true; }
    if (approach(look.image.data, lookTo, soft)) { look.needsUpdate = true; moving = true; }
    if (approach(state.image.data, stateTo, soft, quick)) { state.needsUpdate = true; moving = true; }
    if (Math.abs(spotTo - u.uSpot.value) > 0.002) { u.uSpot.value += (spotTo - u.uSpot.value) * soft; moving = true; } else u.uSpot.value = spotTo;
    if (u.uTone.value.distanceTo(toneTo) > 0.002) { u.uTone.value.lerp(toneTo, soft); moving = true; }
    return moving;
  }

  let lastRim = '', born = new Map();
  const right = new Vector3(), up = new Vector3();
  function place() {
    direction(view.lat, view.lng, camera.position).multiplyScalar(view.d);
    camera.up.set(0, 1, 0); camera.lookAt(0, 0, 0);
    camera.aspect = W / H;
    camera.setViewOffset(W, H, -view.x, -view.y, W, H);
    camera.updateMatrixWorld();
    // The lamp hangs over the viewer's left shoulder.
    right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
    u.uEye.value.copy(camera.position);
    // Where the globe's rim is on screen. The ring hugs it, and leaves when the camera comes close.
    const r = (H / 2) * Math.tan(Math.asin(1 / view.d)) / HALF, near = clamp((view.d / whole() - 0.72) / 0.2, 0, 1);
    const ring = near * near * (3 - 2 * near) * (1 - u.uDark.value);
    ringing.uDisc.value.set(view.x, -view.y, r); ringing.uRing.value = ring;
    const key = `${view.x.toFixed(1)},${view.y.toFixed(1)},${r.toFixed(1)},${ring.toFixed(2)}`;
    if (key !== lastRim) { lastRim = key; onRim?.({ x: W / 2 + view.x, y: H / 2 + view.y, r, shown: ring }); }
  }

  let frame = 0, last = 0, slow = 0, frames = 0, pace = 1 / 60, owed = 0, resting = false;
  function wake() { if (!frame && !manual && !resting) { last = 0; owed = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    const gap = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    // Browsers report uneven gaps between even frames. Move by the steady pace, and pay back any difference slowly.
    const real = Math.min(gap, 0.1);
    pace += (real - pace) * 0.1; owed += real;
    const dt = Math.min(owed, pace + (owed - pace) * 0.2); owed -= dt;
    const moving = advance(dt);
    place();
    renderer.render(scene, camera);
    frames++;
    // On a slow computer, draw fewer pixels rather than fewer frames.
    if (gap < 0.25) slow = slow * 0.95 + gap * 0.05;
    if (frames % 40 === 0 && slow > 0.024 && sharpness > 1) { sharpness = Math.max(1, sharpness - 0.35); slow = 0; resize(); }
    frame = (moving || drag) && !resting ? requestAnimationFrame(tick) : 0; // nothing moving, or nobody looking: stop drawing altogether
  }
  function resize() { flowing.uScreen.value.set(W / 2, H / 2); renderer.setPixelRatio(sharpness); renderer.setSize(W, H, false); wake(); }

  // Which country is under a point: draw one pixel with country numbers for colours, and read it back.
  let picking = false;
  async function pick(x, y) {
    pickCamera.copy(camera);
    pickCamera.setViewOffset(W, H, x - view.x, y - view.y, 1, 1);
    renderer.setRenderTarget(pixel);
    renderer.setClearColor(0xffffff, 1); renderer.clear();
    renderer.render(pickScene, pickCamera);
    renderer.setRenderTarget(null); renderer.setClearColor(0, 0);
    await renderer.readRenderTargetPixelsAsync(pixel, 0, 0, 1, 1, seen);
    return seen[0];
  }
  /** The country whose spoke is under a point, or null. */
  function spokeAt(x, y) {
    const d = ringing.uDisc.value, dx = x - W / 2 - d.x, dy = H / 2 - y - d.y, far = Math.hypot(dx, dy) / d.z;
    if (ringing.uRing.value < 0.6 || far < 1.06 || far > 1.27) return null;
    const angle = (Math.atan2(dx, dy) + 2 * Math.PI) % (2 * Math.PI);
    const gap = (s) => Math.abs(((s.angle - angle + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    const best = ringOrder.reduce((a, b) => (gap(b) < gap(a) ? b : a), ringOrder[0]);
    return best && gap(best) < 0.04 ? best.id : null;
  }
  const codeAt = (id) => head.codes[id] ?? null;
  function hover(id) {
    if (id === hovered) return;
    if (hovered < 254) stateTo[hovered * 4 + 1] = 0;
    hovered = id;
    if (id < 254) stateTo[id * 4 + 1] = 1;
    wake();
  }

  let pointer = null;
  async function look_under() {
    if (picking || drag || flight || !pointer) return;
    picking = true;
    const p = pointer; pointer = null;
    try { const id = spokeAt(p.x, p.y) ?? await pick(p.x, p.y); if (!drag) { hover(id); onHover(codeAt(id), p); } } finally { picking = false; }
    if (pointer) requestAnimationFrame(look_under);
  }
  const where = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const p = where(e);
    drag = { ...p, x0: p.x, y0: p.y, at: performance.now(), moved: false, was: spinning };
    speed.lat = speed.lng = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = where(e);
    if (!drag) { if (e.pointerType === 'mouse') { pointer = p; look_under(); } return; }
    if (!drag.moved && Math.hypot(p.x - drag.x0, p.y - drag.y0) < 6) return;
    if (!drag.moved) { drag.moved = true; flight = null; onHover(null); hover(OCEAN); drag.x = p.x; drag.y = p.y; }
    const perPixel = ((2 * HALF * (view.d - 1)) / H / RAD) * 1.05, now = performance.now(), dt = Math.max((now - drag.at) / 1000, 0.004);
    const dLng = (-(p.x - drag.x) * perPixel) / Math.max(0.35, Math.cos(view.lat * RAD)), dLat = (p.y - drag.y) * perPixel;
    view.lng += dLng; view.lat = clamp(view.lat + dLat, -80, 80);
    speed.lng = clamp(speed.lng * 0.6 + (dLng / dt) * 0.4, -220, 220); speed.lat = clamp(speed.lat * 0.6 + (dLat / dt) * 0.4, -160, 160);
    Object.assign(drag, p, { at: now });
    wake();
  });
  const release = async (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved) { if (performance.now() - d.at > 90 || still) speed.lat = speed.lng = 0; wake(); return; }
    if (e.type === 'pointerup') { const code = codeAt(spokeAt(d.x0, d.y0) ?? await pick(d.x0, d.y0)); if (code) onPick(code); }
    wake();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => { pointer = null; if (!drag) { hover(OCEAN); onHover(null); } });

  return {
    /** colors: Map of code to { color: '#rrggbb', height: 0..1 }; anything missing keeps the plain land colour. */
    paint(colors, rest = theme.land) {
      const plain = rgb(rest);
      for (let i = 0; i < 256; i++) {
        const c = colors.get(head.codes[i]), v = c ? rgb(c.color) : plain;
        lookTo.set([v.x, v.y, v.z, c ? 0.06 * c.height : 0], i * 4);
      }
      if (!frames) { look.image.data.set(lookTo); look.needsUpdate = true; }
      wake();
    },
    /** The free rectangle of the canvas, in CSS pixels: where the globe should be centred. */
    layout(width, height, rect, jump) {
      const changed = W !== width || H !== height;
      W = width; H = height; free = rect;
      if (changed) resize();
      if (jump) Object.assign(view, middle(), { d: whole() });
    },
    select(c, tone, far = false) {
      if (selected !== null) stateTo[selected * 4] = 0;
      selected = number.get(c.code) ?? null;
      if (selected !== null) stateTo[selected * 4] = 1;
      spotTo = far ? 0.7 : 1; toneTo.copy(rgb(tone));
      // For news flow, look from a little nearer the equator, so the lines are seen rising instead of end on.
      fly({ lat: clamp(c.lat, -70, 72) * (far ? 0.5 : 1) - (far && Math.abs(c.lat) < 20 ? 14 : 0), lng: c.lng + (far ? 16 : 0), d: far ? whole() : fit(Math.max(c.r, 0.6)), ...middle() });
      flight.focus = direction(c.lat, c.lng); flight.reach = clamp(c.r * 1.15, 2.2, 40) * RAD;
    },
    clear() {
      if (selected !== null) stateTo[selected * 4] = 0;
      selected = null; spotTo = 0; toneTo.copy(rgb(theme.glow));
      fly({ lat: clamp(view.lat, -15, 30), lng: view.lng, d: whole(), ...middle() }, 1.1);
    },
    /** Draws news flow. links: [{ from, to, color, weight 0..1 }], where from and to are countries; the same country twice is a beacon. Null clears it. Lines already drawn stay put. */
    flow(links) {
      for (let i = 0; i < 256; i++) stateTo[i * 4 + 2] = 0;
      arcs.visible = !!links?.length;
      const now = new Map();
      links?.slice(0, ARCS).forEach((l, i) => {
        arcParts.aFrom.setXYZ(i, ...direction(l.from.lat, l.from.lng)); arcParts.aTo.setXYZ(i, ...direction(l.to.lat, l.to.lng));
        arcParts.aColor.setXYZ(i, ...rgb(l.color)); const key = `${l.from.code}>${l.to.code}`, start = born.get(key) ?? flowing.uTime.value;
        now.set(key, start);
        arcParts.aShape.setXYZ(i, (1.4 + 2.4 * l.weight) * (W < 700 ? 0.6 : 1), (i * 0.618) % 1, start);
        for (const c of [l.from, l.to]) if (number.has(c.code)) stateTo[number.get(c.code) * 4 + 2] = 1;
      });
      for (const part of Object.values(arcParts)) part.needsUpdate = true;
      arcShape.instanceCount = Math.min(ARCS, links?.length ?? 0);
      born = now;
      wake();
    },
    /** Turns to a wider area without choosing a country. */
    visit(place, seconds) { spotTo = 0; fly({ lat: place.lat, lng: place.lng, d: fit(place.r), ...middle() }, seconds); },
    /** Places the spokes. list: [{ code, angle, length }], angles clockwise from the top in radians. */
    ring(list) {
      ringOrder = list.map((s) => ({ ...s, id: number.get(s.code) })).filter((s) => s.id !== undefined);
      const same = spokeShape.instanceCount === ringOrder.length; // only then can lengths glide from old to new
      ringOrder.forEach((s, i) => { lengthTo[i * 3 + 2] = s.length; spokes.setXYZ(i, s.id, s.angle, same ? spokes.getZ(i) : s.length); });
      spokes.needsUpdate = true; spokeShape.instanceCount = ringOrder.length;
      wake();
    },
    hover: (code) => hover(number.get(code) ?? OCEAN),
    zoom(amount) { if (!flight) { dTo = clamp(1 + ((dTo ?? view.d) - 1) * Math.exp(amount), 1.5, whole() * 1.15); wake(); } },
    /** Turns the globe by hand: a drag of dx, dy pixels. */
    nudge(dx, dy) {
      const perPixel = (2 * HALF * (view.d - 1)) / H / RAD;
      flight = null; steer ??= { lng: 0, lat: 0, lngRate: 0, latRate: 0 };
      steer.lng -= (dx * perPixel) / Math.max(0.35, Math.cos(view.lat * RAD)); steer.lat += dy * perPixel;
      wake();
    },
    /** The hand opened: the globe glides on from here. */
    letGo() { steer = null; wake(); },
    /** Where a place is on the canvas, and whether it's on the side facing us. */
    where(lat, lng) { const p = direction(lat, lng), front = p.dot(camera.position) > 1, facing = p.dot(camera.position) / view.d; p.project(camera); return { x: (p.x + 1) * W / 2, y: (1 - p.y) * H / 2, front, facing }; },
    /** Breathes once every so many seconds, while the globe is spinning. 0 stops it. */
    breathe(seconds) { breath = seconds; wake(); },
    /** Sends a ring out over land and sea from a place. */
    ripple(c, hex, { strength = 1, reach = 0.5 } = {}) {
      if (still) return;
      const i = nextWave; nextWave = (nextWave + 1) % waves.length;
      waves[i] = { t: 0, strength, reach };
      u.uWave.value[i].set(...direction(c.lat, c.lng), 0); u.uWaveTint.value[i].set(...rgb(hex), 0);
      wake();
    },
    /** Turns the lights down, from 0 to 1. The ring goes out with them. */
    dim(v, now = false) { darkTo = v; if (now) u.uDark.value = v; wake(); },
    /** Lifts the land and the ring for a moment, for music. */
    beat(v) { u.uRise.value = 1 + v; },
    jump(to) { flight = null; Object.assign(view, to); },
    /** With `manual`, time only passes when told to: one call, one picture. */
    step(dt, drift = 5) {
      if (!flight) view.lng -= drift * dt;
      advance(dt); place(); renderer.render(scene, camera); frames++;
    },
    close() { renderer.dispose(); renderer.forceContextLoss(); },
    refreshSky() { setSky(); wake(); },
    /** Stops drawing while the globe is scrolled out of sight, and picks up where it was when it comes back. */
    rest(on) { resting = on; if (!on) wake(); },
    spin(on, rate = spinRate) { spinning = on; spinRate = rate; wake(); },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, sharpness, frames, drawing: !!frame, lng: view.lng, lat: view.lat, d: view.d }),
  };
}
