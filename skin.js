import * as T from 'three';
// The hero's outfit: a black dinner suit, white shirt and bow tie. The textures of hero.glb are repainted once, at load.
const repaint = (tex, f) => {
  const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const I = x.getImageData(0, 0, c.width, c.height), d = I.data, k = 1024 / c.width; // f gets coordinates of a 1024 px texture
  for (let i = 0, n = 0; i < d.length; i += 4, n++) { const q = f(d[i], d[i + 1], d[i + 2], (n % c.width) * k, Math.floor(n / c.width) * k); if (q) { d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; } }
  x.putImageData(I, 0, 0); tex.image = c; tex.needsUpdate = true;
};
const lum = (r, g, b) => r * .3 + g * .59 + b * .11;
const black = (l, k) => [l * k * .95, l * k * .97, l * k * 1.1]; // keeps the weave and the folds of the cloth
const inBox = (x, y, x0, y0, x1, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

// Where things are in the jacket texture
const flower = (r, g, b, x, y) => (inBox(x, y, 236, 630, 478, 1024) && (r > 190 && g < 130 || g > r * 1.3)) || (inBox(x, y, 0, 0, 170, 255) && (g > r * 1.3 || r > 200));
const shirt = (r, g, b, x, y) => (inBox(x, y, 30, 235, 148, 1024) || inBox(x, y, 750, 0, 1024, 245) || inBox(x, y, 414, 610, 520, 870)) && b > r - 12 && lum(r, g, b) > 95;
const satin = (x, y) => inBox(x, y, 842, 432, 930, 800) || inBox(x, y, 855, 255, 1024, 440) || inBox(x, y, 255, 345, 470, 640); // lapels, collar, bow tie

export function tuxedo(root) {
  const mats = {}; root.traverse(o => { if (o.isMesh) mats[o.material.name] = o.material; });
  const top = mats.Wolf3D_Outfit_Top, bottom = mats.Wolf3D_Outfit_Bottom, shoes = mats.Wolf3D_Outfit_Footwear, hat = mats.Wolf3D_Headwear;
  repaint(top.map, (r, g, b, x, y) => { const l = lum(r, g, b); if (flower(r, g, b, x, y)) return g > r ? null : [r * .8, g * .25, b * .35]; if (shirt(r, g, b, x, y)) { const v = Math.min(250, 205 + (l - 150) * .55); return [v, v, Math.min(255, v + 3)]; } return black(l, .19); });
  repaint(top.roughnessMap, (r, g, b, x, y) => satin(x, y) ? [r, 85, 0] : [r, g, 0]); // green: roughness, blue: metal
  repaint(bottom.map, (r, g, b) => black(lum(r, g, b), .19));
  repaint(shoes.map, (r, g, b) => black(lum(r, g, b), .3)); shoes.roughness = .35; // patent leather
  repaint(hat.map, (r, g, b) => black(lum(r, g, b), .45));
  const suit = { sheen: .7, sheenRoughness: .45, sheenColor: new T.Color(0x8f9bb8), envMapIntensity: 1.6 }; // a soft edge light, so that black cloth keeps its shape
  cloth(root, 'Wolf3D_Outfit_Top', suit, 1); cloth(root, 'Wolf3D_Outfit_Bottom', suit, 1); cloth(root, 'Wolf3D_Headwear', { ...suit, sheen: .5 }, 0); cloth(root, 'Wolf3D_Outfit_Footwear', { clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: 2.2 }, 0);
  root.traverse(o => { if (o.name !== 'Wolf3D_Body') return; const p = o.geometry.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.fill(p.getY(i) < .4 ? .012 : 1, i * 3, i * 3 + 3); o.geometry.setAttribute('color', new T.BufferAttribute(c, 3)); o.material.vertexColors = true; }); // black socks
}
// swap a standard material for a physical one with the same textures; weave: twill threads close up
function cloth(root, name, opt, weave) {
  root.traverse(o => { if (!o.isMesh || o.material.name !== name) return; const a = o.material, m = new T.MeshPhysicalMaterial({ name, map: a.map, normalMap: a.normalMap, roughnessMap: a.roughnessMap, metalnessMap: a.metalnessMap, roughness: a.roughness, metalness: a.metalness, side: a.side, ...opt }); m.normalScale.copy(a.normalScale).multiplyScalar(1.7);
    if (weave) { m.onBeforeCompile = S => { S.fragmentShader = S.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{vec2 q=vMapUv*vec2(420.,420.);float fw=max(fwidth(q.x),fwidth(q.y)),t=sin((q.x+q.y)*6.2832)*.5+.5,h=sin(q.x*3.1416)*sin(q.y*3.1416);diffuseColor.rgb*=1.+(t*.7+h*.3-.35)*.9*(1.-smoothstep(.15,.5,fw));}`); }; m.customProgramCacheKey = () => 'weave'; }
    o.material = m; });
}
