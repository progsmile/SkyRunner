// Sky Bridge: the hero runs to the finish in 80 s; every rose throws a school of fish at his head.
// Reach the finish -> next location. Fall off -> the same round starts again.
import * as T from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { buildWorld, deckX, deckY, sag, wide, U, LEN, SPAN, LIFT, GATES, POST } from './world.js';
import { LOCATIONS } from './locations.js';
import { tuxedo } from './skin.js';
import { gradeColours, makeGlow, grain } from './film.js';

const CFG = {
  runSeconds: 80, fishSize: .8, school: 10, fishGap: .1, minRate: 7, burstSeconds: 3, // school: fish per rose, one every fishGap seconds; together they hit as hard as one fish of full mass
  // No hit counters: a fish only passes on its momentum. Where he stands and how he already leans decides the rest.
  mass: .17,          // fish mass / hero mass: sideways speed he takes from a fish
  massZ: .05,         // the same along the bridge (he is braced for running)
  sway: 2.3,          // small fish come one by one and he rights himself in between: they tip him this much more, so a rose rocks him like one big fish
  grip: 4.6,          // how fast his shoes stop a sideways slide, 1/s
  walk: 2.2,          // steering speed across the bridge, m/s
  back: .5,           // running back, share of full speed
  hop: 4.3,           // the player's own jump, m/s
  step: 9,            // arrow pressed towards the side he leans to: he gets a foot under himself and rights himself, rad/s2
  room: .5,           // bot: steps under himself only with this much plank left on that side, m
  react: .2,          // bot: seconds it needs to notice a hit before it presses anything
  think: .08,         // bot: seconds between two decisions, so also its shortest key press
  edge: .74,          // from here outwards he is off balance (on the first span; it moves in as the bridge narrows)
  deck: .9,           // half width of the planks; a foot that lands outside has nothing under it
  postBounce: .35,    // share of his speed a gate post gives back
  postFall: 2.8,      // hitting a post faster than this (m/s) knocks him down
  rockBounce: .3, rockSlide: .97, // rock: share of the speed he bounces back with, and keeps along the slope per step
  topple: .7,         // lean (radians) past which he cannot stand any more
  hookPower: 2,       // donut: a hook hits this many times harder than a whole rose
  hookTime: .42, hookGap: .55, // seconds from wind-up to contact, and between two hooks
};
const SPEED = LEN / CFG.runSeconds;
// gift name (lower case) -> what it does. fish: a school that hits his head, hook: a boxing glove swings in from the side. Add more gifts here.
const GIFTS = { rose: { kind: 'fish', label: 'Rose' }, donut: { kind: 'hook', label: 'Donut' } }; GIFTS.doughnut = GIFTS.donut;
const qs = new URLSearchParams(location.search), TEST = qs.has('test'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (qs.has('stream')) document.body.classList.add('stream'); if (qs.has('buttons')) document.body.classList.add('buttons'); // ?stream&buttons: the gift buttons stay on screen
const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), lerp = T.MathUtils.lerp, clamp = T.MathUtils.clamp, UP = V(0, 1, 0);

const stage = $('stage'), r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', canvas: $('c') });
r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = gradeColours(); r.toneMappingExposure = .78;
let pr = Math.min(+qs.get('pr') || devicePixelRatio || 1, 2);
const s = new T.Scene(), cam = new T.PerspectiveCamera(62, 9 / 16, .1, 4000);
const size = () => { const w = stage.clientWidth, h = stage.clientHeight; r.setPixelRatio(pr); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
const glow = makeGlow(r), render = () => { r.render(s, cam); glow(); }; grain($('grain'));
const ro = new ResizeObserver(size); ro.observe(stage); size();

// ---------- load ----------
window.createImageBitmap = undefined; // textures go through <img>, which the page policy allows
let got = 0; const load = f => new GLTFLoader().loadAsync(f).then(g => { $('pct').textContent = Math.round(++got / 3 * 100) + '%'; return g; });
const [hero, anim, fishG] = await Promise.all(['hero.glb', 'anim.glb', 'fish.glb'].map(load));
await document.fonts?.load('900 128px Rubik', 'START').catch(() => { });
const { follow, setLocation, crags } = buildWorld(s, r);

// ---------- hero + retargeted run ----------
const m = hero.scene; m.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (o.material.map) o.material.map.anisotropy = 16; } });
tuxedo(m); m.rotation.y = Math.PI; s.add(m); m.updateMatrixWorld(true);
const B = {}; m.traverse(o => { if (o.isBone) B[o.name] = o; });
const wq = o => o.getWorldQuaternion(new T.Quaternion()), wp = o => o.getWorldPosition(V());
const rest = {}; for (const k in B) rest[k] = B[k].quaternion.clone();
const src = anim.scene, SB = {}; src.updateMatrixWorld(true); src.traverse(o => { if (o.name.startsWith('mixamorig')) SB[o.name.slice(9)] = o; });
const names = Object.keys(B).filter(k => SB[k] && k !== 'Hips');
const hipT = wq(B.Hips), hipP = wp(B.Hips), srcInv = wq(SB.Hips).invert(), ratio = hipP.y / wp(SB.Hips).y, hipFix = srcInv.multiply(hipT);
const mix = new T.AnimationMixer(src), act = {}; for (const a of anim.animations) { act[a.name] = mix.clipAction(a); act[a.name].play(); }
const gait = w => { act.Run.setEffectiveWeight(w); act.Idle.setEffectiveWeight(1 - w); };
const setHips = (p, q) => { const par = B.Hips.parent; par.updateWorldMatrix(true, false); B.Hips.position.copy(par.worldToLocal(p.clone())); B.Hips.quaternion.copy(wq(par).invert().multiply(q)); };
const aim = (n, c, dir, w = 1) => { const b = B[n]; b.updateWorldMatrix(true, true); const d = wp(B[c]).sub(wp(b)).normalize(), Q = new T.Quaternion().setFromUnitVectors(d, dir); if (w < 1) Q.slerp(new T.Quaternion(), 1 - w); const bq = wq(b); b.quaternion.copy(wq(b.parent).invert().multiply(Q).multiply(bq)); };
const turn = (n, axis, a) => { const b = B[n]; b.updateWorldMatrix(true, false); const bq = wq(b); b.quaternion.copy(wq(b.parent).invert().multiply(new T.Quaternion().setFromAxisAngle(axis, a)).multiply(bq)); };

// ---------- ragdoll (Verlet points + rods) ----------
const N = ['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftArm', 'RightArm', 'Neck', 'HeadTop_End', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'], I = Object.fromEntries(N.map((n, i) => [n, i]));
const core = [0, 1, 2, 3, 4, 5], rods = []; for (const a of core) for (const b of core) if (a < b) rods.push([a, b]);
rods.push([5, 6], [3, 7], [7, 9], [4, 8], [8, 10], [1, 11], [11, 13], [2, 12], [12, 14]);
const mins = [[6, 3, .9], [6, 4, .9], [6, 0, .88], [3, 9, .4], [4, 10, .4], [1, 13, .5], [2, 14, .5], [13, 14, .12], [11, 12, .14], [9, 0, .2], [10, 0, .2]];
const rad = [.13, .1, .1, .1, .1, .09, .1, .06, .06, .05, .05, .07, .07, .06, .06];
const rag = { p: N.map(() => V()), o: N.map(() => V()), on: false, over: false, side: 1, acc: 0 };
const basis = P => { const up = P[5].clone().sub(P[0]).normalize(), x = P[2].clone().sub(P[1]).add(P[4].clone().sub(P[3])); x.addScaledVector(up, -x.dot(up)).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, up, V().crossVectors(x, up))); };
const restBasisInv = basis(N.map(n => wp(B[n]))).invert();
function ragStart(vel, spin) {
  m.updateMatrixWorld(true); const c = wp(B.Hips); N.forEach((n, i) => { const p = wp(B[n]); rag.p[i].copy(p); const v = V().crossVectors(spin, p.clone().sub(c)).add(vel).add(V(rnd(-.6, .6), rnd(-.4, .4), rnd(-.6, .6))); rag.o[i].copy(p).addScaledVector(v, -1 / 120); });
  for (const a of rods) a[2] = rag.p[a[0]].distanceTo(rag.p[a[1]]);
  const len = (a, b) => rods.find(q => q[0] === a && q[1] === b)?.[2] ?? 0;
  for (const a of mins) { a[3] = a[0] === 3 ? (len(3, 7) + len(7, 9)) * a[2] : a[0] === 4 ? (len(4, 8) + len(8, 10)) * a[2] : a[0] === 1 ? (len(1, 11) + len(11, 13)) * a[2] : a[0] === 2 ? (len(2, 12) + len(12, 14)) * a[2] : a[0] === 6 ? a[2] * restHead[a[1]] : a[2]; }
  rag.on = true; rag.over = false; rag.acc = 0;
}
const restHead = {}; for (const i of [3, 4, 0]) restHead[i] = wp(B.HeadTop_End).distanceTo(wp(B[N[i]]));
const dv = V(); let grav = 1;
// ---------- gate posts: solid for the runner and for the ragdoll ----------
const gateAt = (z, r) => { const g = GATES[clamp(Math.round(-z / SPAN), 0, GATES.length - 1)]; return Math.abs(g.z - z) < r ? g : null; };
const bones = [[0, 5], [5, 6], [3, 7], [7, 9], [4, 8], [8, 10], [1, 11], [11, 13], [2, 12], [12, 14]]; let bonkAt = -9;
function bonk(v) { if (now - bonkAt < .25) return; bonkAt = now; U.hit.value = Math.min(1, U.hit.value + .3); sfx('bonk', clamp(v / 5, .3, 1)); }
function ragPosts(g, first) {
  const { p, o } = rag, out = (x, y, z, r) => { if (y > 3.7) return 0; const nx = x - Math.sign(x || 1) * g.x, nz = z - g.z, d = Math.hypot(nx, nz) || 1e-4; if (d >= POST + r) return 0; dv.set(nx / d, 0, nz / d); return POST + r - d; }; // how deep it is in a post; dv: the way out
  for (let i = 0; i < p.length; i++) { const e = out(p[i].x, p[i].y, p[i].z, rad[i]); if (!e) continue; const vx = p[i].x - o[i].x, vz = p[i].z - o[i].z, vn = vx * dv.x + vz * dv.z; p[i].addScaledVector(dv, e);
    if (first && vn < 0) { const j = (1 + CFG.postBounce) * vn; o[i].x = p[i].x - vx + j * dv.x; o[i].z = p[i].z - vz + j * dv.z; if (vn * 120 < -1.5) bonk(-vn * 120); } }
  for (const [a, b] of bones) { const e = out((p[a].x + p[b].x) / 2, (p[a].y + p[b].y) / 2, (p[a].z + p[b].z) / 2, .07); if (e) { p[a].addScaledVector(dv, e); p[b].addScaledVector(dv, e); } } // so that a post cannot slip between two joints
}
// the crags under the bridge: he bounces off the rock and tumbles down the slope
let thudAt = -9;
function ragRock(c) {
  const { p, o } = rag;
  for (let i = 0; i < p.length; i++) { const q = p[i], x = q.x, z = q.z - c.z; if (Math.abs(x) > c.half || Math.abs(z) > c.half) continue; const h = c.f(x, z), r = rad[i]; if (q.y > h + r * 3) continue;
    const e = .15, n = dv.set(h - c.f(x + e, z), e, h - c.f(x, z + e)).normalize(), deep = r - (q.y - h) * n.y; if (deep <= 0) continue;
    const v = V().copy(q).sub(o[i]), vn = v.dot(n); q.addScaledVector(n, deep);
    if (vn < 0) { if (vn * 120 < -2.5 && now - thudAt > .18) { thudAt = now; sfx('land', clamp(-vn * 12, .3, 1)); } v.addScaledVector(n, -vn).multiplyScalar(CFG.rockSlide).addScaledVector(n, -vn * CFG.rockBounce); }
    o[i].copy(q).sub(v); }
}
function runPosts() {
  const g = gateAt(H.z, 1); if (!g) return; const nx = H.x - Math.sign(H.x || 1) * g.x, nz = H.z - g.z, d = Math.hypot(nx, nz) || 1e-4, e = POST + .22 - d; if (e <= 0) return;
  const ax = nx / d, az = nz / d, vn = H.vx * ax - H.sp * az; H.x += ax * e; H.z += az * e; if (vn >= 0) return; // he runs towards -z
  const j = -(1 + CFG.postBounce) * vn; H.vx += ax * j; H.sp -= az * j; H.leanV.x += ax * j * .9; H.leanV.z += az * j * .9; H.headV.add(V(-ax * j * 3, rnd(-3, 3), 4)); H.bodyV.x -= ax * j * 2; H.last = now; bonk(-vn); if (-vn > CFG.postFall) topple();
}
// Hips and knees of a person, not of a rag doll: the thigh swings between a little behind him and up to the chest and only slightly sideways,
// the knee is a hinge that folds the shin backwards. Inside those limits his muscles draw the legs to a loose half-bent pose.
const LIMB = { back: -.3, front: 1.75, inn: -.16, out: .6, knee: [.06, 2.1], twist: .1, pose: [.4, .6], tone: .022, damp: .03 };
const lu = V(), lx = V(), lf = V(), ld = V(), lb = V(), la = V(), lt = V();
function ragLegs(first) {
  const { p, o } = rag; lu.copy(p[5]).sub(p[0]).normalize(); lx.copy(p[2]).sub(p[1]); lx.addScaledVector(lu, -lx.dot(lu)).normalize(); lf.crossVectors(lu, lx);
  for (const [u, k, f, sd] of [[1, 11, 13, -1], [2, 12, 14, 1]]) {
    if (first) for (const [c, q] of [[u, k], [k, f]]) { lt.copy(p[q]).sub(o[q]).sub(p[c]).add(o[c]); o[q].addScaledVector(lt, LIMB.damp); }
    ld.copy(p[k]).sub(p[u]); let l = ld.length() || 1e-5; ld.divideScalar(l);
    let side = Math.asin(clamp(ld.dot(lx) * sd, -1, 1)), fw = Math.atan2(ld.dot(lf), -ld.dot(lu)); if (fw < -2.2) fw += Math.PI * 2;
    side = clamp(side, LIMB.inn, LIMB.out); fw = clamp(fw, LIMB.back, LIMB.front); if (first) { side += (.08 - side) * LIMB.tone; fw += (LIMB.pose[0] - fw) * LIMB.tone; }
    lt.copy(lx).multiplyScalar(Math.sin(side) * sd).addScaledVector(lf, Math.cos(side) * Math.sin(fw)).addScaledVector(lu, -Math.cos(side) * Math.cos(fw)).sub(ld).multiplyScalar(l); p[k].addScaledVector(lt, .7); p[f].addScaledVector(lt, .35); p[u].addScaledVector(lt, -.3);
    ld.copy(p[k]).sub(p[u]).normalize(); la.copy(lx).addScaledVector(ld, -lx.dot(ld)).normalize(); lb.crossVectors(ld, la);
    lt.copy(p[f]).sub(p[k]); l = lt.length() || 1e-5; lt.divideScalar(l);
    let bend = Math.atan2(lt.dot(lb), lt.dot(ld)); if (bend < -2.1) bend += Math.PI * 2; bend = clamp(bend, ...LIMB.knee); if (first) bend += (LIMB.pose[1] - bend) * LIMB.tone;
    const w = clamp(lt.dot(la), -LIMB.twist, LIMB.twist), c = Math.sqrt(1 - w * w); ld.multiplyScalar(c * Math.cos(bend)).addScaledVector(lb, c * Math.sin(bend)).addScaledVector(la, w).sub(lt).multiplyScalar(l); p[f].addScaledVector(ld, .7); p[k].addScaledVector(ld, -.3);
  }
}
function ragStep() {
  const h = 1 / 120, { p, o } = rag, cx = p[0].x - deckX(p[0].z), free = rag.over ||= p[0].z < 0 && p[0].z > -LEN && (Math.abs(cx) > CFG.deck * wide(p[0].z) + .4 || p[0].y < deckY(p[0].z) - .35); if (free) rag.side = Math.sign(cx) || rag.side;
  for (let i = 0; i < p.length; i++) { dv.copy(p[i]).sub(o[i]).multiplyScalar(.9985); { const mx = free ? .25 : .075, l = dv.length(); if (l > mx) dv.multiplyScalar(mx / l); } // 9 m/s on the bridge, 30 m/s falling
     o[i].copy(p[i]); p[i].add(dv); p[i].y -= 13 * grav * h * h; if (free) { o[i].x = lerp(o[i].x, p[i].x, .03); o[i].z = lerp(o[i].z, p[i].z, .012); } }
  if (rag.save > 0 && !free) { rag.save -= h; const pull = -clamp(cx * 14, -11, 11) - (p[0].x - o[0].x) / h * 3; for (let i = 0; i < p.length; i++) p[i].x += pull * h * h; }
  const gate = gateAt(p[0].z, 1.6);
  for (let k = 0; k < 7; k++) {
    for (const [a, b, l] of rods) { dv.copy(p[b]).sub(p[a]); const d = dv.length() || 1e-5; dv.multiplyScalar((d - l) / d * .5); p[a].add(dv); p[b].sub(dv); }
    for (const [a, b, , l] of mins) { dv.copy(p[b]).sub(p[a]); const d = dv.length() || 1e-5; if (d < l) { dv.multiplyScalar((d - l) / d * .5); p[a].add(dv); p[b].sub(dv); } }
    ragLegs(!k);
    if (!free) for (let i = 0; i < p.length; i++) { const x = p[i].x - deckX(p[i].z), y = deckY(p[i].z) + rad[i]; const plat = p[i].z > 0 || p[i].z < -LEN; if ((plat || Math.abs(x) < CFG.deck * wide(p[i].z) + .05) && p[i].y < y && o[i].y > y - .6) { p[i].y = y; if (!k) { o[i].x = lerp(o[i].x, p[i].x, .07); o[i].z = lerp(o[i].z, p[i].z, .05); } } }
    if (gate) ragPosts(gate, !k);
  }
  if (free) for (const c of crags) if (Math.abs(p[0].z - c.z) < c.half + 1) ragRock(c);
}
function basisFwd(p) { const up = p[5].clone().sub(p[0]), x = p[2].clone().sub(p[1]); return V().crossVectors(up, x).normalize(); }
const limbs = [['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'], ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot']];
function ragPose() {
  for (const k in rest) if (k !== 'Hips') B[k].quaternion.copy(rest[k]);
  const { p } = rag; setHips(p[0], basis(p).multiply(restBasisInv).multiply(hipT)); aim('Neck', 'HeadTop_End', dv.copy(p[6]).sub(p[5]).normalize().clone());
  for (const [a, b] of limbs) aim(a, b, p[I[b]].clone().sub(p[I[a]]).normalize());
}

// soft dark spot under his feet, where the sun's shadow alone leaves him floating
const spot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(.5, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const o = new T.Mesh(new T.PlaneGeometry(.95, 1.15).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); s.add(o); return o; })();
const placeSpot = () => { spot.visible = !rag.on; spot.position.set(H.x + deckX(H.z), deckY(H.z) + .03, H.z); spot.rotation.x = Math.atan2(deckY(H.z - .3) - deckY(H.z + .3), .6); spot.material.opacity = clamp(1 - H.y * 1.4, 0, 1); };
// ---------- state ----------
const H = { st: 'run', t: 0, z: 0, x: 0, vx: 0, sp: 0, last: -9, lean: V(), leanV: V(), head: V(), headV: V(), body: V(), bodyV: V(), flail: 0, yaw: 0, round: 0, dir: 1, y: 0, vy: 0, killer: '', hitAt: -9 };
const queue = [], dq = []; let dt0 = 0; let qn = 0, qt = 0, rate = CFG.minRate, slow = 1, now = 0;
const hot = window.claude?.hot; H.round = (+(qs.get('round') || hot?.data?.round || 1) - 1) || 0; hot?.snapshot?.(() => ({ round: H.round + 1 }));

function animate(dt, w) {
  gait(w); act.Run.timeScale = 1.08; mix.update(dt); src.updateMatrixWorld(true);
  for (const k of names) B[k].quaternion.copy(SB[k].quaternion);
  const p = wp(SB.Hips).multiplyScalar(ratio); m.position.set(H.x + deckX(H.z), deckY(H.z) + H.y, H.z); m.updateMatrixWorld(true);
  const yq = new T.Quaternion().setFromAxisAngle(UP, H.yaw), la = Math.hypot(H.lean.x, H.lean.z); if (la > 1e-3) yq.premultiply(new T.Quaternion().setFromAxisAngle(V(H.lean.z / la, 0, -H.lean.x / la), la)); 
  setHips(p.applyQuaternion(yq).add(m.position), wq(SB.Hips).multiply(hipFix).premultiply(yq));
  turn('Spine', V(0, 0, 1), H.body.x); turn('Spine', V(1, 0, 0), H.body.z); turn('Spine1', V(0, 1, 0), H.body.y); turn('Neck', V(0, 0, 1), H.head.x * .5); turn('Head', V(0, 0, 1), H.head.x * .5); turn('Head', V(1, 0, 0), H.head.z); turn('Head', UP, H.head.y);
  const j = clamp(H.y * 2.2, 0, 1); if (j > .02) { const a = (x, y, z) => V(x, y, z).applyQuaternion(yq).normalize(); // star jump with tucked knees
    for (const [n, sg] of [['Left', -1], ['Right', 1]]) { aim(n + 'Arm', n + 'ForeArm', a(sg * .8, .75, -.15), j); aim(n + 'ForeArm', n + 'Hand', a(sg * .35, 1, -.1), j); aim(n + 'UpLeg', n + 'Leg', a(sg * .5, -.45, -.75), j * .9); aim(n + 'Leg', n + 'Foot', a(sg * .1, -.75, .7), j * .9); } }
  const f = clamp(H.flail, 0, 1) * (1 - j); if (f > .02) { const a = now * 13; for (const [n, sg, ph] of [['Left', -1, 0], ['Right', 1, 2.3]]) { const c = Math.cos(a + ph), q = Math.sin(a + ph); aim(n + 'Arm', n + 'ForeArm', V(sg * .9, c * .85, q * .75).applyQuaternion(yq).normalize(), f); aim(n + 'ForeArm', n + 'Hand', V(sg * .5, c * .9 + .25, q * .9).applyQuaternion(yq).normalize(), f * .8); } }
}
const headPos = () => rag.on ? rag.p[6].clone().lerp(rag.p[5], .35) : wp(B.Head).add(V(0, .1, 0));

function restart(next) {
  if (next !== undefined) { H.round = next % LOCATIONS.length; const l = setLocation(H.round); grav = l.gravity; $('round').textContent = 'Round ' + (H.round + 1); $('loc').textContent = l.name; stage.style.setProperty('--c', l.css); }
  rag.on = false; Object.assign(H, { st: 'run', t: 0, z: 0, x: 0, vx: 0, sp: 0, last: -9, flail: 0, yaw: 0, y: 0, vy: 0, hitAt: -9, from: null }); for (const k of ['head', 'headV', 'body', 'bodyV', 'lean', 'leanV']) H[k].set(0, 0, 0); camCut = true; $('fade').style.opacity = 0; for (const f of fish) { f.st = 0; f.o.visible = false; } for (const f of hooks) { f.st = 0; f.o.visible = false; }
  msg('Round ' + (H.round + 1), LOCATIONS[H.round].name, 'intro');
}
function msg(a, b, c = '') { $('mt').textContent = a; $('ms').textContent = b; $('msg').className = 'on ' + c; }
// he cannot stand any more: the ragdoll takes over with the speed and spin he has now. His feet were on the planks, so he goes down on the planks:
// most of the sideways throw turns into a fall along the bridge, and for a moment he pulls himself towards the middle (rag.save)
function topple() { H.from = null; H.st = 'down'; H.t = 0; H.last = now; ragStart(V(H.vx * .35, H.y > 0 ? H.vy : .2, -H.sp * .7), V(H.leanV.z - 1.5, 0, -H.leanV.x * .3)); rag.save = .9; H.y = H.vy = 0; }
// one foot came down beside the planks: that leg goes through, the body follows it
const FEET = [['LeftFoot', 13, 11], ['RightFoot', 14, 12]];
function voidStep() {
  if (H.y > .02 || H.from || H.z >= 0 || H.z <= -LEN) return null;
  for (const f of FEET) { const p = wp(B[f[0]]), x = p.x - deckX(p.z); if (p.z < 0 && p.z > -LEN && p.y - deckY(p.z) < .15 && Math.abs(x) > CFG.deck * wide(p.z) + .04) return f; }
  return Math.abs(H.x) > CFG.deck * wide(H.z) + .12 ? FEET[H.x > 0 ? 1 : 0] : null;
}
function slip([, foot, knee]) {
  const sd = Math.sign(H.x) || 1; rag.save = 0; H.from = null; H.st = 'down'; H.t = 0; H.last = now; ragStart(V(H.vx * .6 + sd * .7, -.3, -H.sp * .55), V(0, 0, -sd * 1.5)); H.y = H.vy = 0;
  rag.o[foot].y += 3.5 / 120; rag.o[knee].y += 2 / 120; rag.o[0].y += 1 / 120;
}
function goOff() { H.st = 'fall'; H.t = 0; H.killTxt = now - H.hitAt < 3 ? `${H.killer} knocked him off` : 'He fell'; slow = calm ? 1 : .4; sfx('scream'); }
function hit(f) {
  const v = f.hv, d = v.clone().normalize(), k0 = f.power, soft = Math.min(1, k0), dx = v.x * CFG.mass * k0, dz = -v.z * CFG.massZ * k0, tip = dx * (1 + (CFG.sway - 1) * clamp((1 - k0) / .9, 0, 1)); H.killer = f.user; H.hitAt = now; U.hit.value = Math.min(1, U.hit.value + .15 * soft); sfx(f.hook ? 'punch' : 'slap', Math.sqrt(soft)); splash(f.o.position, d, Math.ceil(16 * Math.sqrt(soft)));
  if (H.st === 'finish' || H.st === 'swap') return; H.last = now;
  if (rag.on) { const up = rag.p[0].y - deckY(rag.p[0].z) < .8 ? .8 * soft : 0; for (const [i, k] of [[6, 3.2], [5, 2.6], [3, 2], [4, 2], [0, 1.5], [1, 1], [2, 1]]) rag.o[i].addScaledVector(V(dx * k, up * k, dz * k), -1 / 120); return; }
  H.vx += dx; H.sp -= dz; H.leanV.x += tip * 2; H.leanV.z += dz * .9; // the blow lands on the head, so it also tips him
  H.headV.add(V(-tip * 9, rnd(-5, 5) * soft, 8 * soft)); H.bodyV.add(V(-tip * 3, rnd(-2, 2) * soft, 2 * soft));
}

// ---------- fish ----------
const fish = [], proto = fishG.scene; proto.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.geometry.center(); o.material.envMapIntensity = 3.2; o.material.color.setScalar(1.5); } });
for (let i = 0; i < 160; i++) { const o = new T.Group(); o.add(proto.clone()); o.scale.setScalar(CFG.fishSize); o.visible = false; s.add(o); fish.push({ o, st: 0, v: V(), a: V(), t: 0, d: 1, w: V(), off: V(), power: 1, user: '' }); }
// one burst comes mostly from one side
const pushSide = () => { if (now - H.last > 1.5) H.dir = Math.random() < .5 ? -1 : 1; return Math.random() < .75 ? H.dir : -H.dir; };
function throwFish(user) {
  // free fish first, then the ones that have lain on the deck longest. Too few left in a big rush: fewer, heavier fish, so a rose always hits equally hard.
  const pick = fish.filter(f => f.st !== 1).sort((a, b) => (a.st - b.st) || b.t - a.t).slice(0, CFG.school); if (!pick.length) return false;
  const push = pushSide(), d = rnd(.62, .85), x = rnd(2, 5.5), y = rnd(.6, 3.6), z = rnd(11, 15);
  pick.forEach((f, i) => { f.power = 1 / pick.length; f.st = 1; f.t = -i * CFG.fishGap; f.d = d; f.user = user; f.o.visible = false; // waits until t reaches 0
    f.off.set(-push * (x + rnd(-.9, .9)), y + rnd(-.6, .6), -z + rnd(-1, 1)); f.w.set(rnd(-4, 4), rnd(-3, 3), rnd(-9, 9)); f.roll = rnd(0, 6); });
  return true;
}
const ZP = V(0, 0, 1), q1 = new T.Quaternion();
function stepFish(dt) {
  for (const f of fish) if (f.st === 1) { f.t += dt; if (f.t < 0) continue; if (!f.o.visible) { f.a.copy(headPos()).add(f.off); f.o.position.copy(f.a); f.o.visible = true; sfx('whoosh', .4); }
    const u = Math.min(1, f.t / f.d), p = f.a.clone().lerp(headPos(), u); p.y += Math.sin(u * Math.PI) * 1.1; f.v.copy(p).sub(f.o.position).divideScalar(Math.max(dt, 1e-3)); f.o.position.copy(p); if (f.v.lengthSq() > .01) { f.o.quaternion.setFromUnitVectors(ZP, f.v.clone().normalize()); f.o.quaternion.multiply(q1.setFromAxisAngle(ZP, f.roll + f.t * 7)); f.o.rotateY(Math.sin(f.t * 40) * .25); }
    if (u >= 1) { f.st = 2; f.t = 0; f.hv = headPos().sub(f.a).divideScalar(f.d); f.hv.z += H.sp; hit(f); f.v.set(rnd(-2.6, 2.6), rnd(2.6, 4.6), -H.sp * .7 + rnd(-1.5, .8)); } }
  else if (f.st === 2) { f.t += dt; f.v.y -= 11 * grav * dt; f.o.position.addScaledVector(f.v, dt); const p = f.o.position, x = p.x - deckX(p.z), y = deckY(p.z) + .09;
    if ((Math.abs(x) < wide(p.z) || p.z > 0 || p.z < -LEN) && p.y < y && p.y > y - .7 && f.v.y < 0) { p.y = y; const flop = f.t < 4; f.v.set(f.v.x * .5 + (flop ? rnd(-.5, .5) : 0), flop ? rnd(.7, 1.9) : 0, f.v.z * .45); f.w.set(0, rnd(-5, 5), flop ? rnd(-7, 7) : 0); const e = new T.Euler().setFromQuaternion(f.o.quaternion, 'YXZ'); f.o.rotation.set(0, e.y, Math.PI / 2 * (Math.random() < .5 ? 1 : -1), 'YXZ'); }
    f.o.rotateX(f.w.x * dt); f.o.rotateY(f.w.y * dt); f.o.rotateZ(f.w.z * dt); if (f.t > 9 || p.y < -38 - LIFT) { f.st = 0; f.o.visible = false; } }
}
// ---------- hooks: a boxing glove swings round from his front to the side of his head ----------
const gloveM = new T.MeshStandardMaterial({ color: 0xc8102e, roughness: .35, envMapIntensity: 1.5 }), cuffM = new T.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .7 });
const glove = () => { const g = new T.Group(), add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const q = new T.Mesh(geo, mat); q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.castShadow = true; q.frustumCulled = false; g.add(q); return q; }; // the fist points along +z
  add(new T.SphereGeometry(.2, 24, 18), gloveM, 0, 0, 0, 1, .95, 1.1); add(new T.SphereGeometry(.15, 20, 14), gloveM, 0, .01, -.15, 1, .9, 1.1); add(new T.CapsuleGeometry(.065, .13, 6, 12), gloveM, 0, .17, -.02).rotation.x = 1.3; add(new T.CylinderGeometry(.125, .145, .2, 24), cuffM, 0, 0, -.33).rotation.x = Math.PI / 2; g.visible = false; s.add(g); return g; };
const hooks = Array.from({ length: 4 }, () => ({ o: glove(), st: 0, t: 0, hv: V(), user: '', hook: true, power: CFG.hookPower }));
function throwHook(user) {
  const f = hooks.find(f => !f.st); if (!f) return false; f.st = 1; f.t = 0; f.user = user; f.push = pushSide(); f.o.visible = true;
  f.hv.set(f.push * rnd(2, 5.5) / rnd(.62, .85), 0, 0); sfx('whoosh'); return true; // sideways speed of a fish; hit() multiplies it by power
}
function stepHooks(dt) {
  for (const f of hooks) if (f.st === 1) { f.t += dt; const u = Math.min(1, f.t / CFG.hookTime), e = u * u, a = lerp(1.25, 0, e), d = lerp(1.9, .3, e), p = headPos().add(V(-f.push * Math.cos(a) * d, -.25 * (1 - e), -Math.sin(a) * d));
    f.o.position.copy(p); f.o.scale.setScalar(Math.min(1, u * 4)); f.o.lookAt(headPos()); // lookAt turns +z to the target
    if (u >= 1) { f.st = 2; f.t = 0; hit(f); } }
  else if (f.st === 2) { f.t += dt; f.o.position.x += f.push * 2.2 * Math.exp(-f.t * 12) * dt; f.o.position.z -= H.sp * dt; f.o.scale.setScalar(clamp((.4 - f.t) / .15, .001, 1)); if (f.t > .4) { f.st = 0; f.o.visible = false; } }
}
// droplets
const DN = 160, drops = new T.InstancedMesh(new T.SphereGeometry(.022, 6, 5), new T.MeshStandardMaterial({ color: 0xdff2ff, roughness: .05, metalness: .1, envMapIntensity: 3 }), DN), dr = Array.from({ length: DN }, () => ({ p: V(0, -99, 0), v: V(), t: 9 })); drops.frustumCulled = false; s.add(drops); let di = 0; const M4 = new T.Matrix4();
function splash(p, d, n) { for (let i = 0; i < n; i++) { const q = dr[di = (di + 1) % DN]; q.p.copy(p); q.v.set(rnd(-3, 3) + d.x * 2, rnd(.5, 4), rnd(-3, 2) - H.sp * .6); q.t = 0; } }
function stepDrops(dt) { dr.forEach((q, i) => { q.t += dt; q.v.y -= 11 * dt; q.p.addScaledVector(q.v, dt); const k = Math.max(0, 1 - q.t / .9); M4.makeScale(k, k, k).setPosition(q.p); drops.setMatrixAt(i, M4); }); drops.instanceMatrix.needsUpdate = true; }

// ---------- gifts API: window.gift({user, gift:'rose', count}) ----------
window.gift = ({ user = 'Guest', gift = 'rose', count = 1 } = {}) => {
  const G1 = GIFTS[String(gift).toLowerCase()], n = G1 ? Math.floor(Math.min(500, Math.max(0, +count || 0))) : 0; if (!n) return 0; user = String(user).slice(0, 24); if (G1.kind === 'hook') { dq.push({ user, n: Math.min(n, 50) }); } else { queue.push({ user, n }); qn += n; } rate = Math.max(CFG.minRate, qn / CFG.burstSeconds);
  const e = document.createElement('div'), b = document.createElement('b'); b.textContent = user; e.append(b, ` ${G1.label}`); e.className = 'g'; $('feed').prepend(e); while ($('feed').children.length > 3) $('feed').lastChild.remove(); setTimeout(() => e.remove(), 5000); return n;
};
// gift events may also come over a WebSocket: ?ws=ws://localhost:8080
if (qs.get('ws')) { const go = () => { const w = new WebSocket(qs.get('ws')); w.onmessage = e => { try { window.gift(JSON.parse(e.data)); } catch { } }; w.onclose = () => setTimeout(go, 2000); }; go(); }

// ---------- controls: the player or the autopilot fills in the same three values ----------
// ctl.x: -1 left .. 1 right, ctl.y: 1 run forward .. -1 back, ctl.jump: true once
const ctl = { x: 0, y: 0, jump: false }, keys = new Set(), stick = { id: null, x0: 0, y0: 0, x: 0, y: 0, t: 0, moved: false };
let autopilot = qs.has('stream') || (TEST && !qs.has('manual'));
const KEY = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (KEY[e.code]) { keys.add(e.code); e.preventDefault(); } else if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { if (!e.repeat) ctl.jump = true; e.preventDefault(); } });
addEventListener('keyup', e => keys.delete(e.code)); const letGo = () => { keys.clear(); stick.id = null; stick.x = stick.y = 0; $('stick').className = ''; }; addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => document.hidden && letGo());
{ const c = $('c'), knob = $('stick').firstElementChild, R = 46;
  c.addEventListener('pointerdown', e => { if (stick.id !== null) { ctl.jump = true; return; } window.focus(); c.setPointerCapture(e.pointerId); const b = stage.getBoundingClientRect(); Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0, t: performance.now(), moved: false }); $('stick').style.left = e.clientX - b.left + 'px'; $('stick').style.top = e.clientY - b.top + 'px'; knob.style.transform = ''; $('stick').className = 'on'; });
  c.addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; let x = (e.clientX - stick.x0) / R, y = (e.clientY - stick.y0) / R; const l = Math.hypot(x, y); if (l > .25) stick.moved = true; if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * R}px,${y * R}px)`; const dead = v => Math.abs(v) < .22 ? 0 : v; stick.x = dead(x); stick.y = -dead(y); });
  const up = e => { if (e.pointerId !== stick.id) return; if (!stick.moved && e.type === 'pointerup' && performance.now() - stick.t < 300) ctl.jump = true; stick.id = null; stick.x = stick.y = 0; $('stick').className = ''; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); }
// The bot plays with the same arrow keys as a person: each one is either down or up. It steps under himself when he is tipping,
// otherwise it taps him back to the middle, letting go early because he slides on a little; it stops running while he is off balance.
const press = { l: 0, r: 0, f: 1, b: 0 }; let thinkAt = 0, seen = -9, ready = 0;
function bot() {
  if (H.last !== seen) { if (H.last - seen > .6) ready = H.last + CFG.react; seen = H.last; } // only the first blow of a series takes him by surprise
  if (now >= thinkAt || thinkAt > now + 1) {
    thinkAt = now + CFG.think; const w = wide(H.z), L = H.lean.x + H.leanV.x * .12, stop = H.x + H.vx / CFG.grip, room = CFG.edge * w - Math.abs(stop); let d = 0;
    if (now >= ready) {
      if (Math.abs(L) > .16 && (room > CFG.room * w || L * stop < 0)) d = Math.sign(L); // room to step under himself
      else if (Math.abs(stop) > ((stop > 0 ? press.l : press.r) ? .05 : .18) * w) d = -Math.sign(stop); // keeps a key down until he will stop in the middle; small offsets are left alone
      const shaky = Math.hypot(H.lean.x, H.lean.z) > .34 || room < .04; press.f = shaky ? 0 : 1; press.b = shaky && H.lean.z < -.3 ? 1 : 0;
    }
    press.l = d < 0 ? 1 : 0; press.r = d > 0 ? 1 : 0;
  }
  ctl.x = press.r - press.l; ctl.y = press.f - press.b; ctl.jump = false;
}
function player() { const on = k => { for (const c of keys) if (KEY[c] === k) return 1; return 0; }; ctl.x = clamp(on('r') - on('l') + stick.x, -1, 1); ctl.y = clamp(on('f') - on('b') + stick.y, -1, 1); if (ctl.x || ctl.y || ctl.jump) $('hint').className = 'off'; }

// ---------- camera: fixed angle, only travels along the bridge; stands still when he finishes, swings out to the side and follows him when he falls ----------
let camCut = true, cz = 0; const flat = z => { let a = 0; for (let i = -3; i <= 3; i++) a += sag(z + i * 3); return a / 7; };
const eye = V(), look = V(), baseQ = new T.Quaternion(), rockAt = (x, z) => { let h = -99; for (const c of crags) if (Math.abs(x) < c.half && Math.abs(z - c.z) < c.half) h = Math.max(h, c.f(x, z - c.z)); return h; };
function fallCamera(dt) {
  if (H.t < .05) look.copy(rag.p[0]); else look.lerp(rag.p[0], 1 - Math.exp(-14 * dt));
  const ss = T.MathUtils.smoothstep, k = ss(H.t, .1, .9), kx = ss(H.t, .05, .6); // sideways first, so that it clears the planks
  eye.set(look.x + rag.side * 5, look.y + 2, look.z + 3.2); eye.y = Math.max(eye.y, rockAt(eye.x, eye.z) + 1.2);
  baseQ.copy(cam.quaternion); eye.set(lerp(cam.position.x, eye.x, kx), lerp(cam.position.y, eye.y, k), lerp(cam.position.z, eye.z, k)); cam.position.copy(eye);
  cam.lookAt(look.x, look.y + .5, look.z); cam.quaternion.slerpQuaternions(baseQ, cam.quaternion.clone(), ss(H.t, .05, .7));
}
function camera(dt) {
  if (camCut) { cz = H.z; camCut = false; } else if (H.st !== 'fall' && H.st !== 'swap' && !(H.st === 'finish' && H.sp < .5)) cz = lerp(cz, H.z, 1 - Math.exp(-12 * dt));
  cam.position.set(.35, flat(cz) + 2.55, cz + 4.1); cam.rotation.set(-.2, .05, 0);
  if (H.st === 'fall' && rag.on) fallCamera(dt);
}

// ---------- update ----------
function update(real) {
  slow = Math.min(1, slow + real * (H.st === 'fall' ? .5 : 2)); const dt = real * slow; now += dt; H.t += dt; U.t.value = now; U.pz.value = H.z; U.hit.value = Math.max(0, U.hit.value - dt * 1.6);
  const live = H.st !== 'finish' && H.st !== 'swap' && !(H.st === 'fall' && H.t > 1.2);
  if (qn && live && !(H.st === 'run' && H.t < 1.2)) { qt += dt * rate; while (qt >= 1 && qn) { qt--; if (!throwFish(queue[0].user)) break; qn--; if (!--queue[0].n) queue.shift(); } } else qt = .99; if (!qn) rate = CFG.minRate;
  dt0 -= dt; if (dq.length && live && dt0 <= 0 && !(H.st === 'run' && H.t < 1.2) && throwHook(dq[0].user)) { dt0 = CFG.hookGap; if (!--dq[0].n) dq.shift(); }
  if (H.y > 0 && !rag.on) { H.vy -= 13 * grav * dt; H.y += H.vy * dt; if (H.y <= 0) { H.y = H.vy = 0; H.bodyV.z -= 3; sfx('land'); } }
  for (const [a, v, k, c] of [[H.head, H.headV, 150, 11], [H.body, H.bodyV, 90, 8]]) { v.addScaledVector(a, -k * dt).multiplyScalar(Math.exp(-c * dt)); a.addScaledVector(v, dt); a.clampScalar(-1.1, 1.1); }
  H.flail = Math.max(H.st === 'run' ? clamp((Math.abs(H.x) - .5 * wide(H.z)) * 3, 0, .8) : 0, H.st === 'run' ? clamp(H.lean.length() * 3 - .25, 0, 1) : 0, H.flail - dt * 2); // windmills his arms when he is losing it
  if (H.st === 'run' || H.st === 'up') {
    if (autopilot) bot(); else player();
    { const want = H.st === 'up' && H.t < .35 ? 0 : SPEED * (ctl.y < 0 ? ctl.y * CFG.back : ctl.y), a = (H.st === 'up' ? 5 : Math.abs(want) < .1 ? 16 : 9) * dt; H.sp += clamp(want - H.sp, -Math.max(a, 16 * dt * (H.sp > want && want >= 0)), a); H.z -= H.sp * dt; if (H.z > 3) { H.z = 3; H.sp = Math.max(0, H.sp); }
      if (ctl.jump && H.y <= 0 && H.st === 'run') { H.vy = CFG.hop * Math.sqrt(grav); H.y = .01; } ctl.jump = false;
      const mv = Math.hypot(ctl.x * CFG.walk, want) > .4, yaw = mv ? Math.atan2(-ctl.x * CFG.walk, want || .01) : 0; if (mv) { let d = yaw - H.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); H.yaw += d * (1 - Math.exp(-11 * dt)); } } // faces where he runs
    { const tgt = ctl.x * CFG.walk, air = H.y > .05, onB = H.z < 0 && H.z > -LEN, edge = CFG.edge * wide(H.z);
      H.vx = tgt + (H.vx - tgt) * Math.exp(-CFG.grip * dt); H.x += H.vx * dt; if (!onB) H.x = clamp(H.x, -edge, edge);
      const hold = Math.abs(H.x) > edge - .06 ? .12 : .28, L = H.lean, W = H.leanV; // his muscles can only correct so much, less at the edge of the planks
      for (const k of ['x', 'z']) { const out = k === 'x' && L.x * H.x > 0 ? hold : .28; W[k] += (-40 * clamp(L[k], -out, out) + 14 * L[k] - (air ? 1 : 4) * W[k]) * dt; W[k] = clamp(W[k], -8, 8); L[k] = clamp(L[k] + W[k] * dt, -1.1, 1.1); }
      if (!air && ctl.x * L.x > 0) W.x -= ctl.x * CFG.step * Math.min(1, Math.abs(L.x) * 5) * dt;
      runPosts(); if (rag.on) { /* the post has knocked him down */ }
      else if (onB && Math.hypot(L.x, L.z) > CFG.topple) topple(); else if (onB) { const f = voidStep(); if (f) slip(f); } else { const q = Math.exp(-8 * dt); L.multiplyScalar(q); W.multiplyScalar(q); } }
    if (H.st === 'run' && $('msg').className.includes('intro') && H.t > 2.2) $('msg').className = '';
    if (rag.on) ragPose(); else if (H.from) { animate(dt, clamp(Math.hypot(H.sp, H.st === 'finish' ? 0 : ctl.x * CFG.walk * 1.3) / 3, 0, 1)); const a = clamp(H.t / .75, 0, 1), e = a * a * (3 - 2 * a); for (const k in H.from.q) B[k].quaternion.copy(H.from.q[k].clone().slerp(B[k].quaternion, e)); m.updateMatrixWorld(true); const gp = wp(B.Hips), gq = wq(B.Hips); setHips(H.from.p.clone().setZ(lerp(H.from.p.z, gp.z, a)).lerp(gp, e), H.from.h.clone().slerp(gq, e)); if (a >= 1) { H.from = null; H.st = 'run'; } }
    else animate(dt, clamp(Math.hypot(H.sp, H.st === 'finish' ? 0 : ctl.x * CFG.walk * 1.3) / 3, 0, 1));
    if (!rag.on && !H.from && H.z <= -LEN - 2.5) { H.st = 'finish'; H.t = 0; H.from = null; const n = (H.round + 1) % LOCATIONS.length; msg('Finish!', `Next: ${LOCATIONS[n].name}`, 'win'); sfx('win'); }
  } else if (H.st === 'down' || H.st === 'fall') {
    if (H.st === 'down') H.z = lerp(H.z, rag.p[0].z, 1 - Math.exp(-8 * dt)); 
    rag.acc += dt; while (rag.acc > 1 / 120) { ragStep(); rag.acc -= 1 / 120; } m.updateMatrixWorld(true); ragPose(); if (H.st === 'down' && H.t > 4 && rag.p[0].y < deckY(rag.p[0].z) - .12) rag.over = true; if (H.st === 'down' && rag.over) goOff();
    if (H.st === 'down' && H.t > 1.5 && now - H.last > .6 && !rag.over && rag.p[0].y - deckY(rag.p[0].z) < .9 && rag.p[0].y - deckY(rag.p[0].z) > -.12) { H.from = { q: Object.fromEntries(Object.keys(rest).filter(k => k !== 'Hips').map(k => [k, B[k].quaternion.clone()])), p: wp(B.Hips), h: wq(B.Hips) }; H.z = H.from.p.z; H.x = clamp(H.from.p.x - deckX(H.z), -.7 * wide(H.z), .7 * wide(H.z)); H.last = now; H.vx = 0; H.sp = 0; H.lean.set(0, 0, 0); H.leanV.set(0, 0, 0); H.st = 'up'; H.t = 0; rag.on = false; }
    if (H.st === 'fall') { if (H.t > .7 && $('mt').textContent !== 'Fell off!') msg('Fell off!', `${H.killTxt} at ${Math.round(-H.z)} m`, 'intro'); if (H.t > 2) $('fade').style.opacity = clamp((H.t - 2) / .6, 0, 1); if (H.t > 3) { restart(); animate(0, 0); } }
  } else if (H.st === 'finish') {
    H.sp = Math.max(0, H.sp - dt * 7); H.z -= H.sp * dt; H.x *= Math.exp(-3 * dt); H.lean.multiplyScalar(Math.exp(-8 * dt)); H.leanV.set(0, 0, 0); H.yaw = lerp(H.yaw, Math.PI * T.MathUtils.smoothstep(H.t, .7, 1.4), 1 - Math.exp(-14 * dt)); H.flail = H.t > 1.3 ? .9 : 0; animate(dt, clamp(Math.hypot(H.sp, H.st === 'finish' ? 0 : ctl.x * CFG.walk * 1.3) / 3, 0, 1)); // turns round and cheers at the camera
    if (H.t > 4) $('fade').style.opacity = clamp((H.t - 4) / .6, 0, 1); if (H.t > 4.8) { H.st = 'swap'; H.t = 0; }
  } else { restart(H.round + 1); animate(0, 0); }
  stepFish(dt); stepHooks(dt); stepDrops(dt); placeSpot(); camera(real); const f = rag.on ? rag.p[0].clone() : V(H.x, deckY(H.z), H.z - 2); follow(cam, f, dt); hud(); 
}
let lastH = -1; function hud() {
  const d = clamp(-H.z / LEN, 0, 1), c = Math.round(d * LEN); if (c === lastH) return; lastH = c;
  $('bar').style.width = d * 100 + '%'; $('man').style.left = d * 100 + '%'; $('dist').textContent = Math.round(d * LEN) + ' m';
}

// ---------- sound (synthesised, starts after a click; stream build may autoplay) ----------
let ac, nb; const audio = () => { if (ac) return; try { ac = new AudioContext(); } catch { return; } nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); n.buffer = nb; n.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .07; l.frequency.value = .13; lg.gain.value = .035; l.connect(lg).connect(g.gain); n.connect(f).connect(g).connect(ac.destination); n.start(); l.start(); };
function noise(f0, f1, t, v, type = 'bandpass') { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), c = ac.currentTime; n.buffer = nb; f.type = type; f.frequency.setValueAtTime(f0, c); f.frequency.exponentialRampToValueAtTime(f1, c + t); g.gain.setValueAtTime(v, c); g.gain.exponentialRampToValueAtTime(.001, c + t); n.connect(f).connect(g).connect(ac.destination); n.start(c, Math.random()); n.stop(c + t); }
function tone(f0, f1, t, v, type = 'sine', at = 0) { const o = ac.createOscillator(), g = ac.createGain(), c = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, c); o.frequency.exponentialRampToValueAtTime(f1, c + t); g.gain.setValueAtTime(v, c); g.gain.exponentialRampToValueAtTime(.001, c + t); o.connect(g).connect(ac.destination); o.start(c); o.stop(c + t); }
function sfx(k, vol = 1) { if (!ac || ac.state !== 'running') return; if (k === 'slap') { noise(2600, 500, .13, .7 * vol); tone(210, 60, .12, .5 * vol); } else if (k === 'bonk') { tone(190, 90, .16, .8 * vol, 'triangle'); noise(900, 200, .09, .7 * vol); } else if (k === 'punch') { noise(1400, 180, .2, .9); tone(150, 38, .24, .9); } else if (k === 'land') { noise(700, 120, .16, .5 * vol, 'lowpass'); } else if (k === 'whoosh') noise(500, 1900, .45, .1 * vol); else if (k === 'scream') tone(720, 160, 2.3, .16, 'sawtooth'); else if (k === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .5, .2, 'triangle', i * .13)); }
if (qs.has('stream')) audio(); addEventListener('pointerdown', () => { audio(); ac?.resume(); }, { once: true });

let skipping = false; const nextRound = () => { if (skipping) return; skipping = true; $('fade').style.opacity = 1; setTimeout(() => { restart(H.round + 1); skipping = false; }, 60); }; // the pause lets the fade show while the location is built
$('n1').onclick = e => { if (e.detail) e.currentTarget.blur(); nextRound(); };
document.querySelectorAll('[data-n]').forEach(b => b.onclick = e => { if (e.detail) b.blur(); window.gift({ user: 'Test', gift: b.dataset.g || 'rose', count: +b.dataset.n }); }); addEventListener('keydown', e => { if (e.code === 'KeyN' && !e.repeat && !qs.has('stream')) nextRound(); }); // N: the same as the Next round button

// ---------- loop ----------
if (autopilot) $('hint').className = 'off';
restart(H.round); animate(0, 0); update(1 / 60); document.body.classList.add('ready');
window.G = { CFG, crags, ctl, set auto(v) { autopilot = v; }, B, deckY, deckX, hooks, step: update, H, s, T, rag, fish, cam, sim: t => { for (let i = 0; i < t * 60; i++) update(1 / 60); }, draw: render, get queue() { return qn; }, go: restart };
if (!TEST) { let p = performance.now(), slowN = 0, fr = 0; r.setAnimationLoop(t => { const d = (t - p) / 1000; p = t; for (let left = Math.min(d, .1); left > 0; left -= 1 / 60) update(Math.min(left, 1 / 60)); render(); if (d < .5 && ++fr > 30) { slowN += d > .026 ? 1 : -.5; slowN = Math.max(0, slowN); if (slowN > 90 && pr > 1) { pr = Math.max(1, pr * .85); slowN = 0; fr = 0; size(); } } }); }
