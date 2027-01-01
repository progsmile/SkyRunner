// Sky Bridge: the hero runs to the finish in 80 s; every rose throws a fish at his head.
// Reach the finish -> next location. Fall off -> the same round starts again.
import * as T from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { buildWorld, deckX, deckY, sag, U, LEN, RAIL } from './world.js';
import { LOCATIONS } from './locations.js';

const CFG = {
  runSeconds: 80, fishSize: 1.35, minRate: 7, burstSeconds: 3,
  // No hit counters: a fish only passes on its momentum. Where he stands and how he already leans decides the rest.
  mass: .17,          // fish mass / hero mass: sideways speed he takes from a fish
  massZ: .05,         // the same along the bridge (he is braced for running)
  grip: 4.6,          // how fast his shoes stop a sideways slide, 1/s
  walk: 2.2,          // steering speed across the bridge, m/s
  back: .5,           // running back, share of full speed
  hop: 4.3,           // the player's own jump, m/s
  centerDelay: .9,    // autopilot: seconds after the last hit before he heads back to the middle
  rail: .74,          // his legs touch the rope here
  topple: .85,        // lean (radians) past which he cannot stand any more
  jump: 5.4, jumpMax: 6.6, // donut: take-off speed, m/s; a donut in mid-air adds to it up to jumpMax
  tossMin: .3, tossMax: .62, // donut: how far from the middle he comes to rest (the rope is at .74, so he stays on)
};
const SPEED = LEN / CFG.runSeconds;
// gift name (lower case) -> what it does. fish: hits his head, donut: tosses him up and to one side. Add more gifts here.
const GIFTS = { rose: { kind: 'fish', label: 'Rose' }, donut: { kind: 'donut', label: 'Donut' } }; GIFTS.doughnut = GIFTS.donut;
const qs = new URLSearchParams(location.search), TEST = qs.has('test'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (qs.has('stream')) document.body.classList.add('stream');
const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), lerp = T.MathUtils.lerp, clamp = T.MathUtils.clamp, UP = V(0, 1, 0);

const stage = $('stage'), r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', canvas: $('c') });
r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = .78;
let pr = Math.min(+qs.get('pr') || devicePixelRatio || 1, 2);
const s = new T.Scene(), cam = new T.PerspectiveCamera(62, 9 / 16, .1, 4000);
const size = () => { const w = stage.clientWidth, h = stage.clientHeight; r.setPixelRatio(pr); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
const ro = new ResizeObserver(size); ro.observe(stage); size();

// ---------- load ----------
window.createImageBitmap = undefined; // textures go through <img>, which the page policy allows
let got = 0; const load = f => new GLTFLoader().loadAsync(f).then(g => { $('pct').textContent = Math.round(++got / 3 * 100) + '%'; return g; });
const [hero, anim, fishG] = await Promise.all(['hero.glb', 'anim.glb', 'fish.glb'].map(load));
await document.fonts?.load('900 128px Rubik', 'START').catch(() => { });
const { follow, setLocation } = buildWorld(s, r);

// ---------- hero + retargeted run ----------
const m = hero.scene; m.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (o.material.map) o.material.map.anisotropy = 16; } });
m.rotation.y = Math.PI; s.add(m); m.updateMatrixWorld(true);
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
  rag.on = true; rag.over = rag.kick = false; rag.acc = 0;
}
const restHead = {}; for (const i of [3, 4, 0]) restHead[i] = wp(B.HeadTop_End).distanceTo(wp(B[N[i]]));
const dv = V(); let grav = 1;
function ragStep() {
  const h = 1 / 120, { p, o } = rag, cx = p[0].x - deckX(p[0].z), free = rag.over ||= p[0].z < 0 && p[0].z > -LEN && (Math.abs(cx) > 1.04 || p[0].y < deckY(p[0].z) - .5); if (free) rag.side = Math.sign(cx) || rag.side;
  if (free && !rag.kick) { rag.kick = true; for (const [i, v] of [[11, 2.2], [12, 2.2], [13, 4], [14, 4]]) { o[i].y -= v * h; o[i].x -= rag.side * 1.2 * h; } } // legs follow over the rope
  for (let i = 0; i < p.length; i++) { dv.copy(p[i]).sub(o[i]).multiplyScalar(.9985); { const mx = free ? .25 : .075, l = dv.length(); if (l > mx) dv.multiplyScalar(mx / l); } // 9 m/s on the bridge, 30 m/s falling
     o[i].copy(p[i]); p[i].add(dv); p[i].y -= 13 * grav * h * h; if (free) { o[i].x = lerp(o[i].x, p[i].x, .03); o[i].z = lerp(o[i].z, p[i].z, .012); } }
  for (let k = 0; k < 7; k++) {
    for (const [a, b, l] of rods) { dv.copy(p[b]).sub(p[a]); const d = dv.length() || 1e-5; dv.multiplyScalar((d - l) / d * .5); p[a].add(dv); p[b].sub(dv); }
    for (const [a, b, , l] of mins) { dv.copy(p[b]).sub(p[a]); const d = dv.length() || 1e-5; if (d < l) { dv.multiplyScalar((d - l) / d * .5); p[a].add(dv); p[b].sub(dv); } }
    for (const [u, k1, f] of [[1, 11, 13], [2, 12, 14]]) { // knees bend forward only
      const q = basisFwd(p), mid = p[u].clone().add(p[f]).multiplyScalar(.5), d = p[k1].clone().sub(mid).dot(q); if (d < 0) { p[k1].addScaledVector(q, -d * .6); } }
    if (!free && p[0].z < 0 && p[0].z > -LEN) for (let i = 0; i < p.length; i++) { const c = deckX(p[i].z), x = p[i].x - c, sd = Math.sign(x), ax = Math.abs(x), top = deckY(p[i].z) + RAIL + rad[i] * .8; // rope rail: stops what is below it, whatever is above tips over
      if (ax > .9 && ax < 1.2 && p[i].y < top) { if (o[i].y > top - .16) p[i].y = top; else p[i].x = c + sd * .9; } }
    if (!free) for (let i = 0; i < p.length; i++) { const x = p[i].x - deckX(p[i].z), y = deckY(p[i].z) + rad[i]; const plat = p[i].z > 0 || p[i].z < -LEN; if ((plat || Math.abs(x) < .98) && p[i].y < y && o[i].y > y - .6) { p[i].y = y; if (!k) { o[i].x = lerp(o[i].x, p[i].x, .035); o[i].z = lerp(o[i].z, p[i].z, .05); } } }
  }
}
function basisFwd(p) { const up = p[5].clone().sub(p[0]), x = p[2].clone().sub(p[1]); return V().crossVectors(up, x).normalize(); }
const limbs = [['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'], ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot']];
function ragPose() {
  for (const k in rest) if (k !== 'Hips') B[k].quaternion.copy(rest[k]);
  const { p } = rag; setHips(p[0], basis(p).multiply(restBasisInv).multiply(hipT)); aim('Neck', 'HeadTop_End', dv.copy(p[6]).sub(p[5]).normalize().clone());
  for (const [a, b] of limbs) aim(a, b, p[I[b]].clone().sub(p[I[a]]).normalize());
}

// ---------- state ----------
const H = { st: 'run', t: 0, z: 0, x: 0, vx: 0, sp: 0, last: -9, lean: V(), leanV: V(), head: V(), headV: V(), body: V(), bodyV: V(), flail: 0, yaw: 0, round: 0, dir: 1, y: 0, vy: 0, killer: '' };
const queue = [], dq = []; let dt0 = 0; let qn = 0, qt = 0, rate = CFG.minRate, combo = 0, comboT = 0, slow = 1, now = 0;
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
  rag.on = false; Object.assign(H, { st: 'run', t: 0, z: 0, x: 0, vx: 0, sp: 0, last: -9, flail: 0, yaw: 0, y: 0, vy: 0, from: null }); for (const k of ['head', 'headV', 'body', 'bodyV', 'lean', 'leanV']) H[k].set(0, 0, 0); combo = 0; camCut = true; $('fade').style.opacity = 0; for (const f of fish) { f.st = 0; f.o.visible = false; }
  msg('Round ' + (H.round + 1), LOCATIONS[H.round].name, 'intro');
}
function msg(a, b, c = '') { $('mt').textContent = a; $('ms').textContent = b; $('msg').className = 'on ' + c; }
// Donut: nothing is drawn, he is simply thrown. Ballistic: pick where he should come to rest, solve for the sideways speed.
function toss() {
  sfx('boing'); U.hit.value = Math.min(1, U.hit.value + .5); const g = 13 * grav, side = Math.random() < .5 ? -1 : 1, rest = side * rnd(CFG.tossMin, CFG.tossMax);
  if (rag.on) { if (rag.over) return; const p = rag.p[0], v = Math.sqrt(2 * g * clamp(1.5 - (p.y - deckY(p.z)), .02, .8)), vx = (rest * .6 - (p.x - deckX(p.z))) / (2 * v / g); rag.o.forEach((o, i) => { const q = rag.p[i], w = V().copy(q).sub(o).multiplyScalar(120); o.copy(q).addScaledVector(V(lerp(w.x, vx, .9), v + rnd(-.4, .4), w.z), -1 / 120); }); H.last = now; return; }
  const vy = Math.min(H.y > .05 ? Math.min(CFG.jumpMax, Math.max(H.vy, 0) + 3.4) : CFG.jump, Math.sqrt(2 * g * Math.max(.02, 2.2 - H.y))), air = (vy + Math.sqrt(vy * vy + 2 * g * H.y)) / g;
  H.hop = false; H.vy = vy; H.y = Math.max(H.y, .01); H.vx = (rest - H.x) / (air + 1 / CFG.grip); H.leanV.x += H.vx * .9; H.last = now + air; // flight, then the slide his shoes stop
}
// he cannot stand any more: the ragdoll takes over with exactly the speed and spin he has now
function topple() { H.from = null; H.st = 'down'; H.t = 0; H.last = now; ragStart(V(H.vx, H.y > 0 ? H.vy : .5, -H.sp * .8), V(H.leanV.z, 0, -H.leanV.x)); H.y = H.vy = 0; }
function goOff() { H.st = 'fall'; H.t = 0; H.killTxt = H.killer; slow = calm ? 1 : .4; sfx('scream'); }
function hit(f) {
  const v = f.hv, d = v.clone().normalize(), dx = v.x * CFG.mass, dz = -v.z * CFG.massZ; H.killer = f.user; combo++; comboT = 1.6; U.hit.value = Math.min(1, U.hit.value + .15); sfx('slap'); splash(f.o.position, d);
  if (H.st === 'finish' || H.st === 'swap') return; H.last = now;
  if (rag.on) { const up = rag.p[0].y - deckY(rag.p[0].z) < .8 ? .8 : 0; for (const [i, k] of [[6, 3.2], [5, 2.6], [3, 2], [4, 2], [0, 1.5], [1, 1], [2, 1]]) rag.o[i].addScaledVector(V(dx * k, up * k, dz * k), -1 / 120); return; }
  H.vx += dx; H.sp -= dz; H.leanV.x += dx * 2; H.leanV.z += dz * .9; // the blow lands on the head, so it also tips him
  H.headV.add(V(-dx * 9, rnd(-5, 5), 8)); H.bodyV.add(V(-dx * 3, rnd(-2, 2), 2));
}

// ---------- fish ----------
const fish = [], proto = fishG.scene; proto.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.geometry.center(); o.material.envMapIntensity = 3.2; o.material.color.setScalar(1.5); } });
for (let i = 0; i < 70; i++) { const o = new T.Group(); o.add(proto.clone()); o.scale.setScalar(CFG.fishSize); o.visible = false; s.add(o); fish.push({ o, st: 0, v: V(), a: V(), t: 0, d: 1, w: V(), user: '' }); }
function throwFish(user) {
  const f = fish.find(f => !f.st) || fish.filter(f => f.st === 2).sort((a, b) => b.t - a.t)[0]; if (!f) return false;
  const h = headPos(), sd = Math.random() < .5 ? -1 : 1; if (now - H.last > 1.5) H.dir = -sd; f.push = Math.random() < .75 ? H.dir : -H.dir; /* one burst comes mostly from one side */ f.st = 1; f.t = 0; f.d = rnd(.62, .85); f.user = user; f.a.set(h.x - f.push * rnd(2, 5.5), h.y + rnd(.6, 3.6), h.z - rnd(11, 15)); f.o.position.copy(f.a); f.o.visible = true; f.w.set(rnd(-4, 4), rnd(-3, 3), rnd(-9, 9)); f.roll = rnd(0, 6); sfx('whoosh'); return true;
}
const ZP = V(0, 0, 1), q1 = new T.Quaternion();
function stepFish(dt) {
  for (const f of fish) if (f.st === 1) { f.t += dt; const u = Math.min(1, f.t / f.d), p = f.a.clone().lerp(headPos(), u); p.y += Math.sin(u * Math.PI) * 1.1; f.v.copy(p).sub(f.o.position).divideScalar(Math.max(dt, 1e-3)); f.o.position.copy(p); if (f.v.lengthSq() > .01) { f.o.quaternion.setFromUnitVectors(ZP, f.v.clone().normalize()); f.o.quaternion.multiply(q1.setFromAxisAngle(ZP, f.roll + f.t * 7)); f.o.rotateY(Math.sin(f.t * 40) * .25); }
    if (u >= 1) { f.st = 2; f.t = 0; f.hv = headPos().sub(f.a).divideScalar(f.d); f.hv.z += H.sp; hit(f); f.v.set(rnd(-2.6, 2.6), rnd(2.6, 4.6), -H.sp * .7 + rnd(-1.5, .8)); } }
  else if (f.st === 2) { f.t += dt; f.v.y -= 11 * grav * dt; f.o.position.addScaledVector(f.v, dt); const p = f.o.position, x = p.x - deckX(p.z), y = deckY(p.z) + .09;
    if ((Math.abs(x) < 1 || p.z > 0 || p.z < -LEN) && p.y < y && p.y > y - .7 && f.v.y < 0) { p.y = y; const flop = f.t < 4; f.v.set(f.v.x * .5 + (flop ? rnd(-.5, .5) : 0), flop ? rnd(.7, 1.9) : 0, f.v.z * .45); f.w.set(0, rnd(-5, 5), flop ? rnd(-7, 7) : 0); const e = new T.Euler().setFromQuaternion(f.o.quaternion, 'YXZ'); f.o.rotation.set(0, e.y, Math.PI / 2 * (Math.random() < .5 ? 1 : -1), 'YXZ'); }
    f.o.rotateX(f.w.x * dt); f.o.rotateY(f.w.y * dt); f.o.rotateZ(f.w.z * dt); if (f.t > 9 || p.y < -38) { f.st = 0; f.o.visible = false; } }
}
// droplets
const DN = 160, drops = new T.InstancedMesh(new T.SphereGeometry(.022, 6, 5), new T.MeshStandardMaterial({ color: 0xdff2ff, roughness: .05, metalness: .1, envMapIntensity: 3 }), DN), dr = Array.from({ length: DN }, () => ({ p: V(0, -99, 0), v: V(), t: 9 })); drops.frustumCulled = false; s.add(drops); let di = 0; const M4 = new T.Matrix4();
function splash(p, d) { for (let i = 0; i < 16; i++) { const q = dr[di = (di + 1) % DN]; q.p.copy(p); q.v.set(rnd(-3, 3) + d.x * 2, rnd(.5, 4), rnd(-3, 2) - H.sp * .6); q.t = 0; } }
function stepDrops(dt) { dr.forEach((q, i) => { q.t += dt; q.v.y -= 11 * dt; q.p.addScaledVector(q.v, dt); const k = Math.max(0, 1 - q.t / .9); M4.makeScale(k, k, k).setPosition(q.p); drops.setMatrixAt(i, M4); }); drops.instanceMatrix.needsUpdate = true; }

// ---------- gifts API: window.gift({user, gift:'rose', count}) ----------
window.gift = ({ user = 'Guest', gift = 'rose', count = 1 } = {}) => {
  const G1 = GIFTS[String(gift).toLowerCase()], n = G1 ? Math.floor(Math.min(500, Math.max(0, +count || 0))) : 0; if (!n) return 0; user = String(user).slice(0, 24); if (G1.kind === 'donut') { dq.push({ user, n: Math.min(n, 50) }); } else { queue.push({ user, n }); qn += n; } rate = Math.max(CFG.minRate, qn / CFG.burstSeconds);
  const e = document.createElement('div'), b = document.createElement('b'); b.textContent = user; e.append(b, ` ${G1.label} ×${n}`); e.className = 'g'; $('feed').prepend(e); while ($('feed').children.length > 3) $('feed').lastChild.remove(); setTimeout(() => e.remove(), 5000); return n;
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
function bot() { const calmFor = now - H.last - CFG.centerDelay; ctl.x = -H.x * clamp(calmFor / 1.2, 0, 1) * 1.5 / CFG.walk; ctl.y = 1; ctl.jump = false; }
function player() { const on = k => { for (const c of keys) if (KEY[c] === k) return 1; return 0; }; ctl.x = clamp(on('r') - on('l') + stick.x, -1, 1); ctl.y = clamp(on('f') - on('b') + stick.y, -1, 1); if (ctl.x || ctl.y || ctl.jump) $('hint').className = 'off'; }

// ---------- camera: fixed angle, only travels along the bridge; stands still when he falls or finishes ----------
let camCut = true, cz = 0; const flat = z => { let a = 0; for (let i = -3; i <= 3; i++) a += sag(z + i * 3); return a / 7; };
function camera(dt) {
  if (camCut) { cz = H.z; camCut = false; } else if (H.st !== 'fall' && H.st !== 'swap' && !(H.st === 'finish' && H.sp < .5)) cz = lerp(cz, H.z, 1 - Math.exp(-12 * dt));
  cam.position.set(.35, flat(cz) + 2.55, cz + 4.1); cam.rotation.set(-.2, .05, 0);
}

// ---------- update ----------
function update(real) {
  slow = Math.min(1, slow + real * (H.st === 'fall' ? .5 : 2)); const dt = real * slow; now += dt; H.t += dt; U.t.value = now; U.pz.value = H.z; U.hit.value = Math.max(0, U.hit.value - dt * 1.6); comboT -= dt; if (comboT < 0) combo = 0;
  const live = H.st !== 'finish' && H.st !== 'swap' && !(H.st === 'fall' && H.t > 1.2);
  if (qn && live && !(H.st === 'run' && H.t < 1.2)) { qt += dt * rate; while (qt >= 1 && qn) { qt--; if (!throwFish(queue[0].user)) break; qn--; if (!--queue[0].n) queue.shift(); } } else qt = .99; if (!qn) rate = CFG.minRate;
  dt0 -= dt; if (dq.length && live && dt0 <= 0 && !(H.st === 'run' && H.t < 1.2) ) { toss(); dt0 = .55; if (!--dq[0].n) dq.shift(); }
  if (H.y > 0 && !rag.on) { H.vy -= 13 * grav * dt; H.y += H.vy * dt; if (H.y <= 0) { H.y = H.vy = 0; if (!H.hop) U.hit.value = 1; H.hop = false; H.bodyV.z -= 3; sfx('land'); } }
  for (const [a, v, k, c] of [[H.head, H.headV, 150, 11], [H.body, H.bodyV, 90, 8]]) { v.addScaledVector(a, -k * dt).multiplyScalar(Math.exp(-c * dt)); a.addScaledVector(v, dt); a.clampScalar(-1.1, 1.1); }
  H.flail = Math.max(H.st === 'run' ? clamp((Math.abs(H.x) - .5) * 3, 0, .8) : 0, H.st === 'run' ? clamp(H.lean.length() * 3 - .25, 0, 1) : 0, H.flail - dt * 2); // windmills his arms when he is losing it
  if (H.st === 'run' || H.st === 'up') {
    if (autopilot) bot(); else player();
    { const want = H.st === 'up' && H.t < .35 ? 0 : SPEED * (ctl.y < 0 ? ctl.y * CFG.back : ctl.y), a = (H.st === 'up' ? 5 : Math.abs(want) < .1 ? 16 : 9) * dt; H.sp += clamp(want - H.sp, -Math.max(a, 16 * dt * (H.sp > want && want >= 0)), a); H.z -= H.sp * dt; if (H.z > 3) { H.z = 3; H.sp = Math.max(0, H.sp); }
      if (ctl.jump && H.y <= 0 && H.st === 'run') { H.vy = CFG.hop * Math.sqrt(grav); H.y = .01; H.hop = true; } ctl.jump = false;
      const mv = Math.hypot(ctl.x * CFG.walk, want) > .4, yaw = mv && !autopilot ? Math.atan2(-ctl.x * CFG.walk, want || .01) : 0; if (mv) { let d = yaw - H.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); H.yaw += d * (1 - Math.exp(-11 * dt)); } } // faces where he runs
    { const tgt = ctl.x * CFG.walk, air = H.y > .05, onB = H.z < 0 && H.z > -LEN; let rail = false;
      if (!air || H.hop) H.vx = tgt + (H.vx - tgt) * Math.exp(-CFG.grip * dt); H.x += H.vx * dt; if (!onB) H.x = clamp(H.x, -CFG.rail, CFG.rail);
      if (onB && Math.abs(H.x) > CFG.rail && H.y < RAIL * .8) { const sd = Math.sign(H.x); rail = true; const ex = H.vx * sd - Math.max(0, tgt * sd); if (ex > 0) H.leanV.x += sd * ex * 3.4; if (H.vx * sd > 0) H.vx = 0; H.x = sd * CFG.rail; } // legs stop at the rope, the body keeps going
      const hold = rail || Math.abs(H.x) > CFG.rail - .06 ? .12 : .28, L = H.lean, W = H.leanV; // his muscles can only correct so much, less with the rope at his knees
      for (const k of ['x', 'z']) { const out = k === 'x' && L.x * H.x > 0 ? hold : .28; W[k] += (-40 * clamp(L[k], -out, out) + 14 * L[k] - (air ? 1 : 4) * W[k]) * dt; W[k] = clamp(W[k], -8, 8); L[k] = clamp(L[k] + W[k] * dt, -1.1, 1.1); }
      if (onB && (Math.hypot(L.x, L.z) > CFG.topple || Math.abs(H.x) > 1)) topple(); else if (!onB) { const q = Math.exp(-8 * dt); L.multiplyScalar(q); W.multiplyScalar(q); } }
    if (H.st === 'run' && $('msg').className.includes('intro') && H.t > 2.2) $('msg').className = '';
    if (rag.on) ragPose(); else if (H.from) { animate(dt, clamp(Math.hypot(H.sp, H.st === 'finish' ? 0 : ctl.x * CFG.walk * 1.3) / 3, 0, 1)); const a = clamp(H.t / .75, 0, 1), e = a * a * (3 - 2 * a); for (const k in H.from.q) B[k].quaternion.copy(H.from.q[k].clone().slerp(B[k].quaternion, e)); m.updateMatrixWorld(true); const gp = wp(B.Hips), gq = wq(B.Hips); setHips(H.from.p.clone().setZ(lerp(H.from.p.z, gp.z, a)).lerp(gp, e), H.from.h.clone().slerp(gq, e)); if (a >= 1) { H.from = null; H.st = 'run'; } }
    else animate(dt, clamp(Math.hypot(H.sp, H.st === 'finish' ? 0 : ctl.x * CFG.walk * 1.3) / 3, 0, 1));
    if (!rag.on && !H.from && H.z <= -LEN - 2.5) { H.st = 'finish'; H.t = 0; H.from = null; const n = (H.round + 1) % LOCATIONS.length; msg('Finish!', `Next: ${LOCATIONS[n].name}`, 'win'); sfx('win'); }
  } else if (H.st === 'down' || H.st === 'fall') {
    if (H.st === 'down') H.z = lerp(H.z, rag.p[0].z, 1 - Math.exp(-8 * dt)); 
    rag.acc += dt; while (rag.acc > 1 / 120) { ragStep(); rag.acc -= 1 / 120; } m.updateMatrixWorld(true); ragPose(); if (H.st === 'down' && rag.over) goOff();
    if (H.st === 'down' && H.t > 1.5 && now - H.last > .6 && !rag.over && rag.p[0].y - deckY(rag.p[0].z) < .9) { H.from = { q: Object.fromEntries(Object.keys(rest).filter(k => k !== 'Hips').map(k => [k, B[k].quaternion.clone()])), p: wp(B.Hips), h: wq(B.Hips) }; H.z = H.from.p.z; H.x = clamp(H.from.p.x - deckX(H.z), -.7, .7); H.last = now; H.vx = 0; H.sp = 0; H.lean.set(0, 0, 0); H.leanV.set(0, 0, 0); H.st = 'up'; H.t = 0; rag.on = false; }
    if (H.st === 'fall') { if (H.t > .7 && $('mt').textContent !== 'Fell off!') msg('Fell off!', `${H.killTxt} knocked him off at ${Math.round(-H.z)} m`); if (H.t > 2) $('fade').style.opacity = clamp((H.t - 2) / .6, 0, 1); if (H.t > 3) { restart(); animate(0, 0); } }
  } else if (H.st === 'finish') {
    H.sp = Math.max(0, H.sp - dt * 7); H.z -= H.sp * dt; H.x *= Math.exp(-3 * dt); H.lean.multiplyScalar(Math.exp(-8 * dt)); H.leanV.set(0, 0, 0); H.yaw = lerp(H.yaw, Math.PI * T.MathUtils.smoothstep(H.t, .7, 1.4), 1 - Math.exp(-14 * dt)); H.flail = H.t > 1.3 ? .9 : 0; animate(dt, clamp(Math.hypot(H.sp, H.st === 'finish' ? 0 : ctl.x * CFG.walk * 1.3) / 3, 0, 1)); // turns round and cheers at the camera
    if (H.t > 4) $('fade').style.opacity = clamp((H.t - 4) / .6, 0, 1); if (H.t > 4.8) { H.st = 'swap'; H.t = 0; }
  } else { restart(H.round + 1); animate(0, 0); }
  stepFish(dt); stepDrops(dt); camera(real); const f = rag.on ? rag.p[0].clone() : V(H.x, deckY(H.z), H.z - 2); follow(cam, f, dt); hud(); 
}
let lastH = ''; function hud() {
  const d = clamp(-H.z / LEN, 0, 1), c = Math.round(d * LEN) + ',' + combo; if (c === lastH) return; lastH = c;
  $('bar').style.width = d * 100 + '%'; $('man').style.left = d * 100 + '%'; $('dist').textContent = Math.round(d * LEN) + ' m'; $('combo').textContent = combo > 1 ? '×' + combo : ''; if (combo > 1) { $('combo').style.animation = 'none'; void $('combo').offsetWidth; $('combo').style.animation = ''; }
}

// ---------- sound (synthesised, starts after a click; stream build may autoplay) ----------
let ac, nb; const audio = () => { if (ac) return; try { ac = new AudioContext(); } catch { return; } nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); n.buffer = nb; n.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .07; l.frequency.value = .13; lg.gain.value = .035; l.connect(lg).connect(g.gain); n.connect(f).connect(g).connect(ac.destination); n.start(); l.start(); };
function noise(f0, f1, t, v, type = 'bandpass') { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), c = ac.currentTime; n.buffer = nb; f.type = type; f.frequency.setValueAtTime(f0, c); f.frequency.exponentialRampToValueAtTime(f1, c + t); g.gain.setValueAtTime(v, c); g.gain.exponentialRampToValueAtTime(.001, c + t); n.connect(f).connect(g).connect(ac.destination); n.start(c, Math.random()); n.stop(c + t); }
function tone(f0, f1, t, v, type = 'sine', at = 0) { const o = ac.createOscillator(), g = ac.createGain(), c = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, c); o.frequency.exponentialRampToValueAtTime(f1, c + t); g.gain.setValueAtTime(v, c); g.gain.exponentialRampToValueAtTime(.001, c + t); o.connect(g).connect(ac.destination); o.start(c); o.stop(c + t); }
function sfx(k) { if (!ac || ac.state !== 'running') return; if (k === 'slap') { noise(2600, 500, .13, .7); tone(210, 60, .12, .5); } else if (k === 'boing') { tone(170, 620, .28, .4, 'triangle'); tone(340, 1240, .22, .12); } else if (k === 'land') { noise(700, 120, .16, .5, 'lowpass'); } else if (k === 'whoosh') noise(500, 1900, .45, .1); else if (k === 'scream') tone(720, 160, 2.3, .16, 'sawtooth'); else if (k === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .5, .2, 'triangle', i * .13)); }
if (qs.has('stream')) audio(); addEventListener('pointerdown', () => { audio(); ac?.resume(); }, { once: true });

document.querySelectorAll('[data-n]').forEach(b => b.onclick = e => { if (e.detail) b.blur(); window.gift({ user: 'Test', gift: b.dataset.g || 'rose', count: +b.dataset.n }); }); addEventListener('keydown', e => { if (e.code === 'KeyN' && !e.repeat && !qs.has('stream')) { $('fade').style.opacity = 1; setTimeout(() => restart(H.round + 1), 60); } }); // N: next location, for testing

// ---------- loop ----------
if (autopilot) $('hint').className = 'off';
restart(H.round); animate(0, 0); update(1 / 60); document.body.classList.add('ready');
window.G = { ctl, set auto(v) { autopilot = v; }, B, deckY, deckX, toss, step: update, H, s, T, rag, fish, cam, sim: t => { for (let i = 0; i < t * 60; i++) update(1 / 60); }, draw: () => r.render(s, cam), get queue() { return qn; }, go: restart };
if (!TEST) { let p = performance.now(), slowN = 0, fr = 0; r.setAnimationLoop(t => { const d = (t - p) / 1000; p = t; for (let left = Math.min(d, .1); left > 0; left -= 1 / 60) update(Math.min(left, 1 / 60)); r.render(s, cam); if (d < .5 && ++fr > 30) { slowN += d > .026 ? 1 : -.5; slowN = Math.max(0, slowN); if (slowN > 90 && pr > 1) { pr = Math.max(1, pr * .85); slowN = 0; fr = 0; size(); } } }); }
