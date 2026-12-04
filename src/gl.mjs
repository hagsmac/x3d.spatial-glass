// Spatial Glass renderer, WebGL2. One frame:
//  1 environment: sky, then lit meshes, into an HDR target with depth;
//  2 a dual-Kawase pyramid of that image (5 down, 4 up): frosted glass reads it at any roughness;
//  3 the scene copied to a second target that shares the depth, then every glass panel as one
//    instanced quad with an analytic rounded-box SDF: frost, edge refraction, rim light,
//    fresnel, fingertip proximity glow, elevation shadows; nearer panels later, depth-tested;
//  4 every piece of text in one instanced draw from a single atlas;
//  5 bloom from the pyramid and a filmic tone map to the screen.

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]), norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
export const M = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(f, a, n, z) { const t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]; },
  look(e, c, u) { const z = V.norm(V.sub(e, c)), x = V.norm(V.cross(u, z)), y = V.cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]; },
  trs(t, r = [0, 0, 0], s = [1, 1, 1]) { // rotation as Y then X then Z angles (radians)
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(r[0]), Math.sin(r[0]), Math.cos(r[1]), Math.sin(r[1]), Math.cos(r[2]), Math.sin(r[2])];
    const Ry = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1], Rx = [1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1], Rz = [cz, sz, 0, 0, -sz, cz, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const R = M.mul(Ry, M.mul(Rx, Rz)), S = [s[0], 0, 0, 0, 0, s[1], 0, 0, 0, 0, s[2], 0, 0, 0, 0, 1];
    const o = M.mul(R, S); o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; return o;
  },
  inv(m) { const a = m, o = new Array(16); const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = a; const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32; const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d; o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d; o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d; o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d; o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d; o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d; o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d; o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d; return o; },
};

const HDR = 'precision highp float;';
const FS_TRI = `#version 300 es
out vec2 vUV; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUV = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;

const SKY = `#version 300 es
${HDR} in vec2 vUV; out vec4 o; uniform mat4 uInv; uniform vec3 uTop, uHorizon, uGround; uniform float uStars, uTime;
float h(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.x+p.y)*p.z); }
void main(){ vec4 a = uInv*vec4(vUV*2.-1., 1., 1.); vec3 d = normalize(a.xyz/a.w);
  float y = d.y; vec3 c = y > 0. ? mix(uHorizon, uTop, pow(clamp(y,0.,1.), .55)) : mix(uHorizon, uGround, pow(clamp(-y*3.,0.,1.), .6));
  vec3 q = floor(d*420.); float s = h(q); float tw = .6+.4*sin(uTime*1.7+s*40.);
  c += uStars * step(.9965, s) * tw * smoothstep(-.05, .25, y) * vec3(.9,.95,1.)*2.2;
  float neb = smoothstep(.0, 1., sin(d.x*3.1+d.z*1.7)*.5+.5) * smoothstep(.0,.6,y) * smoothstep(1.,.2,y);
  c += uStars * neb * .06 * uTop.zxy;
  o = vec4(c, 1.); }`;

const MESH_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uVP, uM; out vec3 vN, vW;
void main(){ vec4 w = uM*vec4(aP,1.); vW = w.xyz; vN = normalize(mat3(uM)*aN); gl_Position = uVP*w; }`;
const MESH_FS = `#version 300 es
${HDR} in vec3 vN, vW; out vec4 o; uniform vec3 uCol, uEmis, uL, uLc, uAmb, uEye, uHaze; uniform float uFog, uGrid, uRough, uMetal;
void main(){ vec3 n = normalize(vN), v = normalize(uEye-vW), l = normalize(uL), h = normalize(l+v);
  float nl = max(dot(n,l),0.), sh = pow(max(dot(n,h),0.), mix(90., 6., uRough));
  vec3 base = uCol;
  if (uGrid > 0.) { vec2 g = .5-abs(fract(vW.xz*2.)-.5); vec2 lw = fwidth(vW.xz*2.)*1.2; float line = 1.-min(smoothstep(0., lw.x+.01, g.x), smoothstep(0., lw.y+.01, g.y));
    base = mix(base, base*2.2+uEmis*.0, line*.0); o = vec4(0);
    vec3 c = base*(uAmb + uLc*nl) + uEmis*line*uGrid; float f = 1.-exp(-uFog*length(uEye-vW)); o = vec4(mix(c, uHaze, f), 1.); return; }
  vec3 spec = mix(vec3(.04), base, uMetal) * sh * uLc * (1.-uRough*.6);
  float rim = pow(1.-max(dot(n,v),0.), 3.)*.35;
  vec3 c = base*(1.-uMetal*.7)*(uAmb + uLc*nl) + spec + uEmis + rim*uAmb;
  float f = 1.-exp(-uFog*length(uEye-vW)); o = vec4(mix(c, uHaze, f), 1.); }`;

const DOWN = `#version 300 es
${HDR} in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uH;
void main(){ vec4 s = texture(uT, vUV)*4.; s += texture(uT, vUV-uH); s += texture(uT, vUV+uH); s += texture(uT, vUV+vec2(uH.x,-uH.y)); s += texture(uT, vUV-vec2(uH.x,-uH.y)); o = s/8.; }`;
const UP = `#version 300 es
${HDR} in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uH;
void main(){ vec4 s = texture(uT, vUV+vec2(-uH.x*2.,0.)); s += texture(uT, vUV+vec2(-uH.x,uH.y))*2.; s += texture(uT, vUV+vec2(0.,uH.y*2.)); s += texture(uT, vUV+vec2(uH.x,uH.y))*2.;
  s += texture(uT, vUV+vec2(uH.x*2.,0.)); s += texture(uT, vUV+vec2(uH.x,-uH.y))*2.; s += texture(uT, vUV+vec2(0.,-uH.y*2.)); s += texture(uT, vUV+vec2(-uH.x,-uH.y))*2.; o = s/12.; }`;
const COPY = `#version 300 es
${HDR} in vec2 vUV; out vec4 o; uniform sampler2D uT; void main(){ o = texture(uT, vUV); }`;

const PANEL_VS = `#version 300 es
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iC; layout(location=2) in vec4 iX; layout(location=3) in vec4 iY;
layout(location=4) in vec4 iP1; layout(location=5) in vec4 iT; layout(location=6) in vec4 iP2; layout(location=7) in vec4 iP3;
uniform mat4 uVP; out vec2 vUV; out vec3 vW, vN; flat out vec4 p1, tint, p2, p3; const float E = 1.18;
void main(){ vec2 q = (aQ-.5)*E; vec3 w = iC.xyz + iX.xyz*q.x + iY.xyz*q.y; vW = w; vN = normalize(cross(iX.xyz, iY.xyz));
  vUV = aQ; p1 = iP1; tint = iT; p2 = iP2; p3 = iP3; gl_Position = uVP*vec4(w,1.); }`;
const PANEL_FS = `#version 300 es
${HDR} in vec2 vUV; in vec3 vW, vN; flat in vec4 p1, tint, p2, p3; out vec4 o;
uniform sampler2D uS, uB1, uB2, uB3, uB4; uniform vec2 uRes; uniform vec3 uEye, uRimC, uGlowC; uniform vec4 uF[2]; uniform float uTime;
const float E = 1.18;
float sdRB(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
vec3 frosted(vec2 uv, float f){ f = clamp(f,0.,1.)*4.; vec3 a = texture(uS,uv).rgb, b = texture(uB1,uv).rgb, c = texture(uB2,uv).rgb, d = texture(uB3,uv).rgb, e = texture(uB4,uv).rgb;
  return f < 1. ? mix(a,b,f) : f < 2. ? mix(b,c,f-1.) : f < 3. ? mix(c,d,f-2.) : mix(d,e,f-3.); }
void main(){
  vec2 size = p1.xy; float r = min(p1.z, min(size.x,size.y)*.5); int kind = int(p2.x+.5);
  vec2 p = (vUV-.5)*size*E; float d = sdRB(p, size*.5, r); float aa = max(fwidth(d), 1e-3);
  if (kind == 4) { // soft elevation shadow, drawn on the plane behind
    float bl = p3.y; float a = (1.-smoothstep(-bl, bl*1.6, d)) * p3.z; if (a < .003) discard; o = vec4(0.,0.,0.,a); return; }
  float inside = 1.-smoothstep(-aa, aa, d); if (inside <= .002) discard;
  vec2 suv = gl_FragCoord.xy/uRes;
  vec2 g = vec2(dFdx(d), dFdy(d)); g = g/max(length(g),1e-6);
  float edge = smoothstep(-7., 0., d);
  suv -= g*edge*edge*.010*p1.w;                          // thicker glass bends the backdrop more at its rim
  vec3 bg = frosted(clamp(suv, .001, .999), p1.w);
  vec3 c = mix(bg, tint.rgb, tint.a);
  if (kind == 1) c = tint.rgb*(1.02-.10*vUV.y) + bg*.04;  // solid: a filled control, faint gradient
  if (kind == 2) { float fill = step(vUV.x, p2.w); c = mix(mix(bg, tint.rgb, .18), tint.rgb, fill); }
  if (kind == 3) c = mix(bg, tint.rgb, tint.a*.35);      // outline only
  c += vec3(.05)*(vUV.y)*float(kind==0);                  // sky light from above on glass
  float rim = (1.-smoothstep(0., aa, d))*smoothstep(-2.2-aa*1.5, -.2, d);
  float side = clamp(dot(normalize(p+1e-4), normalize(vec2(-.55,.85)))*.5+.5, 0., 1.);
  c += uRimC*rim*(.22+.78*side)*p2.z;
  if (kind == 3) c += tint.rgb*rim*1.6;
  vec3 vdir = normalize(uEye-vW); float fr = pow(1.-abs(dot(vdir, vN)), 3.);
  c += fr*.10*float(kind==0);
  c += tint.rgb*p2.y*smoothstep(-9., 0., d)*.9;              // emissive accent, at the rim only so labels stay legible
  c *= 1. + p3.x*.22;                                      // hover
  c *= 1. - clamp(p3.w, 0., 1.)*.18;                       // pressed in: a little darker
  for (int i = 0; i < 2; i++) { float fd = distance(vW, uF[i].xyz); float near = uF[i].w;
    c += uGlowC*near*exp(-fd*fd/(.035*.035))*.55;           // proximity light before contact
    c += uGlowC*near*rim*exp(-fd*fd/(.09*.09))*1.4; }       // borders light up near the finger
  float alpha = inside*tint.w; alpha = kind == 0 ? inside : inside;
  o = vec4(c*inside, inside); }`;

const TEXT_VS = `#version 300 es
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iC; layout(location=2) in vec4 iX; layout(location=3) in vec4 iY; layout(location=4) in vec4 iUV; layout(location=5) in vec4 iK;
uniform mat4 uVP; out vec2 vUV; flat out vec4 k; void main(){ vec3 w = iC.xyz + iX.xyz*(aQ.x-.5) + iY.xyz*(aQ.y-.5); vUV = mix(iUV.xy, iUV.zw, vec2(aQ.x, 1.-aQ.y)); k = iK; gl_Position = uVP*vec4(w,1.); }`;
const TEXT_FS = `#version 300 es
${HDR} in vec2 vUV; flat in vec4 k; out vec4 o; uniform sampler2D uA;
vec3 lin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(vec3(.04045), c)); }
void main(){ vec4 t = texture(uA, vUV); vec3 c = t.a > 0. ? t.rgb/t.a : vec3(0.); o = vec4(lin(c)*t.a, t.a)*k.w; } // the atlas holds sRGB canvas colours`;

const FINAL = `#version 300 es
${HDR} in vec2 vUV; out vec4 o; uniform sampler2D uT, uB; uniform float uExp, uBloom, uTone, uVig;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
void main(){ vec3 c = texture(uT, vUV).rgb + texture(uB, vUV).rgb*uBloom; c = uTone > .5 ? clamp(c*uExp, 0., 1.) : aces(c*uExp);
  vec2 q = vUV-.5; c *= 1.-dot(q,q)*.35*uVig; o = vec4(mix(c*12.92, 1.055*pow(c, vec3(1./2.4))-.055, step(vec3(.0031308), c)), 1.); }`;

function geo(kind) {
  const P = [], N = [], I = [];
  if (kind === 'sphere') {
    const a = 24, b = 16;
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const t = j / b * Math.PI, f = i / a * 2 * Math.PI, n = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]; P.push(...V.mul(n, 0.5)); N.push(...n); }
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const k = j * (a + 1) + i; I.push(k, k + 1, k + a + 1, k + 1, k + a + 2, k + a + 1); }
  } else if (kind === 'cyl') {
    const a = 24;
    for (let i = 0; i <= a; i++) { const f = i / a * 2 * Math.PI, c = Math.cos(f), s = Math.sin(f); P.push(c * .5, -.5, s * .5, c * .5, .5, s * .5); N.push(c, 0, s, c, 0, s); }
    for (let i = 0; i < a; i++) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    for (const y of [-.5, .5]) { const o = P.length / 3; P.push(0, y, 0); N.push(0, Math.sign(y), 0); for (let i = 0; i <= a; i++) { const f = i / a * 2 * Math.PI; P.push(Math.cos(f) * .5, y, Math.sin(f) * .5); N.push(0, Math.sign(y), 0); } for (let i = 0; i < a; i++) y > 0 ? I.push(o, o + i + 2, o + i + 1) : I.push(o, o + i + 1, o + i + 2); }
  } else { // box
    const F = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
    for (const [n, u, v] of F) { const o = P.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(...V.add(V.mul(n, .5), V.add(V.mul(u, a * .5), V.mul(v, b * .5)))); N.push(...n); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  }
  return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint16Array(I) };
}

/** Text atlas: one canvas, shelf-packed regions, drawn once per change at `ppm` px per mm. */
export class Atlas {
  constructor(size = 2048, ppm = 3) { this.c = document.createElement('canvas'); this.c.width = this.c.height = size; this.x = this.ctx = this.c.getContext('2d'); this.size = size; this.ppm = ppm; this.reset(); }
  reset() { this.ctx.clearRect(0, 0, this.size, this.size); this.sx = 2; this.sy = 2; this.sh = 0; this.map = new Map(); this.dirty = true; this.ver = (this.ver || 0) + 1; }
  /** Region for a block of text of `w`×`h` mm; returns uv rect. `draw(ctx, scale)` paints it at the origin. */
  put(key, w, h, draw) {
    const hit = this.map.get(key); if (hit) return hit;
    const pw = Math.ceil(w * this.ppm) + 4, ph = Math.ceil(h * this.ppm) + 4;
    if (this.sx + pw > this.size) { this.sx = 2; this.sy += this.sh + 2; this.sh = 0; }
    if (this.sy + ph > this.size) return null;
    const x = this.sx, y = this.sy; this.sx += pw + 2; this.sh = Math.max(this.sh, ph);
    const g = this.ctx; g.save(); g.translate(x + 2, y + 2); g.scale(this.ppm, this.ppm); draw(g); g.restore();
    const uv = [(x + 2) / this.size, (y + 2) / this.size, (x + 2 + w * this.ppm) / this.size, (y + 2 + h * this.ppm) / this.size];
    this.map.set(key, uv); this.dirty = true; this.ver = (this.ver || 0) + 1; return uv;
  }
}

export class Glass {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 is not available here');
    this.canvas = canvas; this.half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    const P = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), nm = a.name.replace(/\[0\]$/, ''); u[nm] = gl.getUniformLocation(p, a.name); } return { p, u }; };
    this.pr = { sky: P(FS_TRI, SKY), mesh: P(MESH_VS, MESH_FS), down: P(FS_TRI, DOWN), up: P(FS_TRI, UP), copy: P(FS_TRI, COPY), panel: P(PANEL_VS, PANEL_FS), text: P(TEXT_VS, TEXT_FS), final: P(FS_TRI, FINAL) };
    this.meshes = {}; for (const k of ['box', 'sphere', 'cyl']) { const g = geo(k), vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = (d, loc) => { const bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0); }; b(g.P, 0); b(g.N, 1); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.I, gl.STATIC_DRAW); this.meshes[k] = { vao, n: g.I.length }; }
    const inst = (vecs) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < vecs; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, vecs * 16, i * 16); gl.vertexAttribDivisor(i + 1, 1); } return { vao, b, vecs, n: 0 }; };
    this.panels = inst(7); this.texts = inst(5); this.empty = gl.createVertexArray();
    this.atlas = new Atlas(); this.atlasTex = gl.createTexture();
    this.env = { meshes: [], sky: { top: [.02, .03, .06], horizon: [.06, .08, .12], ground: [.01, .01, .02], stars: 1 }, light: { dir: [-.4, .8, .5], col: [1.4, 1.3, 1.2], amb: [.12, .13, .16] }, fog: .03, haze: [.06, .08, .12], rim: [.8, .85, .9], glow: [.5, .8, 1], bloom: .06, exposure: 1 };
    this.fingers = [[0, 0, 0, 0], [0, 0, 0, 0]];
    this.resize();
  }
  tex(w, h) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, this.half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, this.half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
  fb(t, depth) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); return f; }
  resize() {
    const gl = this.gl, d = Math.min(devicePixelRatio || 1, 2), c = this.canvas, w = Math.max(2, Math.round(c.clientWidth * d)), h = Math.max(2, Math.round(c.clientHeight * d));
    if (this.W === w && this.H === h) return; this.W = c.width = w; this.H = c.height = h;
    this.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    this.sceneT = this.tex(w, h); this.sceneF = this.fb(this.sceneT, this.depth); this.outT = this.tex(w, h); this.outF = this.fb(this.outT, this.depth);
    this.down = []; this.up = []; let a = w, b = h;
    for (let i = 0; i < 5; i++) { a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); const t = this.tex(a, b); this.down.push({ t, f: this.fb(t), w: a, h: b }); }
    for (let i = 0; i < 4; i++) { const s = this.down[i], t = this.tex(s.w, s.h); this.up.push({ t, f: this.fb(t), w: s.w, h: s.h }); }
  }
  setPanels(data, n) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.panels.b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); this.panels.n = n; }
  setTexts(data, n) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.texts.b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); this.texts.n = n; }
  pass(p, f, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.useProgram(p.p); gl.bindVertexArray(this.empty); }
  bind(p, name, t, unit) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u[name], unit); }
  camera(cam) { const a = this.W / this.H; this.P = M.persp(cam.fov || .8, a, .02, 200); this.Vw = M.look(cam.eye, cam.at, [0, 1, 0]); this.VP = M.mul(this.P, this.Vw); this.eye = cam.eye; return this.VP; }
  /** A world ray through a pixel of the canvas (CSS pixels). */
  ray(px, py) { if (!this.VP) return { o: [0, 0, 0], d: [0, 0, -1], none: true }; const r = this.canvas.getBoundingClientRect(), x = (px - r.left) / r.width * 2 - 1, y = 1 - (py - r.top) / r.height * 2, I = M.inv(this.VP); const un = (z) => { const v = [x, y, z, 1], o = [0, 0, 0, 0]; for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) o[rr] += I[k * 4 + rr] * v[k]; return [o[0] / o[3], o[1] / o[3], o[2] / o[3]]; }; const a = un(-1), b = un(1); return { o: a, d: V.norm(V.sub(b, a)) }; }
  render(cam, t) {
    const gl = this.gl, E = this.env, W = this.W, H = this.H; this.resize(); const VP = this.camera(cam);
    // 1 environment
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneF); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); let p = this.pr.sky; this.pass(p, this.sceneF, W, H); gl.uniformMatrix4fv(p.u.uInv, false, M.inv(VP)); gl.uniform3fv(p.u.uTop, E.sky.top); gl.uniform3fv(p.u.uHorizon, E.sky.horizon); gl.uniform3fv(p.u.uGround, E.sky.ground); gl.uniform1f(p.u.uStars, E.sky.stars); gl.uniform1f(p.u.uTime, t); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); p = this.pr.mesh; gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform3fv(p.u.uL, E.light.dir); gl.uniform3fv(p.u.uLc, E.light.col); gl.uniform3fv(p.u.uAmb, E.light.amb); gl.uniform3fv(p.u.uEye, cam.eye); gl.uniform3fv(p.u.uHaze, E.haze); gl.uniform1f(p.u.uFog, E.fog);
    for (const m of E.meshes) { const g = this.meshes[m.mesh]; gl.bindVertexArray(g.vao); gl.uniformMatrix4fv(p.u.uM, false, m.m); gl.uniform3fv(p.u.uCol, m.color); gl.uniform3fv(p.u.uEmis, m.emis || [0, 0, 0]); gl.uniform1f(p.u.uGrid, m.grid || 0); gl.uniform1f(p.u.uRough, m.rough ?? .6); gl.uniform1f(p.u.uMetal, m.metal || 0); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0); }
    gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST);
    // 2 blur pyramid
    let src = this.sceneT, sw = W, sh = H;
    for (const d of this.down) { p = this.pr.down; this.pass(p, d.f, d.w, d.h); this.bind(p, 'uT', src, 0); gl.uniform2f(p.u.uH, .5 / sw, .5 / sh); gl.drawArrays(gl.TRIANGLES, 0, 3); src = d.t; sw = d.w; sh = d.h; }
    for (let i = 3; i >= 0; i--) { const u = this.up[i]; p = this.pr.up; this.pass(p, u.f, u.w, u.h); this.bind(p, 'uT', src, 0); gl.uniform2f(p.u.uH, .5 / sw, .5 / sh); gl.drawArrays(gl.TRIANGLES, 0, 3); src = u.t; sw = u.w; sh = u.h; }
    // 3 scene into the out target, then glass
    p = this.pr.copy; this.pass(p, this.outF, W, H); this.bind(p, 'uT', this.sceneT, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.panels.n) {
      p = this.pr.panel; gl.useProgram(p.p); gl.bindVertexArray(this.panels.vao); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform2f(p.u.uRes, W, H); gl.uniform3fv(p.u.uEye, cam.eye); gl.uniform3fv(p.u.uRimC, E.rim); gl.uniform3fv(p.u.uGlowC, E.glow); gl.uniform1f(p.u.uTime, t); gl.uniform4fv(p.u.uF, this.fingers.flat());
      this.bind(p, 'uS', this.sceneT, 0); this.up.forEach((u, i) => this.bind(p, `uB${i + 1}`, u.t, i + 1));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.panels.n);
    }
    // 4 text
    if (this.texts.n) {
      if (this.atlas.dirty) { gl.bindTexture(gl.TEXTURE_2D, this.atlasTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlas.c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); this.atlas.dirty = false; }
      p = this.pr.text; gl.useProgram(p.p); gl.bindVertexArray(this.texts.vao); gl.uniformMatrix4fv(p.u.uVP, false, VP); this.bind(p, 'uA', this.atlasTex, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.texts.n);
    }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    // 5 to the screen
    p = this.pr.final; this.pass(p, null, W, H); this.bind(p, 'uT', this.outT, 0); this.bind(p, 'uB', this.up[1].t, 1); gl.uniform1f(p.u.uExp, E.exposure); gl.uniform1f(p.u.uBloom, E.bloom); gl.uniform1f(p.u.uTone, E.tone || 0); gl.uniform1f(p.u.uVig, E.vig ?? 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
