// Scene: sky, clouds, mountains, rope bridge. Bridge runs from z=0 to z=-LEN.
import * as T from 'three';
import { R, ss, fbm, ridge } from './noise.js';
import { LOCATIONS, addProps } from './locations.js';
import { earth } from './earth.js';
import { mergeGeometries } from './lib/utils/BufferGeometryUtils.js';
export const LEN = 520, SPAN = 104; // five spans
export const RISE = 50; // the bridge climbs: the finish is this much higher than the start
export const LIFT = 50; // how much higher the bridge hangs: the sea and the terrain are moved down by this much
const BRIGHT = 1.42; // brightness of every location, on top of its own exp
const NARROW = .11; // every span is narrower than the one before by this share of the full width
// width of the bridge at z, 1 = full. It tapers over the first 2 m after each gate.
export const wide = z => { if (z >= 0) return 1; const d = Math.min(-z, LEN - .01), i = Math.floor(d / SPAN); return 1 - NARROW * Math.max(0, i - 1 + ss(0, 2, d - i * SPAN)); };
// gates: two posts at x = -g.x and g.x, standing at height g.y. START and FINISH keep the full width for their banners. POST: radius of a post
export const POST = .14, GATES = Array.from({ length: LEN / SPAN + 1 }, (_, i) => { const z = -i * SPAN, k = i < LEN / SPAN ? wide(z) : 1; return { z, k, x: 1.22 * k, y: RISE * i * SPAN / LEN }; });
// gaps in the bridge: n planks are missing, one gap per span at a new place every run. a: near edge, b: far edge. gapAt(z, m): the gap at z, each edge moved inwards by m
const PLANK = .325, PLANKS = Math.ceil((LEN + 1.2) / PLANK), edgeZ = i => .5 + PLANK / 2 - i * PLANK; // plank i lies between edgeZ(i) and edgeZ(i + 1)
export const GAPS = [], gapAt = (z, m = 0) => z > 0 || z < -LEN ? undefined : GAPS.find(g => z < g.a - m && z > g.b + m);
function pickGaps(per) { GAPS.length = 0; for (let s = 0; s < LEN / SPAN; s++) for (let j = 0; j < per; j++) { const lo = s ? 14 : 34, part = (SPAN - 14 - lo) / per, n = 4 + (Math.random() < .4), i = Math.round((s * SPAN + lo + part * (j + Math.random() * (per > 1 ? .7 : 1)) + .5) / PLANK); GAPS.push({ i, n, a: edgeZ(i), b: edgeZ(i + n) }); } }
export const U = { t: { value: 0 }, pz: { value: 0 }, hit: { value: 0 }, shake: { value: 0 }, noise: { value: null } };
// --- deck motion: the same formula in JS (feet, ragdoll) and GLSL (planks, ropes) ---
const inB = z => z < 0 && z > -LEN;
const frac = z => { const u = -z / SPAN; return u - Math.floor(u); };
// the climb plus the sag of each span. The sag is small enough that he never runs downhill
export const sag = z => { if (z >= 0) return 0; if (z <= -LEN) return RISE; const u = frac(z); return -RISE * z / LEN - 1.75 * 4 * u * (1 - u); };
const slopeX = z => Math.atan2(sag(z - .15) - sag(z + .15), .3);
// somebody shakes the bridge: a wave runs along it, sideways and up
export const shakeX = z => inB(z) ? Math.min(1, 1.8 * Math.sin(Math.PI * frac(z))) * U.shake.value * .3 * Math.sin(z * .1 - U.t.value * 6.5) : 0;
const shakeY = z => Math.min(1, 1.8 * Math.sin(Math.PI * frac(z))) * U.shake.value * .13 * Math.sin(z * .45 - U.t.value * 8);
export const deckY = z => { if (!inB(z)) return sag(z); const e = Math.sin(Math.PI * frac(z)), t = U.t.value, d = z - U.pz.value; return sag(z) + e * ((.05 * Math.sin(z * .35 - t * 2.2) + .04 * Math.sin(z * .13 + t * 1.4)) * (1 + 2.5 * U.hit.value) - .1 * Math.exp(-d * d / 14)) + shakeY(z); };
export const deckX = z => inB(z) ? Math.sin(Math.PI * frac(z)) * .16 * Math.sin(z * .06 + U.t.value * .8) * (1 + U.hit.value) + shakeX(z) : 0;
const WOB = `uniform float uT,uPz,uHit,uSh;\n`;
const WOBV = `#include <begin_vertex>
{vec4 wq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wq=instanceMatrix*wq;
#endif
float wz=(modelMatrix*wq).z;if(wz<0.&&wz>-${LEN}.){float e=sin(3.14159265*fract(-wz/${SPAN}.)),d=wz-uPz;
transformed.y+=e*((.05*sin(wz*.35-uT*2.2)+.04*sin(wz*.13+uT*1.4))*(1.+2.5*uHit)-.1*exp(-d*d/14.))+min(1.,1.8*e)*uSh*.13*sin(wz*.45-uT*8.);
transformed.x+=e*.16*sin(wz*.06+uT*.8)*(1.+uHit)+min(1.,1.8*e)*uSh*.3*sin(wz*.1-uT*6.5);}}`;
const wob = m => { m.onBeforeCompile = S => { S.uniforms.uT = U.t; S.uniforms.uPz = U.pz; S.uniforms.uHit = U.hit; S.uniforms.uSh = U.shake; S.vertexShader = WOB + S.vertexShader.replace('#include <begin_vertex>', WOBV); }; m.customProgramCacheKey = () => 'wob'; return m; };
const COV = { c: { value: new T.Vector3() }, k: { value: 0 } };
const covered = m => { const f = m.onBeforeCompile; m.onBeforeCompile = S => { f(S); S.uniforms.uN = U.noise; S.uniforms.uCov = COV.c; S.uniforms.uCovK = COV.k;
  S.vertexShader = 'varying vec4 vCv;\n' + S.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvCv=vec4(q.xyz,normal.y);}');
  S.fragmentShader = 'precision highp sampler3D;varying vec4 vCv;uniform sampler3D uN;uniform vec3 uCov;uniform float uCovK;float wet=0.;\n' + S.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{vec3 p=vec3(vCv.x,0.,vCv.z);float a=texture(uN,p*.022).r,b=texture(uN,p*.11+.3).r,c=texture(uN,p*.5).r,ed=smoothstep(.25,.95,abs(vCv.x));float n=a*.45+b*.35+c*.2-.17+ed*.36;
float dirt=texture(uN,p*.045+.6).r*.6+b*.4;wet=smoothstep(.56,.68,texture(uN,p*.03+.15).r*.7+c*.3)*(1.-step(vCv.w,.5));diffuseColor.rgb*=(.5+.75*dirt)*(.8+.4*c)*(1.-.12*wet);float cv=smoothstep(.70-.3*uCovK,.84-.3*uCovK,n)*step(.5,vCv.w);diffuseColor.rgb=mix(diffuseColor.rgb,uCov*(.75+.5*c),cv*min(1.,uCovK*1.25));wet*=1.-cv;}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.45,wet*.6);'); }; m.customProgramCacheKey = () => 'wobcov'; return m; };
const wobDepth = wob(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }));

const NOISE = `uniform sampler3D uN;uniform float uT;
float nz(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture(uN,(i+f+.5)/64.).r;}
float f3(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*nz(p);p=p*2.03+1.7;a*=.5;}return s;}
uniform int uKind;uniform vec3 uSA,uSB,uHor;
vec3 cloudCol(vec2 p){
if(uKind==2){vec3 q=vec3(p*.035,uT*.03);q.xy+=f3(q*.7+3.)*2.2;float d=f3(q);float c=smoothstep(.47,.40,d)+.35*smoothstep(.06,.0,abs(d-.53));return uSA*(1.+3.*f3(vec3(p*.4,1.)))+uSB*c*(.7+.3*sin(uT+d*30.));}
if(uKind==1){float d=f3(vec3(p*.008,2.));return mix(uSA,uSB,smoothstep(.35,.62,d)*.8);}
if(uKind==3){float w=f3(vec3(p*.03,1.));return mix(uSA,uSB,clamp(w*1.1+.12*sin(p.y*1.3+p.x*.5+w*26.),0.,1.));}
vec3 q=vec3(p.x*.022+uT*.02,p.y*.03,uT*.012);float w=f3(q*.5+5.);q.xy+=w*1.6;float d=f3(q),l=clamp(.55+(d-f3(q+vec3(-.22,-.3,.05)))*3.2+(d-.5)*.9,0.,1.);return mix(uSA,uSB,l);}
`;
export function buildWorld(s, r) {
  const tex = (w, h, f, srgb = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; return t; };
  { const n = 64, a = new Uint16Array(n * n * n); for (let i = 0; i < a.length; i++) a[i] = T.DataUtils.toHalfFloat(R()); const t = new T.Data3DTexture(a, n, n, n); t.format = T.RedFormat; t.type = T.HalfFloatType; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.needsUpdate = true; U.noise.value = t; }
  const sun = new T.Vector3().setFromSphericalCoords(1, T.MathUtils.degToRad(66), T.MathUtils.degToRad(205));
  const back = new T.Group(); s.add(back); // follows the camera
  const SU = { sd: { value: sun }, h0: { value: new T.Vector3() }, h1: { value: new T.Vector3() }, h2: { value: new T.Vector3() }, sc: { value: new T.Vector3() }, k: { value: new T.Vector3() }, cl: { value: new T.Vector4() }, uT: U.t, uN: U.noise };
  const sky = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: SU, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `precision highp sampler3D;varying vec3 d;uniform vec3 sd,h0,h1,h2,sc,k;uniform vec4 cl;uniform float uT;uniform sampler3D uN;
float nz(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture(uN,(i+f+.5)/64.).r;}
void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 c=mix(h0,h1,pow(smoothstep(0.,.42,h),.55));c=mix(c,h2,smoothstep(.3,1.,h));float s=max(dot(n,sd),0.);c+=sc*(pow(s,14.)*.22+pow(s,120.)*.8*k.z)+vec3(12.)*k.z*smoothstep(.9994,.9997,s);
if(cl.w>0.&&n.y>.015){vec2 q=n.xz/(n.y+.16)*1.5;vec3 p=vec3(q.x+uT*.012,q.y,uT*.006);p.xy+=nz(p*.6)*1.3;float d=0.,e=0.,m=.5;vec3 a=p,b=p+vec3(sd.x,sd.z,0.)*.35;for(int j=0;j<4;j++){d+=m*nz(a);e+=m*nz(b);a=a*2.1+3.;b=b*2.1+3.;m*=.5;}
float v=smoothstep(.47,.68,d),l=clamp(.62+(d-e)*2.6-(d-.5)*.7,0.,1.);c=mix(c,mix(cl.rgb*mix(vec3(.55),h1,.35),cl.rgb*1.25+sc*pow(s,6.)*.5,l),v*cl.w*smoothstep(.015,.14,n.y));}
if(k.x>0.){vec3 p=n*190.,i=floor(p);float r=fract(sin(dot(i,vec3(12.9,78.2,37.7)))*43758.5);vec3 o=fract(p)-.5;c+=vec3(.9,.95,1.1)*step(.988,r)*smoothstep(.32,.05,length(o))*(fract(r*991.)*1.6+.3)*(.8+.2*sin(uT*3.+r*900.))*smoothstep(.0,.12,h);}
if(k.y>0.&&n.y>.02){vec2 q=n.xz/(n.y+.22);float a=0.;for(int j=0;j<3;j++){float f=float(j);float w=q.y*1.1+nz(vec3(q.x*1.3+f*7.,f*3.,uT*.10))*2.4+f*1.5;float b=abs(fract(w*.28)-.5)*2.;a+=pow(1.-b,9.)*(.55+.6*nz(vec3(q.x*16.+f*5.,uT*.5,f)));}c+=mix(vec3(.05,1.,.5),vec3(.45,.2,1.),smoothstep(.12,.6,n.y))*a*smoothstep(.02,.16,n.y)*.9;}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); sky.scale.setScalar(3000); sky.renderOrder = -9; back.add(sky);
  const pm = new T.PMREMGenerator(r), es = new T.Scene(); es.add(sky.clone()); s.environmentIntensity = .35; let envRT;
  s.fog = new T.Fog(0xa9c8ea, 160, 2100);
  const hemi = new T.HemisphereLight(0xffffff, 0xffffff, 1.5); s.add(hemi);
  const fill = new T.DirectionalLight(0xffe2cc, 1.1); fill.position.set(4, 5, 9); s.add(fill);
  const L = new T.DirectionalLight(0xffdcae, 5.5); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 70 }); L.shadow.bias = -.0006; L.shadow.normalBias = .02; s.add(L, L.target);

  // planks
  const planks = [0, 1, 2, 3, 4, 5].map(() => { const v = R(), k = []; for (let i = 0; i < 420; i++) k.push([R(), R(), R(), R(), R()]); const kn = [R() * 900 + 60, R() * 100 + 40]; const d = (x, w, h, b) => { x.fillStyle = b ? '#999' : `hsl(${28 + v * 8},${20 + v * 12}%,${36 + v * 10}%)`; x.fillRect(0, 0, w, h);
    for (const [a, y, c, e, f] of k) { x.strokeStyle = b ? `rgba(0,0,0,${.15 + e * .4})` : f < .35 ? `rgba(225,205,175,${e * .22})` : `rgba(38,24,14,${.08 + e * .4})`; x.lineWidth = .6 + c * c * 3; x.beginPath(); const y0 = y * h; for (let X = a * w - 300; X < a * w + 500; X += 20) { const dx = X - kn[0], dy = y0 - kn[1]; x.lineTo(X, y0 + Math.sign(dy) * 18 * Math.exp(-(dx * dx) / 2600 - (dy * dy) / 1500) + Math.sin(X * .006 + y * 9) * 3); } x.stroke(); }
    x.fillStyle = b ? '#333' : 'rgba(40,22,12,.85)'; x.beginPath(); x.ellipse(kn[0], kn[1], 17, 9, 0, 0, 7); x.fill();
    for (const X of [50, w - 50]) for (const Y of [55, h - 55]) { x.fillStyle = b ? '#fff' : '#2a2624'; x.beginPath(); x.arc(X, Y, 7, 0, 7); x.fill(); } };
    return covered(wob(new T.MeshStandardMaterial({ map: tex(1024, 192, (x, w, h) => d(x, w, h, 0)), bumpMap: tex(1024, 192, (x, w, h) => d(x, w, h, 1), 0), bumpScale: 2.5, roughness: .9 }))); });
  const lists = planks.map(() => []), o = new T.Object3D();
  for (let i = 0, z = .5; i < PLANKS; z = .5 - ++i * PLANK) { o.position.set((R() - .5) * .06, sag(z) - .035, z); o.rotation.set(slopeX(z) + (R() - .5) * .02, (R() - .5) * .014, (R() - .5) * .02); o.scale.set((1 + R() * .09) * wide(z), 1, 1); o.updateMatrix(); lists[R() * 6 | 0].push(Object.assign(o.matrix.clone(), { z })); }
  const inst = (g, m, l, cast = true) => { const i = new T.InstancedMesh(g, m, l.length); l.forEach((a, k) => i.setMatrixAt(k, a)); i.castShadow = cast; i.receiveShadow = true; i.frustumCulled = false; i.customDepthMaterial = wobDepth; s.add(i); return i; };
  const pg = new T.BoxGeometry(1.8, .06, .322); const plankI = planks.map((m, i) => inst(pg, m, lists[i])); let boards;
  // ropes
  const rd = b => (x, w, h) => { x.fillStyle = b ? '#222' : '#4b3824'; x.fillRect(0, 0, w, h); for (let i = -4; i < 8; i++) for (let j = 0; j < 14; j++) { x.strokeStyle = b ? `rgb(${[0, 0, 0].map(() => 60 + Math.sin(j / 13 * 3.14) * 195 | 0)})` : `hsl(${31 + R() * 6},${30 + R() * 10}%,${24 + Math.sin(j / 13 * 3.14) * 30 + R() * 9}%)`; x.lineWidth = 3; x.beginPath(); x.moveTo(i * 32 + j * 2.1, 0); x.lineTo(i * 32 + j * 2.1 + 64, h); x.stroke(); } };
  const ropeM = n => { const a = tex(128, 128, rd(0)), b = tex(128, 128, rd(1), 0); a.repeat.set(n, 1); b.repeat.set(n, 1); return wob(new T.MeshStandardMaterial({ map: a, bumpMap: b, bumpScale: 5, roughness: 1 })); };
  const big = ropeM(1), ropeTex = big.map, candyTex = tex(128, 128, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.strokeStyle = '#e3173e'; x.lineWidth = 34; for (let i = -1; i < 3; i++) { x.beginPath(); x.moveTo(i * 64 - 20, -20); x.lineTo(i * 64 + 84, h + 20); x.stroke(); } });
  const rope = (f, w) => { const p = [], uv = [], n = [], ix = [], K = 10; let i = 0; for (let z = .6; z > -LEN - .7; z -= .4, i++) { const [cx, cy] = f(z); for (let k = 0; k <= K; k++) { const a = k / K * 6.2832; p.push(cx + Math.cos(a) * w, cy + Math.sin(a) * w, z); n.push(Math.cos(a), Math.sin(a), 0); uv.push(-z * 5.5, k / K); } if (i) for (let k = 0; k < K; k++) { const a = (i - 1) * (K + 1) + k, b = a + K + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); big.side = T.DoubleSide; const m = new T.Mesh(g, big); m.castShadow = true; m.frustumCulled = false; m.customDepthMaterial = wobDepth; s.add(m); };
  { // dark boards right under the planks, so that no crack shows the void
    const p = [], n = [], uv = [], ix = []; for (let i = 0; i <= PLANKS; i++) { const z = edgeZ(i); for (const x of [-1, 1]) { p.push(x * .85 * wide(z), sag(z) - .085, z); n.push(0, 1, 0); uv.push(-z * .25, x * .5 + .5); } } boards = () => { ix.length = 0; for (let i = 0; i < PLANKS; i++) if (!GAPS.some(g => i >= g.i && i < g.i + g.n)) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); g.setIndex(ix); };
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); boards();
    const m = new T.Mesh(g, wob(new T.MeshStandardMaterial({ map: planks[0].map, color: 0x6a5a4c, roughness: 1, side: T.DoubleSide }))); m.receiveShadow = true; m.frustumCulled = false; s.add(m); }
  for (const x of [-1, 1]) rope(z => [x * .88 * wide(z), sag(z) - .08], .035); // they carry the planks; there is no handrail
  // lashings: rope loops that tie the planks to the ropes, one mesh per piece of the bridge, drawn only near the camera
  const TIE = 52, loops = Array.from({ length: LEN / TIE }, () => []); for (let z = -.5; z > -LEN + .3; z -= .325) for (const x of [-1, 1]) { o.position.set(x * .86 * wide(z), sag(z) - .012, z + (R() - .5) * .05); o.rotation.set(0, (R() - .5) * .5, 0); o.scale.setScalar(.9 + R() * .25); o.updateMatrix(); loops[Math.min(loops.length - 1, Math.floor(-z / TIE))].push(Object.assign(o.matrix.clone(), { z })); }
  const loopG = mergeGeometries([-.026, 0, .026].map(z => new T.TorusGeometry(.062, .0125, 4, 6, Math.PI).translate(0, 0, z))), ties = loops.map((l, i) => { const m = inst(loopG, big, l, false); m.userData.z = -(i + .5) * TIE; return m; });
  const none = new T.Matrix4().makeScale(0, 0, 0), sets = [...plankI.map((m, i) => [m, lists[i]]), ...ties.map((m, i) => [m, loops[i]])];
  const layGaps = per => { const old = GAPS.slice(); pickGaps(per); for (const [m, l] of sets) { let ch = false; l.forEach((a, k) => { const q = gapAt(a.z); if (q || old.some(g => a.z < g.a && a.z > g.b)) { m.setMatrixAt(k, q ? none : a); ch = true; } }); if (ch) m.instanceMatrix.needsUpdate = true; } boards(); };
  // timber gates on the supports
  const wood = new T.MeshStandardMaterial({ map: planks[1].map, bumpMap: planks[1].bumpMap, bumpScale: 2, roughness: .95, color: 0xb9a48c });
  const pole = (w, h, x, y, z, rz = 0) => { const g = new T.CylinderGeometry(w, w * 1.12, h, 14), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * h * .5, u.getX(i) * 1.5); const m = new T.Mesh(g, wood); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = m.receiveShadow = true; s.add(m); };
  for (const { z, k, x, y } of GATES) { for (const sd of [-1, 1]) pole(.13, 5.9, sd * x, y + .75, z); pole(.1, 3.1 * k, 0, y + 3.35, z, Math.PI / 2); pole(.07, 2.9 * k, 0, y + 2.95, z, Math.PI / 2); }
  // gate fittings: rope windings at the joints, iron shoes, and a lantern on every post
  const wind = [], iron = new T.MeshStandardMaterial({ color: 0x24262a, roughness: .45, metalness: .85 }), glass = new T.MeshStandardMaterial({ color: 0xffc27a, emissive: 0xff9a3c, roughness: .3 }), lampAt = [], M = (x, y, z, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion(), new T.Vector3(sx, sy, sz));
  for (const { z, x, y: y0 } of GATES) for (const sd of [-1, 1]) { for (const y of [.42, .46, .5, .54, 2.84, 2.88, 2.92, 2.96, 3.0, 3.22, 3.26, 3.3, 3.4, 3.44]) wind.push(M(sd * x, y0 + y, z, 1 + R() * .05)); lampAt.push(M(sd * x, y0 + 1.95, z + .3)); }
  const still = (g, m, l, cast) => { const i = new T.InstancedMesh(g, m, l.length); l.forEach((a, k) => i.setMatrixAt(k, a)); i.castShadow = cast; i.receiveShadow = true; i.frustumCulled = false; s.add(i); return i; };
  const windM = new T.MeshStandardMaterial({ map: big.map, roughness: 1, color: 0xffffff }); still(new T.TorusGeometry(.146, .021, 5, 14).rotateX(Math.PI / 2), windM, wind, true);
  const bx = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z), frame = mergeGeometries([bx(.03, .03, .32, 0, .24, -.14), bx(.012, .09, .012, 0, .2, 0), bx(.17, .02, .17, 0, .13, 0), bx(.1, .035, .1, 0, .155, 0), bx(.17, .025, .17, 0, -.13, 0), ...[-1, 1].flatMap(a => [-1, 1].map(b => bx(.014, .25, .014, a * .072, 0, b * .072)))]);
  still(frame, iron, lampAt, true); still(new T.BoxGeometry(.115, .235, .115), glass, lampAt, false); still(new T.CylinderGeometry(.165, .172, .16, 14), iron, GATES.flatMap(g => [-1, 1].map(sd => M(sd * g.x, g.y + .12, g.z))), true);
  const haloM = new T.SpriteMaterial({ color: 0xffa050, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false }); for (const a of lampAt) { const p = new T.Sprite(haloM); p.position.setFromMatrixPosition(a); p.scale.setScalar(1.3); s.add(p); }
  // banners
  const flag = (txt, z, bg) => { const t = tex(1024, 224, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); if (txt === 'FINISH') for (let i = 0; i < 32; i++) for (const k of [0, 1, 10, 11]) { x.fillStyle = (i + k) % 2 ? '#111' : '#fff'; x.fillRect(i * 32, k > 5 ? h - (12 - k) * 20 : k * 20, 32, 20); } x.fillStyle = '#fff'; x.font = '900 128px Rubik,Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h / 2 + 6); }); const m = new T.Mesh(new T.PlaneGeometry(2.3, .5), new T.MeshStandardMaterial({ map: t, side: T.DoubleSide, roughness: .9 })); m.position.set(0, sag(z) + 2.62, z); m.castShadow = true; s.add(m); };
  flag('START', .15, '#1d5fa8'); flag('FINISH', -LEN + .15, '#c8102e');

  // terrain: one shader, recoloured per location
  const v3 = () => ({ value: new T.Vector3() }), TU = { uN: U.noise, uT: U.t, uRA: v3(), uRB: v3(), uRC: v3(), uTop: v3(), uTS: { value: new T.Vector4() }, uStr: { value: new T.Vector2() }, uGlow: v3(), uFade: { value: new T.Vector2() }, uBump: { value: 1.5 }, uBeach: { value: 0 }, uKind: { value: 0 }, uSA: v3(), uSB: v3(), uHor: v3() };
  const mm = new T.MeshStandardMaterial({ roughness: .95, envMapIntensity: 1.3 });
  mm.onBeforeCompile = S => { Object.assign(S.uniforms, TU); S.vertexShader = 'varying vec3 vP;varying vec3 vN;\n' + S.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvP=(modelMatrix*vec4(transformed,1.)).xyz;vP.y+=' + LIFT.toFixed(1) + ';vN=normal;');
    S.fragmentShader = 'precision highp sampler3D;varying vec3 vP;varying vec3 vN;float snowA;uniform vec3 uRA,uRB,uRC,uTop,uGlow;uniform vec4 uTS;uniform vec2 uStr,uFade;uniform float uBump,uBeach;\n' + NOISE + S.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
float ff=f3(vP*vec3(.35,.9,.35)),fb=f3(vP*.06+9.);vec3 rk=mix(uRA,uRB,ff);rk=mix(rk,uRC,smoothstep(.45,.65,fb)*.5);
if(uStr.x>0.){float w=vP.y*uStr.y+fb*5.;float b=smoothstep(.35,.65,fract(w*.31))-smoothstep(.9,1.,fract(w*.31));rk=mix(rk,mix(mix(uRA,uRB,b),uRC,smoothstep(.6,.7,fract(w*.117))),uStr.x*.85)*(.8+.4*ff);}
snowA=smoothstep(uTS.x,uTS.y,normalize(vN).y+((ff-.5)*.45+(fb-.5)*.2)*min(1.,uBump))*smoothstep(uTS.z,uTS.w,vP.y+(fb-.5)*30.*min(1.,uBump));diffuseColor.rgb=mix(rk,uTop*(.8+.4*ff),snowA);
{float nr=1.-smoothstep(25.,70.,length(vViewPosition));if(nr>0.){float a=nz(vP*2.1),b=nz(vP*7.3),c=nz(vP*19.);diffuseColor.rgb*=mix(1.,(.62+.5*b+.3*c)*(1.-.22*smoothstep(.05,.0,abs(a-.5))*smoothstep(.35,.6,b)),nr*mix(1.,.3,snowA)*min(1.,uBump));}}
if(uBeach>0.){float j1=nz(vP*vec3(.42,.3,.42)+3.),j2=nz(vP*vec3(1.3,.9,1.3)),j3=nz(vP*.11+7.);diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.42,.52,.45),vec3(1.28,1.16,.95),clamp(j1*.75+j2*.55-.15+(j3-.5)*.7,0.,1.)),snowA);
float sh=vP.y+(ff-.5)*5.;vec3 sand=vec3(.9,.72,.46)*(.86+.24*j2);sand*=mix(vec3(.50,.47,.44),vec3(1.),smoothstep(-35.9,-34.4,vP.y+(fb-.5)*1.5));diffuseColor.rgb=mix(diffuseColor.rgb,sand,smoothstep(-29.,-33.,sh));
float fw=vP.y+35.75-.22*sin(uT*.7+j3*25.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),smoothstep(.34,.1,abs(fw))*smoothstep(.25,.55,nz(vec3(vP.xz*.9,uT*.25)))*.85);}`)
      .replace('#include <normal_fragment_maps>', `{float e=.22,k=uBump*mix(1.,.12,snowA)*(1.-smoothstep(50.,190.,length(vViewPosition)));if(k>.01){vec3 q=vP*vec3(.7,1.1,.7);float b=f3(q);vec3 g=vec3(f3(q+vec3(e,0,0)),f3(q+vec3(0,e,0)),f3(q+vec3(0,0,e)))-b;normal=normalize(normal-k/e*(viewMatrix*vec4(g,0.)).xyz);}}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
gl_FragColor.rgb+=uGlow*(exp(-max(0.,vP.y+36.)*.16)*.5+smoothstep(.035,.0,abs(fb-.5))*smoothstep(.5,.62,ff)*exp(-max(0.,vP.y+36.)*.03)*.8);
{float fd=smoothstep(uFade.x,uFade.y,vP.y+(fb-.5)*14.);if(fd>.003)gl_FragColor.rgb=mix(gl_FragColor.rgb,cloudCol(vP.xz),fd);}`); };
  const grid = (f, x0, x1, z0, z1, nx, nz) => { const g = new T.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = x0 + (p.getX(i) + .5) * (x1 - x0), z = z1 + (.5 - p.getY(i)) * (z0 - z1); p.setXYZ(i, x, f(x, z), z); } g.index.array.reverse(); g.computeVertexNormals(); if (g.attributes.normal.getY(5) < 0) { g.index.array.reverse(); g.computeVertexNormals(); } return g; };
  const add = (to, g, z = 0, y = 0) => { const m = new T.Mesh(g, mm); m.position.set(0, y, z); m.receiveShadow = true; to.add(m); return m; };
  const crag = (rad, top, sl, k) => (x, z) => { const D = Math.hypot(x, z); return top - Math.max(0, D - 16) * 3.2 - Math.max(0, D - rad) * (sl + fbm(x * .12 + k, z * .12) * 2.4) + (ridge(x * .11 + k, z * .11) - .5) * Math.min(12, Math.max(0, D - rad) * 1.6) + (fbm(x * .8, z * .8 + k) - .5) * (rad > 9 ? .07 : .25); };
  const f1 = crag(2.2, -1.75, 2.1, 3), f2 = crag(2.4, -1.75, 1.8, 11), f3 = crag(12, -.01, 1.5, 5), c1 = grid(f1, -36, 36, -36, 36, 224, 224), c2 = grid(f2, -36, 36, -36, 36, 224, 224), crags = [], lods = [];
  const c1f = grid(f1, -36, 36, -36, 36, 84, 84), c2f = grid(f2, -36, 36, -36, 36, 84, 84);
  // loose stones, half sunk into the rock, with the rock's own material
  const stones = (f, n, r0, r1, path) => { const l = []; for (let i = 0; i < n; i++) { const a = R() * 6.28, d = r0 + R() * (r1 - r0), x = Math.cos(a) * d, z = Math.sin(a) * d, k = .07 + R() ** 3 * .42; if (Math.abs(x) < path) continue; const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const q = .75 + .5 * fbm(p.getX(j) * 1.7 + i * 3.1, p.getY(j) * 1.7 + p.getZ(j) * 2.3 + 5, 3); p.setXYZ(j, p.getX(j) * q * k * 1.25, p.getY(j) * q * k * .8, p.getZ(j) * q * k); } g.computeVertexNormals(); l.push(g.rotateY(R() * 6.28).translate(x, f(x, z) + k * .15, z)); } return mergeGeometries(l); };
  const s1 = stones(f1, 60, 1.3, 6.5, 0), s2 = stones(f2, 60, 1.3, 6.5, 0), s3 = stones(f3, 150, 2, 13, 1.7);
  for (let i = 1; i < LEN / SPAN; i++) { const { z, y } = GATES[i], f = i % 2 ? f1 : f2; lods.push({ z, hi: [add(s, i % 2 ? c1 : c2, z, y), add(s, i % 2 ? s1 : s2, z, y)], lo: add(s, i % 2 ? c1f : c2f, z, y) }); crags.push({ f: (a, b) => f(a, b) + y, z, half: 36, r0: 2.6, r1: 8, n: 22 }); }
  const end = grid(f3, -54, 54, -54, 54, 288, 288), endF = grid(f3, -54, 54, -54, 54, 110, 110); for (const [z, y] of [[12.2, 0], [-LEN - 12.2, RISE]]) { lods.push({ z, hi: [add(s, end, z, y), add(s, s3, z, y)], lo: add(s, endF, z, y) }); crags.push({ f: (a, b) => f3(a, b) + y, z, half: 54, r0: 7.5, r1: 12.5, n: 26, end: 1 }); }

  // sea: clouds, water, lava or sand
  const sea = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...TU, sd: SU.sd, sc: SU.sc, h1: SU.h1 }, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: 'precision highp sampler3D;varying vec3 w;uniform vec3 sd,sc,h1;\n' + NOISE + `void main(){float d=distance(w,cameraPosition);vec3 c=cloudCol(w.xz);
if(uKind==1){vec3 p=vec3(w.xz*.2,uT*.4),e=vec3(.15,0,0);float b=f3(p);vec2 g=vec2(f3(p+e.xyy)-b,f3(p+e.yxy)-b)/.15;float fl=1.-smoothstep(40.,420.,d)*.8;vec3 n=normalize(vec3(-g.x*.22*fl,1.,-g.y*.22*fl)),v=normalize(cameraPosition-w),r=reflect(-v,n);float fr=.03+.97*pow(1.-max(dot(n,v),0.),5.);c=mix(c,mix(uHor,h1,smoothstep(0.,.5,r.y)),clamp(fr,0.,.85));c+=sc*pow(max(dot(r,sd),0.),260.)*2.5;c+=vec3(.35)*smoothstep(.68,.76,b)*fl;}
c=mix(c,uHor,smoothstep(150.,uKind==3?1400.:900.,d)*(uKind==2?.75:1.));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); sea.renderOrder = -1; sea.rotation.x = -Math.PI / 2; sea.position.y = -36 - LIFT; s.add(sea);
  const cc = k => tex(256, 256, (x, w, h) => { const I = x.createImageData(w, h), den = (X, Y) => fbm(X * .022 + k * 19, Y * .026 + k * 7, 6) * 1.25 + .28 - Math.hypot((X - 128) / 118, (Y - 140) / 78) * .95; for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) { const d = den(X, Y), l = Math.max(0, Math.min(1, .62 + (d - den(X - 9, Y - 13)) * 2.2 - (Y - 128) / 330)), i = (Y * w + X) * 4; I.data[i] = 120 + l * 135; I.data[i + 1] = 150 + l * 105; I.data[i + 2] = 196 + l * 59; I.data[i + 3] = 255 * ss(0, .5, d) * ss(1, .72, Math.hypot((X - 128) / 128, (Y - 128) / 128)); } x.putImageData(I, 0, 0); });
  const ct = [0, 1, 2, 3].map(cc), sm = () => ct.map(m => new T.SpriteMaterial({ map: m, depthWrite: false, opacity: .8, fog: false })), cs = sm(), hs2 = sm(), puffs = [], highs = [];
  for (let i = 0; i < 90; i++) { const p = new T.Sprite(cs[i % 4]), k = 16 + R() * 24; p.scale.set(k * 2 * (R() < .5 ? -1 : 1), k, 1); p.position.set((R() < .5 ? -1 : 1) * (8 + R() * 120), -33 - LIFT - R() * 4, 20 - R() * 340); p.userData.v = .6 + R(); s.add(p); puffs.push(p); }
  for (let i = 0; i < 16; i++) { const p = new T.Sprite(hs2[i % 4]), k = 50 + R() * 60; p.scale.set(k * 2.4, k * .8, 1); p.position.set((R() - .5) * 800, 70 + R() * 170, -700); p.renderOrder = -2; back.add(p); highs.push(p); }
  // drifting particles: snow, dust, embers, petals
  const PN = 500, pp = new Float32Array(PN * 3), pv = []; for (let i = 0; i < PN; i++) { pp.set([(R() - .5) * 36, (R() - .5) * 24, -R() * 50], i * 3); pv.push(R()); }
  const dot = tex(32, 32, x => { const g = x.createRadialGradient(16, 16, 0, 16, 16, 15); g.addColorStop(0, '#fff'); g.addColorStop(.5, '#fffc'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); });
  const pts = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(pp, 3)), new T.PointsMaterial({ map: dot, transparent: true, depthWrite: false, size: .05, fog: false })); pts.frustumCulled = false; s.add(pts); let pVel = -1;

  const clampTo = v => Math.max(0, Math.min(1, v));
  // ---------- switch location ----------
  let loc, balloons = [], cur;
  const planets = {
    ring: () => tex(64, 512, (x, w, h) => { for (let y = 0; y < h; y++) { const n = fbm(y * .035, 3), q = fbm(y * .15, 8); x.fillStyle = `hsl(${285 + n * 70},${45 + q * 20}%,${35 + n * 40}%)`; x.fillRect(0, y, w, 1); } })
  };
  const free = o => o.traverse(m => { if (m.isInstancedMesh) m.dispose(); if (m.geometry) m.geometry.dispose(); if (m.material && m.material !== mm) { m.material.map?.dispose(); m.material.dispose(); } });
  const kept = new Map(); // locations that stay in memory, so that the trailer can jump between them at once
  const setLocation = (i, keep) => {
    const l = cur = LOCATIONS[i % LOCATIONS.length], S = (u, a) => u.value.set(...a); if (loc) { s.remove(loc.g); back.remove(loc.b); if (!loc.kept) { free(loc.g); free(loc.b); } }
    const old = kept.get(i); loc = old || { g: new T.Group(), b: new T.Group(), kept: !!keep }; s.add(loc.g); back.add(loc.b);
    S(SU.h0, l.sky[0]); S(SU.h1, l.sky[1]); S(SU.h2, l.sky[2]); S(SU.sc, l.sun); S(SU.k, [l.stars, l.aurora, l.sunSize]); { const c = new T.Color(l.high || 0); SU.cl.value.set(c.r, c.g, c.b, l.high ? .92 : 0); }
    S(TU.uRA, l.rock[0]); S(TU.uRB, l.rock[1]); S(TU.uRC, l.rock[2]); S(TU.uTop, l.top); S(TU.uTS, l.ts); S(TU.uStr, l.strata); S(TU.uGlow, l.glow); S(TU.uFade, l.fade); S(TU.uSA, l.sea[0]); S(TU.uSB, l.sea[1]); TU.uKind.value = l.kind; TU.uBump.value = l.bump; TU.uBeach.value = l.beach || 0;
    s.fog.color.set(l.fog[0]); s.fog.near = l.fog[1] * .8; s.fog.far = l.fog[2] * 1.1; if (l.kind) TU.uHor.value.set(...l.sky[0]); else TU.uHor.value.set(...l.sky[0]).lerp(SU.h0.value.clone().multiplyScalar(1.5), .8);
    L.color.set(l.light); L.intensity = l.li * 1.15; hemi.color.set(l.hemi[0]); hemi.groundColor.set(l.hemi[1]); hemi.intensity = l.hi * .82; fill.color.set(l.light); r.toneMappingExposure = l.exp * BRIGHT;
    if (old) envRT = old.env; else { if (!keep) envRT?.dispose(); envRT = pm.fromScene(es, 0, .1, 4000); loc.env = envRT; } s.environment = envRT.texture;
    planks.forEach(m => m.color.set(l.plank)); wood.color.set(0xb9a48c).multiply(new T.Color(l.plank)); big.map = l.candyRope ? candyTex : ropeTex; big.color.set(l.rope); big.emissive.set(l.ropeGlow); big.bumpScale = l.candyRope ? 0 : 5; windM.map = big.map; windM.color.set(l.rope); COV.c.value.set(...l.top); COV.k.value = l.cover; glass.emissiveIntensity = l.lamp; haloM.map = dot; haloM.opacity = clampTo(l.lamp * .16); haloM.needsUpdate = true;
    const tint = (ms, c, k) => ms.forEach(m => m.color.set(c || 0).multiplyScalar(k)); tint(cs, l.puffs, 1.75); tint(hs2, l.high, 1.75); puffs.forEach(p => p.visible = !!l.puffs); highs.forEach(p => p.visible = false);
    pts.material.color.set(l.part[0]).multiplyScalar(1.6); pts.material.size = l.part[1]; pVel = l.part[2]; pts.geometry.setDrawRange(0, l.part[3]);
    if (old) { balloons = old.balloons; return l; }
    for (const a of [[30, 330, -700, 90, 170, 430], [-330, -30, -700, 90, 170, 430], [-480, 480, -1150, -700, 360, 170], [-480, 480, 90, 480, 260, 110], [-30, 30, -700, -585, 36, 64]]) add(loc.g, grid(l.height, ...a), 0, -LIFT);
    balloons = loc.balloons = addProps(l, loc.g, R, crags, LIFT, U.noise, U.t); if (keep) kept.set(i, loc);
    if (l.planet === 'earth') { const p = earth(130, U); p.position.set(215, 175, -1500); loc.b.add(p); }
    else if (l.planet) { const p = new T.Mesh(new T.SphereGeometry(210, 64, 40), new T.MeshStandardMaterial({ map: planets[l.planet](), roughness: 1, fog: false, envMapIntensity: 0, emissive: 0xffffff, emissiveIntensity: .22 })); p.material.emissiveMap = p.material.map; p.position.set(250, 330, -1500); p.rotation.set(.3, 0, .35); loc.b.add(p);
      const q = new T.RingGeometry(270, 430, 128, 1), u = q.attributes.uv, v = q.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, .5, (Math.hypot(v.getX(i), v.getY(i)) - 270) / 160); const o = new T.Mesh(q, new T.MeshBasicMaterial({ map: planets.ring(), side: T.DoubleSide, transparent: true, opacity: .75, fog: false })); o.position.copy(p.position); o.rotation.set(1.25, .35, 0); loc.b.add(o); }
    if (l.plume) { const g = new T.Sprite(new T.SpriteMaterial({ map: dot, color: new T.Color(6, 1.3, .2), blending: T.AdditiveBlending, depthWrite: false, fog: false, opacity: .55, transparent: true })); g.scale.setScalar(260); g.position.set(-70, 165 - LIFT, -760); loc.g.add(g); for (let i = 0; i < 12; i++) { const p = new T.Sprite(new T.SpriteMaterial({ map: ct[i % 4].clone(), color: new T.Color(.35 - i * .02, .16 - i * .005, .13), depthWrite: false, fog: false, transparent: true, opacity: .85 })); const k = 90 + i * 26; p.scale.set(k * 1.5, k, 1); p.position.set(-70 + i * i * 1.6, 195 - LIFT + i * 26, -762 - i); loc.g.add(p); } }
    return l;
  };
  // per-frame: follow the camera, keep shadow texels still
  const ld = new T.Vector3(-9, 13, -14).normalize(), lr = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), ld).normalize(), lu = new T.Vector3().crossVectors(ld, lr), q = new T.Vector3(), tx = 22 / 2048;
  return { layGaps, setLocation, crags, follow: (cam, f, dt) => { back.position.set(cam.position.x, 0, cam.position.z); sea.position.z = cam.position.z;
    for (const q of lods) { const near = Math.abs(q.z - cam.position.z) < 62; q.lo.visible = !near; for (const m of q.hi) m.visible = near; } for (const m of ties) m.visible = Math.abs(m.userData.z - cam.position.z) < 62;
    for (const p of puffs) { p.position.x += p.userData.v * dt; if (p.position.x > 130) p.position.x = -130; const d = cam.position.z - p.position.z; if (d < -30) p.position.z -= 340; else if (d > 310) p.position.z += 340; }
    const a = Math.round(f.dot(lr) / tx) * tx, b = Math.round(f.dot(lu) / tx) * tx; q.copy(lr).multiplyScalar(a).addScaledVector(lu, b).addScaledVector(ld, f.dot(ld)); L.target.position.copy(q); L.position.copy(q).addScaledVector(ld, 32);
    for (const b of balloons) b.position.y = Math.sin(U.t.value * .5) * 1.2;
    for (let i = 0; i < PN; i++) { const k = i * 3, a = U.t.value * .8 + pv[i] * 40; pp[k] += Math.sin(a) * dt * .5; pp[k + 1] += pVel * (.5 + pv[i]) * dt; const dx = pp[k] - cam.position.x, dy = pp[k + 1] - cam.position.y, dz = pp[k + 2] - cam.position.z; if (dx < -18) pp[k] += 36; else if (dx > 18) pp[k] -= 36; if (dy < -12) pp[k + 1] += 24; else if (dy > 12) pp[k + 1] -= 24; if (dz > 0) pp[k + 2] -= 50; else if (dz < -50) pp[k + 2] += 50; } pts.geometry.attributes.position.needsUpdate = true; } };
}
