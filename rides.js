// What he rides besides the unicycle: an electric scooter, a self-balancing two-wheeler, an electric one-wheeler and a bicycle.
// All of them face -z and touch the ground at the origin. Each one says where his body goes: hip [y, z] and pitch of the trunk, feet (soles) or pedals, grips for the hands.
import * as T from 'three';
import { kit } from './unicycle.js';
const P2 = Math.PI / 2;
// a wheel in the plane x = 0 of its own group. rim: radius of the rim's outer edge
function wheel(K, g, { r, w, rim, hub = .03, spokes = 0, blades = 0, tyre, metal }) {
  K.put(g, tyre, new T.TorusGeometry(r - w, w, 12, 48).rotateY(P2)); for (let i = 0; i < 40; i++) K.put(g, tyre, new T.BoxGeometry(w * 1.1, .006, .012).rotateZ((i % 2 ? 1 : -1) * .3).translate(0, r - .001, 0).rotateX(i / 40 * 6.2832));
  K.put(g, metal, new T.CylinderGeometry(rim, rim, w * 1.5, 40, 1, true).rotateZ(P2)); for (const s of [-1, 1]) K.put(g, metal, new T.TorusGeometry(rim - .004, .005, 6, 40).rotateY(P2).translate(s * w * .75, 0, 0));
  K.put(g, metal, new T.CylinderGeometry(hub, hub, w * 2.4, 20).rotateZ(P2));
  for (let i = 0; i < spokes; i++) { const a = i / spokes * 6.2832, b = a + (i % 4 < 2 ? .6 : -.6), s = i % 2 ? 1 : -1; K.bar(g, metal, [s * w * 1.1, Math.sin(b) * hub, Math.cos(b) * hub], [0, Math.sin(a) * rim, Math.cos(a) * rim], .0015, 4); }
  for (let i = 0; i < blades; i++) K.put(g, metal, new T.BoxGeometry(w * .9, rim - hub + .01, .03).translate(0, (rim + hub) / 2, 0).rotateX(i / blades * 6.2832));
}
const grip = (K, g, m, x, y, z, dz = 0) => { for (const s of [-1, 1]) { K.bar(g, m, [s * (x - .055), y, z], [s * (x + .055), y, z + dz], .017); K.put(g, m, new T.CylinderGeometry(.022, .022, .008, 16).rotateZ(P2).translate(s * (x + .058), y, z + dz)); } };
const rod = (K, g, m, pts, r) => { const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), false, 'centripetal'); K.put(g, m, new T.TubeGeometry(c, pts.length * 10, r, 12)); };
// rounded slab: outline in x/z, thickness in y
const slab = (w, h, d, round, y, z) => { const s = new T.Shape(), a = w / 2, b = d / 2, q = round; s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.quadraticCurveTo(a, -b, a, -b + q); s.lineTo(a, b - q); s.quadraticCurveTo(a, b, a - q, b); s.lineTo(-a + q, b); s.quadraticCurveTo(-a, b, -a, b - q); s.lineTo(-a, -b + q); s.quadraticCurveTo(-a, -b, -a + q, -b); const g = new T.ExtrudeGeometry(s, { depth: h - .012, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 2, curveSegments: 6 }); return g.rotateX(P2).translate(0, y + h / 2 - .006, z); };

function materials(K, colour) {
  return { paint: K.coat(colour), black: K.coat(0x101215), chrome: K.M(0xdfe4ea, .16, { metalness: 1 }), rubber: K.M(0x1b1b1d, .95), plastic: K.M(0x202226, .62), mat: K.M(0x2b2d31, .95), red: K.M(0xc01010, .25, { emissive: 0xff2010, emissiveIntensity: 1.4 }), light: K.M(0xffffff, .2, { emissive: 0xfff2d0, emissiveIntensity: 1.6 }) };
}
const shiny = m => [[m.paint, .6], [m.black, .5], [m.chrome, .9]], V = a => new T.Vector3(...a);

// a plate seen from the side: outline as [z, y], width along x, x its middle
const plate = (pts, w, x = 0, bevel = .006) => { const q = new T.Shape(pts.map(p => new T.Vector2(...p))), g = new T.ExtrudeGeometry(q, { depth: w - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 8 }); return g.rotateY(-P2).translate(x + w / 2 - bevel, 0, 0); };
function makeScooter() { // a mint hire scooter: thick stem with a gusset behind it, low deck, black housing over the back wheel
  const K = kit(), m = { ...materials(K, 0x2fb07e), amber: K.M(0xd2571c, .35, { emissive: 0x802000, emissiveIntensity: .5 }), stand: K.coat(0xc4202a) }, o = K.group(), r = .125, zf = -.475, zr = .56, px = -.43, steer = K.group(o, 0, 0, px), fw = K.group(steer, 0, r, zf - px), rw = K.group(o, 0, r, zr), at = z => z - px;
  for (const g of [fw, rw]) { wheel(K, g, { r, w: .03, rim: .078, hub: .03, blades: 6, tyre: m.rubber, metal: m.black }); K.put(g, m.plastic, new T.CylinderGeometry(.068, .068, .03, 30).rotateZ(P2)); for (const x of [-1, 1]) K.put(g, m.chrome, new T.CylinderGeometry(.013, .013, .012, 14).rotateZ(P2).translate(x * .042, 0, 0)); }
  // deck, and the arms that rise from it along the back wheel
  K.put(o, m.paint, plate([[-.37, .092], [.27, .092], [.36, .12], [.36, .165], [-.37, .165]], .17)); K.put(o, m.mat, slab(.145, .008, .50, .03, .172, .005));
  for (const x of [-1, 1]) { K.put(o, m.paint, plate([[.22, .092], [.28, .092], [.60, .185], [.605, .232], [.36, .168], [.22, .165]], .022, x * .074)); K.bar(o, m.black, [x * .066, .2, .575], [x * .05, r, zr], .014); }
  K.put(o, m.paint, plate([[.25, .165], [.37, .165], [.435, .335], [.365, .335]], .15)); for (const x of [-1, 1]) K.bar(o, m.black, [x * .074, .215, .325], [x * .074, .285, .36], .011, 12);
  K.put(o, m.black, plate([[.365, .185], [.46, .235], [.51, .262], [.61, .262], [.69, .19], [.722, .2], [.705, .29], [.645, .35], [.42, .362], [.40, .33]], .138)); K.put(o, m.plastic, slab(.10, .01, .17, .03, .363, .52)); K.put(o, m.red, new T.BoxGeometry(.085, .03, .014).rotateX(-.3).translate(0, .3, .709));
  // gusset with an amber reflector, folded red stand
  K.put(o, m.paint, plate([[-.37, .12], [-.235, .165], [-.262, .215], [-.368, .455], [-.398, .475], [-.418, .47], [-.425, .2]], .062)); for (const x of [-1, 1]) K.put(o, m.amber, new T.SphereGeometry(1, 16, 10).scale(.007, .034, .014).rotateX(.35).translate(x * .034, .3, -.335));
  for (const x of [-.03, .03]) K.bar(o, m.black, [x, .095, .2], [x, .075, .18], .011, 10); rod(K, o, m.stand, [[-.03, .077, .185], [-.032, .068, .08], [-.05, .066, .03], [0, .066, .045], [.05, .066, .03], [.032, .068, .08], [.03, .077, .185]], .006);
  // fork, mudguard, stem
  for (const x of [-1, 1]) K.put(steer, m.paint, plate([[at(-.49), .115], [at(-.455), .115], [at(-.425), .285], [at(-.48), .285]], .016, x * .052)); K.put(steer, m.paint, plate([[at(-.482), .265], [at(-.424), .265], [at(-.415), .32], [at(-.47), .32]], .12));
  K.put(steer, m.black, new T.TorusGeometry(r + .012, .024, 8, 26, 2.3).rotateZ(.15).rotateY(P2).scale(1.55, 1, 1).translate(0, r, at(zf)));
  const a = new T.Vector3(0, .29, at(-.45)), b = new T.Vector3(0, 1.085, at(-.325)), d = b.clone().sub(a); K.put(steer, m.paint, new T.CylinderGeometry(.027, .034, d.length(), 24).scale(1, 1, 1.35).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())).translate(...a.add(b).multiplyScalar(.5)));
  // handlebar
  K.put(steer, m.black, slab(.075, .03, .105, .025, 1.105, at(-.322))); K.put(steer, m.plastic, new T.BoxGeometry(.075, .06, .06).translate(0, 1.065, at(-.375))); K.put(steer, m.light, new T.SphereGeometry(.026, 16, 10).scale(1, 1, .6).translate(0, 1.062, at(-.405)));
  K.bar(steer, m.black, [-.2, 1.08, .107], [.2, 1.08, .107], .016); grip(K, steer, m.rubber, .225, 1.08, .107); for (const x of [-1, 1]) { K.bar(steer, m.black, [x * .125, 1.08, .107], [x * .155, 1.08, .107], .025); rod(K, steer, m.black, [[x * .14, 1.07, .085], [x * .19, 1.06, .055], [x * .27, 1.055, .05]], .006); }
  K.done(m.light, m.red);
  return { key: 'scooter', o, steer, wheels: [[fw, r], [rw, r]], long: .5, feet: [V([-.045, .176, -.12]), V([.05, .176, .12])], toes: [.05, .45], grips: [V([-.215, 1.08, -.323]), V([.215, 1.08, -.323])], hip: [.176, .07], bend: .955, pitch: .14, com: V([0, .36, 0]), spin: .14, shiny: [...shiny(m), [m.stand, .4]],
    hull: [[0, 0, zf], [0, 0, zr], [0, r, zf - r], [0, r, zr + r], [-.28, 1.08, -.32], [.28, 1.08, -.32], [-.09, .1, .25], [.09, .1, .25], [0, .36, .6]].map(V) };
}
function makeSegway() {
  const K = kit(), m = materials(K, 0xf2f4f6), o = K.group(), r = .225, x = .30, base = o, wheels = [-1, 1].map(s => K.group(o, s * x, r, 0));
  for (const g of wheels) wheel(K, g, { r, w: .036, rim: .15, hub: .045, blades: 6, tyre: m.rubber, metal: m.chrome });
  K.put(base, m.black, slab(.42, .09, .36, .06, .175, 0)); K.put(base, m.mat, slab(.36, .012, .31, .04, .225, .005)); K.put(base, m.paint, slab(.44, .03, .4, .07, .205, 0));
  for (const s of [-1, 1]) { K.put(base, m.paint, new T.CylinderGeometry(r + .035, r + .035, .1, 36, 1, true, -1.15, 2.3).rotateZ(P2).rotateX(P2).rotateX(-P2).translate(s * x, r, 0)); K.put(base, m.black, new T.BoxGeometry(.07, .05, .1).translate(s * .235, r - .01, 0)); K.put(base, m.red, new T.BoxGeometry(.07, .022, .012).translate(s * .14, .175, .187)); K.put(base, m.light, new T.BoxGeometry(.07, .022, .012).translate(s * .14, .175, -.187)); }
  K.put(base, m.paint, new T.BoxGeometry(.1, .12, .08).translate(0, .25, -.16)); K.bar(base, m.black, [0, .24, -.165], [0, .72, -.205], .026); K.bar(base, m.chrome, [0, .7, -.203], [0, 1.16, -.245], .019); K.put(base, m.black, new T.CylinderGeometry(.033, .033, .05, 18).translate(0, .72, -.205));
  rod(K, base, m.black, [[-.25, 1.17, -.235], [-.12, 1.165, -.25], [0, 1.16, -.262], [.12, 1.165, -.25], [.25, 1.17, -.235]], .016); grip(K, base, m.rubber, .21, 1.17, -.24); K.put(base, m.black, new T.CylinderGeometry(.045, .045, .022, 24).rotateX(.5).translate(0, 1.185, -.25)); K.put(base, m.light, new T.CylinderGeometry(.034, .034, .004, 24).rotateX(.5).translate(0, 1.196, -.244));
  K.done(m.light, m.red);
  return { key: 'segway', o, flat: true, wheels: wheels.map(g => [g, r]), feet: [V([-.115, .232, -.01]), V([.115, .232, -.01])], toes: [-.14, .14], grips: [V([-.21, 1.17, -.24]), V([.21, 1.17, -.24])], hip: [.232, .03], bend: .985, pitch: .05, com: V([0, .32, 0]), spin: .14, shiny: shiny(m),
    hull: [[-x, 0, 0], [x, 0, 0], [-x, r, -r], [x, r, -r], [-x, r, r], [x, r, r], [-x, 2 * r, 0], [x, 2 * r, 0], [-.27, 1.17, -.24], [.27, 1.17, -.24]].map(V) };
}
function makeWheel() { // the electric one-wheeler: he stands on two footrests beside a shell with the wheel in it
  const K = kit(), m = materials(K, 0xff6a13), o = K.group(), r = .235, w = K.group(o, 0, r, 0);
  wheel(K, w, { r, w: .042, rim: .15, hub: .06, blades: 5, tyre: m.rubber, metal: m.chrome });
  const shell = (rx, ry, d, y, mat, x0) => { const s = new T.Shape(), q = .09; const a = rx, b = ry; s.moveTo(-a + q, b); s.lineTo(a - q, b); s.quadraticCurveTo(a, b, a, b - q); s.lineTo(a * .9, -b + q); s.quadraticCurveTo(a * .86, -b, a * .7, -b); s.lineTo(-a * .7, -b); s.quadraticCurveTo(-a * .86, -b, -a * .9, -b + q); s.lineTo(-a, b - q); s.quadraticCurveTo(-a, b, -a + q, b); const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 3, curveSegments: 8 }); K.put(o, mat, g.rotateY(P2).translate(x0, y, 0)); };
  shell(.205, .2, .035, .36, m.black, -.095); shell(.205, .2, .035, .36, m.black, .06); // sides
  shell(.15, .13, .012, .38, m.paint, -.118); shell(.15, .13, .012, .38, m.paint, .106); // coloured panels
  K.put(o, m.black, new T.BoxGeometry(.13, .05, .34).translate(0, .545, 0)); rod(K, o, m.chrome, [[0, .55, -.11], [0, .635, -.08], [0, .645, .0], [0, .635, .08], [0, .55, .11]], .012);
  K.put(o, m.light, new T.CylinderGeometry(.034, .034, .03, 20).rotateX(P2).translate(0, .47, -.2)); K.put(o, m.black, new T.BoxGeometry(.13, .09, .03).translate(0, .485, -.185)); K.put(o, m.black, new T.BoxGeometry(.13, .09, .03).translate(0, .485, .185)); K.put(o, m.red, new T.BoxGeometry(.1, .035, .014).translate(0, .49, .206));
  for (const s of [-1, 1]) { K.put(o, m.chrome, slab(.11, .02, .25, .03, .128, 0).translate(s * .185, 0, 0)); K.put(o, m.mat, slab(.095, .008, .225, .025, .142, 0).translate(s * .185, 0, 0)); K.bar(o, m.chrome, [s * .1, .16, 0], [s * .15, .128, 0], .016); K.put(o, m.mat, new T.BoxGeometry(.022, .12, .15).translate(s * .134, .44, 0)); }
  K.done(m.light, m.red);
  return { key: 'wheel', o, tips: true, wheels: [[w, r]], feet: [V([-.185, .146, .0]), V([.185, .146, .0])], toes: [-.1, .1], hip: [.146, .045], bend: .945, pitch: .12, com: V([0, .3, 0]), spin: .05, shiny: shiny(m),
    hull: [[0, 0, 0], [0, .1, -.2], [0, .1, .2], [-.1, .55, -.18], [.1, .55, -.18], [-.1, .55, .18], [.1, .55, .18], [-.24, .13, 0], [.24, .13, 0]].map(V) };
}
function makeBike(seatY) { // a city hire bike: silver step-through frame and mudguards, blue boards beside the wheels with a yellow patch, a white wire basket, a lock behind the saddle
  const K = kit(), m = { ...materials(K, 0x7d858d), blue: K.coat(0x1450b4), yellow: K.coat(0xf7d417), white: K.M(0xe9ecee, .45), amber: K.M(0xff7a1a, .3, { emissive: 0xa03800, emissiveIntensity: .5 }) }, o = K.group(), r = .33, zf = -.58, zr = .47, bb = [0, .285, .04], C = .155, sz = .235, seat = seatY, head = [0, .80, -.375], low = [0, .66, -.415], top = [0, .78, .175];
  const steer = K.group(o, 0, 0, -.40), fw = K.group(steer, 0, r, zf + .40), rw = K.group(o, 0, r, zr), crank = K.group(o, ...bb); const S = p => [p[0], p[1], p[2] + .40];
  for (const g of [fw, rw]) wheel(K, g, { r, w: .02, rim: .288, hub: .022, spokes: 28, tyre: m.rubber, metal: m.chrome });
  for (const [a, b, q] of [[bb, top, .02], [low, head, .026]]) K.bar(o, m.paint, a, b, q * 1.25); rod(K, o, m.paint, [[0, .73, -.395], [0, .60, -.315], [0, .43, -.19], [0, .315, -.06], bb], .034); K.bar(o, m.yellow, [0, .575, -.299], [0, .475, -.225], .0355, 18); // one thick tube, low enough to step over
  for (const s of [-1, 1]) { K.bar(o, m.paint, [s * .03, bb[1], bb[2] + .02], [s * .05, r, zr], .013); K.bar(o, m.paint, [s * .018, .70, .155], [s * .05, r, zr], .009); K.bar(steer, m.paint, S([s * .045, .6, -.43]), S([s * .045, r, zf]), .013); K.bar(steer, m.paint, S([0, .635, -.42]), S([s * .045, .6, -.43]), .014); }
  K.put(o, m.chrome, new T.CylinderGeometry(.028, .028, .085, 20).rotateZ(P2).translate(...bb)); K.bar(o, m.chrome, top, [0, seat - .04, sz - .02], .013);
  // saddle
  { const g = new T.SphereGeometry(1, 26, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * (.032 + .066 * T.MathUtils.smoothstep(z, -.2, .7)), seat - .025 + y * .036, sz + .01 + z * .135); } g.computeVertexNormals(); K.put(o, m.mat, g); }
  // handlebar, stem, lamp, bell
  K.bar(steer, m.paint, S(head), S([0, 1.02, -.352]), .022); K.put(steer, m.paint, slab(.10, .05, .07, .02, 1.035, .035)); rod(K, steer, m.chrome, [[-.27, 1.07, -.285], [-.16, 1.065, -.33], [-.05, 1.03, -.37], [.05, 1.03, -.37], [.16, 1.065, -.33], [.27, 1.07, -.285]].map(S), .0125); grip(K, steer, m.rubber, .25, 1.07, .108, .012);
  K.put(steer, m.black, new T.CylinderGeometry(.04, .03, .05, 20).rotateX(P2).translate(0, .732, -.235)); K.put(steer, m.light, new T.CylinderGeometry(.034, .034, .006, 20).rotateX(P2).translate(0, .732, -.262)); K.put(steer, m.chrome, new T.SphereGeometry(.024, 16, 8, 0, 6.3, 0, P2).translate(.11, 1.065, .045));
  // mudguards, tail lamp
  const both = (g, m1, q) => { const f = q.clone(); f.index.array.reverse(); f.attributes.normal.array.forEach((v, k, l) => { l[k] = -v; }); K.put(g, m1, q); K.put(g, m1, f); }; // a thin sheet, seen from either side
  // a board beside the wheel: from the mudguard inwards to the radius inner(k), k running 0 .. 1 from angle a0 to a1. Angle 0 is the front of the wheel, a quarter turn its top
  const R1 = r + .03, board = (g, z, a0, a1, inner, n = 36) => { for (const sd of [-1, 1]) { const q = new T.PlaneGeometry(1, 1, n, 1), p = q.attributes.position; for (let i = 0; i <= n; i++) { const k = i / n, an = a0 + (a1 - a0) * k; [R1, inner(k)].forEach((d, j) => p.setXYZ(i + j * (n + 1), sd * .046, r + Math.sin(an) * d, z - Math.cos(an) * d)); } q.computeVertexNormals(); both(g, m.blue, q); } };
  const guard = (g, z, a0, a1) => { both(g, m.paint, new T.LatheGeometry([[R1 - .012, -.052], [R1 + .002, -.046], [R1 + .010, -.02], [R1 + .012, 0], [R1 + .010, .02], [R1 + .002, .046], [R1 - .012, .052]].map(q => new T.Vector2(...q)), 40, a0 + Math.PI, a1 - a0).rotateZ(-P2).translate(0, r, z)); };
  const patch = (g, z, y, w, h, tilt) => { for (const sd of [-1, 1]) K.put(g, m.yellow, new T.BoxGeometry(.003, h, w).rotateX(tilt).translate(sd * .0475, y, z)); }, ramp = T.MathUtils.smoothstep;
  guard(o, zr, -.25, 2.75); board(o, zr, -.25, 2.45, k => .12 + .235 * ramp(k, .36, 1)); patch(o, zr - .10, r + .225, .19, .085, -.12); patch(o, zr - .235, r + .03, .085, .05, -.12);
  const zs = zf + .40; guard(steer, zs, .75, 3.35); board(steer, zs, 1.72, 3.3, k => .13 + .09 * ramp(k, .0, .25) * (1 - ramp(k, .6, 1)) + .06 * ramp(k, .75, 1)); patch(steer, zs + .235, r + .085, .12, .05, .1);
  K.put(o, m.red, new T.BoxGeometry(.06, .065, .022).rotateX(-.5).translate(0, r + .165, zr + .345)); // tail light at the end of the mudguard
  for (const g of [fw, rw]) { for (const a of [0, Math.PI]) K.put(g, m.amber, new T.BoxGeometry(.012, .028, .075).translate(0, .205, 0).rotateX(a)); for (const sd of [-1, 1]) K.put(g, m.white, new T.TorusGeometry(r - .024, .0035, 5, 48).rotateY(P2).translate(sd * .0185, 0, 0)); } // spoke reflectors, light line round the tyre
  K.put(o, m.black, new T.BoxGeometry(.085, .075, .13).rotateX(.75).translate(0, .675, .275)); K.put(o, m.white, new T.BoxGeometry(.05, .004, .05).translate(0, .039, 0).rotateX(.75).translate(0, .675, .275)); for (const sd of [-1, 1]) rod(K, o, m.black, [[sd * .04, .66, .24], [sd * .062, .62, .27], [sd * .064, .57, .33]], .011); // lock
  rod(K, o, m.black, [[-.05, .27, .09], [-.075, .235, .17], [-.08, .205, .30]], .010); // stand, folded up
  { // basket
    const A = (x, y, z) => [x, y, z + .40], ring = (y, w, z0, z1, q) => { const c = [A(-w, y, z0), A(w, y, z0), A(w, y, z1), A(-w, y, z1)]; c.forEach((p, k) => K.bar(steer, m.white, p, c[(k + 1) % 4], q, 6)); }, lerp = (a, b, k) => a + (b - a) * k, W = k => lerp(.125, .17, k), F = k => lerp(-.735, -.775, k), D = k => lerp(-.49, -.46, k), Y = k => lerp(.775, .95, k);
    for (let k = 0; k <= 3; k++) ring(Y(k / 3), W(k / 3), F(k / 3), D(k / 3), k === 3 ? .006 : .0036); for (let n = 0; n <= 5; n++) { const u = n / 5 * 2 - 1; for (const e of [F, D]) K.bar(steer, m.white, A(u * W(0), Y(0), e(0)), A(u * W(1), Y(1), e(1)), .0036, 6); K.bar(steer, m.white, A(u * W(0), Y(0), F(0)), A(u * W(0), Y(0), D(0)), .0036, 6); for (const sd of [-1, 1]) K.bar(steer, m.white, A(sd * W(0), Y(0), lerp(F(0), D(0), n / 5)), A(sd * W(1), Y(1), lerp(F(1), D(1), n / 5)), .0036, 6); }
    for (const sd of [-1, 1]) K.bar(steer, m.white, A(sd * .1, Y(0), -.68), A(sd * .05, r + .02, zf), .006, 8); K.bar(steer, m.black, A(0, .80, -.47), A(0, .82, -.38), .012); }
  
  // chain wheel, chain, cranks, pedals
  K.put(crank, m.chrome, new T.TorusGeometry(.082, .007, 6, 36).rotateY(P2).translate(.055, 0, 0)); for (let i = 0; i < 5; i++) K.put(crank, m.chrome, new T.BoxGeometry(.006, .082, .014).translate(.055, .041, 0).rotateX(i * 1.2566)); K.put(o, m.chrome, new T.TorusGeometry(.036, .012, 6, 20).rotateY(P2).translate(.055, r, zr));
  K.bar(o, m.black, [.055, bb[1] + .084, bb[2]], [.055, r + .04, zr], .0055, 6); K.bar(o, m.black, [.055, bb[1] - .084, bb[2]], [.055, r - .04, zr], .0055, 6);
  const pedals = [-1, 1].map(s => { K.bar(crank, m.chrome, [s * .07, 0, 0], [s * .078, s * C, 0], .011); const p = K.group(crank, s * .13, s * C, 0); K.put(p, m.plastic, new T.BoxGeometry(.085, .02, .075)); for (const z of [-.039, .039]) K.put(p, m.red, new T.BoxGeometry(.045, .01, .003).translate(0, 0, z)); return p; });
  K.done(m.light, m.red);
  return { key: 'bike', o, steer, wheels: [[fw, r], [rw, r]], crank, pedals, gear: 2.1, long: .52, grips: [V([-.25, 1.07, -.292]), V([.25, 1.07, -.292])], sit: [seat + .085, sz - .02], pitch: .42, com: V([0, .5, 0]), spin: .2, shiny: [...shiny(m), [m.blue, .5], [m.yellow, .4]],
    hull: [[-.17, .95, -.77], [.17, .95, -.77], [0, 0, zf], [0, 0, zr], [0, r, zf - r], [0, r, zr + r], [0, .66, zf], [-.3, 1.07, -.29], [.3, 1.07, -.29], [0, seat, sz + .13], [-.17, .28, .04], [.17, .28, .04]].map(V) };
}
// leg: length of his leg with the ankle; hips below the pedals at their lowest point decide the height of the bicycle's saddle
export const makeRides = leg => [makeScooter(), makeSegway(), makeWheel(), makeBike(.13 + leg * .955 - .085)];
