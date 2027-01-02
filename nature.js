// Plants and stones in more detail: palms with real feathered leaves, leafy bushes, boulders, and for the desert stepped pyramids, obelisks and columns.
// Every maker takes hi: true for the few copies close to the camera, false for the hundreds of far ones.
import * as T from 'three';
import { fbm, hs } from './noise.js';
const col = h => new T.Color(h), V = (x, y, z) => new T.Vector3(x, y, z), PI = Math.PI;
// collects triangles with a colour and a normal for every corner
function mesh() {
  const p = [], n = [], c = [], a = new T.Vector3(), b = new T.Vector3();
  // soft: how far the normal leans towards the direction given, so that a crown is lit as one body and not as loose scraps
  const tri = (A, B, C, ca, cb = ca, cc = ca, soft = 0, dir = null) => { a.subVectors(B, A); b.subVectors(C, A); a.cross(b).normalize(); if (dir && a.dot(dir) < 0) { [B, C] = [C, B]; [cb, cc] = [cc, cb]; a.negate(); } if (dir) a.lerp(dir, soft).normalize(); for (const q of [A, B, C]) p.push(q.x, q.y, q.z); for (const q of [ca, cb, cc]) c.push(q.r, q.g, q.b); for (let i = 0; i < 3; i++) n.push(a.x, a.y, a.z); };
  return { tri, quad: (A, B, C, D, c0, c1, soft, dir) => { tri(A, B, C, c0, c0, c1, soft, dir); tri(A, C, D, c0, c1, c1, soft, dir); }, done(uv) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); return g; } };
}
// a tube of rings: f(i) -> [centre, radius, colour]
const tube = (m, rings, sides, f) => { let last; for (let i = 0; i <= rings; i++) { const [o, r, c] = f(i), ring = Array.from({ length: sides }, (_, k) => { const a = k / sides * 2 * PI; return V(o.x + Math.cos(a) * r, o.y, o.z + Math.sin(a) * r); }); if (last) for (let k = 0; k < sides; k++) { const q = (k + 1) % sides, a = (k + .5) / sides * 2 * PI; m.quad(last.ring[k], last.ring[q], ring[q], ring[k], last.c, c, .5, V(Math.cos(a), .05, Math.sin(a))); } last = { ring, c }; } };
// one feathered leaf: a bent rib with leaflets on both sides. lift: angle at the crown, droop: how much it bends down
function frond(m, o, turn, lift, droop, len, pairs, wide, c0, c1, hi) {
  const N = hi ? pairs : pairs, out = V(Math.cos(turn), 0, Math.sin(turn)), side = V(-Math.sin(turn), 0, Math.cos(turn)), pts = []; let q = o.clone();
  for (let i = 0; i <= N; i++) { const a = lift - droop * (i / N) ** 1.25; pts.push({ p: q.clone(), d: out.clone().multiplyScalar(Math.cos(a)).addScaledVector(V(0, 1, 0), Math.sin(a)) }); q.addScaledVector(pts[i].d, len / N); }
  const rib = c1.clone().lerp(col(0xb9a95c), .5), up = V(0, 1, 0).addScaledVector(out, .25).normalize();
  for (let i = 0; i < N; i++) { const u = (i + .6) / N, A = pts[i], B = pts[i + 1], w = wide * Math.sin(PI * (.10 + .86 * u)) ** .7, k = c0.clone().lerp(c1, u * .75), tip = c1.clone().lerp(col(0xc9c455), .22 * u);
    const rw = (hi ? .024 : .034) * (1 - u * .75); m.quad(A.p.clone().addScaledVector(side, rw), A.p.clone().addScaledVector(side, -rw), B.p.clone().addScaledVector(side, -rw), B.p.clone().addScaledVector(side, rw), rib, rib, .5, up);
    if (i < N * .1) continue;
    for (const s of [-1, 1]) { const j = hs(i * 3.1 + turn * 7, s + 5), sweep = .35 + u * .75, dir = side.clone().multiplyScalar(s * Math.cos(sweep)).addScaledVector(A.d, Math.sin(sweep)), L = w * (.86 + j * .28), sag = L * (.30 + j * .22), base = A.p.clone().lerp(B.p, .15), base2 = A.p.clone().lerp(B.p, hi ? .85 : 1.1), mid = base.clone().lerp(base2, .5).addScaledVector(dir, L * .5).add(V(0, L * .04 - sag * .2, 0)), end = base.clone().lerp(base2, .5).addScaledVector(dir, L).add(V(0, -sag, 0));
      if (hi) { const wv = A.d.clone().multiplyScalar(len / N * .36), m1 = mid.clone().add(wv), m2 = mid.clone().sub(wv); m.tri(base, base2, m1, k, k, tip, .45, up); m.tri(base, m1, m2, k, tip, tip, .45, up); m.tri(m2, m1, end, tip, tip, tip, .45, up); } else m.tri(base, base2, end, k, k, tip, .45, up); } }
}
export function palm(hi) {
  const m = mesh(), H = 3.65, bend = y => 1.0 * (y / H) ** 1.8, crown = V(bend(H), H, 0), rings = hi ? 30 : 6, dark = col(0x6b5236), pale = col(0xa98c66);
  tube(m, rings, hi ? 9 : 5, i => { const y = i / rings * H, u = y / H, notch = hi ? (i % 2 ? 1.1 : .93) : 1; return [V(bend(y), y - .1, 0), (.17 * Math.exp(-u * 9) + .125 - u * .045) * notch, hi ? (i % 2 ? pale : dark).clone().lerp(col(0x7c7a4a), u * .25) : dark.clone().lerp(pale, i % 2 ? .75 : .35)]; });
  tube(m, hi ? 4 : 2, hi ? 9 : 5, i => { const u = i / (hi ? 4 : 2); return [V(crown.x + .03 * u, H - .16 + u * .42, 0), [.09, .15, .13, .09, .03][hi ? i : i * 2], col(0x6a5430).lerp(col(0x6f8a34), u)]; });
  const o = crown.clone().add(V(.02, .12, 0)), G = [[0x1d4d16, 0x4f9a2a], [0x265c1a, 0x67ad33], [0x1a4518, 0x3f8a2c]];
  const ring = (n, lift, droop, len, t0, dry) => { for (let i = 0; i < n; i++) { const j = hs(i + lift * 9, t0 + 3), [a, b] = dry ? [0x6b5228, 0xa98a4c] : G[(i + n) % 3]; frond(m, o, t0 + i / n * 2 * PI + (j - .5) * .45, lift + (j - .5) * .25, droop + (j - .5) * .4, len * (.9 + j * .2), hi ? 20 : 8, dry ? .34 : .62, col(a), col(b), hi); } };
  ring(hi ? 4 : 3, 1.15, 1.25, 1.75, .4); ring(hi ? 6 : 5, .72, 1.75, 2.25, 0); ring(hi ? 6 : 4, .2, 1.45, 2.2, .5); ring(hi ? 3 : 2, -.75, .8, 1.5, 1.1, true);
  for (let i = 0; i < (hi ? 6 : 2); i++) { const s = new T.IcosahedronGeometry(hi ? .115 : .16, hi ? 2 : 0), a = i * 2.2, q = s.attributes.position, v = k => V(q.getX(k) + crown.x + Math.cos(a) * .2, q.getY(k) * 1.15 + H - .1 - (i % 2) * .12, q.getZ(k) + Math.sin(a) * .2), c = col([0x6d8a2c, 0x7a5a30, 0x8d9a3a][i % 3]); for (let k = 0; k < q.count; k += 3) { const A = v(k), D = A.clone().sub(V(crown.x + Math.cos(a) * .2, H - .1, Math.sin(a) * .2)).normalize(); m.tri(A, v(k + 1), v(k + 2), c, c, c, .7, D); } }
  return m.done();
}
// a mound of leaves, darker inside and at the bottom
export function shrub(hi, c) {
  const m = mesh(), n = hi ? 150 : 34, a0 = col(c ? 0x6a5a30 : 0x17400f), a1 = col(c || 0x5f9f2e);
  for (let i = 0; i < n; i++) { const y = (i + .5) / n, a = i * 2.39996, r = Math.sqrt(1 - y * y), j = hs(i, 3), k = hs(i, 9), d = V(Math.cos(a) * r, y * .85, Math.sin(a) * r), lump = .72 + .5 * fbm(d.x * 1.6 + 9, d.z * 1.6 + d.y * 2 + 4, 3), o = d.clone().multiplyScalar(lump * .78), s = (hi ? .2 : .40) * (.75 + j * .5), t = V(-d.z, .1 + k * .5, d.x).normalize(), b = d.clone().cross(t).normalize(), tip = d.clone().multiplyScalar(.55 + k * .4).addScaledVector(t, j - .5).addScaledVector(V(0, 1, 0), .15).normalize(), c1 = a0.clone().lerp(a1, Math.min(1, .25 + y * .75 + (k - .5) * .5)), c0 = c1.clone().multiplyScalar(.55);
    const P = o.clone().addScaledVector(tip, s * 1.9), L = o.clone().addScaledVector(tip, s * .8).addScaledVector(b, s * .62), Q = o.clone().addScaledVector(tip, s * .8).addScaledVector(b, -s * .62); m.tri(o, L, P, c0, c1, c1, .65, d); m.tri(o, P, Q, c0, c1, c1, .65, d); }
  return m.done();
}
export function boulder(hi, c = 0x8b8577) {
  const g = new T.IcosahedronGeometry(1, hi ? 4 : 2), p = g.attributes.position, v = V(0, 0, 0), cc = [], base = col(c), q = col(0);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = .72 + .62 * fbm(v.x * 1.3 + 5, v.y * 1.5 + v.z * 1.7 + 8, 4), y = v.y; v.multiplyScalar(f); for (const [x, yy, z, d] of [[.8, .3, .5, .72], [-.6, .5, .62, .7], [.1, .95, -.3, .62], [-.5, .2, -.84, .74]]) { const e = v.x * x + v.y * yy + v.z * z - d; if (e > 0) v.add(V(x, yy, z).multiplyScalar(-e * .85)); } p.setXYZ(i, v.x, v.y * .78, v.z); q.copy(base).multiplyScalar(.62 + .4 * Math.max(0, y + .3)); cc.push(q.r, q.g, q.b); }
  g.setAttribute('color', new T.Float32BufferAttribute(cc, 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}
const block = (m, x0, x1, y0, y1, z0, z1, c, e = c) => { const q = (a, b, d, f, n, A = c, B = e) => m.quad(V(...a), V(...b), V(...d), V(...f), A, B, 0, V(...n)); q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]); q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]); q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], e, e); };
export function obelisk() {
  const m = mesh(), c = col(0xc79a66), d = col(0xa87c4e), e = col(0x7d5936); block(m, -.75, .75, -.4, .3, -.75, .75, d); block(m, -.58, .58, .3, .55, -.58, .58, c);
  const w = y => .40 - (y - .55) * .034, N = 9; for (let i = 0; i < N; i++) { const y0 = .55 + i * .58, y1 = y0 + .58, a = w(y0), b = w(y1); for (let k = 0; k < 4; k++) { const rot = (x, y, z) => { const t = k * PI / 2; return V(x * Math.cos(t) + z * Math.sin(t), y, -x * Math.sin(t) + z * Math.cos(t)); }, n = rot(0, 0, 1); m.quad(rot(-a, y0, a), rot(a, y0, a), rot(b, y1, b), rot(-b, y1, b), c, c, 0, n);
    for (let j = 0; j < 4; j++) { const r = hs(i * 9 + j, k + 2), x = (r - .5) * a * .9, y = y0 + .06 + j * .13, s = a * (.14 + r * .3), z = a - (y - y0) * .034 + .004; m.quad(rot(x - s, y, z), rot(x + s, y, z), rot(x + s, y + .07, z), rot(x - s, y + .07, z), e, e, 0, n); } } }
  const y = .55 + N * .58, b = w(y), g = col(0xf0c45c); for (let k = 0; k < 4; k++) { const t = k * PI / 2, f = (x, z) => V(x * Math.cos(t) + z * Math.sin(t), y, -x * Math.sin(t) + z * Math.cos(t)); m.tri(f(-b, b), f(b, b), V(0, y + .62, 0), g, g, g, 0, f(0, 1).setY(.3)); } return m.done();
}
// a pair of fluted columns, one of them broken, with fallen drums
export function column() {
  const m = mesh(), c = col(0xd0a873), d = col(0xa37c50); const one = (x, z, h, whole) => { block(m, x - .62, x + .62, -.4, .22, z - .62, z + .62, d, c); const n = Math.round(h / .22); tube(m, n, 16, i => { const u = i / n; return [V(x, .22 + u * h, z), (.42 - u * .07) * (i % 4 ? 1 : .94), i % 4 ? c : d]; }); if (whole) { tube(m, 3, 16, i => [V(x, .22 + h + i * .12, z), [.36, .46, .58, .56][i], c]); block(m, x - .6, x + .6, h + .55, h + .85, z - .6, z + .6, d, c); } else { const y = .22 + h; for (let k = 0; k < 16; k++) { const f = a => V(x + Math.cos(a) * .35, y, z + Math.sin(a) * .35); m.tri(V(x, y + .12, z), f(k / 16 * 2 * PI), f((k + 1) / 16 * 2 * PI), c, d, d, 0, V(0, 1, 0)); } } };
  one(0, 0, 3.6, true); one(2.4, .1, 1.7, false); block(m, 1.0, 1.9, -.2, .45, 1.1, 1.8, d, c); block(m, -1.9, -1.2, -.3, .3, .5, 1.3, d, c); return m.done();
}
// ---- pyramids: real steps of stone blocks with sand on the ledges and a rest of the smooth casing at the top
let stone;
const stoneMap = () => { if (stone) return stone; const S = 1024, make = bump => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); for (let j = 0; j < 16; j++) { let X = 0, i = 0; const y = j * 64; while (X < S) { let w = 44 + hs(i, j) * 62; if (S - X - w < 40) w = S - X; const a = hs(i + 40, j), b = hs(i, j + 40); x.fillStyle = bump ? `rgb(${[0, 0, 0].map(() => 150 + a * 80 | 0)})` : `hsl(${31 + a * 7},${30 + b * 14}%,${60 + a * 17}%)`; x.fillRect(X, y, w, 64); if (!bump) { const g = x.createLinearGradient(0, y, 0, y + 64); g.addColorStop(0, 'rgba(255,240,210,.22)'); g.addColorStop(.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(70,40,15,.28)'); x.fillStyle = g; x.fillRect(X, y, w, 64); }
    for (let k = 0; k < 26; k++) { const r = hs(k + i * 30, j + 7), q = hs(k, i + j * 20); x.fillStyle = bump ? `rgba(0,0,0,${.12 + r * .25})` : r < .6 ? `rgba(92,58,28,${.08 + q * .2})` : `rgba(255,236,200,${.08 + q * .2})`; x.fillRect(X + r * w * .9, y + q * 58, 2 + q * 9, 1 + r * 5); } x.fillStyle = bump ? '#111' : 'rgba(74,46,22,.8)'; x.fillRect(X, y, 2.5 + b * 2, 64); x.fillRect(X, y + 61.5, w, 2.5); if (b > .86) { x.fillRect(X + 2, y + 2, 9 + a * 14, 8 + a * 12); } X += w; i++; } }
  const t = new T.CanvasTexture(c); if (!bump) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; return t; }; return stone = [make(false), make(true)]; };
export const pyramidStone = () => { const [map, bumpMap] = stoneMap(); return new T.MeshStandardMaterial({ map, bumpMap, bumpScale: 4, vertexColors: true, roughness: 1, envMapIntensity: 1.1 }); };
export function pyramid(half, height, seed) { // y = 0 is the base
  const m = mesh(), uv = [], N = Math.round(20 + Math.min(1, half / 75) * 26), h = height / N, cap = Math.round(N * (.80 + hs(seed, 1) * .08)), sand = col(0xf3d6a4), L = 40;
  const face = (A, B, C, D, c0, c1, n, u0, u1, v0, v1) => { m.quad(A, B, C, D, c0, c1, 0, n); uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); };
  const at = i => half * (1 - i / N) * (1 + (hs(i, seed) - .5) * .018), R4 = k => { const t = k * PI / 2, c = Math.round(Math.cos(t)), s = Math.round(Math.sin(t)); return (x, y, z) => V(x * c + z * s, y, -x * s + z * c); };
  for (let i = 0; i < cap; i++) { const a = at(i), b = i + 1 < cap ? at(i + 1) : at(i) * .985, tone = .86 + hs(i, seed + 5) * .2, low = col(0xffffff).multiplyScalar(tone * .62), top = col(0xffffff).multiplyScalar(tone); for (let k = 0; k < 4; k++) { const r = R4(k), row = Math.floor(hs(i + k * 50, seed + 9) * 16) / 16, u0 = hs(i, k + seed), y = i * h, parts = Math.max(2, Math.round(a / 7));
    for (let q = 0; q < parts; q++) { const x0 = -a + 2 * a * q / parts, x1 = -a + 2 * a * (q + 1) / parts, e = hs(q + i * 31, k + seed * 3), dent = e > .8 && q && q < parts - 1 ? (a - b) * .8 : 0, z = a - dent, drop = e < .07 ? h * .45 : 0; face(r(x0, y, z), r(x1, y, z), r(x1, y + h - drop, z), r(x0, y + h - drop, z), low, top, r(0, 0, 1), u0 + x0 / L, u0 + x1 / L, row + .002, row + .0605);
      const c0 = sand.clone().multiplyScalar(.72 + e * .2), xa = Math.max(-b, x0), xb = Math.min(b, x1); face(r(x0, y + h - drop, z), r(x1, y + h - drop, z), r(Math.max(xa, xb), y + h, b), r(Math.min(xa, xb), y + h, b), sand, c0, V(0, 1, 0), .003, .006, .03, .032); } } }
  // casing: smooth, paler, with a ragged lower edge
  const y = cap * h, a = at(cap - 1) * 1.0, pale = col(0xfff1d8); for (let k = 0; k < 4; k++) { const r = R4(k), n = r(0, .55, 1).normalize(), tip = V(0, height, 0), J = 8; for (let q = 0; q < J; q++) { const f = (u, j) => { const d = j === 0 || j === J ? 0 : hs(j + k * 9, seed + 2) * h * 1.3, w = a + d * half / height; return r((u * 2 - 1) * w, y - d, w); }, A = f(q / J, q), B = f((q + 1) / J, q + 1); m.tri(A, B, tip, pale.clone().multiplyScalar(.78), pale.clone().multiplyScalar(.82), pale, 0, n); uv.push(.011, .02, .03, .02, .02, .045); } }
  return m.done(uv);
}
