// The Corgi gift: a red open rear-engined sports car in the spirit of a 911, with a corgi at the wheel. It faces +z and stands on y = 0; size 1 is about 1.5 m wide and 3.4 m long.
import * as T from 'three';
import { mergeGeometries } from './lib/utils/BufferGeometryUtils.js';
import { corgiHead } from './icons.js';
const HL = 1.68, AX = [1.07, -1.03], WR = .31, ARCH = .365, PI = Math.PI; // half length, axles, wheel and wheel arch radius
const ss = T.MathUtils.smoothstep, bump = (z, c, w) => Math.exp(-(((z - c) / w) ** 2));
// the body: a cross-section at every z, from the sill up to the middle of the bonnet
const end = z => Math.max(0, 1 - Math.abs(z / HL) ** 7) ** .36;
const halfW = z => (.635 + .055 * bump(z, AX[0], .5) + .095 * bump(z, AX[1], .55)) * (.5 + .5 * end(z)) * end(z) ** .25;
const roof = z => z > 0 ? .80 - .19 * ss(z, .3, 1.6) : .80 + .03 * ss(-z, .45, .8) - .17 * ss(-z, .85, 1.68);
const skin = (z, v) => { // v: -1 sill, 0 widest line, 1 middle of the top
  const e = end(z), w = halfW(z), y0 = .47, lo = .17 + .05 * (1 - e);
  if (v < 0) return [w * (1 - .09 * v * v), y0 + (lo - y0) * -v * (.35 + .65 * e)];
  const a = v * PI / 2, top = y0 + (roof(z) - y0) * (.12 + .88 * e); const wing = (.085 * ss(z, .45, 1.05) * (1 - ss(z, 1.35, 1.66)) + .035 * bump(z, AX[1], .45)) * bump(v, .5, .2); return [w * Math.cos(a) ** .5, y0 + (top - y0) * Math.sin(a) ** .62 + wing];
};
function bodyGeo() {
  const nz = 120, nv = 30, p = [], ix = []; for (let i = 0; i <= nz; i++) { const q = i / nz * 2 - 1, z = HL * Math.sin(q * PI / 2) * .9999; for (let j = -nv; j <= nv; j++) { const t = 1 - Math.abs(j) / nv, v = t < .3 ? t / .3 - 1 : (t - .3) / .7, [x, y] = skin(z, v); p.push(Math.sign(j) * x, y, z); } }
  const W = 2 * nv + 1; for (let i = 0; i < nz; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j; ix.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const onSkin = (z, v, out = 0) => { const [x, y] = skin(z, v); return [x + out, y]; };
export function makeCar() {
  const g = new T.Group(), M = (color, roughness, o = {}) => new T.MeshStandardMaterial({ color, roughness, ...o }), parts = new Map();
  const lampIn = M(0x6d747c, .22, { metalness: 1 }), trim = M(0xb3060f, .3), chrome = M(0xdfe4ea, .12, { metalness: 1 }), black = M(0x0b0c0e, .5), rubber = M(0x17181a, .92), leather = M(0xa8713f, .55), dark = M(0x24201e, .8), alloy = M(0xaeb4bb, .28, { metalness: 1 }), lamp = M(0xffffff, .1, { emissive: 0xfff2d8, emissiveIntensity: 3.2 }), tail = M(0x8c0008, .15, { emissive: 0xff0a04, emissiveIntensity: 2.2 }), amber = M(0xff9a2e, .25, { emissive: 0xff7a00, emissiveIntensity: .5 }), calip = M(0xe0b000, .4), cloth = M(0x15161a, 1);
  const glass = new T.MeshPhysicalMaterial({ color: 0xbfd6de, roughness: .03, transparent: true, opacity: .24, side: T.DoubleSide, depthWrite: false });
  const paint = new T.MeshPhysicalMaterial({ color: 0xb3060f, roughness: .42, metalness: .15, clearcoat: 1, clearcoatRoughness: .03, side: T.DoubleSide });
  // cut out: the wheel arches and the cockpit. Drawn in: the gaps round the doors, the bonnet and the boot, and the black lower edge
  paint.onBeforeCompile = S => { S.vertexShader = 'varying vec3 vB;\n' + S.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;');
    S.fragmentShader = 'varying vec3 vB;\nfloat ln(float d){return 1.-smoothstep(.004,.010,abs(d));}\n' + S.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
float ax=abs(vB.x),wd=min(length(vB.yz-vec2(${WR},${AX[0]})),length(vB.yz-vec2(${WR},${AX[1]})));if(wd<${ARCH}&&ax>.53)discard;
{vec2 c=abs(vec2(vB.x,vB.z+.14))-vec2(.50,.50);if(vB.y>.56&&length(max(c,0.))<.07)discard;}
float gap=0.;if(ax>.5&&vB.y>.25){gap=max(ln(vB.z-.40-.06*(vB.y-.5)),ln(vB.z+.60+.10*(vB.y-.5)))*step(ax,2.);if(vB.z<.42&&vB.z>-.62)gap=max(gap,ln(vB.y-.262));}
if(vB.y>.56){if(vB.z>.5)gap=max(gap,max(ln(ax-.40+.13*(vB.z-.5))*step(vB.z,1.45),ln(vB.z-1.45)*step(ax,.277)));if(vB.z<-.86)gap=max(gap,max(ln(ax-.38)*step(-1.4,vB.z)*step(vB.z,-.98),max(ln(vB.z+.98),ln(vB.z+1.4))*step(ax,.38)));}
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004),max(gap,max(1.-smoothstep(.235,.245,vB.y),(1.-smoothstep(${ARCH + .010},${ARCH + .014},wd))*step(.53,ax))));`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb*=.05;'); };
  const body = new T.Mesh(bodyGeo(), paint); body.castShadow = true; g.add(body);
  const put = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, k = [1, 1, 1], to = parts) => { geo = geo.index ? geo.toNonIndexed() : geo; for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a); geo.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(...k))); if (!to.has(m)) to.set(m, []); to.get(m).push(geo); };
  const flush = (map, to) => { for (const [m, l] of map) { const o = new T.Mesh(mergeGeometries(l), m); o.castShadow = m !== glass; o.receiveShadow = m !== glass; to.add(o); } };
  const box = (w, h, d, r = .03) => { // a box with round edges: the grid is pulled to the edges, then its border is bent
    const n = 8, q = new T.BoxGeometry(2, 2, 2, n, n, n), p = q.attributes.position, N = q.attributes.normal, H = [w, h, d].map(v => v / 2), c = new T.Vector3(), e = new T.Vector3(); r = Math.min(r, ...H);
    for (let i = 0; i < p.count; i++) { const a = [p.getX(i), p.getY(i), p.getZ(i)].map((v, k) => { const u = Math.abs(v), f = u > .74 ? H[k] - r + r * Math.tan((u - .75) / .25 * PI / 4) : (H[k] - r) * u / .75; return Math.sign(v) * f; }); c.set(...a.map((v, k) => T.MathUtils.clamp(v, r - H[k], H[k] - r))); e.set(...a).sub(c).normalize(); N.setXYZ(i, e.x, e.y, e.z); c.addScaledVector(e, r); p.setXYZ(i, c.x, c.y, c.z); } return q; };
  const tube = (pts, r, n = 40) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q => new T.Vector3(...q))), n, r, 8);
  // underbody and wheel wells
  put(new T.BoxGeometry(1.0, .05, 3), black, 0, .2, 0); put(new T.BoxGeometry(.66, .3, 2.9), black, 0, .36, 0);
  const liner = M(0x08090a, 1, { side: T.DoubleSide }); for (const z of AX) for (const s of [-1, 1]) put(new T.CylinderGeometry(ARCH - .004, ARCH - .004, .17, 32, 1, true, 0, PI).rotateZ(PI / 2), liner, s * .575, WR, z);
  // cockpit: tub, dashboard, seats, wheel
  put(new T.BoxGeometry(1.04, .03, 1.1), dark, 0, .33, -.14); for (const s of [-1, 1]) { put(box(.05, .36, 1.06), leather, s * .545, .58, -.14); put(box(.07, .05, .5), black, s * .52, .66, -.05); }
  put(new T.BoxGeometry(1.1, .42, .03), dark, 0, .55, -.68); put(box(1.08, .2, .2, .07), black, 0, .74, .36); put(box(.18, .2, .8, .05), dark, 0, .42, -.1); put(new T.CylinderGeometry(.012, .012, .14, 8), chrome, 0, .58, .06, .2); put(new T.SphereGeometry(.026, 12, 8), black, 0, .655, .074);
  put(tube([[-.57, .815, .38], [-.585, .825, -.1], [-.57, .84, -.55], [-.3, .845, -.72], [.3, .845, -.72], [.57, .84, -.55], [.585, .825, -.1], [.57, .815, .38]], .022, 80), black); // padded rim of the cockpit
  for (const s of [-1, 1]) { const x = s * .27; put(box(.4, .13, .44, .05), leather, x, .45, -.16, -.1); put(box(.4, .56, .13, .055), leather, x, .72, -.46, -.2); for (const k of [-1, 1]) put(box(.07, .48, .17, .034), dark, x + k * .18, .7, -.42, -.2); put(box(.22, .14, .09, .04), leather, x, 1.06, -.535, -.2); }
  put(box(1.02, .12, .26, .058), cloth, 0, .85, -.78, .1); for (const z of [-.72, -.8]) put(box(1.0, .03, .05, .014), cloth, 0, .915 + (z + .72) * .1, z);
  put(new T.TorusGeometry(.145, .017, 10, 36), black, .27, .8, .17, -.42); put(new T.SphereGeometry(.042, 16, 10), black, .27, .8, .17, -.42, 0, 0, [1, 1, .5]); for (const a of [0, 2.1, 4.2]) put(new T.BoxGeometry(.014, .14, .01).translate(0, .07, 0), chrome, .27, .8, .17, -.42, 0, a + PI / 2);
  for (const x of [.19, .34]) put(new T.CylinderGeometry(.05, .05, .02, 20), chrome, x, .8, .262, PI / 2 - .2);
  // windscreen: curved glass in a thin frame
  { const nx = 20, p = [], ix = [], at = (u, h) => [u * (.60 - .07 * h), .80 + h * .33 - .012 * u * u, .50 - .14 * u * u - h * .2]; for (let i = 0; i <= nx; i++) for (const h of [0, 1]) p.push(...at(i / nx * 2 - 1, h)); for (let i = 0; i < nx; i++) ix.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.setIndex(ix); q.computeVertexNormals(); put(q, glass);
    const line = h => Array.from({ length: 11 }, (_, i) => at(i / 5 - 1, h)); put(tube(line(1), .014), black); put(tube(line(0), .016), black); for (const s of [-1, 1]) put(tube([at(s, 0), at(s, .5), at(s, 1)], .016, 8), black); put(box(.16, .05, .03, .012), black, 0, 1.085, .285); for (const x of [-.28, .18]) put(new T.CylinderGeometry(.005, .005, .4, 6), black, x, .83, .495, .12, 0, 1.45); }
  for (const s of [-1, 1]) {
    // mirrors, door handles, side skirts
    put(box(.15, .095, .08, .035), black, s * .71, .87, .33); put(new T.BoxGeometry(.12, .07, .004), chrome, s * .71, .87, .288); put(new T.CylinderGeometry(.012, .016, .12, 8), black, s * .64, .83, .34, 0, 0, s * .9);
    { const [x, y] = onSkin(-.42, .22, .004); put(box(.02, .026, .15, .009), chrome, s * x, y, -.42); } put(box(.06, .06, 1.3, .02), black, s * .61, .205, .02);
    // headlights: big and round, upright in the nose of the wings, four bright points round a lens
    const hx = s * .47, hy = .625, hz = 1.43, L = (geo, m, x = 0, y = 0, z = 0, k = [1, 1, 1]) => put(geo.scale(...k).translate(x, y, z), m, hx, hy, hz, -.42, s * .3);
    L(new T.SphereGeometry(.118, 32, 20), lampIn, 0, 0, 0, [1, 1.08, .5]); L(new T.TorusGeometry(.116, .011, 10, 44), trim, 0, 0, .012, [1, 1.08, 1]); L(new T.SphereGeometry(.05, 22, 14), lamp, 0, 0, .05, [1, 1, .45]); for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) L(new T.SphereGeometry(.017, 12, 8), lamp, a * .058, b * .06, .046); L(new T.SphereGeometry(.116, 32, 20), glass, 0, 0, .006, [1, 1.08, .62]);
    put(box(.2, .022, .03, .01), lamp, s * .43, .385, 1.545, 0, s * .45);
    // tail lights, exhausts, lower air intakes
    put(box(.24, .05, .06, .022), tail, s * .47, .6, -1.535, 0, -s * .62); for (const d of [0, .085]) { put(new T.CylinderGeometry(.036, .036, .14, 24, 1, true), chrome, s * (.07 + d), .25, -1.63, PI / 2); put(new T.CylinderGeometry(.031, .031, .12, 20), black, s * (.07 + d), .25, -1.63, PI / 2); }
    put(box(.27, .1, .08, .03), black, s * .41, .3, 1.515, 0, s * .42);
  }
  // nose without a grille: low air intakes only; tail: a light bar across, a spoiler lip, the slats over the engine
  put(box(.44, .07, .08, .025), black, 0, .285, 1.61); put(box(1.06, .025, .18, .011), black, 0, .19, 1.5);
  put(box(.78, .032, .04, .014), tail, 0, .6, -1.632); put(box(1.0, .03, .2, .014), trim, 0, .712, -1.45, .16); put(box(.98, .05, .05, .02), black, 0, .675, -1.475);
  for (let i = 0; i < 6; i++) put(box(.56, .014, .03, .006), black, 0, roof(-1.06 - i * .05) + .006, -1.06 - i * .05, -.25); put(box(.96, .11, .1, .03), black, 0, .255, -1.56);
  // number plates
  { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#f6f6f2'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#123a9c'; x.fillRect(0, 0, 54, 128); x.strokeStyle = '#111'; x.lineWidth = 8; x.strokeRect(4, 4, 504, 120); x.fillStyle = '#111'; x.font = '900 88px Rubik,Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CORGI 1', 284, 70, 420); const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
    const pm = new T.MeshStandardMaterial({ map, roughness: .5 }); for (const [y, z, r] of [[.385, 1.668, 0], [.44, -1.688, PI]]) { const o = new T.Mesh(new T.PlaneGeometry(.38, .095), pm); o.position.set(0, y, z); o.rotation.y = r; g.add(o); } }
  flush(parts, g);
  // wheels: a rounded tyre, a ten-spoke rim, a brake disc and a yellow caliper that does not turn
  const tyre = new T.LatheGeometry([[.205, -.085], [.25, -.1], [.285, -.097], [.303, -.08], [.31, -.05], [.31, .05], [.303, .08], [.285, .097], [.25, .1], [.205, .085]].map(q => new T.Vector2(...q)), 48), rim = new T.LatheGeometry([[.19, -.08], [.212, -.088], [.216, -.075], [.195, -.06], [.19, .05], [.212, .088], [.19, .08]].map(q => new T.Vector2(...q)), 48), groove = new T.TorusGeometry(.3095, .004, 4, 48).rotateX(PI / 2), wheels = [];
  for (const s of [-1, 1]) for (const z of AX) {
    const w = new T.Group(), side = new T.Group(), map = new Map(), x = s * (halfW(z) - .125); side.rotation.z = -s * PI / 2; side.scale.y = z < 0 ? 1.18 : 1; w.add(side); w.position.set(x, WR, z); w.name = 'wheel'; g.add(w); wheels.push(w); const P = (geo, m, ...a) => put(geo.clone(), m, ...a.concat(Array(Math.max(0, 6 - a.length)).fill(0)), [1, 1, 1], map); // here +y points out of the car
    P(tyre, rubber); P(rim, alloy); for (const y of [-.035, 0, .035]) P(groove, black, 0, y); P(new T.CylinderGeometry(.15, .15, .018, 36), chrome, 0, .0); P(new T.CylinderGeometry(.045, .05, .05, 20), alloy, 0, .062); P(new T.CylinderGeometry(.024, .024, .012, 16), black, 0, .09);
    for (let i = 0; i < 10; i++) { const a = (i >> 1) * PI * .4 + (i & 1 ? .13 : -.13); P(box(.022, .165, .03, .007).rotateX(PI / 2).translate(0, .066, .12), alloy, 0, 0, 0, 0, a, 0); } for (let i = 0; i < 5; i++) { const a = i * PI * .4; P(new T.CylinderGeometry(.007, .007, .014, 6), black, Math.sin(a) * .033, .088, Math.cos(a) * .033); }
    flush(map, side); const c = new T.Mesh(box(.05, .11, .07, .015), calip); c.position.set(x + s * .025, WR + .1, z - .09); g.add(c);
  }
  // the driver
  const dog = corgiHead(); dog.scale.setScalar(.56); dog.position.set(.27, 1.07, -.16); dog.traverse(o => { o.castShadow = false; }); g.add(dog);
  const fur = M(0xd98238, .9), white = M(0xf5ece2, .9), me = new Map(); put(new T.SphereGeometry(.17, 24, 18), fur, .27, .74, -.26, -.15, 0, 0, [1, 1.5, .85], me); put(new T.SphereGeometry(.13, 20, 14), white, .27, .8, -.17, 0, 0, 0, [.9, 1.35, .7], me); for (const s of [-1, 1]) { put(new T.CapsuleGeometry(.04, .2, 6, 12), fur, .27 + s * .12, .8, -.02, 1.35, 0, 0, [1, 1, 1], me); put(new T.SphereGeometry(.05, 14, 10), white, .27 + s * .115, .84, .13, 0, 0, 0, [1, .8, 1.1], me); } flush(me, g);
  return { o: g, wheels, dog, shiny: [[paint, .5], [trim, .5], [lampIn, .8], [chrome, .9], [alloy, .7], [glass, .8], [lamp, .5], [tail, .4], [black, .3]] }; // materials that mirror the sky, and how strongly
}
