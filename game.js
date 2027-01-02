// Sky Bridge: the hero runs to the finish in 80 s; every rose throws a school of fish at his head.
// Reach the finish or fall off -> next location.
import * as T from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { buildWorld, deckX, deckY, shakeX, sag, wide, U, LEN, SPAN, LIFT, GATES, POST, GAPS, gapAt } from './world.js';
import { LOCATIONS } from './locations.js';
import { tuxedo } from './skin.js';
import { gradeColours, makeGlow, grain } from './film.js';
import { makeMusic } from './music.js';
import { giftIcons } from './icons.js';
import { makeCar } from './car.js';
import { makeLive } from './live.js';
import { makeTags } from './tags.js';
import { makeUnicycle, WHEEL, CRANK } from './unicycle.js';
import { makeRides } from './rides.js';
import { makePreview } from './preview.js';

const CFG = {
  runSeconds: 80, fishSize: .8, school: 10, fishGap: .1, minRate: 7, burstSeconds: 3, // school: fish per rose, one every fishGap seconds; together they hit as hard as one fish of full mass
  // No hit counters: a fish only passes on its momentum. Where he stands and how he already leans decides the rest.
  mass: .28,          // fish mass / hero mass: sideways speed he takes from a fish
  massZ: .05,         // the same along the bridge (he is braced for running)
  sway: 2.3,          // small fish come one by one and he rights himself in between: they tip him this much more, so a rose rocks him like one big fish
  grip: 4.6,          // how fast his shoes stop a sideways slide, 1/s
  walk: 2.2,          // steering speed across the bridge, m/s
  foot: .84,          // on foot, once he has lost what he rode: share of full speed
  back: .5,           // running back, share of full speed
  hop: 4.3,           // the player's own jump, m/s
  step: 9,            // arrow pressed towards the side he leans to: he gets a foot under himself and rights himself, rad/s2
  room: .5,           // bot: steps under himself only with this much plank left on that side, m
  brace: .88, braceRoom: .5, // bot: how often it steers a little against the fish and punches it sees coming, and how far out (share of the width) it still dares to
  gaps: 1, gapMiss: .03, // gaps with missing planks per span (five spans), and how often the bot jumps too late
  getUp: 2,           // seconds he takes to get back on his feet
  carSpeed: 15, carThrow: 9, carSide: 4.4, // m/s: the car, how fast it throws him back, and how far sideways at most (this decides whether he stays on the bridge)
  shakeTime: 3, shakePush: 1.4, // gift that shakes the bridge: seconds per gift, and how much of the jolt reaches his body
  edge: .74,          // from here outwards he is off balance (on the first span; it moves in as the bridge narrows)
  deck: .9,           // half width of the planks; a foot that lands outside has nothing under it
  postBounce: .35,    // share of his speed a gate post gives back
  postFall: 2.8,      // hitting a post faster than this (m/s) knocks him down
  rockBounce: .3, rockSlide: .97, // rock: share of the speed he bounces back with, and keeps along the slope per step
  slide: 1,           // share of his sideways speed he keeps when he is knocked down
  together: .5,       // how often he goes over the edge still on the unicycle
  topple: .7,         // lean (radians) past which he cannot stand any more
  hookPower: 1.43,     // a hook hits this many times harder than a whole rose
  likesPerGust: 100, gustTime: 2.6, gust: 11, wander: .45, // so many likes blow a gust of wind: seconds, and how hard it pushes, m/s2; wander: the wheel never runs quite straight, m/s2
  shieldTime: 8,      // seconds a new follower protects him from fish and punches
  rude: true,         // a loud FAAH! for every gift, the dearer the longer
  joy: 10,            // seconds he celebrates at the finish
  bigGift: 100,       // gifts worth this many coins get the whole screen
  lastMetres: 50, lastWind: 1.5, // before the finish: from here on the wind blows from both sides, m/s2
  musicVolume: .4, musicFade: 3, // 0 .. 1, and seconds from one track into the next
  hookTime: .42, hookGap: .55, // seconds from wind-up to contact, and between two hooks
};
const SPEED = LEN / CFG.runSeconds;
// TikTok gift name (lower case, no spaces) -> its price in coins and what one of it does. fish: schools of 10 that hit his head, hooks: boxing gloves that swing
// in from the side, shake: times the bridge is shaken, cars: a car comes the other way and throws him back. A dearer gift does more. Change the numbers or add gifts here; the pictures are in icons.js.
const GIFTS = {
  rose: { label: 'Rose', coins: 1, fish: 1 },
  fingerheart: { label: 'Finger Heart', coins: 5, shake: 1 },
  rosa: { label: 'Rosa', coins: 10, hooks: 1 },
  donut: { label: 'Donut', coins: 30, fish: 2, hooks: 1, shake: 1 },
  corgi: { label: 'Corgi', coins: 299, cars: 1 },
}; for (const k in GIFTS) GIFTS[k].icon = k; GIFTS.doughnut = GIFTS.donut;
const qs = new URLSearchParams(location.search), TEST = qs.has('test'), PREVIEW = qs.has('preview'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (PREVIEW) document.body.classList.add('preview'); if (qs.has('stream')) document.body.classList.add('stream'); if (qs.has('buttons')) document.body.classList.add('buttons'); // ?stream&buttons: the gift buttons stay on screen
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
const { follow, setLocation, crags, layGaps } = buildWorld(s, r);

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

// An elbow is a hinge. aim() only points a bone and leaves it twisted anyhow, so the sleeve wrings at the joint. elbow() turns the upper arm about its own length until
// the crook of the arm faces the way the forearm is bent, and spreads the turn of the hand over the forearm. The bones keep their directions.
const HINGE = Object.fromEntries([['Left', -1], ['Right', 1]].map(([n, sg]) => { const to = (b, x) => x.clone().applyQuaternion(wq(B[b]).invert()), axis = V(sg, 0, 0).cross(V(0, 0, -1)); return [n, { arm: to(n + 'Arm', axis), fore: to(n + 'ForeArm', axis), hand: to(n + 'Hand', axis), palm: to(n + 'Hand', V(0, -1, 0)) }]; })); // arms stretched out sideways, palms down: the forearms bend forwards
const spin = (b, axis, from, want, k = 1) => { const u = from.clone().addScaledVector(axis, -from.dot(axis)), w = want.clone().addScaledVector(axis, -want.dot(axis)); if (u.lengthSq() < 1e-6 || w.lengthSq() < 1e-6) return 0; const an = Math.atan2(u.clone().cross(w).dot(axis), u.dot(w)) * k; b.quaternion.copy(wq(b.parent).invert().multiply(new T.Quaternion().setFromAxisAngle(axis, an)).multiply(wq(b))); return an; };
function elbow(n) {
  const A = B[n + 'Arm'], F = B[n + 'ForeArm'], P = B[n + 'Hand'], h = HINGE[n]; A.updateWorldMatrix(true, true); const pa = wp(A), pf = wp(F), u = pf.clone().sub(pa).normalize(), v = wp(P).sub(pf).normalize(), axis = u.clone().cross(v), bent = T.MathUtils.smoothstep(axis.length(), .08, .3); if (bent < .01) return;
  const fq = wq(F), pq = wq(P); axis.normalize(); spin(A, u, h.arm.clone().applyQuaternion(wq(A)), axis, bent); A.updateWorldMatrix(false, true);
  F.quaternion.copy(wq(A).invert().multiply(fq)); F.updateWorldMatrix(false, true); spin(F, v, h.fore.clone().applyQuaternion(wq(F)), axis, bent); F.updateWorldMatrix(false, true);
  spin(F, v, h.hand.clone().applyQuaternion(wq(F).multiply(rest[n + 'Hand'])), h.hand.clone().applyQuaternion(pq), .5 * bent); F.updateWorldMatrix(false, true); P.quaternion.copy(wq(F).invert().multiply(pq)); P.updateWorldMatrix(false, true);
}
// fingers along dir, the palm towards palm
function setHand(n, dir, palm) { aim(n + 'Hand', n + 'HandMiddle1', dir); const P = B[n + 'Hand']; P.updateWorldMatrix(true, false); spin(P, dir, HINGE[n].palm.clone().applyQuaternion(wq(P)), palm); P.updateWorldMatrix(false, true); }

// ---------- ragdoll (Verlet points + rods) ----------
const N = ['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftArm', 'RightArm', 'Neck', 'HeadTop_End', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'], I = Object.fromEntries(N.map((n, i) => [n, i]));
const core = [0, 1, 2, 3, 4, 5], rods = []; for (const a of core) for (const b of core) if (a < b) rods.push([a, b]);
rods.push([5, 6], [3, 7], [7, 9], [4, 8], [8, 10], [1, 11], [11, 13], [2, 12], [12, 14]);
const mins = [[6, 3, .9], [6, 4, .9], [6, 0, .88], [3, 9, .4], [4, 10, .4], [1, 13, .5], [2, 14, .5], [13, 14, .12], [11, 12, .14], [9, 0, .2], [10, 0, .2]];
const rad = [.13, .1, .1, .1, .1, .09, .1, .06, .06, .05, .05, .07, .07, .06, .06];
const rag = { p: N.map(() => V()), o: N.map(() => V()), on: false, over: false, side: 1, acc: 0 };
const basis = P => { const up = P[5].clone().sub(P[0]).normalize(), x = P[2].clone().sub(P[1]).add(P[4].clone().sub(P[3])); x.addScaledVector(up, -x.dot(up)).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, up, V().crossVectors(x, up))); };
const restBasisInv = basis(N.map(n => wp(B[n]))).invert();
function ragStart(vel, spin, both) {
  m.updateMatrixWorld(true); const c = wp(B.Hips); N.forEach((n, i) => { const p = wp(B[n]); rag.p[i].copy(p); const v = V().crossVectors(spin, p.clone().sub(c)).add(vel).add(V(rnd(-.6, .6), rnd(-.4, .4), rnd(-.6, .6))); rag.o[i].copy(p).addScaledVector(v, -1 / 120); });
  for (const a of rods) a[2] = rag.p[a[0]].distanceTo(rag.p[a[1]]);
  const len = (a, b) => rods.find(q => q[0] === a && q[1] === b)?.[2] ?? 0;
  for (const a of mins) { a[3] = a[0] === 3 ? (len(3, 7) + len(7, 9)) * a[2] : a[0] === 4 ? (len(4, 8) + len(8, 10)) * a[2] : a[0] === 1 ? (len(1, 11) + len(11, 13)) * a[2] : a[0] === 2 ? (len(2, 12) + len(12, 14)) * a[2] : a[0] === 6 ? a[2] * restHead[a[1]] : a[2]; }
  rag.on = true; rag.over = false; rag.acc = rag.blast = 0; if (both) gripMono(); else throwMono(vel, spin);
}
const restHead = {}; for (const i of [3, 4, 0]) restHead[i] = wp(B.HeadTop_End).distanceTo(wp(B[N[i]]));
const dv = V(); let grav = 1;
// ---------- gate posts: solid for the runner and for the ragdoll ----------
const gateAt = (z, r) => { const g = GATES[clamp(Math.round(-z / SPAN), 0, GATES.length - 1)]; return Math.abs(g.z - z) < r ? g : null; };
const bones = [[0, 5], [5, 6], [3, 7], [7, 9], [4, 8], [8, 10], [1, 11], [11, 13], [2, 12], [12, 14]]; let bonkAt = -9;
function bonk(v) { if (now - bonkAt < .25) return; bonkAt = now; U.hit.value = Math.min(1, U.hit.value + .3); sfx('bonk', clamp(v / 5, .3, 1)); cry(v > 3 ? 2 : 1); }
function ragPosts(g, first) {
  const { p, o } = rag, out = (x, y, z, r) => { if (y > g.y + 3.7) return 0; const nx = x - Math.sign(x || 1) * g.x, nz = z - g.z, d = Math.hypot(nx, nz) || 1e-4; if (d >= POST + r) return 0; dv.set(nx / d, 0, nz / d); return POST + r - d; }; // how deep it is in a post; dv: the way out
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
    if (vn < 0) { if (vn * 120 < -2.5 && now - thudAt > .18) { thudAt = now; dropMono(); sfx('land', clamp(-vn * 12, .3, 1)); } v.addScaledVector(n, -vn).multiplyScalar(CFG.rockSlide).addScaledVector(n, -vn * CFG.rockBounce); }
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
  for (let i = 0; i < p.length; i++) { dv.copy(p[i]).sub(o[i]).multiplyScalar(.9985); { const mx = free ? .25 : rag.blast > 0 ? .13 : .075, l = dv.length(); if (l > mx) dv.multiplyScalar(mx / l); } // 9 m/s on the bridge, 30 m/s falling
     o[i].copy(p[i]); p[i].add(dv); p[i].y -= 13 * grav * h * h; if (free) { o[i].x = lerp(o[i].x, p[i].x, .03); o[i].z = lerp(o[i].z, p[i].z, .012); } }
  rag.blast -= h;
  const gate = gateAt(p[0].z, 1.6);
  for (let k = 0; k < 7; k++) {
    for (const [a, b, l] of rods) { dv.copy(p[b]).sub(p[a]); const d = dv.length() || 1e-5; dv.multiplyScalar((d - l) / d * .5); p[a].add(dv); p[b].sub(dv); }
    for (const [a, b, , l] of mins) { dv.copy(p[b]).sub(p[a]); const d = dv.length() || 1e-5; if (d < l) { dv.multiplyScalar((d - l) / d * .5); p[a].add(dv); p[b].sub(dv); } }
    ragLegs(!k);
    if (!free) for (let i = 0; i < p.length; i++) { const x = p[i].x - deckX(p[i].z), y = deckY(p[i].z) + rad[i]; const plat = p[i].z > 0 || p[i].z < -LEN; if ((plat || Math.abs(x) < CFG.deck * wide(p[i].z) + .05 && !gapAt(p[i].z)) && p[i].y < y && o[i].y > y - .6) { p[i].y = y; if (!k) { o[i].x = lerp(o[i].x, p[i].x, .07); o[i].z = lerp(o[i].z, p[i].z, .05); } } }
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
  for (const [n] of SIDES) elbow(n);
}

// soft dark spot under his feet, where the sun's shadow alone leaves him floating
const spot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(.5, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const o = new T.Mesh(new T.PlaneGeometry(.95, 1.15).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); s.add(o); return o; })();
const placeSpot = () => { spot.visible = !rag.on && !gapAt(H.z); spot.position.set(H.x + deckX(H.z), deckY(H.z) + .03, H.z); spot.rotation.x = Math.atan2(deckY(H.z - .3) - deckY(H.z + .3), .6); spot.material.opacity = clamp(1 - H.y * 1.4, 0, 1); };
// ---------- state ----------
const TOUCH = [['LeftHand', .04], ['RightHand', .04], ['LeftLeg', .07], ['RightLeg', .07], ['LeftFoot', .07], ['RightFoot', .07], ['LeftToeBase', .02], ['RightToeBase', .02]]; // joint and its height when it rests on the ground
const H = { st: 'run', t: 0, z: 0, x: 0, vx: 0, sp: 0, last: -9, lean: V(), leanV: V(), head: V(), headV: V(), body: V(), bodyV: V(), flail: 0, yaw: 0, round: 0, dir: 1, y: 0, vy: 0, killer: '', hitAt: -9 };
const queue = [], dq = []; let dt0 = 0; let qn = 0, qt = 0, rate = CFG.minRate, slow = 1, now = 0;
const hot = window.claude?.hot; H.round = clamp(Math.floor(+(qs.get('round') || hot?.data?.round || 1)) - 1 || 0, 0, LOCATIONS.length - 1); hot?.snapshot?.(() => ({ round: H.round + 1 }));

// every run starts on something with wheels; once he has come off it he goes on by foot to the next gate, where something else is waiting for him
const riding = () => mono.st === 'ride', animate = (dt, w) => { if (!riding()) return runPose(dt, w); mono.key === 'unicycle' ? ridePose(dt) : drivePose(dt); if (mount.t < mount.len) mountPose(dt); };
// w: 0 stands, 1 runs
function runPose(dt, w) {
  gait(w); act.Run.timeScale = 1.08 * lerp(1, CFG.foot, .8); mix.update(dt); src.updateMatrixWorld(true);
  for (const k of names) B[k].quaternion.copy(SB[k].quaternion);
  const p = wp(SB.Hips).multiplyScalar(ratio); m.position.set(H.x + deckX(H.z), deckY(H.z) + H.y, H.z); m.updateMatrixWorld(true);
  const yq = new T.Quaternion().setFromAxisAngle(UP, H.yaw), la = Math.hypot(H.lean.x, H.lean.z); if (la > 1e-3) yq.premultiply(new T.Quaternion().setFromAxisAngle(V(H.lean.z / la, 0, -H.lean.x / la), la)); 
  setHips(p.applyQuaternion(yq).add(m.position), wq(SB.Hips).multiply(hipFix).premultiply(yq));
  turn('Spine', V(0, 0, 1), H.body.x); turn('Spine', V(1, 0, 0), H.body.z); turn('Spine1', V(0, 1, 0), H.body.y); turn('Neck', V(0, 0, 1), H.head.x * .5); turn('Head', V(0, 0, 1), H.head.x * .5); turn('Head', V(1, 0, 0), H.head.z); turn('Head', UP, H.head.y);
  const j = clamp(H.y * 4, 0, 1); if (j > .02) { const a = (x, y, z) => V(x, y, z).applyQuaternion(yq).normalize();
    if (H.st === 'finish') { // for joy: fists up, heels kicked back
      for (const [n, sg] of [['Left', -1], ['Right', 1]]) { aim(n + 'Arm', n + 'ForeArm', a(sg * .45, 1, -.2), j); aim(n + 'ForeArm', n + 'Hand', a(-sg * .1, 1, -.1), j); aim(n + 'UpLeg', n + 'Leg', a(sg * .12, -1, -.1), j); aim(n + 'Leg', n + 'Foot', a(sg * .05, -.35, 1), j); } }
    else { // a runner's leap: one knee drives up, the other leg trails, opposite arm forward; before landing the front leg reaches for the planks
      const dn = clamp(-H.vy / 3, 0, 1), up = clamp(H.vy / 3, 0, 1), fl = H.jl > 0 ? ['Left', -1] : ['Right', 1], bl = H.jl > 0 ? ['Right', 1] : ['Left', -1];
      turn('Spine', a(1, 0, 0), -.22 * j);
      aim(fl[0] + 'UpLeg', fl[0] + 'Leg', a(fl[1] * .06, -.22 - .75 * dn, -1), j); aim(fl[0] + 'Leg', fl[0] + 'Foot', a(0, -1, .55 * up - .3 * (1 - up)), j); aim(bl[0] + 'UpLeg', bl[0] + 'Leg', a(bl[1] * .08, -.75, .75 - .5 * dn), j); aim(bl[0] + 'Leg', bl[0] + 'Foot', a(0, -.45 - .3 * dn, 1), j);
      aim(bl[0] + 'Arm', bl[0] + 'ForeArm', a(bl[1] * .25, -.45, -.9), j); aim(bl[0] + 'ForeArm', bl[0] + 'Hand', a(-bl[1] * .2, .75, -.7), j); aim(fl[0] + 'Arm', fl[0] + 'ForeArm', a(fl[1] * .4, -.6, .8), j); aim(fl[0] + 'ForeArm', fl[0] + 'Hand', a(fl[1] * .1, -.75, -.35), j); } }
  const f = clamp(H.flail, 0, 1) * (1 - j); if (f > .02) { const a = now * 13; for (const [n, sg, ph] of [['Left', -1, 0], ['Right', 1, 2.3]]) { const c = Math.cos(a + ph), q = Math.sin(a + ph); aim(n + 'Arm', n + 'ForeArm', V(sg * .9, c * .85, q * .75).applyQuaternion(yq).normalize(), f); aim(n + 'ForeArm', n + 'Hand', V(sg * .5, c * .9 + .25, q * .9).applyQuaternion(yq).normalize(), f * .8); } }
  if (f > .02 || j > .02) for (const [n] of SIDES) elbow(n);
}
// ---------- the unicycle ----------
// a leg or an arm: two bones of fixed length reach for a point, the knee or elbow bends towards pole
const ik = (a, b, c, to, pole, w = 1) => { const A = wp(B[a]), M1 = wp(B[b]), l1 = A.distanceTo(M1), l2 = M1.distanceTo(wp(B[c])), d = to.clone().sub(A), L = clamp(d.length(), Math.abs(l1 - l2) + .02, l1 + l2 - .002); d.normalize(); const k = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), knee = A.clone().addScaledVector(d, l1 * k).addScaledVector(side, l1 * Math.sqrt(Math.max(0, 1 - k * k))), end = A.clone().addScaledVector(d, L); aim(a, b, knee.sub(A).normalize(), w); aim(b, c, end.sub(wp(B[b])).normalize(), w); };
const SIDES = [['Left', -1], ['Right', 1]], hipUp = hipP.y - wp(B.LeftUpLeg).y, legLen = wp(B.LeftUpLeg).distanceTo(wp(B.LeftLeg)) + wp(B.LeftLeg).distanceTo(wp(B.LeftFoot)), ankleUp = wp(B.LeftFoot).y;
// st: 'ride' he rides it, 'wait' it stands at a gate, 'held' it falls with him, 'loose' it tumbles on its own. mono: the one he rides or rode last
const rides = [makeUnicycle(WHEEL - CRANK + ankleUp + legLen * .96 + hipUp - .10), ...makeRides(legLen + ankleUp)].map(r1 => ({ ...r1, st: 'wait', z: 9, p: V(), v: V(), w: V(), side: 1, off: 0, acc: 0, sp0: 0, a: 0, clankAt: -9 })); for (const q of rides) { q.o.visible = false; s.add(q.o); } let mono = rides[0];
const X1 = V(1, 0, 0);
function ridePose(dt) { // he sits above the wheel, pedals and balances with his arms
  gait(0); mix.update(dt); src.updateMatrixWorld(true); for (const k of names) B[k].quaternion.copy(SB[k].quaternion);
  const ss = T.MathUtils.smoothstep, fin = H.st === 'finish', j = clamp(H.y * 5, 0, 1), f = clamp(H.flail, 0, 1) * (1 - j) * (fin ? 0 : 1), go = clamp(Math.abs(H.sp) / 5, 0, 1), joy = fin ? ss(H.t, 1.35, 1.75) : 0; m.position.set(H.x + deckX(H.z), deckY(H.z) + H.y, H.z); m.updateMatrixWorld(true);
  if (dt > 0) { mono.acc = lerp(mono.acc, clamp((H.sp - mono.sp0) / dt, -14, 14), 1 - Math.exp(-7 * dt)); mono.sp0 = H.sp; } mono.wheel.rotation.x -= H.sp / WHEEL * dt; mono.a += H.sp / WHEEL / 2.2 * (1 - j) * dt; // the legs turn slower than the wheel, or they would only be a blur
  // stands still: rocks the wheel back and forth under himself
  const still = (1 - ss(Math.abs(H.sp), .3, 1.6)) * (1 - j), rock = Math.sin(now * 5) * still, ca = mono.a + rock * .5, beat = Math.sin(ca) * go * (1 - j), curve = clamp(-H.vx * .10, -.22, .22);
  const yq = new T.Quaternion().setFromAxisAngle(UP, H.yaw + beat * .05), la = Math.hypot(H.lean.x, H.lean.z), wob = Math.sin(now * 2.6) * .03 + beat * .035; if (la > 1e-3) yq.premultiply(new T.Quaternion().setFromAxisAngle(V(H.lean.z / la, 0, -H.lean.x / la), la));
  const tip = .03 + .06 * go * Math.sign(H.sp) + mono.acc * .016 - rock * .05 - j * clamp(H.vy * .04, -.12, .16), o = mono.o; o.position.copy(m.position).add(V(0, 0, rock * .05).applyQuaternion(yq)); o.quaternion.copy(yq).multiply(new T.Quaternion().setFromEuler(new T.Euler(-tip, 0, curve + wob))); mono.crank.rotation.x = -ca; for (const p of mono.pedals) p.rotation.x = ca; o.updateMatrixWorld(true);
  const a = (x, y, z) => V(x, y, z).applyQuaternion(o.quaternion).normalize(), at = (x, y, z) => V(x, y, z).applyMatrix4(o.matrixWorld);
  setHips(at(beat * -.012, mono.seat + .10 + .05 * j, .015), o.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(X1, -.10 - .12 * j)).multiply(hipT)); m.updateMatrixWorld(true);
  turn('Spine', a(1, 0, 0), .05 + tip * .5 - .1 * j); turn('Spine', a(0, 0, 1), -(curve + wob) * 1.1); turn('Spine1', a(0, 1, 0), -beat * .08); turn('Spine', V(0, 0, 1), H.body.x); turn('Spine', X1, H.body.z); turn('Spine1', UP, H.body.y); turn('Neck', V(0, 0, 1), H.head.x * .5); turn('Head', V(0, 0, 1), H.head.x * .5); turn('Head', X1, H.head.z); turn('Head', UP, H.head.y);
  SIDES.forEach(([n, sg], i) => {
    const foot = wp(mono.pedals[i]).addScaledVector(a(0, 0, 1), .07).addScaledVector(a(0, 1, 0), ankleUp * .95), toe = a(sg * .08, -.34 - .16 * Math.sin(ca + (i ? 0 : Math.PI)) * go, -1);
    if (f > .02) { foot.lerp(at(sg * (.46 + .08 * Math.sin(now * 13 + i * 2)), .30 + .12 * Math.sin(now * 11 + i * 2.5), -.1 + .15 * Math.cos(now * 12 + i)), f * .85); toe.lerp(a(sg * .6, .1, -1), f); } // his feet slip off the pedals
    ik(n + 'UpLeg', n + 'Leg', n + 'Foot', foot, a(sg * (.16 + .4 * f), .25, -1)); aim(n + 'Foot', n + 'ToeBase', toe.normalize());
    // arms out like a tightrope walker: one goes up when the other goes down; windmills when he is losing it
    const up = sg * ((curve + wob) * 2.6 + H.lean.x * 1.5) + .10 * Math.sin(now * 3.1 + i * 2.2) - .28, c = Math.cos(now * 13 + i * 2.3), q = Math.sin(now * 13 + i * 2.3);
    aim(n + 'Arm', n + 'ForeArm', a(sg, up, -.22), 1); aim(n + 'ForeArm', n + 'Hand', a(sg * .9, up + .24, -.45)); aim(n + 'Hand', n + 'HandMiddle1', a(sg, up + .1, -.4), .7);
    if (f > .02) { aim(n + 'Arm', n + 'ForeArm', a(sg * .9, c * .85, q * .75), f); aim(n + 'ForeArm', n + 'Hand', a(sg * .5, c * .9 + .25, q * .9), f * .8); }
    if (i && j > .02 && !fin) ik(n + 'Arm', n + 'ForeArm', n + 'Hand', at(.02, mono.seat + .05, -.20), a(.8, -.3, .6), j); // in a hop he holds the saddle, or it would stay on the ground
    if (joy > .01) { aim(n + 'Arm', n + 'ForeArm', a(sg * .5, 1, -.1 + .1 * Math.sin(now * 9 + i)), joy); aim(n + 'ForeArm', n + 'Hand', a(-sg * .05 + .15 * Math.sin(now * 9), 1, -.1), joy); }
    elbow(n);
  });
}
const CURL = new T.Quaternion().setFromAxisAngle(X1, 1.05), FINGERS = Object.fromEntries(SIDES.map(([n]) => [n, Object.keys(B).filter(k => new RegExp(`^${n}Hand(Index|Middle|Ring|Pinky)[123]$`).test(k)).map(k => B[k])])); // fingers closed round a handlebar
// everything else: he stands on it, or sits on the bicycle, and holds the handlebar if there is one
function drivePose(dt) {
  gait(0); mix.update(dt); src.updateMatrixWorld(true); for (const k of names) B[k].quaternion.copy(SB[k].quaternion);
  const Q = mono, ss = T.MathUtils.smoothstep, fin = H.st === 'finish', j = clamp(H.y * 5, 0, 1), f = clamp(H.flail, 0, 1) * (1 - j) * (fin ? 0 : 1), go = clamp(Math.abs(H.sp) / 5, 0, 1), joy = fin ? ss(H.t, 1.35, 1.75) : 0; m.position.set(H.x + deckX(H.z), deckY(H.z) + H.y, H.z); m.updateMatrixWorld(true);
  if (dt > 0) { Q.acc = lerp(Q.acc, clamp((H.sp - Q.sp0) / dt, -14, 14), 1 - Math.exp(-7 * dt)); Q.sp0 = H.sp; } for (const [w, r1] of Q.wheels) w.rotation.x -= H.sp / r1 * dt; if (Q.crank) Q.a += H.sp / .33 / Q.gear * (1 - j) * dt;
  const ca = Q.a, beat = Q.crank ? Math.sin(ca) * go * (1 - j) : 0, wob = Math.sin(now * 2.1) * .02 + beat * .015, curve = clamp(-H.vx * .10, -.22, .22), roll = Q.flat ? 0 : curve + wob, hopTip = j * clamp(H.vy * .05, -.14, .2);
  const yq = new T.Quaternion().setFromAxisAngle(UP, H.yaw), la = Math.hypot(H.lean.x, H.lean.z); if (la > 1e-3) yq.premultiply(new T.Quaternion().setFromAxisAngle(V(H.lean.z / la, 0, -H.lean.x / la), la));
  const slope = Q.long ? Math.atan2(deckY(H.z - Q.long) - deckY(H.z + Q.long), 2 * Q.long) * Math.cos(H.yaw) * (1 - j) : 0, tip = Q.long ? 0 : .02 + .05 * go * Math.sign(H.sp) + Q.acc * .014, o = Q.o; // two wheels one behind the other follow the planks, the others tilt forward to go faster
  o.position.copy(m.position); o.quaternion.copy(yq).multiply(new T.Quaternion().setFromEuler(new T.Euler(slope + hopTip - tip, 0, roll))); if (Q.steer) Q.steer.rotation.y = clamp(-H.vx * .09 + Math.sin(now * 2.7) * .02, -.3, .3) * (1 - j); if (Q.crank) { Q.crank.rotation.x = -ca; for (const p of Q.pedals) p.rotation.x = ca; } o.updateMatrixWorld(true);
  const a = (x, y, z) => V(x, y, z).applyQuaternion(o.quaternion).normalize(), at = (x, y, z) => V(x, y, z).applyMatrix4(o.matrixWorld), bob = Q.sit ? 0 : (.006 * Math.sin(now * 9) * go + .07 * j * (H.vy < 0 ? 1 : .5)), pitch = Q.pitch * (1 - .8 * joy) + Q.acc * .012 - slope * .6 + .15 * j;
  const hip = Q.sit ? at(beat * -.01, Q.sit[0] + .05 * j, Q.sit[1]) : at(0, Q.hip[0] + ankleUp + legLen * Q.bend + hipUp - bob, Q.hip[1]); setHips(hip, o.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(X1, -pitch * .55)).multiply(hipT)); m.updateMatrixWorld(true);
  turn('Spine', a(1, 0, 0), -pitch * .45); turn('Spine', a(0, 0, 1), Q.flat ? curve * 1.2 + wob : -(curve + wob) * .9); turn('Neck', a(1, 0, 0), pitch * .7); if (Q.toes && Q.long) { turn('Spine', UP, -.14); turn('Neck', UP, .14); }
  turn('Spine', V(0, 0, 1), H.body.x); turn('Spine', X1, H.body.z); turn('Spine1', UP, H.body.y); turn('Neck', V(0, 0, 1), H.head.x * .5); turn('Head', V(0, 0, 1), H.head.x * .5); turn('Head', X1, H.head.z); turn('Head', UP, H.head.y);
  SIDES.forEach(([n, sg], i) => {
    if (Q.pedals) { const foot = wp(Q.pedals[i]).addScaledVector(a(0, 0, 1), .07).addScaledVector(a(0, 1, 0), ankleUp * .95), toe = a(sg * .06, -.28 - .16 * Math.sin(ca + (i ? 0 : Math.PI)) * go, -1); if (f > .02) { foot.lerp(at(sg * (.42 + .08 * Math.sin(now * 13 + i * 2)), .32 + .1 * Math.sin(now * 11 + i * 2.5), -.05), f * .8); toe.lerp(a(sg * .6, .1, -1), f); } ik(n + 'UpLeg', n + 'Leg', n + 'Foot', foot, a(sg * .14, .25, -1)); aim(n + 'Foot', n + 'ToeBase', toe.normalize()); }
    else { const q = Q.feet[i], t = Q.toes[i]; ik(n + 'UpLeg', n + 'Leg', n + 'Foot', at(q.x - Math.sin(t) * .06, q.y + ankleUp, q.z + .07), a(sg * .22 + Math.sin(t) * .5, .1, -1)); aim(n + 'Foot', n + 'ToeBase', a(Math.sin(t), -.42, -Math.cos(t))); }
    const c = Math.cos(now * 13 + i * 2.3), q = Math.sin(now * 13 + i * 2.3);
    if (Q.grips) { const g = Q.grips[i].clone(); if (Q.steer) { g.z -= Q.steer.position.z; g.applyMatrix4(Q.steer.matrixWorld); } else g.applyMatrix4(o.matrixWorld); ik(n + 'Arm', n + 'ForeArm', n + 'Hand', g.addScaledVector(a(0, .35, 1), .075), a(sg * .8, -.9, .5)); setHand(n, a(-sg * .1, -.35, -1).clone(), a(0, -1, .35)); if (joy < .5) for (const b of FINGERS[n]) b.quaternion.multiply(CURL); }
    else { const up = sg * ((curve + wob) * 1.8 + H.lean.x * 1.5) + .05 * Math.sin(now * 2.3 + i * 2.2) - .95 + .5 * j; aim(n + 'Arm', n + 'ForeArm', a(sg * .75, up, -.1)); aim(n + 'ForeArm', n + 'Hand', a(sg * .55, up + .15, -.5)); aim(n + 'Hand', n + 'HandMiddle1', a(sg * .6, up * .6, -.5), .7); }
    const w = Q.grips ? (i ? f : clamp(f * 2 - 1.1, 0, 1)) : f; if (w > .02) { aim(n + 'Arm', n + 'ForeArm', a(sg * .9, c * .85, q * .75), w); aim(n + 'ForeArm', n + 'Hand', a(sg * .5, c * .9 + .25, q * .9), w * .9); } // one hand lets go first
    if (joy > .01) { aim(n + 'Arm', n + 'ForeArm', a(sg * .5, 1, -.1 + .1 * Math.sin(now * 9 + i)), joy); aim(n + 'ForeArm', n + 'Hand', a(-sg * .05 + .15 * Math.sin(now * 9), 1, -.1), joy); }
    elbow(n);
  });
}
// ---------- something new to ride at every gate ----------
const mount = { t: 9, len: .42, q: {}, p: V(), h: new T.Quaternion(), z: 0 };
function dealRides(want = []) { // a new order every run, never the same one first twice in a row
  const first = mono, l = [...rides]; do { for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } } while (l[0] === first && !want.length); want.forEach((k, i) => { const j = l.findIndex(q => q.key === k); [l[i], l[j]] = [l[j], l[i]]; });
  l.forEach((q, i) => { q.st = i ? 'wait' : 'ride'; q.z = GATES[i].z; q.acc = q.sp0 = q.a = 0; q.o.visible = !i; q.o.quaternion.identity(); if (q.steer) q.steer.rotation.y = 0; }); mono = l[0]; mount.t = 9;
}
const beacon = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.75)'); x.fillStyle = g; x.fillRect(0, 0, 4, 64); const o = new T.Group(), M1 = (o1 = {}) => new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, depthWrite: false, side: T.DoubleSide, fog: false, ...o1 });
  o.add(new T.Mesh(new T.RingGeometry(.56, .64, 48).rotateX(-Math.PI / 2), M1({ opacity: .95 })), new T.Mesh(new T.CylinderGeometry(.6, .6, 1.1, 40, 1, true).translate(0, .55, 0), M1({ map: new T.CanvasTexture(c), opacity: .6 }))); o.visible = false; s.add(o); return o; })(); // a ring of light round the one that waits next
function stepRides() {
  let next = null; for (const q of rides) if (q.st === 'wait') { const d = H.z - q.z; q.o.visible = d > -7 && d < 130; q.o.position.set(deckX(q.z), deckY(q.z), q.z); if (d > -7 && (!next || q.z > next.z)) next = q; }
  beacon.visible = !!next?.o.visible; if (beacon.visible) { beacon.position.copy(next.o.position).y += .04; beacon.scale.setScalar(1 + .05 * Math.sin(now * 5)); }
  if (next && H.st === 'run' && !rag.on && H.z < next.z + .15 && H.z > next.z - 3) take(next);
}
function take(q) { // he hops over onto the new one, the old one rolls off the bridge
  m.updateMatrixWorld(true); for (const k in rest) mount.q[k] = B[k].quaternion.clone(); mount.p.copy(wp(B.Hips)).sub(m.position); mount.h.copy(wq(B.Hips)); mount.t = 0; mount.z = q.z;
  if (riding()) throwMono(V(0, .5, -H.sp * .45), V(-1, 0, 0)); mono = q; q.st = 'ride'; q.acc = 0; q.sp0 = H.sp; q.o.visible = true; if (H.y <= 0) { H.vy = 2.9 * Math.sqrt(grav); H.y = .01; } sfx('bell');
}
function mountPose(dt) {
  mount.t += dt; const e = T.MathUtils.smoothstep(mount.t, 0, mount.len); for (const k in mount.q) if (k !== 'Hips') B[k].quaternion.slerpQuaternions(mount.q[k], B[k].quaternion.clone(), e);
  const p = mount.p.clone().add(m.position).lerp(wp(B.Hips), e), h = mount.h.clone().slerp(wq(B.Hips), e); setHips(p, h); m.updateMatrixWorld(true);
  const z = lerp(mount.z, H.z, e), o = mono.o; o.position.lerp(V(deckX(z), deckY(z), z), 1 - e); o.updateMatrixWorld(true); // it stands still and then rolls off under him
}
// what he rode, on its own: a stiff body that bounces off the planks on its wheels, saddle and handlebar
const bq = new T.Quaternion();
// he does not let go of the saddle: it turns and falls with his hips until he hits something
function gripMono() { mono.st = 'held'; const q = wq(B.Hips).invert(); mono.hq = q.clone().multiply(mono.o.quaternion); mono.hp = mono.o.position.clone().sub(wp(B.Hips)).applyQuaternion(q); }
function holdMono() { if (mono.st !== 'held') return; if (H.st === 'down' && H.t > .9) return dropMono(); const q = wq(B.Hips); mono.o.quaternion.copy(q).multiply(mono.hq); mono.o.position.copy(mono.hp).applyQuaternion(q).add(rag.p[0]); mono.o.updateMatrixWorld(true); }
function dropMono() { if (mono.st === 'held') throwMono(V().copy(rag.p[0]).sub(rag.o[0]).multiplyScalar(120), V(rnd(-2, 2), 0, rnd(-2, 2))); }
function throwMono(vel, spin) { if (mono.st === 'loose') return; mono.st = 'loose'; mono.off = now; mono.p.copy(mono.com).applyMatrix4(mono.o.matrixWorld); mono.v.copy(vel).multiplyScalar(.8).add(V(rnd(-.5, .5), rnd(.2, .9), rnd(-.3, .3))); mono.w.copy(spin).multiplyScalar(.5).add(V(rnd(-1, 1), rnd(-1.5, 1.5), (Math.random() < .5 ? -1 : 1) * rnd(1, 2.5)));
  const x = mono.p.x - deckX(mono.p.z); mono.side = Math.abs(x) > .25 ? Math.sign(x) : Math.random() < .5 ? -1 : 1; mono.v.x = mono.side * Math.max(rnd(1.6, 2.4), mono.v.x * mono.side); mono.w.z = -mono.side * Math.abs(mono.w.z); } // it goes over the nearer edge
function stepMono(mono, dt) {
  if (mono.st !== 'loose') return; const { p, v, w, o, com: COM, spin: SPIN } = mono, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
  for (let k = 0; k < n; k++) {
    v.y -= 11 * grav * h; p.addScaledVector(v, h); const wl = w.length(); if (wl > 1e-4) o.quaternion.premultiply(bq.setFromAxisAngle(V().copy(w).divideScalar(wl), wl * h)).normalize(); let low = 0, touch = 0;
    for (const c of mono.hull) { const r = c.clone().sub(COM).applyQuaternion(o.quaternion), q = r.clone().add(p), g = deckY(q.z), deep = g + .02 - q.y; if (deep < 0 || deep > .35 || (q.z < 0 && q.z > -LEN && (gapAt(q.z) || Math.abs(q.x - deckX(q.z)) > CFG.deck * wide(q.z)))) continue; low = Math.max(low, deep); touch++;
      const u = V().crossVectors(w, r).add(v); if (u.y >= 0) continue; if (u.y < -1.6 && now - mono.clankAt > .15) { mono.clankAt = now; sfx('clank', clamp(-u.y / 5, .2, 1)); }
      const J = V(0, -u.y * 1.25, 0), fr = V(-u.x, 0, -u.z), fl = fr.length(); J.addScaledVector(fr, Math.min(1, .5 * J.y / Math.max(fl, 1e-4))); const rn = V().crossVectors(r, V(0, 1, 0)); J.multiplyScalar(.75 / (1 + rn.lengthSq() / SPIN)); v.add(J); w.addScaledVector(V().crossVectors(r, J), 1 / SPIN); }
    if (touch && p.z < 0 && p.z > -LEN) v.x += mono.side * 9 * h; // and does not stay on the planks
    p.y += low * .4; w.multiplyScalar(Math.exp(-(touch ? 2.5 : .2) * h)); w.clampLength(0, 14); if (touch) v.multiplyScalar(Math.exp(-.8 * h));
  }
  for (const [q] of mono.wheels) q.rotation.x -= 22 * Math.exp((mono.off - now) * .6) * dt; o.position.copy(COM).applyQuaternion(o.quaternion).negate().add(p); o.visible = p.y > deckY(p.z) - 90;
}
const headPos = () => rag.on ? rag.p[6].clone().lerp(rag.p[5], .35) : wp(B.Head).add(V(0, .1, 0));

// ---------- getting up: from his belly over hands and knees and one knee, from his back over sitting and a squat ----------
// Key poses are built once. Directions: x = out to his own side, y = up, z = backwards. hip: how far his hips are behind the spot where he will stand.
const KEYS = (() => {
  const both = (arm, fore, leg, shin, foot) => ({ Left: [arm, fore, leg, shin, foot], Right: [arm, fore, leg, shin, foot] }), fwd = [0, 0, -1];
  const P = {
    four: { pitch: 1.2, bend: .1, look: [0, .25, -1], hip: .5, ...both([.12, -1, -.12], [0, -1, -.05], [.12, -1, -.05], [0, -.12, 1], [0, -.6, .8]) },
    knee: { pitch: .5, bend: .2, look: [0, .1, -1], hip: .32, Left: [[.2, -.9, -.2], [0, -.9, -.5], [.05, -1, .12], [0, -.15, 1], [0, -1, -.2]], Right: [[.15, -.75, -.65], [-.1, -.55, -.75], [.1, -.12, -1], [0, -1, .06], fwd] },
    sit: { pitch: -.3, bend: .5, look: [0, .1, -1], hip: .55, ...both([.35, -.85, .45], [.05, -1, .1], [.2, .42, -1], [0, -1, -.25], [0, -.1, -1]) },
    squat: { pitch: .75, bend: .3, look: [0, .1, -1], hip: .28, ...both([.2, -.5, -.85], [-.1, -.5, -.85], [.25, -.05, -1], [0, -1, .42], fwd) },
    stand: { pitch: .04, bend: .06, look: [0, .05, -1], hip: .02, ...both([.22, -1, .05], [.03, -1, -.2], [.05, -1, -.06], [0, -1, .08], [.15, -.15, -1]) }, // straight legs, so that the blend into the running animation has nothing left to swing
  }, out = {};
  for (const n in P) { const k = P[n]; for (const b in rest) if (b !== 'Hips') B[b].quaternion.copy(rest[b]);
    const hq = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), -k.pitch).multiply(hipT); setHips(V(0, 0, 0), hq); m.updateMatrixWorld(true); turn('Spine', V(1, 0, 0), -k.bend); aim('Neck', 'HeadTop_End', V(0, 1, 0).add(V(...k.look).multiplyScalar(.45)).normalize());
    for (const [s1, sg] of [['Left', -1], ['Right', 1]]) k[s1].forEach((d, i) => { const [a, b] = [['Arm', 'ForeArm'], ['ForeArm', 'Hand'], ['UpLeg', 'Leg'], ['Leg', 'Foot'], ['Foot', 'ToeBase']][i]; aim(s1 + a, s1 + b, V(d[0] * sg, d[1], d[2]).normalize()); });
    m.updateMatrixWorld(true); let low = -.13; for (const [b, r1] of TOUCH) low = Math.min(low, wp(B[b]).y - r1);
    out[n] = { q: Object.fromEntries(Object.keys(rest).filter(b => b !== 'Hips').map(b => [b, B[b].quaternion.clone()])), h: hq, y: -low, hip: k.hip }; }
  return out;
})();
function startUp() {
  const p = rag.p, f = basisFwd(p), up = p[5].clone().sub(p[0]), prone = f.y < .15, d = prone ? up : up.negate(); d.y = 0; if (d.lengthSq() < 1e-4) d.set(0, 0, -1); d.normalize();
  const yaw = Math.atan2(-d.x, -d.z), hips = wp(B.Hips), k0 = KEYS[prone ? 'four' : 'sit'];
  H.from = { q: Object.fromEntries(Object.keys(k0.q).map(k => [k, B[k].quaternion.clone()])), p: hips, h: wq(B.Hips), yaw, keys: prone ? ['four', 'knee', 'stand'] : ['sit', 'squat', 'stand'] };
  H.z = Math.min(2.9, hips.z + d.z * k0.hip * .8); H.x = clamp(hips.x - deckX(H.z) + d.x * k0.hip * .5, -.7 * wide(H.z), .7 * wide(H.z));
  { const g = gapAt(H.z, -.3); if (g) H.z = H.z > (g.a + g.b) / 2 ? g.a + .45 : g.b - .45; } // stands up beside the gap, not in it
  H.last = now; H.vx = H.sp = 0; H.yaw = yaw; for (const k of ['lean', 'leanV', 'head', 'headV', 'body', 'bodyV']) H[k].set(0, 0, 0); H.st = 'up'; H.t = 0; rag.on = false;
}
function getUp(dt) {
  const F = H.from, t = clamp(H.t / CFG.getUp, 0, 1), ss = T.MathUtils.smoothstep; H.yaw = F.yaw * (1 - ss(t, .12, .92)); animate(dt, 0);
  const at = [0, .32, .6, .87, 1], k = t < at[1] ? 0 : t < at[2] ? 1 : t < at[3] ? 2 : 3, u = (t - at[k]) / (at[k + 1] - at[k]), e = lerp(u, u * u * (3 - 2 * u), .75), yq = new T.Quaternion().setFromAxisAngle(UP, H.yaw), ox = H.x + deckX(H.z), g = deckY(H.z);
  const key = i => { if (!i) return F; if (i === 4) return { q: null, p: wp(B.Hips), h: wq(B.Hips) }; const K = KEYS[F.keys[i - 1]]; return { q: K.q, p: V(0, 0, K.hip).applyQuaternion(yq).add(V(ox, g + K.y, H.z)), h: yq.clone().multiply(K.h) }; };
  const a = key(k), b = key(k + 1); for (const n in F.q) { const q0 = a.q[n].clone(); B[n].quaternion.copy(q0.slerp(b.q ? b.q[n] : B[n].quaternion, e)); }
  const p = a.p.clone().lerp(b.p, e), h = a.h.clone().slerp(b.h, e); setHips(p, h); m.updateMatrixWorld(true);
  let lift = Math.max(0, deckY(p.z) + .13 - p.y); for (const [n, r1] of TOUCH) { const q = wp(B[n]); lift = Math.max(lift, deckY(q.z) + r1 - q.y); } if (lift > .001 && t < .97) { p.y += lift * Math.min(1, (1 - t) * 8); setHips(p, h); } // nothing sinks into the planks
  if (t >= 1) { H.from = null; H.st = 'run'; H.yaw = 0; }
}

function restart(next, want) {
  layGaps(CFG.gaps);
  if (next !== undefined) { H.round = next % LOCATIONS.length; const l = setLocation(H.round, PREVIEW); polish(); grav = l.gravity; stage.style.setProperty('--c', l.css); }
  rag.on = false; Object.assign(H, { st: 'run', t: 0, z: 0, x: 0, vx: 0, sp: 0, last: -9, flail: 0, yaw: 0, y: 0, vy: 0, hitAt: -9, from: null, won: false }); for (const k of ['head', 'headV', 'body', 'bodyV', 'lean', 'leanV']) H[k].set(0, 0, 0); camCut = true; $('fade').style.opacity = 0; for (const f of fish) { f.st = 0; f.o.visible = false; } for (const f of hooks) { f.st = 0; f.o.visible = false; } car.st = 0; car.o.visible = false; dealRides(want);
  tags.clear(); tense = false; $('hud').classList.remove('tense'); msg('', ''); $('msg').className = '';
}
function msg(a, b, c = '') { $('mt').textContent = a; $('ms').textContent = b; $('msg').className = 'on ' + c; }
// he cannot stand any more: the ragdoll takes over with the speed and spin he has now. His feet were on the planks, so he goes down on the planks:
// he keeps the speed he has: nothing at the edge holds him back
function topple() { const both = riding() && H.x * H.vx > 0 && Math.abs(H.x + H.vx * .4) > CFG.deck * wide(H.z) && Math.random() < CFG.together; H.from = null; H.st = 'down'; H.t = 0; H.last = now; ragStart(V(H.vx * CFG.slide, H.y > 0 ? H.vy : .2, -H.sp * .7), V(H.leanV.z - 1.5, 0, -H.leanV.x * .3), both); H.y = H.vy = 0; }
// a foot or the wheels came down beside the planks: that leg goes down first, the body follows it
const GAP = []; // no planks under him
const FEET = [['LeftFoot', 13, 11], ['RightFoot', 14, 12]];
function voidStep() {
  if (H.y > .02 || H.z >= 0 || H.z <= -LEN) return null; if (!H.from && gapAt(H.z, .1)) return GAP;
  if (!riding() && !H.from) for (const f of FEET) { const p = wp(B[f[0]]), x = p.x - deckX(p.z); if (p.z < 0 && p.z > -LEN && p.y - deckY(p.z) < .15 && Math.abs(x) > CFG.deck * wide(p.z) + .04) return f; }
  return Math.abs(H.x) > CFG.deck * wide(H.z) + (riding() ? .03 : .12) ? FEET[H.x > 0 ? 1 : 0] : null; // the wheels or both feet have left the planks
}
function slip(f) {
  if (f === GAP) { const both = riding() && Math.random() < CFG.together; H.st = 'down'; H.t = 0; H.last = now; rag.gap = true; ragStart(V(H.vx * .5, Math.min(-2.2, H.vy), -H.sp * .3), V(-.6, 0, 0), both); H.y = H.vy = 0; return; } // straight down between the planks
  const [, foot, knee] = f;
  const sd = Math.sign(H.x) || 1, both = riding() && Math.random() < CFG.together; H.from = null; H.st = 'down'; H.t = 0; H.last = now; ragStart(V(H.vx * .6 + sd * .7, -.3, -H.sp * .55), V(0, 0, -sd * 1.5), both); H.y = H.vy = 0;
  rag.o[foot].y += 3.5 / 120; rag.o[knee].y += 2 / 120; rag.o[0].y += 1 / 120;
}
function goOff() { H.st = 'fall'; H.t = 0; H.gap = !!gapAt(rag.p[0].z, -.4) && Math.abs(rag.p[0].x - deckX(rag.p[0].z)) < wide(rag.p[0].z); H.killTxt = now - H.hitAt < 3 ? `${H.killer} ${H.how} him off` : 'He fell'; slow = calm ? 1 : .4; cry(4); live.fell(now - H.hitAt < 3 && H.killer !== WIND ? H.killer : ''); }
// On the far side he has won already (H.won). A gift breaks off his joy; once he stands still again he goes on with it. Thrown back onto the bridge he has to ride in again.
const atGoal = () => H.won && H.z <= -LEN - 2.5;
function disturb() { if (H.st !== 'finish') return; H.joyT = Math.max(1.8, H.t); H.st = 'run'; H.t = 3; H.flail = 0; H.sp = Math.min(H.sp, 1); $('msg').className = ''; }
function hit(f) {
  if (H.st === 'finish' && H.t < CFG.joy) disturb();
  if (shieldLeft > 0 && H.st !== 'fall' && !rag.on) { shieldHit = 1; sfx('ping'); splash(f.o.position, f.hv.clone().normalize().negate(), 5); return; }
  const v = f.hv, d = v.clone().normalize(), k0 = f.power, soft = Math.min(1, k0), dx = v.x * CFG.mass * k0, dz = -v.z * CFG.massZ * k0, tip = dx * (1 + (CFG.sway - 1) * clamp((1 - k0) / .9, 0, 1)); H.killer = f.user; H.hitAt = now; H.how = 'knocked'; U.hit.value = Math.min(1, U.hit.value + .15 * soft); sfx(f.hook ? 'punch' : 'slap', Math.sqrt(soft)); splash(f.o.position, d, Math.ceil(16 * Math.sqrt(soft)));
  if (H.st === 'finish' || H.st === 'swap') return; H.last = now; if (H.st !== 'fall') cry(f.hook ? 2 : 1);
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
  pick.forEach((f, i) => { f.power = 1 / pick.length; f.lead = !i; f.st = 1; f.t = -i * CFG.fishGap; f.d = d; f.user = user; f.o.visible = false; // waits until t reaches 0
    f.off.set(-push * (x + rnd(-.9, .9)), y + rnd(-.6, .6), -z + rnd(-1, 1)); f.w.set(rnd(-4, 4), rnd(-3, 3), rnd(-9, 9)); f.roll = rnd(0, 6); });
  return true;
}
const ZP = V(0, 0, 1), q1 = new T.Quaternion();
function stepFish(dt) {
  for (const f of fish) if (f.st === 1) { f.t += dt; if (f.t < 0) continue; if (!f.o.visible) { f.a.copy(headPos()).add(f.off); f.o.position.copy(f.a); f.o.visible = true; sfx('whoosh', .4); const P = V(), n = f.no = (f.no || 0) + 1; tags.add(f.user, () => f.no === n && (f.st === 1 || f.st === 2 && f.t < (f.lead ? 1.6 : .5)) ? P.copy(f.o.position).setY(f.o.position.y + (f.lead ? .3 : .05)) : null, f.lead ? { size: .25, hold: .5 } : { size: .17, face: true, hold: .2 }); }
    const u = Math.min(1, f.t / f.d), p = f.a.clone().lerp(headPos(), u); p.y += Math.sin(u * Math.PI) * 1.1; f.v.copy(p).sub(f.o.position).divideScalar(Math.max(dt, 1e-3)); f.o.position.copy(p); if (f.v.lengthSq() > .01) { f.o.quaternion.setFromUnitVectors(ZP, f.v.clone().normalize()); f.o.quaternion.multiply(q1.setFromAxisAngle(ZP, f.roll + f.t * 7)); f.o.rotateY(Math.sin(f.t * 40) * .25); }
    if (u >= 1) { f.st = 2; f.t = 0; f.hv = headPos().sub(f.a).divideScalar(f.d); f.hv.z += H.sp; hit(f); f.v.set(rnd(-2.6, 2.6), rnd(2.6, 4.6), -H.sp * .7 + rnd(-1.5, .8)); } }
  else if (f.st === 2) { f.t += dt; f.v.y -= 11 * grav * dt; f.o.position.addScaledVector(f.v, dt); const p = f.o.position, x = p.x - deckX(p.z), y = deckY(p.z) + .09;
    if ((Math.abs(x) < wide(p.z) && !gapAt(p.z) || p.z > 0 || p.z < -LEN) && p.y < y && p.y > y - .7 && f.v.y < 0) { p.y = y; const flop = f.t < 4; f.v.set(f.v.x * .5 + (flop ? rnd(-.5, .5) : 0), flop ? rnd(.7, 1.9) : 0, f.v.z * .45); f.w.set(0, rnd(-5, 5), flop ? rnd(-7, 7) : 0); const e = new T.Euler().setFromQuaternion(f.o.quaternion, 'YXZ'); f.o.rotation.set(0, e.y, Math.PI / 2 * (Math.random() < .5 ? 1 : -1), 'YXZ'); }
    f.o.rotateX(f.w.x * dt); f.o.rotateY(f.w.y * dt); f.o.rotateZ(f.w.z * dt); if (f.t > 9 || p.y < -38 - LIFT) { f.st = 0; f.o.visible = false; } }
}
// ---------- hooks: a boxing glove swings round from his front to the side of his head ----------
const gloveM = new T.MeshStandardMaterial({ color: 0xc8102e, roughness: .35, envMapIntensity: 1.5 }), cuffM = new T.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .7 });
const glove = () => { const g = new T.Group(), add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const q = new T.Mesh(geo, mat); q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.castShadow = true; q.frustumCulled = false; g.add(q); return q; }; // the fist points along +z
  add(new T.SphereGeometry(.2, 24, 18), gloveM, 0, 0, 0, 1, .95, 1.1); add(new T.SphereGeometry(.15, 20, 14), gloveM, 0, .01, -.15, 1, .9, 1.1); add(new T.CapsuleGeometry(.065, .13, 6, 12), gloveM, 0, .17, -.02).rotation.x = 1.3; add(new T.CylinderGeometry(.125, .145, .2, 24), cuffM, 0, 0, -.33).rotation.x = Math.PI / 2; g.visible = false; s.add(g); return g; };
const hooks = Array.from({ length: 4 }, () => ({ o: glove(), st: 0, t: 0, hv: V(), user: '', hook: true, power: CFG.hookPower }));
function throwHook(user) {
  const f = hooks.find(f => !f.st); if (!f) return false; f.st = 1; f.t = 0; f.user = user; f.push = pushSide(); f.o.visible = true;
  f.hv.set(f.push * rnd(2, 5.5) / rnd(.62, .85), 0, 0); sfx('whoosh'); { const P = V(); tags.add(user, () => f.st === 1 ? P.copy(f.o.position).setY(f.o.position.y + .34) : null, { size: .27, hold: 1.3 }); } return true; // sideways speed of a fish; hit() multiplies it by power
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

// ---------- shaking the bridge ----------
let shakeLeft = 0, shakeV = 0, shakeP = 0, shaker = '', creakAt = 0;
function stepShake(dt) {
  if (H.st === 'swap') shakeLeft = 0; if (shakeLeft > 0) { shakeLeft -= dt; if (now > creakAt) { creakAt = now + .48; sfx('creak'); } }
  U.shake.value += ((shakeLeft > 0 ? 1 : 0) - U.shake.value) * (1 - Math.exp(-(shakeLeft > 0 ? 4 : 2) * dt)); if (U.shake.value < .002) { U.shake.value = shakeV = 0; shakeP = 0; return; }
  if (shakeLeft > 0 && H.st === 'finish' && H.t > 1.8 && H.t < CFG.joy) disturb(); if (atGoal() && H.st === 'run' && !rag.on) { H.leanV.x += Math.sin(now * 8) * 9 * U.shake.value * dt; H.vx += Math.sin(now * 8) * 5 * U.shake.value * dt; if (shakeLeft > 0) H.last = now; } // the ground trembles as well
  const p = shakeX(H.z), v = clamp((p - shakeP) / Math.max(dt, 1e-3), -4, 4), a = clamp((v - shakeV) / Math.max(dt, 1e-3), -25, 25); shakeP = p; shakeV = v; // the planks jerk away under his shoes and his body stays behind
  if ((H.st === 'run' || H.st === 'up') && !rag.on && H.y <= 0) { H.leanV.x -= a * CFG.shakePush * dt; H.vx -= a * .1 * dt; if (shakeLeft > 0) { H.killer = shaker; H.hitAt = now; H.how = 'shook'; } }
}
// ---------- wind: a gust for every so many likes, and a restless wind over the last metres ----------
const WIND = 'The crowd', gusts = { n: 0, t: 0, dir: 1 }; let tense = false, beatAt = 0, windNow = 0;
const WN = 46, streaks = new T.InstancedMesh(new T.PlaneGeometry(1, .016), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, side: T.DoubleSide, depthWrite: false }), WN), ws = Array.from({ length: WN }, () => V(rnd(-5, 5), rnd(-.3, 3), rnd(-7, 2))); streaks.frustumCulled = false; streaks.visible = false; s.add(streaks);
function stepWind(dt) {
  if (gusts.n && gusts.t <= 0 && H.st === 'finish' && H.t > 1.8 && H.t < CFG.joy) disturb(); const up = (H.st === 'run' || H.st === 'up') && !rag.on, left = LEN + H.z; if (H.st === 'swap') gusts.n = gusts.t = 0;
  if (gusts.n && gusts.t <= 0 && up && H.t > 1.2) { gusts.n--; gusts.t = CFG.gustTime; gusts.dir = Math.random() < .5 ? -1 : 1; sfx('gust'); }
  let a = 0; if (gusts.t > 0) { gusts.t -= dt; a = gusts.dir * CFG.gust * Math.sin(clamp(gusts.t / CFG.gustTime, 0, 1) * Math.PI); if (up) { H.killer = WIND; H.how = 'blew'; H.hitAt = now; } }
  if (up && !H.won && left > 0 && left < CFG.lastMetres) { // everybody can see that he is about to make it
    if (!tense) { tense = true; $('hud').classList.add('tense'); msg('Last ' + CFG.lastMetres + ' m!', '', 'last'); lastMsg = now; }
    const k = 1 - left / CFG.lastMetres; a += CFG.lastWind * (.4 + .6 * k) * Math.sin(now * 1.7) * Math.sin(now * .63 + 1); if (now > beatAt) { beatAt = now + lerp(.95, .45, k); sfx('beat', .5 + .5 * k); }
  } else if (tense && (left <= 0 || H.st === 'fall')) { tense = false; $('hud').classList.remove('tense'); }
  if (up && autopilot && riding() && H.y <= 0) a += CFG.wander * (Math.sin(now * 1.13) + Math.sin(now * 2.31 + 2) * .8) * clamp(H.sp / 5, 0, 1);
  if (up && H.z < 0 && (left > 0 || H.won)) { H.vx += a * dt; H.leanV.x += a * .32 * dt; }
  windNow += (a - windNow) * (1 - Math.exp(-6 * dt)); const w = clamp((Math.abs(windNow) - .9) / 2.5, 0, 1); streaks.visible = w > .02; if (!streaks.visible) return; streaks.material.opacity = .6 * w;
  ws.forEach((q, i) => { q.x += Math.sign(windNow) * (11 + i % 7) * dt; if (Math.abs(q.x) > 5) q.set(-Math.sign(windNow) * 5, rnd(-.3, 3), rnd(-7, 2)); M4.makeScale(.5 + i % 5 * .22, 1, 1).setPosition(q.x, deckY(H.z + q.z) + q.y, H.z + q.z); streaks.setMatrixAt(i, M4); }); streaks.instanceMatrix.needsUpdate = true;
}
let lastMsg = 0, shieldLeft = 0, shieldHit = 0;
const bubble = new T.Mesh(new T.SphereGeometry(1, 40, 28), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 }, hit: { value: 0 } }, vertexShader: 'varying float f;void main(){vec4 p=modelViewMatrix*vec4(position,1.);f=1.-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float f;uniform float k,hit;void main(){gl_FragColor=vec4(mix(vec3(.12,.55,1.),vec3(.75,.95,1.),pow(f,5.)),min(.85,pow(f,3.)*.8+.05+hit*.16)*k);}' })); bubble.frustumCulled = false; bubble.visible = false; s.add(bubble);
function stepShield(dt) { // only counts down while he can use it
  const up = H.st === 'run' || H.st === 'up'; if (up && H.t > .5) shieldLeft = Math.max(0, shieldLeft - dt); shieldHit = Math.max(0, shieldHit - dt * 4); const u = bubble.material.uniforms, want = shieldLeft > 0 && up && !rag.on ? (shieldLeft < 2 ? .55 + .45 * Math.sin(now * 14) : 1) : 0; u.k.value += (want - u.k.value) * (1 - Math.exp(-10 * dt)); u.hit.value = shieldHit;
  bubble.visible = u.k.value > .01; if (bubble.visible) { bubble.position.copy(wp(B.Hips)).y += .12; bubble.scale.set(.78, 1.16, .78).multiplyScalar(1 + shieldHit * .05); }
}
// ---------- a car comes the other way ----------
const carQ = [], car = { ...makeCar(), st: 0, t: 0, z: 0, x: 0, y: 0, k: 1, v: 0, vx: 0, vy: 0, side: 1, user: '', hit: false }; car.o.visible = false; s.add(car.o); const polish = () => { for (const [a, k] of [...car.shiny, ...rides.flatMap(q => q.shiny)]) { a.envMap = s.environment; a.envMapIntensity = k; } }; // the sky of this location in the paint
function stepCar(dt) {
  if (!car.st) { const joy = H.st === 'finish' && H.t > 1.8 && H.t < CFG.joy - 2 || atGoal() && H.st === 'run'; if (!carQ.length || !joy && (H.st !== 'run' && H.st !== 'up' || H.st === 'run' && H.t < 1.2 || H.z < -LEN + 12)) return; Object.assign(car, { st: 1, t: 0, t0: now, z: joy ? H.z - 26 : Math.max(H.z - 42, -LEN - 4), x: 0, y: 0, v: CFG.carSpeed, vx: 0, vy: 0, user: carQ.shift(), hit: false }); car.k = wide(car.z < -LEN ? -LEN + 1 : car.z) * .98; car.o.rotation.set(0, 0, 0); car.o.visible = true; polish(); sfx('horn'); { const P = V(), t0 = car.t0; tags.add(car.user, () => car.st && car.t0 === t0 ? P.copy(car.o.position).setY(car.o.position.y + 1.75 * car.k) : null, { size: .42, far: 4, hold: .4 }); } }
  car.t += dt; const nose = 1.65 * car.k;
  if (car.st === 1) {
    if (car.hit) { car.v = Math.max(3, car.v - 11 * dt); car.vx += car.side * 7 * dt; car.x += car.vx * dt; } // it brakes, slews round and goes over the edge itself
    car.z += car.v * dt; car.y = deckY(car.z); const a = Math.atan2(deckY(car.z - .9) - deckY(car.z + .9), 1.8); car.o.rotation.set(a, car.side * Math.min(.9, Math.abs(car.x) * .7) * (car.hit ? 1 : 0), 0); car.dog.rotation.z = Math.sin(car.t * 9) * .08;
    const px = rag.on ? rag.p[0].x - deckX(rag.p[0].z) : H.x, pz = rag.on ? rag.p[0].z : H.z, py = rag.on ? rag.p[0].y - deckY(pz) : H.y;
    if (!car.hit && H.st !== 'fall' && H.st !== 'swap' && pz > car.z - nose && car.z + nose + .15 > pz && Math.abs(px) < .75 * car.k + .2 && py < 1.1) runOver();
    if (Math.abs(car.x) > 1.15 * car.k && car.z < 0 && car.z > -LEN) { car.st = 2; car.vy = 1; } else if (car.z > 9 || car.t > 9) { car.st = 0; car.o.visible = false; }
  } else { car.vy -= 13 * grav * dt; car.y += car.vy * dt; car.x += car.vx * dt; car.z += car.v * dt; car.o.rotation.z -= car.side * 1.7 * dt; car.o.rotation.x += .7 * dt; if (car.t > 9 || car.y < -70) { car.st = 0; car.o.visible = false; } }
  car.o.position.set(car.x + (car.st === 1 ? deckX(car.z) : 0), car.y, car.z); car.o.scale.setScalar(car.k); for (const w of car.wheels) w.rotation.x += car.v / .29 * dt;
}
function runOver() {
  disturb();
  car.hit = true; car.side = Math.random() < .5 ? -1 : 1; H.killer = car.user; H.how = 'drove'; H.hitAt = H.last = now; U.hit.value = 1; sfx('crash'); cry(3);
  const side = (Math.random() < .5 ? -1 : 1) * rnd(.15, 1) * CFG.carSide, v = V(side, rnd(4, 4.8), CFG.carThrow), spin = V(rnd(-5, -2.5), rnd(-2, 2), -side * .6); if (H.from) { H.from = null; }
  H.st = 'down'; H.t = 0; ragStart(v, spin); rag.blast = 1.1; H.y = H.vy = H.vx = H.sp = 0; splash(rag.p[5], V(0, .5, 1), 20); car.side = side > 0 ? -1 : 1;
}
// ---------- confetti at the finish ----------
const CN = 150, conf = new T.InstancedMesh(new T.PlaneGeometry(.09, .14), new T.MeshBasicMaterial({ side: T.DoubleSide }), CN), cf = Array.from({ length: CN }, () => ({ p: V(0, -99, 0), v: V(), a: V(rnd(0, 6), rnd(0, 6), rnd(0, 6)), w: V(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), t: 9 })); conf.frustumCulled = false; conf.visible = false; s.add(conf);
{ const c = new T.Color(); cf.forEach((_, i) => conf.setColorAt(i, c.set([0xff2d55, 0xffc629, 0x25f4ee, 0x7c5cff, 0x4cd964, 0xffffff][i % 6]))); }
const cq = new T.Quaternion(), ce = new T.Euler(), cs1 = V(); let ci = 0;
function popConfetti(n) { for (const sd of [-1, 1]) for (let i = 0; i < n / 2; i++) { const q = cf[ci = (ci + 1) % CN]; q.p.set(H.x + sd * 1.7, deckY(H.z) + .3, H.z + rnd(-.5, .5)); q.v.set(-sd * rnd(.3, 2.6), rnd(5, 8.5), rnd(-.6, 2.2)); q.t = 0; } conf.visible = true; }
function stepConfetti(dt) { if (!conf.visible) return; let on = false; cf.forEach((q, i) => { q.t += dt; if (q.t < 4) on = true; q.v.y -= 7 * dt; q.v.multiplyScalar(Math.exp(-1.1 * dt)); q.p.addScaledVector(q.v, dt); q.a.addScaledVector(q.w, dt); M4.compose(q.p, cq.setFromEuler(ce.set(q.a.x, q.a.y, q.a.z)), cs1.setScalar(clamp((4 - q.t) * 2, 0, 1))); conf.setMatrixAt(i, M4); }); conf.instanceMatrix.needsUpdate = true; conf.visible = on; }

// ---------- gifts API: window.gift({user, gift:'rose', count}) ----------
const PLAYERS = ['Kate', 'Max_88', 'Luna', 'Oleh', 'Mia.star', 'DonutKing', 'Sofi', 'Big Tom', 'Zoe', 'Artem']; // made-up viewers for the test buttons
const ICON = giftIcons(), live = window.live = makeLive({ gifts: GIFTS, icon: k => ICON[k], likesPerGust: CFG.likesPerGust, bigGift: CFG.bigGift, store: !PREVIEW && (!!qs.get('ws') || qs.has('live') && qs.get('live') !== 'test'), on: {
  gift(user, G, n) {
    if (CFG.rude) rude(G.icon);
    if (G.cars) for (let i = 0; i < n * G.cars && carQ.length < 10; i++) carQ.push(user); if (G.hooks) dq.push({ user, n: Math.min(n * G.hooks, 50) }); if (G.shake) { shakeLeft = Math.min(15, Math.max(0, shakeLeft) + n * G.shake * CFG.shakeTime); shaker = user; const P = V(), end = now + CFG.shakeTime; tags.add(user, () => now < end && H.st !== 'swap' ? P.copy(headPos()).setY(headPos().y + .55) : null, { size: .25, hold: .3 }); }
    if (G.fish) { queue.push({ user, n: n * G.fish }); qn += n * G.fish; } rate = Math.max(CFG.minRate, qn / CFG.burstSeconds); if (n * G.coins >= CFG.bigGift) { sfx('fanfare'); if (!G.cars) closeUp(1.2); }
  },
  gust(n) { gusts.n = Math.min(3, gusts.n + n); }, shield() { shieldLeft = Math.min(20, shieldLeft + CFG.shieldTime); sfx('shield'); },
} });
const tags = makeTags(s, cam, live.picture); window.gift = live.gift;
// ?live: the program in tiktok/ serves the game and sends the events of the stream
if (qs.has('live')) new EventSource('/events').onmessage = e => { try { live.event(JSON.parse(e.data)); } catch (x) { console.warn('live event: ' + x.message); } };
// ?ws=ws://localhost:PORT: gifts, likes and follows as JSON, see live.js
if (qs.get('ws')) { const go = () => { const w = new WebSocket(qs.get('ws')); w.onmessage = e => { try { live.event(JSON.parse(e.data)); } catch (x) { console.warn('live event: ' + x.message); } }; w.onclose = () => setTimeout(go, 2000); }; go(); }

// ---------- controls: the player or the autopilot fills in the same three values ----------
// ctl.x: -1 left .. 1 right, ctl.y: 1 run forward .. -1 back, ctl.jump: true once
const ctl = { x: 0, y: 0, jump: false }, keys = new Set(), stick = { id: null, x0: 0, y0: 0, x: 0, y: 0, t: 0, moved: false };
let autopilot = PREVIEW || qs.has('stream') || (TEST && !qs.has('manual'));
const KEY = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (KEY[e.code]) { keys.add(e.code); e.preventDefault(); } else if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { if (!e.repeat) ctl.jump = true; e.preventDefault(); } });
addEventListener('keyup', e => keys.delete(e.code)); const letGo = () => { keys.clear(); stick.id = null; stick.x = stick.y = 0; $('stick').className = ''; }; addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => document.hidden && letGo());
{ const c = $('c'), knob = $('stick').firstElementChild, R = 46;
  c.addEventListener('pointerdown', e => { if (stick.id !== null) { ctl.jump = true; return; } window.focus(); c.setPointerCapture(e.pointerId); const b = stage.getBoundingClientRect(); Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0, t: performance.now(), moved: false }); $('stick').style.left = e.clientX - b.left + 'px'; $('stick').style.top = e.clientY - b.top + 'px'; knob.style.transform = ''; $('stick').className = 'on'; });
  c.addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; let x = (e.clientX - stick.x0) / R, y = (e.clientY - stick.y0) / R; const l = Math.hypot(x, y); if (l > .25) stick.moved = true; if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * R}px,${y * R}px)`; const dead = v => Math.abs(v) < .22 ? 0 : v; stick.x = dead(x); stick.y = -dead(y); });
  const up = e => { if (e.pointerId !== stick.id) return; if (!stick.moved && e.type === 'pointerup' && performance.now() - stick.t < 300) ctl.jump = true; stick.id = null; stick.x = stick.y = 0; $('stick').className = ''; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); }
// The bot plays with the same arrow keys as a person, and about as well as one. Each key is either down or up. It steers in taps: presses a key for about as long
// as seems right, lets go, looks what came of it, corrects again. It notices a blow late, flinches from what flies at it, gets nervous after a blow and over the last
// metres, takes another line when bored, stops to read the chat, wiggles and hops for fun.
const press = { l: 0, r: 0, f: 1, b: 0 }, mind = { think: 0, seen: -9, ready: 0, wrong: 0, careful: true, lane: 0, laneAt: 0, rest: 0, restAt: 0, hopAt: 0, hops: 0, wake: 0, st: '', key: 0, until: 0, next: 0, nerve: 0, tapAt: 0, tap: 1, idle: 0, idleAt: 0, saw: 0, flinch: 0, brake: 0, seq: [], gap: .1, move: false };
// the side the next blow comes from: -1 left, 1 right, 0 nothing in sight
function threat() { const g = hooks.find(f => f.st === 1); if (g) return -g.push; let n = 0; for (const f of fish) if (f.st === 1 && f.t > 0) n += Math.sign(f.off.x); return Math.sign(n); }
function bot() {
  const M = mind, w = wide(H.z), some = p => Math.random() < p; ctl.jump = false;
  if (M.think > now + 2 || H.st !== M.st && H.st === 'run' && H.t < .1 && H.z > -.5) { // a new run: a moment before the finger finds the key
    Object.assign(M, { think: 0, ready: now, lane: 0, key: 0, until: 0, next: now + .5, nerve: 0, idle: 0, brake: 0, flinch: 0, hops: 0, seq: [], laneAt: now + rnd(1.5, 4), restAt: now + rnd(5, 12), idleAt: now + rnd(22, 55), hopAt: now + rnd(7, 20), wake: now + (some(.25) ? rnd(.9, 1.7) : rnd(.2, .8)) });
    if (some(.4)) { const d = some(.5) ? 1 : -1; for (let i = 0, n = 2 + Math.random() * 3 | 0; i < n; i++) M.seq.push([i % 2 ? -d : d, rnd(.07, .13), rnd(.05, .12)]); M.next = now + rnd(.1, .5); } // tries the keys: left, right, left
  }
  if (H.st === 'up' && M.st !== 'up') { M.wake = now + rnd(.3, 1.1); M.nerve = 1; M.seq = []; } M.st = H.st; // picks himself up first
  if (H.last !== M.seen) { if (H.last - M.seen > .6) { M.ready = H.last + .16 + .3 * Math.random() ** 2 + (now < M.idle ? .25 : 0); if (M.saw && M.brace) M.ready = H.last + rnd(.02, .14); M.wrong = !(M.saw && M.brace) && some(.12) ? M.ready + rnd(.1, .22) : 0; M.careful = some(.75); M.idle = 0; M.seq = []; } M.seen = H.last; M.nerve = 1; } // only the first blow of a series surprises him
  const left = LEN + H.z, final = left < CFG.lastMetres && left > 0; M.nerve = Math.max(final ? .45 : 0, M.nerve - (now - (M.was ?? now)) * .3); M.was = now;
  if (M.key && now >= M.until) { M.key = 0; M.next = now + (gusts.t > 0 ? rnd(.03, .12) : M.seq.length ? M.gap : rnd(.12, .42) * (1 - .5 * M.nerve)); } // lets go and looks where that took him
  if (now >= M.think) {
    M.think = now + rnd(.05, .14); const L = H.lean.x + H.leanV.x * .12, tip = Math.hypot(H.lean.x, H.lean.z), calmNow = tip < .12 && now - H.last > 1.5 && U.shake.value < .1 && gusts.t <= 0;
    const stop = H.x + H.vx / CFG.grip, room = CFG.edge * w - Math.abs(stop), near = room < .16 * w; // where he will come to rest
    const ahead = rides.some(q => q.st === 'wait' && H.z - q.z > 0 && H.z - q.z < 9); if (ahead) { M.lane = 0; M.laneAt = now + .5; } // lines up with what waits at the gate
    if (now > M.laneAt) { const wild = calmNow && !final && some(.3); M.lane = rnd(-1, 1) * (wild ? .46 : .3) * w * (1 - .6 * M.nerve); M.laneAt = now + (wild ? rnd(.7, 1.8) : rnd(1.5, 5)); M.move = true; } // rides a little left, a little right
    if (now > M.restAt) { M.rest = now + rnd(.1, .45); M.restAt = now + rnd(4, 12); } if (now > M.idleAt) { if (calmNow && !final && !near) M.idle = now + rnd(.7, 1.9); M.idleAt = now + rnd(28, 70); }
    if (now >= M.ready) {
      if (Math.abs(L) > .16 && (room > CFG.room * w || L * stop < 0)) { M.seq = []; M.key = Math.sign(L) * (now < M.wrong && room > .25 ? -1 : 1); M.until = M.think + .03; } // loses his balance and has room to step under himself
      else if (near && M.key !== -Math.sign(stop) || now >= M.next && !M.key) { // steers
        if (near) M.seq = []; const go = M.seq.shift(); if (go) { M.key = go[0]; M.until = now + go[1]; M.gap = go[2]; } else {
          const off = stop - (calmNow ? M.lane : 0), lazy = (M.move ? .07 : .12 + .06 * (1 - M.nerve)) * w, windy = gusts.t > 0; M.key = 0; if (Math.abs(off) < lazy) M.move = false;
          if (Math.abs(off) > lazy || near) { const back = -Math.sign(near ? stop : off); M.key = back * (now < M.wrong && room > .25 ? -1 : 1); M.until = now + clamp(Math.abs(off) / CFG.walk * rnd(.65, 1.3 + .25 * M.nerve), .05, .5); if (windy) { M.until = now + rnd(.25, .5); } } // too short or too long, never exact
          else M.next = now + rnd(.05, .2);
        } }
      // sees fish or a glove coming: steers a little towards it, against the blow. Not when that side has no planks left, and sometimes too late
      const from = threat(); if (from && !M.saw) { M.braceAt = now + rnd(.05, .2); M.brace = some(CFG.brace); if (M.brace) M.idle = M.rest = 0; if (calmNow && some(.15)) M.brake = now + rnd(.2, .5); } M.saw = from;
      if (from && M.brace && now >= M.braceAt && !(M.key && M.key === from) && Math.abs(L) < .3 && stop * from < CFG.braceRoom * w - .1) { M.seq = []; M.key = from; M.until = now + rnd(.1, .22); M.braceAt = M.until + rnd(.03, .14); }
      // forward: held down while all is well, in taps when he is nervous
      if (now > M.tapAt) { M.tap = M.tap && M.nerve > .3 && !final && some(.55 * M.nerve) ? 0 : 1; M.tapAt = now + (M.tap ? rnd(.25, .8) : rnd(.08, .25)); }
      const shaky = M.careful && tip > .34 || room < .04; press.f = shaky || now < M.wake || now < M.brake || now < M.idle || now < M.rest && calmNow || !M.tap ? 0 : 1; press.b = shaky && H.lean.z < -.3 ? 1 : 0;
      const gap = car.st === 1 && !car.hit ? H.z - car.z : 99; if (gap < 20 && gap > 0 && H.st === 'run') { press.f = 0; press.b = 1; M.idle = 0; if (gap < 6 && M.scared !== car.user + car.t0) { M.scared = car.user + car.t0; if (some(.5)) ctl.jump = true; } }
      if (now > M.hopAt) { const gate = Math.abs(-H.z / SPAN - Math.round(-H.z / SPAN)) * SPAN; if (calmNow && H.st === 'run' && H.y <= 0 && Math.abs(stop) < .25 * w && gate > 6 && !qn && !dq.length) { ctl.jump = true; M.hops = M.hops ? M.hops - 1 : some(.3) ? 1 + (Math.random() * 2 | 0) : 0; M.hopAt = now + (M.hops ? rnd(.75, 1) : rnd(10, 28)); } else { M.hopAt = now + .5; M.hops = 0; } } // once in a while two or three hops in a row
    }
  }
  // a gap ahead: takes a run-up, jumps when the edge is close, now and then a moment too late
  const g = GAPS.find(g => g.b < H.z + .1 && H.z - g.a < 12), d = g ? H.z - g.a : 99, air = 2 * CFG.hop / 13 / Math.sqrt(grav), need = g ? g.a - g.b + .45 : 0, full = SPEED * (riding() ? 1 : CFG.foot);
  if (g && H.st === 'run' && !atGoal()) {
    if (M.gap !== g) { M.gap = g; M.late = some(CFG.gapMiss); M.leap = rnd(.45, 1.25); M.run = false; } M.hopAt = Math.max(M.hopAt, now + 1); M.idle = 0; M.rest = 0;
    const flies = H.sp * air > Math.max(0, d) + need, gapNow = car.st === 1 && !car.hit && H.z - car.z > 0 && H.z - car.z < 20;
    if (H.y <= 0) { if (d < 1.5 && !flies && !M.late) M.run = true; if (M.run && (d > 3.4 || H.sp > .8 * full && flies)) M.run = false;
      if (M.run) { press.f = 0; press.b = 1; } else if (!gapNow && d < 7 && now >= M.ready) { press.f = 1; press.b = 0; }
      if (!M.run && !M.late && flies && d < M.leap && d > -.1) ctl.jump = true; if (gapNow && d < 1.2 && d > 0) { press.f = 0; press.b = 1; } }
    else if (d < 1 && H.z > g.b - .3) { press.f = 1; press.b = 0; }
  }
  press.l = M.key < 0 ? 1 : 0; press.r = M.key > 0 ? 1 : 0; ctl.x = press.r - press.l; ctl.y = press.f - press.b;
}
function player() { const on = k => { for (const c of keys) if (KEY[c] === k) return 1; return 0; }; ctl.x = clamp(on('r') - on('l') + stick.x, -1, 1); ctl.y = clamp(on('f') - on('b') + stick.y, -1, 1); if (ctl.x || ctl.y || ctl.jump) $('hint').className = 'off'; }

// ---------- camera: fixed angle, only travels along the bridge; stands still when he finishes, swings out to the side and follows him when he falls ----------
let camCut = true, cz = 0, pull = 0; const flat = z => { let a = 0; for (let i = -3; i <= 3; i++) a += sag(z + i * 3); return a / 7; };
const eye = V(), look = V(), baseQ = new T.Quaternion(), rockAt = (x, z) => { let h = -99; for (const c of crags) if (Math.abs(x) < c.half && Math.abs(z - c.z) < c.half) h = Math.max(h, c.f(x, z - c.z)); return h; };
function fallCamera(dt) {
  if (H.t < .05) look.copy(rag.p[0]); else look.lerp(rag.p[0], 1 - Math.exp(-14 * dt));
  const ss = T.MathUtils.smoothstep, k = ss(H.t, .1, .9), kx = ss(H.t, .05, .6); // sideways first, so that it clears the planks
  eye.set(look.x + rag.side * 5, look.y + 2, look.z + 3.2); eye.y = Math.max(eye.y, rockAt(eye.x, eye.z) + 1.2);
  baseQ.copy(cam.quaternion); eye.set(lerp(cam.position.x, eye.x, kx), lerp(cam.position.y, eye.y, k), lerp(cam.position.z, eye.z, k)); cam.position.copy(eye);
  cam.lookAt(look.x, look.y + .5, look.z); cam.quaternion.slerpQuaternions(baseQ, cam.quaternion.clone(), ss(H.t, .05, .7));
}
let zoomT = 0, zoomK = 0; const closeUp = t => { zoomT = Math.max(zoomT, t); };
function camera(dt) {
  if (camCut) { cz = H.z; camCut = false; } else if (H.st !== 'fall' && H.st !== 'swap' && !(H.st === 'finish' && H.sp < .5)) cz = lerp(cz, atGoal() && H.st !== 'finish' ? Math.min(H.z, -LEN - 4.7) : H.z, 1 - Math.exp(-12 * dt)); // not behind the gate, its banner would fill the picture
  { const flung = H.st === 'down' && H.how === 'drove' && H.t < 2.2; pull = H.st === 'swap' || H.t < .02 && H.st === 'run' ? 0 : pull + ((flung ? 1 : 0) - pull) * (1 - Math.exp(-(flung ? 9 : 1.6) * dt)); } // steps back when the car throws him at the camera
  cam.position.set(.35, flat(cz) + 2.55 + pull * 1.1, cz + 4.1 + pull * 5.5); cam.rotation.set(-.2, .05, 0);
  if (car.st === 1 && !car.hit && (H.st === 'run' || H.st === 'finish') && H.z - car.z > 0 && H.z - car.z < 13) closeUp(.06); // the last moment before the car
  zoomT = Math.max(0, zoomT - dt); zoomK += ((zoomT > 0 && !rag.on ? 1 : 0) - zoomK) * (1 - Math.exp(-(zoomT > 0 && !rag.on ? 7 : 4) * dt));
  if (zoomK > .01 && H.st !== 'fall' && H.st !== 'swap') { baseQ.copy(cam.quaternion); const k = zoomK * zoomK * (3 - 2 * zoomK) * (calm ? .6 : 1), x = H.x + deckX(H.z), y = deckY(H.z); eye.set(x + 1.5, y + 1.75, H.z + 2.5); cam.position.lerp(eye, k); cam.lookAt(x - .1, y + 1.25, H.z - 1.2); cam.quaternion.slerpQuaternions(baseQ, cam.quaternion.clone(), k); }
  if (H.st === 'fall' && rag.on) fallCamera(dt);
}

// ---------- update ----------
function update(real) {
  slow = zoomT > 0 && !rag.on && H.st !== 'fall' ? Math.max(.3, slow - real * 5) : Math.min(1, slow + real * (H.st === 'fall' ? .5 : 2)); const dt = real * slow; now += dt; H.t += dt; U.t.value = now; U.pz.value = H.z; U.hit.value = Math.max(0, U.hit.value - dt * 1.6); stepShake(dt); stepCar(dt); for (const q of rides) stepMono(q, dt); stepConfetti(dt); stepWind(dt); stepShield(dt);
  const playing = !(H.st === 'finish' && (H.t < 1.8 || H.t > CFG.joy - .8)) && H.st !== 'swap' && !(H.st === 'fall' && H.t > 1.2);
  if (qn && playing && !(H.st === 'run' && H.t < 1.2)) { qt += dt * rate; while (qt >= 1 && qn) { qt--; if (!throwFish(queue[0].user)) break; qn--; if (!--queue[0].n) queue.shift(); } } else qt = .99; if (!qn) rate = CFG.minRate;
  dt0 -= dt; if (dq.length && playing && dt0 <= 0 && !(H.st === 'run' && H.t < 1.2) && throwHook(dq[0].user)) { dt0 = CFG.hookGap; if (!--dq[0].n) dq.shift(); }
  if (H.y > 0 && !rag.on) { H.vy -= 13 * grav * dt; H.y += H.vy * dt; if (H.y <= 0) { H.y = H.vy = 0; H.bodyV.z -= 3; sfx('land'); } }
  for (const [a, v, k, c] of [[H.head, H.headV, 150, 11], [H.body, H.bodyV, 90, 8]]) { v.addScaledVector(a, -k * dt).multiplyScalar(Math.exp(-c * dt)); a.addScaledVector(v, dt); a.clampScalar(-1.1, 1.1); }
  H.flail = Math.max(H.st === 'run' ? clamp((Math.abs(H.x) - .5 * wide(H.z)) * 3, 0, .8) : 0, H.st === 'run' ? clamp(H.lean.length() * 3 - .25, 0, 1) : 0, H.flail - dt * 2); // windmills his arms when he is losing it
  if (H.st === 'run' || H.st === 'up') {
    if (autopilot) bot(); else player(); if (atGoal()) { ctl.y = H.z > -LEN - 5.6 ? .4 : 0; ctl.jump = false; if (Math.abs(H.lean.x) < .16) ctl.x = 0; } // has won: keeps his balance and steps clear of the gate
    { const want = H.from ? 0 : SPEED * (riding() ? 1 : CFG.foot) * (ctl.y < 0 ? ctl.y * CFG.back : ctl.y), a = (H.st === 'up' ? 5 : Math.abs(want) < .1 ? 16 : 9) * dt; H.sp += clamp(want - H.sp, -Math.max(a, 16 * dt * (H.sp > want && want >= 0)), a); H.z -= H.sp * dt; if (H.z > 3) { H.z = 3; H.sp = Math.max(0, H.sp); }
      if (ctl.jump && H.y <= 0 && H.st === 'run') { H.vy = CFG.hop * Math.sqrt(grav); H.y = .01; H.jl = -(H.jl || 1); } ctl.jump = false;
      const mv = !H.from && !atGoal() && (riding() || Math.hypot(ctl.x * CFG.walk, want) > .4), yaw = riding() ? Math.atan2(-H.vx, Math.max(Math.abs(H.sp), 3.5)) : Math.atan2(-ctl.x * CFG.walk, want || .01); if (mv) { let d = yaw - H.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); H.yaw += d * (1 - Math.exp(-9 * dt)); } } // faces where he runs; on the unicycle he rolls back without turning round
    stepRides();
    { const tgt = H.from ? 0 : ctl.x * CFG.walk, air = H.y > .05, onB = H.z < 0 && H.z > -LEN, edge = CFG.edge * wide(H.z);
      H.vx = tgt + (H.vx - tgt) * Math.exp(-CFG.grip * dt); H.x += H.vx * dt; if (!onB) { const e = atGoal() ? 1.8 : edge; H.x = clamp(H.x, -e, e); }
      const hold = Math.abs(H.x) > edge - .06 ? .12 : .28, L = H.lean, W = H.leanV; // his muscles can only correct so much, less at the edge of the planks
      for (const k of ['x', 'z']) { const out = k === 'x' && L.x * H.x > 0 ? hold : .28; W[k] += (-40 * clamp(L[k], -out, out) + 14 * L[k] - (air ? 1 : 4) * W[k]) * dt; W[k] = clamp(W[k], -8, 8); L[k] = clamp(L[k] + W[k] * dt, -1.1, 1.1); }
      if (!air && ctl.x * L.x > 0) W.x -= ctl.x * CFG.step * Math.min(1, Math.abs(L.x) * 5) * dt;
      runPosts(); if (rag.on) { /* the post has knocked him down */ }
      else if ((onB || atGoal()) && Math.hypot(L.x, L.z) > CFG.topple) topple(); else if (onB) { const f = voidStep(); if (f) slip(f); } else if (!atGoal()) { const q = Math.exp(-8 * dt); L.multiplyScalar(q); W.multiplyScalar(q); } }
    if (H.st === 'run' && $('msg').className.includes('intro') && H.t > 2.2 || $('msg').className.includes('last') && now - lastMsg > 2) $('msg').className = '';
    if (rag.on) ragPose(); else if (H.from) getUp(dt);
    else animate(dt, clamp(Math.hypot(H.sp, H.st === 'finish' ? 0 : ctl.x * CFG.walk * 1.3) / 3, 0, 1));
    if (!rag.on && !H.from && atGoal()) { if (now - H.last > .8 && H.z < -LEN - 5.4 && H.lean.length() < .12 && H.y <= 0 && gusts.t <= 0 && !(car.st === 1 && !car.hit)) { H.st = 'finish'; H.t = now - H.wonAt > CFG.joy + 25 ? CFG.joy : H.joyT; } } // not for ever, even if the gifts never stop
    else if (!rag.on && !H.from && H.z <= -LEN - 2.5) { H.st = 'finish'; H.t = 0; H.from = null; H.won = true; H.wonAt = now; H.joyT = 1.8; live.finished(); const n = (H.round + 1) % LOCATIONS.length; msg('Finish!', `Next: ${LOCATIONS[n].name}`, 'win'); sfx('win'); popConfetti(70); }
  } else if (H.st === 'down' || H.st === 'fall') {
    if (H.st === 'down') H.z = lerp(H.z, rag.p[0].z, 1 - Math.exp(-8 * dt)); 
    rag.acc += dt; while (rag.acc > 1 / 120) { ragStep(); rag.acc -= 1 / 120; } m.updateMatrixWorld(true); ragPose(); holdMono(); if (H.st === 'down' && H.t > 4 && rag.p[0].y < deckY(rag.p[0].z) - .12) rag.over = true; if (H.st === 'down' && rag.over) goOff();
    if (H.st === 'down' && H.t > 1.5 && now - H.last > .6 && !rag.over && rag.p[0].y - deckY(rag.p[0].z) < .9 && rag.p[0].y - deckY(rag.p[0].z) > -.12) { const x = rag.p[0].x - deckX(rag.p[0].z); if (rag.p[0].z < 0 && rag.p[0].z > -LEN && gapAt(rag.p[0].z, .15)) rag.over = true; else if (rag.p[0].z < 0 && rag.p[0].z > -LEN && Math.abs(x) > CFG.deck * wide(rag.p[0].z) - .08) for (const q of rag.o) q.x -= Math.sign(x) * 14 * dt / 120; else startUp(); } // hangs over the edge: slides off
    if (H.st === 'fall') { if (H.t > .7 && !/^Fell/.test($('mt').textContent)) msg(H.gap ? 'Fell through!' : 'Fell off!', `${H.killTxt} at ${Math.round(-H.z)} m`, 'intro'); if (H.t > 2) $('fade').style.opacity = clamp((H.t - 2) / .6, 0, 1); if (H.t > 3) { restart(H.round + 1); animate(0, 0); } }
  } else if (H.st === 'finish') {
    H.sp = Math.max(0, H.sp - dt * 7); H.z -= H.sp * dt; H.x *= Math.exp(-3 * dt); H.lean.multiplyScalar(Math.exp(-8 * dt)); H.leanV.set(0, 0, 0); H.yaw = lerp(H.yaw, Math.PI * ((riding() ? 3 * T.MathUtils.smoothstep(H.t, .5, 1.6) : T.MathUtils.smoothstep(H.t, .7, 1.4)) + 2 * T.MathUtils.smoothstep(H.t, 4.3, 5.4) - 2 * T.MathUtils.smoothstep(H.t, 7.3, 8.4)), 1 - Math.exp(-14 * dt)); H.flail = H.t > 1.3 ? .9 : 0; if (H.t > 1.5 && H.t < CFG.joy - .6 && H.y <= 0 && H.sp < .5 && now > (H.joyAt || 0)) { H.joyAt = now + (Math.random() < .3 ? rnd(.9, 1.3) : 0); if (Math.random() < .45) cry(5); H.y = .01; H.vy = 2.9 * Math.sqrt(grav); popConfetti(34); } // jumps for joy
    animate(dt, clamp(Math.hypot(H.sp, H.st === 'finish' ? 0 : ctl.x * CFG.walk * 1.3) / 3, 0, 1)); // turns round and cheers at the camera
    if (H.t > CFG.joy) $('fade').style.opacity = clamp((H.t - CFG.joy) / .6, 0, 1); if (H.t > CFG.joy + .8) { H.st = 'swap'; H.t = 0; }
  } else { restart(H.round + 1); animate(0, 0); }
  stepFish(dt); stepHooks(dt); stepDrops(dt); placeSpot(); if (!trailer?.camera()) camera(real); tags.step(dt, H.sp); const f = rag.on ? rag.p[0].clone() : V(H.x, deckY(H.z), H.z - 2); follow(cam, f, dt); hud(); 
}
let lastH = -1; function hud() {
  const d = clamp(-H.z / LEN, 0, 1), c = Math.round(d * LEN); if (c === lastH) return; lastH = c;
  $('bar').style.width = d * 100 + '%'; $('man').style.left = d * 100 + '%'; $('dist').textContent = tense ? `${LEN - c} m left` : c + ' m';
}

// ---------- sound (synthesised, starts after a click; stream build may autoplay) ----------
let ac, nb, out, music, muted = false; try { muted = localStorage.getItem('muted') === '1'; } catch { }
const audio = () => { if (ac) return; try { ac = new AudioContext(); } catch { return; } out = ac.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ac.destination); music = makeMusic(ac, out, { volume: CFG.musicVolume, fade: CFG.musicFade }); nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); n.buffer = nb; n.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .07; l.frequency.value = .13; lg.gain.value = .035; l.connect(lg).connect(g.gain); n.connect(f).connect(g).connect(out); n.start(); l.start(); };
function noise(f0, f1, t, v, type = 'bandpass') { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), c = ac.currentTime; n.buffer = nb; f.type = type; f.frequency.setValueAtTime(f0, c); f.frequency.exponentialRampToValueAtTime(f1, c + t); g.gain.setValueAtTime(v, c); g.gain.exponentialRampToValueAtTime(.001, c + t); n.connect(f).connect(g).connect(out); n.start(c, Math.random()); n.stop(c + t); }
function tone(f0, f1, t, v, type = 'sine', at = 0) { const o = ac.createOscillator(), g = ac.createGain(), c = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, c); o.frequency.exponentialRampToValueAtTime(f1, c + t); g.gain.setValueAtTime(v, c); g.gain.exponentialRampToValueAtTime(.001, c + t); o.connect(g).connect(out); o.start(c); o.stop(c + t); }
// a wet fish across the face: the sharp crack of the skin, the smack of the cheek, a squelch, and the tail that flaps after it. Every fish sounds a little different
function slap(v) {
  const c = ac.currentTime, k = rnd(.85, 1.2), g0 = .5 * Math.min(1, .35 + v * .75), part = (type, f0, f1, q, at, len, vol) => { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), s = c + at; n.buffer = nb; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0 * k, s); f.frequency.exponentialRampToValueAtTime(f1 * k, s + len); g.gain.setValueAtTime(.0001, s); g.gain.linearRampToValueAtTime(vol * g0, s + .0015); g.gain.exponentialRampToValueAtTime(.001, s + len); n.connect(f).connect(g).connect(out); n.start(s, Math.random() * 1.5); n.stop(s + len + .01); };
  part('highpass', 2600, 1800, .7, 0, .035, 1); part('bandpass', 1250, 620, 1.6, 0, .11, 2.4); tone(260 * k, 75, .09, .55 * g0);
  part('bandpass', 420, 1500, 5, .035, .10, 1.3); part('bandpass', 1700, 800, 2, rnd(.10, .14), .05, .8);
}
// The noise of a gift. [kind: 'fa' (a shout: FAAH!), 'fart' or 'burp', seconds, pitch in Hz, loudness]
const RUDE = { rose: ['fa', .5, 300, .62], fingerheart: ['fa', .6, 325, .68], rosa: ['fa', .85, 290, .76], donut: ['fa', 1.25, 310, .86], corgi: ['fa', 2.1, 285, 1] }; let rudeEnd = -9;
function rude(key) { if (!ac || ac.state !== 'running' || !RUDE[key]) return; const c = ac.currentTime, [kind, sec, hz, vol] = RUDE[key]; if (c < rudeEnd && sec < 2) return; rudeEnd = c + Math.min(sec, 1) + .15; music.duck(.25, sec); (kind === 'fa' ? shoutFa(sec * rnd(.92, 1.1), hz * rnd(.94, 1.07), vol) : rudeNoise(kind, sec * rnd(.85, 1.2), hz * rnd(.88, 1.14), vol)); }
// FAAH! A sharp f, then a wide open, overdriven a that holds its note, drops at the very end and rings on in an echo
function shoutFa(t, hz, vol) {
  const c = ac.currentTime, a = c + .07, e = a + t, mix = ac.createGain(), env = ac.createGain(), drive = ac.createWaveShaper(), end = ac.createGain(), f = ac.createBufferSource(), fF = ac.createBiquadFilter(), fG = ac.createGain(), vib = ac.createOscillator(), vibG = ac.createGain(), air = ac.createBufferSource(), airG = ac.createGain();
  drive.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6)); drive.oversample = '2x'; end.gain.value = vol * .62;
  f.buffer = nb; fF.type = 'highpass'; fF.frequency.value = 2800; fG.gain.setValueAtTime(.0001, c); fG.gain.exponentialRampToValueAtTime(.5, c + .03); fG.gain.exponentialRampToValueAtTime(.001, c + .12); f.connect(fF).connect(fG).connect(end); f.start(c, Math.random()); f.stop(c + .13);
  env.gain.setValueAtTime(.0001, c); env.gain.setValueAtTime(.0001, c + .055); env.gain.exponentialRampToValueAtTime(1, a + .02); env.gain.setValueAtTime(1, a + t * .72); env.gain.exponentialRampToValueAtTime(.001, e);
  vib.type = 'triangle'; vib.frequency.value = 27; vibG.gain.value = hz * .035; vib.connect(vibG); air.buffer = nb; air.loop = true; airG.gain.value = .3; air.connect(airG); // hoarse with shouting
  for (const d of [1, 1.006, .5]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz * d * .72, c); o.frequency.exponentialRampToValueAtTime(hz * d * 1.06, a + .06); o.frequency.exponentialRampToValueAtTime(hz * d, a + t * .6); o.frequency.exponentialRampToValueAtTime(hz * d * .68, e); g.gain.value = d === .5 ? .25 : .5; vibG.connect(o.frequency); o.connect(g).connect(mix); o.start(c); o.stop(e); }
  airG.connect(mix); for (const [fr, q, g] of [[830, 4, 1.5], [1280, 5, 1.1], [2700, 6, .6], [3500, 7, .4]]) { const b = ac.createBiquadFilter(), bg = ac.createGain(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(fr * .6, c); b.frequency.linearRampToValueAtTime(fr, a + .05); bg.gain.value = g; mix.connect(b); b.connect(bg).connect(env); }
  env.connect(drive).connect(end); end.connect(out); let src = end; for (const [s, g] of [[.13, .34], [.17, .5]]) { const d = ac.createDelay(.5), dg = ac.createGain(); d.delayTime.value = s; dg.gain.value = g; src.connect(d).connect(dg).connect(out); src = dg; }
  for (const n of [vib, air]) { n.start(c); n.stop(e); }
}
function rudeNoise(kind, t, hz, vol) {
  const c = ac.currentTime, o = ac.createOscillator(), air = ac.createBufferSource(), airG = ac.createGain(), flap = ac.createGain(), env = ac.createGain(), fart = kind === 'fart'; o.type = 'sawtooth'; air.buffer = nb; air.loop = true; airG.gain.value = fart ? .35 : .5;
  // the pitch staggers about; a fart squeaks up at the end, a burp sinks
  for (let s = 0; s <= t; s += .045) { const u = s / t; o.frequency.linearRampToValueAtTime(hz * rnd(.86, 1.14) * (fart ? 1 - .22 * Math.sin(u * 3.1) + .75 * Math.max(0, u - .8) * 5 * .6 : 1.25 - .5 * u), c + s + .001); }
  // lips that flap: short gaps at uneven moments, wider apart towards the end
  flap.gain.setValueAtTime(1, c); for (let s = rnd(.03, .05); s < t; s += fart ? rnd(.028, .06) * (1 + s / t) : rnd(.05, .1)) { flap.gain.setTargetAtTime(fart ? .12 : .4, c + s, .003); flap.gain.setTargetAtTime(rnd(.75, 1), c + s + rnd(.008, .018), .004); }
  env.gain.setValueAtTime(.0001, c); env.gain.exponentialRampToValueAtTime(vol, c + .025); env.gain.setValueAtTime(vol, c + t * .7); env.gain.exponentialRampToValueAtTime(.001, c + t);
  for (const [f0, f1, q, g] of fart ? [[210, 260, 1.2, 1], [620, 900, 2.5, .55], [1500, 1900, 3, .16]] : [[520, 400, 4, 1.2], [980, 760, 6, .7], [2350, 2200, 7, .22]]) { const b = ac.createBiquadFilter(), bg = ac.createGain(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f0, c); b.frequency.linearRampToValueAtTime(f1, c + t); bg.gain.value = g; o.connect(b); air.connect(airG).connect(b); b.connect(bg).connect(flap); }
  flap.connect(env).connect(out); o.start(c); o.stop(c + t); air.start(c, Math.random()); air.stop(c + t);
}
const DUCK = { slap: [.6, .15], bonk: [.45, .25], punch: [.35, .35], horn: [.5, .6], crash: [.2, .6], cry: [.3, 1.6] }; // music: how quiet, for how many seconds
const MORE = { // sounds of the stream events
  bell: () => { tone(2350, 2300, .5, .12); tone(3520, 3480, .35, .06); tone(2350, 2300, .6, .1, 'sine', .11); },
  beat: v => { tone(62, 42, .13, .9 * v); tone(56, 38, .16, .7 * v, 'sine', .17); }, ping: () => { tone(1250, 1900, .16, .16); tone(2500, 2100, .22, .07); }, shield: () => [440, 660, 990].forEach((f, i) => tone(f, f * 1.02, .35, .13, 'sine', i * .07)),
  gust: () => { noise(260, 1100, 1.3, .9); noise(500, 240, 2.6, .55); }, fanfare: () => [392, 523, 659, 784].forEach((f, i) => tone(f, f, i === 3 ? .6 : .16, .17, 'triangle', i * .11)),
};
function sfx(k, vol = 1) { if (PREVIEW || !ac || ac.state !== 'running') return; if (MORE[k]) return MORE[k](vol); if (DUCK[k]) music.duck(...DUCK[k]); if (k === 'slap') slap(vol); else if (k === 'bonk') { tone(190, 90, .16, .8 * vol, 'triangle'); noise(900, 200, .09, .7 * vol); } else if (k === 'punch') { noise(1400, 180, .2, .9); tone(150, 38, .24, .9); } else if (k === 'land') { noise(700, 120, .16, .5 * vol, 'lowpass'); } else if (k === 'horn') { for (const at of [0, .28]) for (const f of [392, 494]) tone(f, f * .98, at ? .5 : .2, .13, 'sawtooth', at); tone(70, 120, 2.4, .22, 'sawtooth'); } else if (k === 'crash') { noise(1800, 90, .5, 1, 'lowpass'); noise(5200, 1600, .35, .4); tone(120, 30, .4, 1); } else if (k === 'creak') { tone(95, 62, .34, .28, 'sawtooth'); noise(320, 90, .4, .5, 'lowpass'); } else if (k === 'clank') { noise(3200, 900, .12, .5 * vol); tone(240, 90, .14, .5 * vol, 'triangle'); } else if (k === 'whoosh') noise(500, 1900, .45, .1 * vol); else if (k === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .5, .2, 'triangle', i * .13)); }
// ---------- his voice: a buzz (the vocal cords) through three resonances (the mouth). They glide from one vowel to the next ----------
const VOWEL = { a: [760, 1180, 2550], o: [500, 880, 2450], u: [340, 820, 2250], e: [560, 1700, 2500], i: [310, 2150, 2900], h: [620, 1240, 2450] };
// [vowels, pitch in Hz along the way, seconds, hoarseness 0..1, ends with a puff of air]
const CRIES = { 1: [['hu', [165, 120], .17, .25], ['a', [215, 150], .17, .15], ['ou', [175, 105], .22, .2, 1], ['au', [235, 130], .3, .1], ['hh', [135, 95], .2, .55], ['ai', [245, 290, 200], .27, .1]], // a slap
  2: [['ou', [225, 95], .36, .35, 1], ['au', [300, 130], .46, .25], ['ha', [200, 245, 100], .42, .6], ['eu', [270, 110], .38, .4, 1]], // a punch
  3: [['ao', [330, 400, 150], .8, .55], ['ha', [280, 420, 170], .75, .5]], // the car
  4: [['aaao', [300, 430, 395, 170], 2.3, .3], ['oaaa', [260, 400, 440, 190], 2.4, .35]], // falls off
  5: [['uaa', [210, 380, 330], .75, .1], ['ieaa', [260, 400, 420, 250], .8, .15], ['hahaha', [250, 330, 230, 310, 210, 280], .95, .1]] }; // joy
let cryAt = -9, cryEnd = -9, lastCry, mouth;
function cry(level) {
  if (PREVIEW || !ac || ac.state !== 'running') return; const c = ac.currentTime; if (level === 1 ? c < cryEnd + .12 || c < cryAt + .42 : level === 2 && c < cryAt + .2) return; // he needs a breath between two slaps
  const list = CRIES[level].filter(q => q !== lastCry), q = lastCry = list[Math.random() * list.length | 0], [vow, pitch, sec, rough, puff] = q, t = sec * rnd(.9, 1.15), k = rnd(.93, 1.08), vol = [0, .5, .8, 1, .75, .6][level]; cryAt = c; cryEnd = c + t;
  if (mouth) mouth.gain.setTargetAtTime(0, c, .015); mouth = ac.createGain(); mouth.connect(out); if (level > 2) music.duck(...DUCK.cry);
  const env = ac.createGain(), o = ac.createOscillator(), air = ac.createBufferSource(), airG = ac.createGain(), rasp = ac.createOscillator(), raspG = ac.createGain();
  env.gain.setValueAtTime(.0001, c); env.gain.exponentialRampToValueAtTime(vol, c + .018); env.gain.setValueAtTime(vol, c + t * .45); env.gain.exponentialRampToValueAtTime(.001, c + t);
  o.type = 'sawtooth'; pitch.forEach((f, i) => { const at = c + t * i / (pitch.length - 1); i ? o.frequency.linearRampToValueAtTime(f * k, at) : o.frequency.setValueAtTime(f * k, c); });
  rasp.type = 'square'; rasp.frequency.value = rnd(52, 74); raspG.gain.value = 38 * rough; rasp.connect(raspG).connect(o.frequency); // hoarse: the pitch flutters
  air.buffer = nb; air.loop = true; airG.gain.value = .1 + .35 * rough;
  [1, .6, .28].forEach((g, n) => { const b = ac.createBiquadFilter(), bg = ac.createGain(); b.type = 'bandpass'; b.Q.value = [5, 8, 9][n]; bg.gain.value = g * 1.5; [...vow].forEach((w, i) => { const f = VOWEL[w][n]; i ? b.frequency.linearRampToValueAtTime(f, c + t * i / (vow.length - 1)) : b.frequency.setValueAtTime(f, c); }); o.connect(b); air.connect(airG).connect(b); b.connect(bg).connect(env); });
  env.connect(mouth); for (const n of [o, rasp]) { n.start(c); n.stop(c + t); } air.start(c, Math.random()); air.stop(c + t); if (puff) noise(1900, 700, t + .1, .1 * vol);
}
if (qs.has('stream') || PREVIEW) audio(); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { audio(); if (ac?.state === 'suspended') ac.resume(); });
const mute = () => { muted = !muted; try { localStorage.setItem('muted', muted ? '1' : '0'); } catch { } if (out) out.gain.setTargetAtTime(muted ? 0 : 1, ac.currentTime, .03); }; // key M
addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) mute(); });

let skipping = false; const nextRound = () => { if (skipping) return; skipping = true; $('fade').style.opacity = 1; setTimeout(() => { restart(H.round + 1); skipping = false; }, 60); }; // the pause lets the fade show while the location is built
document.querySelectorAll('[data-n]').forEach(b => b.onclick = e => { if (e.detail) b.blur(); window.gift({ user: PLAYERS[Math.random() * PLAYERS.length | 0], gift: b.dataset.g || 'rose', count: +b.dataset.n }); });
$('likes').onclick = e => { if (e.detail) $('likes').blur(); live.like({ count: 25 }); }; $('follow').onclick = e => { if (e.detail) $('follow').blur(); live.follow({ user: PLAYERS[Math.random() * PLAYERS.length | 0] }); };
if (qs.has('stream') && !qs.has('buttons')) for (const id of ['test', 'free']) $(id).inert = true; // on the stream they only tell the viewers what there is
 addEventListener('keydown', e => { if (e.code === 'KeyN' && !e.repeat && !qs.has('stream')) nextRound(); }); // N: next location

for (const im of document.querySelectorAll('[data-icon]')) im.src = ICON[im.dataset.icon];

// ---------- ?preview: the trailer ----------
const trailer = PREVIEW ? makePreview({ cam, title: $('title'), fade: $('fade'), render, update, where: () => [H.x + deckX(H.z), flat(H.z), H.z],
  begin(q) { // everything as if the game had just been loaded, then he is already on his way
    now = 50; restart(q.round, q.rides); queue.length = dq.length = carQ.length = qn = 0; qt = dt0 = 0; zoomT = zoomK = pull = windNow = shakeLeft = shakeV = shakeP = shieldLeft = shieldHit = 0; slow = 1; gusts.n = gusts.t = 0; U.shake.value = U.hit.value = 0; mix.setTime(0);
    Object.assign(H, { z: q.at(), sp: SPEED, t: 1.3, jl: 1, joyAt: 0, dir: 1, killTxt: '' }); mono.sp0 = SPEED; Object.assign(mind, { think: 1e9, st: '', seen: -9, was: now, saw: 0, brace: false, braceAt: 0, gap: 0, run: false, late: false, move: false }); bot(); Object.assign(mind, { wake: 0, next: now, seq: [], hopAt: now + 99, idleAt: now + 99, restAt: now + 99 }); for (const c of dr) c.t = 9; for (const c of cf) c.t = 9;
  },
  give(k) { if (k === 'fish') { queue.push({ user: '', n: 1 }); qn++; } else if (k === 'hook') throwHook(''); else if (k === 'car') { carQ.push(''); stepCar(0); car.z = H.z - 24; } else if (k === 'shake') shakeLeft = CFG.shakeTime; else if (k === 'drop') { H.vx = 0; H.leanV.set(rnd(-1, 1), 0, -2); topple(); } } }) : null;
if (PREVIEW) { tags.add = () => { }; CFG.gapMiss = 0; for (const id of ['hud', 'hint']) $(id).inert = true; await trailer.load(k => { $('pct').textContent = Math.round(k * 100) + '%'; }); }
// ---------- loop ----------
if (autopilot) $('hint').className = 'off';
if (!PREVIEW) { restart(H.round); animate(0, 0); update(1 / 60); } polish(); car.o.visible = true; render(); car.o.visible = false; // the first car must not wait for its shaders
 document.body.classList.add('ready');
window.G = { CFG, GAPS, gapAt, live, tags, press, get shield() { return shieldLeft; }, gusts, crags, ctl, set auto(v) { autopilot = v; }, B, deckY, deckX, hooks, step: update, H, s, T, rag, fish, cam, car, get mono() { return mono; }, rides, mind, trailer, polish, cry, get audio() { return { ac, out }; }, startUp, sim: t => { for (let i = 0; i < t * 60; i++) update(1 / 60); }, draw: render, get queue() { return qn; }, get music() { return music; }, get volume() { return out?.gain.value; }, go: restart };
if (!TEST) { let p = performance.now(), slowN = 0, fr = 0; r.setAnimationLoop(t => { const d = (t - p) / 1000; p = t; if (trailer) trailer.run(d); else for (let left = Math.min(d, .1); left > 0; left -= 1 / 60) update(Math.min(left, 1 / 60)); render(); if (d < .5 && ++fr > 30) { slowN += d > .026 ? 1 : -.5; slowN = Math.max(0, slowN); if (slowN > 90 && pr > 1) { pr = Math.max(1, pr * .85); slowN = 0; fr = 0; size(); } } }); }
