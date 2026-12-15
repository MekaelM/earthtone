// Country outlines, positions and the 3D mesh for the globe.
import clip from 'polygon-clipping';
import { feature } from 'topojson-client';
import { presimplify, simplify } from 'topojson-simplify';
import { geoCircle, geoDistance } from 'd3-geo';
import earcut, { flatten } from 'earcut';

// A coast that crosses the date line jumps from 180 to -180; carry on past 180 instead.
const unbroken = (ring) => { let shift = 0; return ring.map(([x, y], i) => { const step = i ? x - ring[i - 1][0] : 0; shift += step > 180 ? -360 : step < -180 ? 360 : 0; return [x + shift, y]; }); };

// Middle of the country's largest landmass, so France lands in Europe.
export function centre({ type, coordinates }) {
  const rings = (type === 'Polygon' ? [coordinates] : coordinates).map((p) => unbroken(p[0]));
  let best = { area: -1 };
  for (const ring of rings) {
    let a = 0, x = 0, y = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x0, y0] = ring[i], [x1, y1] = ring[i + 1], c = x0 * y1 - x1 * y0;
      a += c; x += (x0 + x1) * c; y += (y0 + y1) * c;
    }
    if (a && Math.abs(a) > best.area) best = { area: Math.abs(a), lng: x / (3 * a), lat: y / (3 * a) };
  }
  return { lat: +best.lat.toFixed(2), lng: +(((best.lng + 540) % 360) - 180).toFixed(2) };
}

/** How far the country's largest landmass reaches from its centre, in degrees. Used to zoom to fit. */
export function reach({ type, coordinates }, { lat, lng }) {
  const rings = (type === 'Polygon' ? [coordinates] : coordinates).map((p) => unbroken(p[0]));
  const area = (ring) => Math.abs(ring.reduce((s, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return s + x * b - a * y; }, 0));
  const main = rings.reduce((a, b) => (area(b) > area(a) ? b : a));
  return +(Math.max(...main.map((p) => geoDistance(p, [lng, lat]))) / RAD).toFixed(2);
}

/** Country outlines, thinned out for speed. Kashmir is cut out of Pakistan, India and China and is a region of its own. */
function outlines(detailed, codeOf, kashmir) {
  const thin = simplify(presimplify(detailed), 0.012);
  const round = (p) => p.map((v) => +v.toFixed(2));
  const tidy = (poly) => poly.map((ring) => ring.map(round).filter((p, i, r) => !i || p[0] !== r[i - 1][0] || p[1] !== r[i - 1][1])).filter((ring) => ring.length > 3);
  const area = (ring) => Math.abs(ring.reduce((s, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return s + x * b - a * y; }, 0)) / 2;
  const all = feature(thin, thin.objects.countries).features.filter((f) => f.id !== '010' && f.geometry);
  const parts = (f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
  // clip returns rings the other way round from what the globe expects.
  const flip = (polys) => polys.map((p) => p.map((ring) => [...ring].reverse()));
  const around = [], slivers = [];
  const shapes = all.filter((f) => f.properties.name !== 'Siachen Glacier').map((f) => {
    const code = codeOf(f);
    let polys = parts(f);
    if (['PK', 'IN', 'CN'].includes(code)) {
      around.push(polys);
      const rest = clip.difference(polys, [kashmir]), scrap = (p) => area(p[0]) <= 0.15 && p[0].some(([x, y]) => x > 72 && x < 81 && y > 32 && y < 37.5);
      slivers.push(...rest.filter(scrap));
      polys = flip(rest.filter((p) => !scrap(p)));
    }
    polys = polys.map(tidy).filter((p) => p.length);
    const main = Math.max(...polys.map((p) => area(p[0])));
    return { code, polys: polys.filter((p) => area(p[0]) > Math.min(0.03, main * 0.5)) }; // islets too small to see
  });
  // Trim Kashmir to the thinned-out neighbours and hand it the scraps between them, so no gaps show.
  const siachen = parts(all.find((f) => f.properties.name === 'Siachen Glacier'));
  const whole = clip.union(clip.intersection([kashmir], clip.union(siachen, ...around)), ...slivers.map((p) => [p]));
  const main = whole.reduce((x, y) => (area(y[0]) > area(x[0]) ? y : x));
  shapes.push({ code: 'XJ', polys: flip([[main[0]]]).map(tidy) });
  return shapes;
}

const RAD = Math.PI / 180;
const SMALL = 0.35, DISC = 0.55; // degrees: countries smaller than this also get a disc, so they can be seen and clicked
export const NO_COUNTRY = 254;   // land that is not one of our countries, such as Greenland
const at = (lng, lat) => [Math.cos(lat * RAD) * Math.sin(lng * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lng * RAD)];

const STEP = 2 * Math.sin(2 * RAD);  // longer edges (over 4 degrees) are halved until they follow the Earth's curve
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const half = (a, b) => { const m = a.map((v, i) => v + b[i]), r = Math.hypot(...m); return m.map((v) => v / r); };
/** The corners of an edge, curve included, without its end. */
const along = (a, b) => (apart(a, b) > STEP ? [...along(a, half(a, b)), ...along(half(a, b), b)] : [a]);
/** Splits a triangle the same way along each edge as its neighbours do, so no cracks open between them. */
function curved(a, b, c, out) {
  const ab = apart(a, b), bc = apart(b, c), ca = apart(c, a), most = Math.max(ab, bc, ca);
  if (most <= STEP) return out.push([a, b, c]);
  if (most === bc) return curved(b, c, a, out);
  if (most === ca) return curved(c, a, b, out);
  curved(a, half(a, b), c, out);
  curved(half(a, b), b, c, out);
}

/**
 * The whole world as one mesh, so the page draws it in a single step and has nothing to calculate.
 * Each corner is 8 bytes: direction from the Earth's centre (3 x int16), country number, and
 * level (0 sea, 1 the country's surface, 2 a small country's disc).
 * File: [header length][header JSON][land corners][land triangles][border corners]
 */
export function worldMesh(detailed, codeOf, kashmir, countries) {
  const number = new Map(countries.map((c, i) => [c.code, i]));
  const land = [], triangles = [], borders = [];
  const corner = (list, [x, y, z], id, level) => list.push([x, y, z, id, level]) - 1;
  for (const { code, polys } of outlines(detailed, codeOf, kashmir)) {
    const id = number.get(code) ?? NO_COUNTRY;
    const known = new Map();
    const shared = (p, level) => {
      const key = `${p.map((v) => Math.round(v * 1e6))},${level}`;
      if (!known.has(key)) known.set(key, corner(land, p, id, level));
      return known.get(key);
    };
    for (const poly of polys) {
      const flat = flatten(poly.map((ring) => unbroken(ring).slice(0, -1)));
      const points = [];
      for (let i = 0; i < flat.vertices.length; i += 2) points.push(at(flat.vertices[i], flat.vertices[i + 1]));
      const cut = earcut(flat.vertices, flat.holes, 2), surface = [];
      for (let i = 0; i < cut.length; i += 3) curved(points[cut[i]], points[cut[i + 1]], points[cut[i + 2]], surface);
      for (const t of surface) triangles.push(...t.map((p) => shared(p, 1)));
      for (const ring of poly) {
        const edge = ring.slice(0, -1).flatMap((p, i) => along(at(...p), at(...ring[i + 1])));
        edge.forEach((p, i) => {
          const q = edge[(i + 1) % edge.length];
          triangles.push(shared(p, 1), shared(p, 0), shared(q, 1), shared(q, 1), shared(p, 0), shared(q, 0)); // the wall down to the sea
          corner(borders, p, id, 1); corner(borders, q, id, 1);
        });
      }
    }
  }
  for (const c of countries.filter((c) => c.r < SMALL)) {
    const id = number.get(c.code), start = land.length, n = 24;
    const edge = geoCircle().center([c.lng, c.lat]).radius(DISC).precision(360 / n)().coordinates[0].slice(0, -1);
    corner(land, at(c.lng, c.lat), id, 2);
    for (const p of edge) corner(land, at(...p), id, 2);
    for (let i = 0; i < edge.length; i++) triangles.push(start, start + 1 + ((i + 1) % edge.length), start + 1 + i);
  }
  const pack = (list) => {
    const b = Buffer.alloc(list.length * 8);
    list.forEach(([x, y, z, id, level], i) => { [x, y, z].forEach((v, k) => b.writeInt16LE(Math.round(v * 32767), i * 8 + k * 2)); b[i * 8 + 6] = id; b[i * 8 + 7] = level; });
    return b;
  };
  let header = JSON.stringify({ codes: countries.map((c) => c.code), land: land.length, triangles: triangles.length, borders: borders.length });
  header = header.padEnd(Math.ceil((header.length + 4) / 8) * 8 - 4);
  const size = Buffer.alloc(4); size.writeUInt32LE(header.length);
  return Buffer.concat([size, Buffer.from(header), pack(land), Buffer.from(new Uint32Array(triangles).buffer), pack(borders)]);
}
