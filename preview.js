// ?preview: a trailer of 30 seconds that starts over and over. Eight short scenes in eight locations with the real game behind them: no buttons, no names, no noise of gifts.
// Every scene has its own seed for the dice, so it always plays the same way. To get another take change the seed.
import { GATES, LEN } from './world.js';
export const STEP = 1 / 120;
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
// at: where he starts, rides: what he rides and what waits at the next gate, gifts: [second, what], eye(t): camera and the point it looks at, both measured from him; without eye the camera of the game, title: [from, to] seconds
export const SCENES = [
  { round: 0, sec: 3.5, seed: 1, at: () => -34, rides: ['unicycle'], title: [.35, 3.25], eye: t => [[mix(2.3, .9, ss(0, 4.5, t)), mix(.75, 1.25, ss(0, 4.5, t)), mix(-2.6, -4.6, ss(0, 4.5, t))], [0, 1.45, 0]] },
  { round: 4, sec: 3, seed: 1, at: () => GATES[1].z + 10.5, rides: ['scooter', 'bike'], eye: t => [[mix(-2.2, -3.1, ss(0, 3.5, t)), 1.5, mix(-2.9, -1.2, ss(0, 3.5, t))], [0, 1, -.3]] },
  { round: 8, sec: 3.5, seed: 1, at: () => -40, rides: ['segway'], gifts: [[.25, 'fish'], [1.5, 'fish']] },
  { round: 2, sec: 4, seed: 10, at: () => -45, rides: ['wheel'], gifts: [[0, 'shake'], [.85, 'drop']], eye: t => { const o = ss(.5, 1.35, t) * (1 - ss(2.1, 3.1, t)); return [[mix(2.5, 3.7, o), mix(1.5, 3.3, o), mix(-3.4, -6.2, o)], [mix(.1, 1, o), mix(.85, -.75, o), mix(-.1, -.35, o)]]; } }, // the wheel goes over the edge, he stays on the bridge
  { round: 3, sec: 3.5, seed: 1, at: () => -45, rides: ['scooter'], gifts: [[.45, 'hook'], [1.0, 'hook']] },
  { round: 9, sec: 4, seed: 8, at: () => -45, rides: ['segway'], gifts: [[0, 'shake'], [.3, 'fish'], [1.5, 'fish']] }, // the bridge shakes and the fish come at the same time
  { round: 7, sec: 4, seed: 1, at: () => -40, rides: ['bike'], gifts: [[0, 'car']] },
  { round: 10, sec: 4.5, seed: 1, at: () => -LEN + 4, rides: ['unicycle'], title: [1.7, 4.3] },
];
// g: what the game lends: begin(scene), update(dt), give(gift), cam, where() -> [x, y, z] of his wheels, load(round), title and fade elements
export function makePreview(g) {
  let n = -1, t = 0, k = 0, left = 0; const real = Math.random; let dice = 1;
  const roll = () => { dice = (dice + 0x6D2B79F5) | 0; let q = Math.imul(dice ^ (dice >>> 15), 1 | dice); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; }, dicey = f => { Math.random = roll; try { f(); } finally { Math.random = real; } };
  function cut(i) { n = i % SCENES.length; const q = SCENES[n]; t = k = 0; dice = q.seed * 7919; dicey(() => g.begin(q)); }
  function step() { let q = SCENES[n]; if (!q || t >= q.sec - STEP / 2) { cut(n + 1); q = SCENES[n]; } for (const a of q.gifts || []) if (a[0] >= t && a[0] < t + STEP) dicey(() => g.give(a[1])); dicey(() => g.update(STEP)); t += STEP; }
  function dress() { const q = SCENES[n], a = q.title; g.title.style.opacity = a ? ss(a[0], a[0] + .4, t) * (1 - ss(a[1] - .3, a[1], t)) : 0; g.title.style.transform = a ? `scale(${mix(.86, 1, ss(a[0], a[0] + .5, t)) + .012 * (t - a[0])})` : ''; g.fade.style.opacity = .8 * (1 - ss(0, .22, t)); } // a short flash hides the cut
  return {
    get scene() { return n; }, get time() { return t; }, cut, step,
    // plays every scene once behind the title, so that nothing has to be prepared while the trailer runs
    async load(show) { for (let i = 0; i < SCENES.length; i++) { show(i / SCENES.length); await new Promise(f => setTimeout(f, 30)); cut(i); const all = Math.round(SCENES[i].sec / STEP) - 1; for (let j = 0; j < all; j++) { step(); if (j % Math.round(all / 6) === 0) g.render(); } } cut(0); g.render(); }, // the first picture may come before the first step
    run(d) { left = Math.min(left + Math.max(0, d), .1); while (left >= STEP) { step(); left -= STEP; } dress(); },
    // the camera of this scene, or false for the camera of the game
    camera() { const q = SCENES[n]; if (!q?.eye) return false; const [x, y, z] = g.where(), [e, l] = q.eye(t); g.cam.position.set(x * .6 + e[0], y + e[1], z + e[2]); g.cam.lookAt(x * .8 + l[0], y + l[1], z + l[2]); return true; },
  };
}
