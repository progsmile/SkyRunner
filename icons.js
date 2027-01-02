// Small 3D pictures of the gifts for the buttons and the big cards. Modelled and rendered once at start with a renderer of its own.
import * as T from 'three';
const mat = (color, roughness = .45, o = {}) => new T.MeshPhysicalMaterial({ color, roughness, clearcoat: .4, clearcoatRoughness: .3, side: T.DoubleSide, ...o });
const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
// one petal: part of a cup. w: half its width as an angle, R: radius of the cup, h: height, lean: how far it opens, curl: how far the rim rolls outwards
function petal(w, R, h, lean, curl) {
  const g = new T.PlaneGeometry(2, 1, 18, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i) + .5, a = u * w * (.55 + .45 * Math.sin(Math.min(1, v * 1.6) * Math.PI / 2)), e = Math.pow(Math.abs(u), 3), r = R * (.3 + .7 * Math.sin(Math.min(1, v * 1.5) * Math.PI / 2)) + lean * v + curl * Math.pow(v, 5) * (1 - .3 * e) + .015 * (1 - u * u); p.setXYZ(i, Math.sin(a) * r, h * v * (1 - .22 * e * v) - curl * .55 * Math.pow(v, 9), Math.cos(a) * r); }
  g.computeVertexNormals(); return g;
}
// colours a shape by position: f(x, y, z) gives a colour
const C = (a, b, k) => new T.Color(a).lerp(new T.Color(b), T.MathUtils.clamp(k, 0, 1));
const tint = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) f(p.getX(i), p.getY(i), p.getZ(i)).toArray(c, i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
const ball = (g, m, r, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => { const o = add(g, new T.SphereGeometry(r, 32, 24), m, x, y, z, rx, ry, rz); o.scale.set(sx, sy, sz); return o; };
// a rounded stick from a to b
const limb = (g, m, r, a, b) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), o = add(g, new T.CapsuleGeometry(r, d.length(), 10, 24), m); o.position.copy(A).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return o; };
const heart = s => { const h = new T.Shape(); h.moveTo(0, -.9); h.bezierCurveTo(-.5, -.45, -1, -.1, -1, .35); h.bezierCurveTo(-1, .95, -.25, 1.05, 0, .5); h.bezierCurveTo(.25, 1.05, 1, .95, 1, .35); h.bezierCurveTo(1, -.1, .5, -.45, 0, -.9); return new T.ExtrudeGeometry(h, { depth: .25, bevelEnabled: true, bevelSize: .16, bevelThickness: .2, bevelSegments: 8, curveSegments: 20 }).translate(0, 0, -.12).scale(s, s, s); };
const leaf = (g, m, x, y, z, rz, s = 1) => { const o = add(g, new T.SphereGeometry(.3 * s, 20, 12), m, x, y, z, .4, 0, rz); o.scale.set(.55, 1, .12); return o; };
const fur = () => ({ or: mat(0xf59a45, .6, { clearcoat: .15 }), wh: mat(0xfff6f2, .6, { clearcoat: .15 }), pk: mat(0xffb3bd, .5), bl: mat(0x2a1a18, .2, { clearcoat: 1 }), red: mat(0xff5a6e, .35) });
export function corgiHead() {
    const { or, wh, pk, bl, red } = fur();
    const h = new T.Group(); ball(h, or, .38, 0, 0, 0, 1.05, .95, .95); ball(h, wh, .2, 0, -.12, .27, 1.15, .85, .95); ball(h, wh, .12, 0, .14, .3, .55, 1.7, .6, -.35); ball(h, wh, .17, -.25, -.17, .12); ball(h, wh, .17, .25, -.17, .12);
    for (const s of [-1, 1]) { const e = add(h, new T.ConeGeometry(.17, .44, 24), or, s * .25, .43, -.02, -.05, 0, -s * .28); e.scale.z = .5; const f = add(h, new T.ConeGeometry(.1, .3, 24), pk, s * .245, .41, .06, -.05, 0, -s * .28); f.scale.z = .4; ball(h, bl, .062, s * .165, .05, .34, 1, 1.15, .6); ball(h, wh, .02, s * .165 + .02, .08, .385); }
    ball(h, bl, .062, 0, -.05, .47, 1.2, .8, .8); ball(h, red, .075, 0, -.25, .4, .85, 1.1, .5);
    return h;
}
const MODELS = {
  // a closed pink-red bud on a stem
  rose() {
    const g = new T.Group(), vc = mat(0xffffff, .42, { vertexColors: true, clearcoat: .7 }), green = mat(0x3fae7a, .45), head = new T.Group(); head.position.y = -.25; head.rotation.x = .5; head.scale.setScalar(1.35); g.add(head);
    for (let i = 0; i < 14; i++) { const k = i / 13, h = .95 - .12 * k; add(head, tint(petal(1.5 - .35 * k, .07 + .35 * k, h, .01 + .02 * k, .01 + .13 * k * k), (x, y) => C(0xff7aa6, 0xea1734, y / h * 1.25 - .2)), vc, 0, 0, 0, 0, i * 2.4); }
    ball(head, green, .2, 0, .02, 0, 1, .55, 1);
    add(g, new T.CylinderGeometry(.05, .06, .8, 12), green, .1, -.68, -.05, 0, 0, .14); leaf(g, green, -.3, -.66, .05, 1.25, .85); leaf(g, green, .52, -.45, .05, -1.05, 1.05); g.rotation.z = .12; return g;
  },
  // two fingers crossed into a heart
  fingerheart() {
    const g = new T.Group(), sk = mat(0xf7b48c, .5, { clearcoat: .25, sheen: .6, sheenColor: new T.Color(0xffc9b0) });
    ball(g, sk, .46, .1, -.5, -.12, .95, 1.1, .7, 0, 0, .6);
    limb(g, sk, .185, [.12, -.08, .12], [.36, -.2, .2]); limb(g, sk, .18, [.2, -.34, .2], [.5, -.45, .2]); limb(g, sk, .165, [.28, -.62, .2], [.54, -.7, .16]); // three curled fingers
    limb(g, sk, .175, [-.34, -.52, .1], [-.3, -.1, .2]); limb(g, sk, .155, [-.3, -.1, .2], [.02, .3, .26]); // thumb
    limb(g, sk, .18, [.16, -.1, 0], [.02, .12, .05]); limb(g, sk, .15, [.02, .12, .05], [-.27, .36, .12]); // forefinger across it
    add(g, heart(.23), mat(0xff3b3f, .25, { clearcoat: 1 }), -.18, .82, .15, 0, .15, .1); g.scale.setScalar(.94); g.position.y = -.03; return g;
  },
  // a fully open red rose seen from above
  rosa() {
    const g = new T.Group(), vc = mat(0xffffff, .6, { vertexColors: true, clearcoat: .15 }), green = mat(0x2f6b46, .55), head = new T.Group(); head.rotation.x = .95; head.position.y = -.1; head.scale.setScalar(1.3); g.add(head);
    for (let i = 0; i < 27; i++) { const k = i / 26, h = .62 - .26 * k; add(head, tint(petal(1.45 - .75 * k, .05 + .36 * k, h, .04 + .2 * k, .03 + .12 * k), (x, y) => C(0x6a0a16, [0xd8343f, 0xe2454c, 0xcd2b38][i % 3], (y / h) ** 2 * 1.1)), vc, 0, -.1 * k * k, 0, 0, i * 2.4 + .25); }
    ball(head, mat(0x8a1020, .6), .1, 0, .36, 0, 1, 1.6, 1);
    leaf(g, green, .55, -.66, -.1, -1.9, 1.2); leaf(g, green, .05, -.85, -.1, 2.9, 1.1); leaf(g, green, -.5, -.62, -.15, 2, 1); return g;
  },
  // icing that runs from pink through white to light blue
  donut() {
    const g = new T.Group(), d = new T.Group(); d.rotation.set(1.02, 0, 0); g.add(d); g.rotation.z = -.35; d.scale.setScalar(1.06); add(d, new T.TorusGeometry(.56, .31, 24, 56).rotateX(Math.PI / 2), mat(0xf0b45e, .6));
    const ic = new T.TorusGeometry(.56, .33, 24, 90).rotateX(Math.PI / 2), p = ic.attributes.position; // the upper half, with a wavy edge
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), e = -.02 + .07 * Math.sin(a * 7) + .04 * Math.sin(a * 11 + 1); if (p.getY(i) < e) { const r = Math.hypot(x, z), k = .56 + (r - .56) * .86; p.setXYZ(i, x / r * k, e * .9, z / r * k); } } ic.computeVertexNormals();
    add(d, tint(ic, (x, y, z) => z < .05 ? C(0xff7f98, 0xffe9ee, (z + .8) / .85) : C(0xffe9ee, 0x6fdcf0, (z - .05) / .6)), mat(0xffffff, .2, { vertexColors: true, clearcoat: 1 }));
    const cs = [0xffc63a, 0xffffff, 0x45c8ee, 0xff8a3c].map(c => mat(c, .35)), sg = new T.CapsuleGeometry(.024, .09, 4, 8); let q = 7; const R = () => (q = q * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 34; i++) { const a = R() * 6.283, b = .35 + R() * 2.4, r = .56 + Math.cos(b) * .335; add(d, sg, cs[i % 4], Math.cos(a) * r, Math.sin(b) * .335, Math.sin(a) * r, Math.PI / 2, 0, R() * 6.283); }
    return g;
  },
  // a corgi that looks back over its shoulder
  corgi() {
    const g = new T.Group(), { or, wh, red } = fur();
    ball(g, or, .44, .02, -.3, -.1, 1.05, .95, 1, 0, 0, -.35); ball(g, wh, .4, .34, -.42, .22, 1, .98, .85); ball(g, wh, .3, .2, -.5, .3); ball(g, or, .33, .3, -.14, .08, 1.1, .7, 1, 0, 0, -.3); ball(g, or, .1, .36, -.1, .42, 1, 1, .8); // body, fluffy rear, stub of a tail
    ball(g, wh, .26, -.25, -.3, .12, .9, 1.15, .9);
    for (const [x, y, z] of [[.14, -.86, .25], [.5, -.84, .22], [-.34, -.72, .1], [-.12, -.78, .12]]) limb(g, wh, .1, [x, y + .2, z], [x, y, z + .03]);
    const h = corgiHead(); h.position.set(-.3, .3, .16); h.rotation.set(.05, -.3, .12); g.add(h); add(g, new T.TorusGeometry(.27, .045, 10, 30), red, -.25, .0, .1, 1.35, .25, 0);
    add(g, heart(.17), mat(0xff6f91, .25, { clearcoat: 1 }), .55, .42, .2, 0, -.2, -.2); g.position.set(-.02, .02, 0); g.scale.setScalar(.95); return g;
  },
  next() {
    const g = new T.Group(); add(g, new T.CylinderGeometry(.04, .04, 1.7, 10), mat(0xd9dde3, .3, { metalness: .6 }), -.55, -.05, 0);
    const a = mat(0xffffff, .5), b = mat(0x1a2230, .5); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const x = -.42 + i * .2; add(g, new T.BoxGeometry(.202, .202, .03), (i + j) % 2 ? a : b, x, .65 - j * .2 - i * .015, Math.sin(i * 1.1) * .09, 0, -Math.cos(i * 1.1) * .45, 0); }
    g.rotation.set(.1, .25, -.1); return g;
  },
};
export function giftIcons(px = 168) {
  const out = {}, r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(px, px, false); r.toneMapping = T.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  const cam = new T.PerspectiveCamera(24, 1, .1, 20); cam.position.set(0, .25, 5.1); cam.lookAt(0, 0, 0);
  for (const k in MODELS) {
    const s = new T.Scene(), key = new T.DirectionalLight(0xfff2e0, 2.6), rim = new T.DirectionalLight(0xbfd8ff, 1.3); key.position.set(-1.6, 2, 4.6); key.castShadow = true; key.shadow.mapSize.set(512, 512); key.shadow.bias = -.002; key.shadow.normalBias = .02; for (const [n, v] of [['left', -1.4], ['right', 1.4], ['top', 1.4], ['bottom', -1.4]]) key.shadow.camera[n] = v; rim.position.set(3, 1, -2);
    const m = MODELS[k](); s.add(m, key, rim, new T.HemisphereLight(0xffffff, 0xc8b4c0, 1.5)); r.render(s, cam); out[k] = r.domElement.toDataURL('image/png'); m.traverse(o => o.geometry?.dispose());
  }
  r.dispose(); r.forceContextLoss(); return out;
}
