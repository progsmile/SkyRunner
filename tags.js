// Name plates in the scene: the picture and the name of the giver travel with what he sent.
import * as T from 'three';
import { letter, colour } from './live.js';
const H = 128, MAX = 48, KEEP = 40;
export function makeTags(scene, cam, picOf) {
  const cache = new Map(); // user -> { full, face, w }: two textures, the plate with the name and the round picture alone
  function draw(c, user, im, name) {
    const x = c.getContext('2d'), r = H / 2; x.clearRect(0, 0, c.width, H); x.textBaseline = 'middle';
    if (name) { x.fillStyle = 'rgba(10,18,34,.84)'; x.beginPath(); x.roundRect(2, 10, c.width - 4, H - 20, (H - 20) / 2); x.fill(); }
    x.save(); x.beginPath(); x.arc(r, r, r - 7, 0, 7); x.fillStyle = colour(user); x.fill(); x.clip();
    if (im) { const k = Math.max((H - 14) / im.width, (H - 14) / im.height); x.drawImage(im, r - im.width * k / 2, r - im.height * k / 2, im.width * k, im.height * k); } else { x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 66px Rubik,Arial,sans-serif'; x.fillText(letter(user), r, r + 5); } x.restore();
    x.lineWidth = 7; x.strokeStyle = '#fff'; x.beginPath(); x.arc(r, r, r - 7, 0, 7); x.stroke(); if (name) { x.fillStyle = '#fff'; x.textAlign = 'left'; x.font = FONT; x.fillText(name, H + 8, r + 4); }
  }
  const FONT = '700 62px Rubik,Arial,sans-serif', ruler = document.createElement('canvas').getContext('2d');
  function plate(user) {
    let q = cache.get(user); if (q) { cache.delete(user); cache.set(user, q); return q; } // most recently used last
    ruler.font = FONT; let name = user; while ([...name].length > 1 && ruler.measureText(name).width > 480) name = [...name.replace(/…$/, '')].slice(0, -1).join('') + '…';
    const a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = Math.ceil(H + 8 + ruler.measureText(name).width + 36); b.width = H; a.height = b.height = H;
    const tex = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t; }; draw(a, user, null, name); draw(b, user, null); q = { full: tex(a), face: tex(b), w: a.width / H }; cache.set(user, q);
    const url = picOf(user); if (/^(https:\/|\/avatar\?)/.test(url || '')) { const im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; im.onload = () => { draw(a, user, im, name); draw(b, user, im); q.full.needsUpdate = q.face.needsUpdate = true; }; im.src = url; } // a server that does not let games use its pictures: the letter stays
    if (cache.size > KEEP) for (const [u, old] of cache) { if (pool.some(p => p.user === u)) continue; old.full.dispose(); old.face.dispose(); cache.delete(u); break; }
    return q;
  }
  const pool = Array.from({ length: MAX }, () => { const o = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); o.visible = false; o.renderOrder = 50; o.frustumCulled = false; scene.add(o); return { o, user: '', at: null, t: 0, hold: 0, left: 0, size: 1, face: false, w: 1, far: 1 }; });
  return {
    // at(): where it is now, or null when it is gone; then the plate stays there for hold seconds and fades
    add(user, at, { size = .24, face = false, hold = 0, far = 2.4 } = {}) { const p = pool.find(p => !p.user) ?? (face ? null : pool.find(p => p.face)); if (!p) return; const q = plate(user); Object.assign(p, { user, at, size, face, hold, far, left: hold, t: 0, w: face ? 1 : q.w }); p.o.material.map = face ? q.face : q.full; p.o.visible = false; },
    step(dt, v0 = 0) { for (const p of pool) { if (!p.user) continue; p.t += dt; const v = p.at && p.at(); if (v) p.o.position.copy(v); else { p.at = null; p.left -= dt; p.o.position.y += dt * .25; p.o.position.z -= v0 * dt; if (p.left <= 0) { p.user = ''; p.o.visible = false; continue; } }
      const k = p.size * Math.min(p.far, Math.max(1, cam.position.distanceTo(p.o.position) / 5)) * Math.min(1, .3 + p.t * 7); p.o.scale.set(k * p.w, k, 1); p.o.material.opacity = p.at ? 1 : Math.min(1, p.left / .35); p.o.visible = true; } },
    clear() { for (const p of pool) { p.user = ''; p.at = null; p.o.visible = false; } }, get shown() { return pool.filter(p => p.user).map(p => [p.user, p.face, p.o.scale.x]); },
  };
}
