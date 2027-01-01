// The Earth over the Moon: real coastlines (rough outlines, roughened by noise), deserts, ice, moving clouds, night side and a blue atmosphere.
import * as T from 'three';
// outlines: longitude, latitude, ...
const LAND = [
  [-17, 15, -16, 21, -10, 30, -6, 36, 3, 37, 10, 37, 11, 33, 20, 31, 25, 32, 32, 31, 35, 25, 39, 16, 43, 11, 51, 12, 47, 3, 41, -3, 39, -9, 40, -15, 35, -20, 35, -24, 32, -28, 27, -33, 19, -35, 16, -28, 12, -17, 13, -8, 9, -1, 9, 4, 4, 6, -4, 5, -8, 4, -13, 8], // Africa
  [49, -12, 50, -16, 47, -25, 44, -24, 44, -17],
  [-9, 37, -9, 43, -2, 43, -1, 46, -5, 48, 2, 51, 8, 54, 8, 57, 11, 55, 14, 54, 20, 55, 24, 59, 30, 60, 22, 61, 25, 65, 18, 62, 17, 57, 13, 56, 11, 59, 5, 60, 6, 63, 14, 68, 25, 71, 40, 67, 45, 68, 60, 69, 70, 73, 85, 74, 105, 78, 115, 74, 140, 73, 160, 70, 180, 69, 178, 63, 163, 60, 162, 56, 157, 51, 155, 58, 142, 59, 136, 54, 141, 52, 138, 46, 130, 42, 129, 35, 126, 35, 125, 39, 118, 39, 122, 37, 119, 35, 122, 30, 118, 24, 109, 21, 106, 19, 109, 12, 105, 9, 100, 13, 104, 2, 101, 3, 98, 9, 97, 17, 91, 22, 87, 21, 80, 15, 80, 11, 77, 8, 73, 17, 70, 21, 66, 25, 57, 26, 51, 28, 48, 30, 52, 24, 56, 26, 59, 22, 52, 16, 44, 12, 39, 21, 35, 28, 34, 31, 36, 36, 27, 37, 26, 40, 29, 41, 41, 41, 39, 45, 33, 45, 29, 45, 28, 41, 23, 40, 23, 37, 21, 37, 19, 42, 13, 45, 18, 40, 16, 38, 12, 42, 8, 44, 3, 43, 0, 39, -2, 37], // Europe and Asia
  [-5, 50, 1, 51, 0, 53, -2, 57, -5, 58, -4, 54], [-10, 52, -6, 52, -6, 55, -9, 54], [-24, 65, -14, 65, -18, 63], [130, 32, 136, 34, 141, 36, 142, 43, 145, 44, 140, 42, 137, 37], [109, 1, 117, 7, 118, 1, 115, -4, 110, -3], [95, 5, 104, -3, 105, -6, 101, -3], [105, -6, 114, -7, 114, -9, 106, -7], [120, 18, 122, 17, 126, 7, 122, 10], [120, 1, 125, 1, 122, -5, 119, -4], [131, -1, 141, -3, 150, -10, 142, -9, 137, -7],
  [114, -22, 114, -34, 118, -35, 131, -32, 138, -35, 144, -39, 150, -37, 153, -28, 146, -19, 142, -11, 140, -17, 136, -12, 130, -12, 125, -15], [173, -35, 178, -38, 174, -42, 168, -46, 167, -45, 173, -40], // Australia, New Zealand
  [-168, 66, -156, 71, -130, 70, -110, 68, -95, 68, -82, 69, -87, 64, -94, 60, -92, 57, -82, 55, -80, 51, -78, 58, -77, 62, -68, 59, -60, 55, -56, 52, -65, 49, -61, 46, -70, 43, -74, 40, -76, 35, -81, 31, -80, 25, -83, 30, -90, 29, -97, 27, -97, 21, -94, 18, -88, 21, -88, 16, -83, 14, -82, 9, -77, 8, -85, 10, -95, 15, -105, 20, -112, 29, -110, 23, -117, 33, -124, 40, -124, 48, -135, 58, -150, 60, -162, 55, -158, 59, -165, 62], // North America
  [-120, 72, -100, 77, -98, 72], [-88, 73, -68, 70, -64, 64, -75, 66], [-90, 78, -65, 82, -78, 76], [-85, 22, -75, 20, -78, 22], [-72, 78, -50, 82, -22, 81, -22, 71, -42, 60, -53, 67, -58, 75],
  [-77, 8, -72, 12, -62, 10, -51, 4, -50, 0, -35, -6, -39, -15, -41, -22, -48, -27, -54, -34, -62, -39, -65, -45, -69, -52, -72, -53, -75, -46, -71, -30, -70, -18, -76, -14, -81, -5, -78, 1], // South America
  [-180, -78, -120, -73, -70, -72, -60, -64, -55, -73, -10, -71, 50, -67, 110, -66, 150, -69, 180, -78, 180, -90, -180, -90],
];
const DESERT = [[5, 24, 24, 8], [25, 24, 14, 8], [46, 23, 11, 8], [60, 32, 11, 6], [88, 41, 18, 5], [132, -25, 14, 7], [21, -24, 7, 6], [-110, 32, 9, 7], [-69, -24, 4, 9], [-67, -42, 4, 7]]; // lon, lat, half width, half height
let mask;
const land = () => {
  if (mask) return mask; const w = 1024, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), X = l => (l + 180) / 360 * w, Y = l => (90 - l) / 180 * h;
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'lighter'; x.filter = 'blur(3px)'; x.fillStyle = '#f00';
  for (const p of LAND) { x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(X(p[i]), Y(p[i + 1])); x.fill(); }
  x.filter = 'blur(12px)'; x.fillStyle = '#0f0'; for (const [l, b, rx, ry] of DESERT) { x.beginPath(); x.ellipse(X(l), Y(b), rx / 360 * w, ry / 180 * h, 0, 0, 7); x.fill(); }
  mask = new T.CanvasTexture(c); mask.wrapS = T.RepeatWrapping; mask.anisotropy = 8; return mask;
};
const SUN = new T.Vector3(-.68, .34, .65).normalize(); // lights the side that faces the player, with the night to the right
const VERT = 'varying vec3 o,n,w;varying vec2 u;void main(){o=normalize(position);u=uv;n=normalize(mat3(modelMatrix)*position);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}';
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
export function earth(radius, U) {
  const g = new T.Group(), sun = { value: SUN };
  const ball = new T.Mesh(new T.SphereGeometry(radius, 96, 64), new T.ShaderMaterial({ uniforms: { uM: { value: land() }, uN: U.noise, uT: U.t, L: sun }, vertexShader: VERT, fragmentShader: `precision highp sampler3D;varying vec3 o,n,w;varying vec2 u;uniform sampler2D uM;uniform sampler3D uN;uniform float uT;uniform vec3 L;
float nz(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture(uN,(i+f+.5)/64.).r;}
float f5(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*nz(p);p=p*2.03+1.7;a*=.5;}return s;}
float cloud(vec3 q){vec3 p=q*vec3(2.6,4.6,2.6)+20.;p.x+=uT*.006;vec3 k=vec3(f5(p+3.1),f5(p+7.7),f5(p+12.3))-.48;return smoothstep(.49,.70,f5(p+k*3.2)+.05*cos(q.y*9.));}
void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w);vec2 m=texture2D(uM,u).rg;float r=f5(o*7.+20.),r2=f5(o*19.+9.),la=abs(asin(clamp(o.y,-1.,1.)));
float h=m.r+(r-.48)*.55+(r2-.48)*.25,ld=smoothstep(.46,.54,h),dry=clamp(m.g*1.5+(r-.5)*.8,0.,1.);
vec3 sea=mix(vec3(.006,.022,.075),vec3(.018,.10,.17),smoothstep(.12,.48,h));
vec3 gr=mix(vec3(.022,.060,.016),vec3(.085,.105,.035),smoothstep(.38,.6,r2));gr=mix(gr,vec3(.10,.085,.055),smoothstep(.75,1.05,la+(r-.5)*.3));
vec3 c=mix(sea,mix(gr,mix(vec3(.30,.19,.09),vec3(.46,.33,.18),r2*1.3-.2),dry),ld);
float ice=smoothstep(1.10,1.20,la+(r-.48)*.35+ld*.08-(o.y>0.?.03:0.));c=mix(c,vec3(.72,.78,.84),ice);
float d=dot(N,L),day=smoothstep(-.10,.45,d),cl=cloud(o),sh=cloud(normalize(o+.018*vec3(-1.,.5,.2)));
c*=1.-.45*sh*(1.-cl);vec3 R=reflect(-L,N);float sp=pow(max(dot(R,V),0.),38.)*(1.-ld)*(1.-ice)*(1.-cl);
c=mix(c,vec3(.86,.89,.93)*(.78+.3*r2),cl*.92);c=c*day*2.1+vec3(1.,.85,.6)*sp*.55;
c+=vec3(1.,.55,.2)*ld*(1.-ice)*(1.-cl)*(1.-smoothstep(-.18,.05,d))*smoothstep(.60,.74,f5(o*34.+5.))*.5;
float rim=1.-max(dot(N,V),0.);c=mix(c,vec3(.16,.38,.85)*day*1.5,clamp(pow(rim,2.6)*.85+.05,0.,.9));gl_FragColor=vec4(c,1.);` + END }));
  const air = new T.Mesh(new T.SphereGeometry(radius * 1.07, 64, 48), new T.ShaderMaterial({ side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { L: sun }, vertexShader: VERT, fragmentShader: `varying vec3 o,n,w;varying vec2 u;uniform vec3 L;void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w);float a=pow(clamp(-dot(N,V)/.36,0.,1.),2.6)*smoothstep(-.35,.5,dot(N,L));gl_FragColor=vec4(vec3(.2,.48,1.)*a*.9,1.);` + END }));
  ball.rotation.set(.3, -Math.PI / 2 - .25, .35); g.add(ball, air); return g;
}
