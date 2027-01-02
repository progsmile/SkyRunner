// The look of the picture: vivid colours with slightly cool shadows and warm lights (inside the tone mapping, so it costs nothing), then one pass over the finished picture: sharper detail and a soft glow around the brightest areas.
import * as T from 'three';
export function gradeColours() {
  const k = 'tonemapping_pars_fragment', a = T.ShaderChunk[k], b = a.replace(/vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{\s*return color;\s*\}/, `vec3 CustomToneMapping(vec3 color){
vec3 c=ACESFilmicToneMapping(color);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.09);c=max(c,0.);
c*=mix(vec3(.96,1.0,1.05),vec3(1.03,1.0,.96),smoothstep(.02,.62,l));
c=mix(c,c*c*(3.-2.*c),.35);return clamp(c,0.,1.);}`);
  if (a === b) console.warn('film.js: this version of three.js has a different tone mapping chunk; colours are not graded'); T.ShaderChunk[k] = b; return T.CustomToneMapping;
}
// The finished picture is copied, shrunk, blurred and added back. Works on the small copies only, so it stays cheap.
export function makeGlow(r) {
  const size = new T.Vector2(), last = new T.Vector2(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)), scene = new T.Scene(); quad.frustumCulled = false; scene.add(quad); let shot, a, b;
  const pass = (fragmentShader, extra) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, d: { value: new T.Vector2() } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform vec2 d;' + fragmentShader, ...extra });
  const bright = pass('void main(){vec3 c=(texture2D(t,u+d).rgb+texture2D(t,u-d).rgb+texture2D(t,u+vec2(d.x,-d.y)).rgb+texture2D(t,u+vec2(-d.x,d.y)).rgb)*.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.80,1.,l),1.);}');
  const blur = pass('void main(){vec3 c=texture2D(t,u).rgb*.227;c+=(texture2D(t,u+d*1.385).rgb+texture2D(t,u-d*1.385).rgb)*.316;c+=(texture2D(t,u+d*3.231).rgb+texture2D(t,u-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}');
  const add = pass(`uniform sampler2D pic;void main(){vec3 c=texture2D(pic,u).rgb,m=(texture2D(pic,u+vec2(d.x,0.)).rgb+texture2D(pic,u-vec2(d.x,0.)).rgb+texture2D(pic,u+vec2(0.,d.y)).rgb+texture2D(pic,u-vec2(0.,d.y)).rgb)*.25;
c=clamp(c+clamp((c-m)*.55,-.09,.09),0.,1.);vec3 g=texture2D(t,u).rgb*.26;gl_FragColor=vec4(c+g*(1.-c),1.);}`); add.uniforms.pic = { value: null }; // sharpened, then the glow as a screen blend: never burns out
  const draw = (m, tex, x, y, to) => { m.uniforms.t.value = tex; m.uniforms.d.value.set(x, y); quad.material = m; r.setRenderTarget(to); r.render(scene, cam); };
  return () => {
    r.getDrawingBufferSize(size);
    if (!size.equals(last)) { last.copy(size); shot?.dispose(); a?.dispose(); b?.dispose(); const w = Math.max(1, size.x >> 2), h = Math.max(1, size.y >> 2), o = { depthBuffer: false }; shot = new T.FramebufferTexture(size.x, size.y); shot.minFilter = shot.magFilter = T.LinearFilter; a = new T.WebGLRenderTarget(w, h, o); b = new T.WebGLRenderTarget(w, h, o); }
    const auto = r.autoClear, sh = r.shadowMap.autoUpdate; r.copyFramebufferToTexture(shot); r.autoClear = false; r.shadowMap.autoUpdate = false;
    draw(bright, shot, 1 / size.x, 1 / size.y, a); for (const k of [1, 2.4]) { draw(blur, a.texture, k / a.width, 0, b); draw(blur, b.texture, 0, k / a.height, a); }
    add.uniforms.pic.value = shot; draw(add, a.texture, 1 / size.x, 1 / size.y, null); r.autoClear = auto; r.shadowMap.autoUpdate = sh;
  };
}
// film grain: a small noise tile over the picture
export function grain(el) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), I = x.createImageData(128, 128); for (let i = 0; i < I.data.length; i += 4) { const v = Math.random() * 255; I.data[i] = I.data[i + 1] = I.data[i + 2] = v; I.data[i + 3] = 9; } x.putImageData(I, 0, 0); el.style.backgroundImage = `url(${c.toDataURL()})`; }
