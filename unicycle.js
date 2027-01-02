// A classic unicycle: a wheel with a knobbly tyre, a black fork, pedals on the axle and a curved saddle.
// It faces -z and the wheel touches the ground at the origin. seat: height of the saddle.
import * as T from 'three';
import { mergeGeometries } from './lib/utils/BufferGeometryUtils.js';
export const WHEEL = .29, CRANK = .135, PEDAL = .15; // wheel radius, length of a crank, how far out the middle of a pedal is
// Building kit: geometry is collected per group and material, done() turns it into one mesh each. Materials given to done() cast no shadow
export function kit() {
  const M = (color, roughness, o = {}) => new T.MeshStandardMaterial({ color, roughness, ...o }), coat = color => new T.MeshPhysicalMaterial({ color, roughness: .3, clearcoat: 1, clearcoatRoughness: .05 }), v = a => new T.Vector3(...a);
  const group = (to, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); g.userData.l = new Map(); to?.add(g); all.push(g); return g; }, all = [];
  const put = (g, m, geo) => { geo = geo.index ? geo.toNonIndexed() : geo; for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a); const l = g.userData.l; l.has(m) ? l.get(m).push(geo) : l.set(m, [geo]); };
  const bar = (g, m, a, b, r, n = 14) => { a = v(a); b = v(b); const d = b.clone().sub(a); put(g, m, new T.CylinderGeometry(r, r, d.length(), n).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())).translate(...a.add(b).multiplyScalar(.5))); };
  const done = (...light) => { for (const g of all) for (const [m, l] of g.userData.l) { const q = new T.Mesh(mergeGeometries(l), m); q.castShadow = !light.includes(m); q.receiveShadow = true; q.frustumCulled = false; g.add(q); } };
  return { M, coat, group, put, bar, all, done };
}
export function makeUnicycle(seat) {
  const { M, coat, group, put, bar, all } = kit(), v = a => new T.Vector3(...a), P2 = Math.PI / 2;
  const paint = coat(0x0c0d0f), chrome = M(0xdfe4ea, .14, { metalness: 1 }), rubber = M(0x1b1b1d, .95), leather = M(0x101113, .42), plastic = M(0x1c1d20, .7), red = M(0xc01010, .25, { emissive: 0xff2010, emissiveIntensity: .8 });
  const o = group(), wheel = group(o, 0, WHEEL, 0), crank = group(o, 0, WHEEL, 0), W = WHEEL;
  // wheel
  put(wheel, rubber, new T.TorusGeometry(W - .032, .029, 12, 52).rotateY(P2));
  for (let i = 0; i < 46; i++) for (const s of [-1, 0, 1]) { const a = (i + (s ? .5 : 0)) / 46 * 6.2832; put(wheel, rubber, new T.BoxGeometry(s ? .013 : .017, .011, .02).rotateZ(-s * .75).translate(s * .019, W - (s ? .0125 : .004), 0).rotateX(a)); }
  put(wheel, chrome, new T.LatheGeometry([[W - .062, -.016], [W - .056, -.019], [W - .050, -.016], [W - .068, 0], [W - .050, .016], [W - .056, .019], [W - .062, .016], [W - .072, 0], [W - .062, -.016]].map(q => new T.Vector2(...q)), 56).rotateZ(P2));
  bar(wheel, chrome, [-.042, 0, 0], [.042, 0, 0], .017); for (const s of [-1, 1]) put(wheel, chrome, new T.CylinderGeometry(.033, .033, .004, 24).rotateZ(P2).translate(s * .034, 0, 0));
  for (let i = 0; i < 32; i++) { const a = i / 32 * 6.2832, b = a + (i % 4 < 2 ? .75 : -.75), s = i % 2 ? 1 : -1; bar(wheel, chrome, [s * .034, Math.sin(b) * .028, Math.cos(b) * .028], [0, Math.sin(a) * (W - .066), Math.cos(a) * (W - .066)], .0015, 4); }
  // fork: two straight legs, a flat crown, clamps on the axle, the seat post with its quick release
  const top = W * 2 + .045; for (const s of [-1, 1]) { bar(o, paint, [s * .058, W - .01, 0], [s * .058, top, 0], .0145); put(o, paint, new T.SphereGeometry(.0145, 12, 8).translate(s * .058, top, 0)); put(o, paint, new T.CylinderGeometry(.026, .026, .022, 20).rotateZ(P2).translate(s * .058, W, 0)); }
  bar(o, paint, [-.058, top - .025, 0], [.058, top - .025, 0], .014); put(o, paint, new T.BoxGeometry(.085, .03, .034).translate(0, top - .012, 0)); bar(o, paint, [0, top - .02, 0], [0, top + .13, 0], .0175); put(o, plastic, new T.CylinderGeometry(.0235, .0235, .028, 20).translate(0, top + .125, 0)); bar(o, chrome, [.02, top + .125, .015], [.055, top + .12, .04], .004, 8);
  bar(o, chrome, [0, top + .1, 0], [0, seat - .05, 0], .0135); put(o, plastic, new T.BoxGeometry(.05, .012, .09).translate(0, seat - .052, 0));
  // saddle: long, narrow in the middle, both ends curve up; bumpers at the front and the back
  const curve = z => 2.1 * z * z, half = z => .047 + .030 * T.MathUtils.smoothstep(z, .0, .13) + .006 * T.MathUtils.smoothstep(-z, .04, .14);
  { const g = new T.SphereGeometry(1, 30, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i) * .175, q = Math.sqrt(Math.max(0, 1 - p.getZ(i) ** 2)) || 1e-3, e = q ** .45 / q; p.setXYZ(i, x * e * half(z), seat - .022 + curve(z) + y * e * (y > 0 ? .024 : .020), z); } g.computeVertexNormals(); put(o, leather, g); }
  for (const s of [-1, 1]) put(o, plastic, new T.SphereGeometry(1, 20, 12).scale(half(s * .16) * .86, .021, .026).rotateX(-s * .55).translate(0, seat - .033 + curve(.16), s * .160));
  tubeEdge(-1); tubeEdge(1); function tubeEdge(s) { put(o, plastic, new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const z = (i / 8 - .5) * .29; return new T.Vector3(s * half(z) * .97, seat - .030 + curve(z), z); })), 24, .005, 6)); }
  put(o, red, new T.SphereGeometry(.014, 14, 8).scale(1.5, .8, .6).translate(0, seat - .025 + curve(.16), .187));
  // cranks and pedals
  const pedals = [-1, 1].map(s => { bar(crank, paint, [s * .084, 0, 0], [s * .096, s * CRANK, 0], .0115); put(crank, chrome, new T.CylinderGeometry(.018, .018, .02, 18).rotateZ(P2).translate(s * .088, 0, 0)); const p = group(crank, s * PEDAL, s * CRANK, 0);
    for (const z of [-.036, .036]) put(p, plastic, new T.BoxGeometry(.088, .022, .013).translate(0, 0, z)); for (const x of [-.038, 0, .038]) put(p, plastic, new T.BoxGeometry(.012, .018, .072).translate(x, 0, 0)); bar(p, chrome, [-s * .055, 0, 0], [s * .04, 0, 0], .007, 8); for (const z of [-.0435, .0435]) put(p, red, new T.BoxGeometry(.045, .011, .003).translate(0, 0, z)); return p; }); // left, right
  for (const g of all) for (const [m, l] of g.userData.l) { const q = new T.Mesh(mergeGeometries(l), m); q.castShadow = m !== red && !(g === wheel && m === chrome); q.receiveShadow = m === leather; q.frustumCulled = false; g.add(q); }
  const hull = [[0, 0, 0], [0, W, -W], [0, W, W], [0, W * 2, 0], [0, seat, -.17], [0, seat, .17], [-.07, seat - .03, 0], [.07, seat - .03, 0], [-.19, W - CRANK, 0], [.19, W + CRANK, 0]].map(v); // points that touch the ground when it tumbles
  return { key: 'unicycle', o, wheels: [[wheel, W]], wheel, crank, pedals, hull, seat, com: v([0, .5, 0]), spin: .11, shiny: [[paint, .5], [chrome, .9]] };
}
