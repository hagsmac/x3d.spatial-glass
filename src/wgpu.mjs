// The same glass on x3d.wgpu. The environment becomes an X3D scene (one Transform and
// PhysicalMaterial per mesh, moved each frame through live edits); the panels and text
// are the page's own instance arrays, drawn by x3d.wgpu's WGSL glass pass.
import { V } from './gl.mjs';

const $ = (id) => document.getElementById(id);
const un = async (id) => new Uint8Array(await new Response(new Blob([Uint8Array.from(atob($(id).textContent.trim()), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
let mod = null;
export const available = () => !!(navigator.gpu && $('wgpu-wasm'));
async function load() { return mod || (mod = (async () => { const wasm = await un('wgpu-wasm'), url = URL.createObjectURL(new Blob([$('wgpu-js').textContent], { type: 'text/javascript' })), m = await import(url); URL.revokeObjectURL(url); await m.default({ module_or_path: wasm }); return m; })()); }

const srgb = (c) => c.map((v) => { v = Math.max(0, v); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; });
const f = (v) => +(+v).toFixed(5);
/** Translation, rotation (quaternion x y z w) and scale of a column-major matrix with orthogonal axes. */
export function decompose(m) {
  const c = [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]], s = c.map((v) => Math.hypot(...v) || 1e-9), r = c.map((v, i) => v.map((x) => x / s[i]));
  const [m00, m10, m20] = r[0], [m01, m11, m21] = r[1], [m02, m12, m22] = r[2], tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const k = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / k, (m02 - m20) / k, (m10 - m01) / k, 0.25 * k]; }
  else if (m00 > m11 && m00 > m22) { const k = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [0.25 * k, (m01 + m10) / k, (m02 + m20) / k, (m21 - m12) / k]; }
  else if (m11 > m22) { const k = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / k, 0.25 * k, (m12 + m21) / k, (m02 - m20) / k]; }
  else { const k = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / k, (m12 + m21) / k, 0.25 * k, (m10 - m01) / k]; }
  return { t: [m[12], m[13], m[14]], q, s };
}
const axisAngle = (q) => { const w = Math.max(-1, Math.min(1, q[3])), a = 2 * Math.acos(w), k = Math.sqrt(1 - w * w) || 1; return [q[0] / k, q[1] / k, q[2] / k, a]; };
const GEOM = { box: "<Box size='1 1 1'/>", sphere: "<Sphere radius='0.5'/>", cyl: "<Cylinder radius='0.5' height='1'/>" };

/** An X3D scene for a list of meshes and the light and sky of the theme. Every Transform and material is named, and
 *  a dormant interpolator ROUTEs to each, which is what lets x3d.wgpu's live edits reach them. */
export function sceneX3D(meshes, env, fov, flat = null) {
  const sky = flat || env.sky, sh = (c) => srgb(c).map(f).join(' ');
  const L = env.light, dir = V.norm(V.mul(L.dir, -1)), inten = Math.max(...L.col);
  const shapes = meshes.map((m, i) => { const d = decompose(m.m), a = axisAngle(d.q);
    return `<Transform DEF='M${i}' translation='${d.t.map(f).join(' ')}' rotation='${a.map(f).join(' ')}' scale='${d.s.map(f).join(' ')}'><Shape><Appearance><PhysicalMaterial DEF='P${i}' baseColor='${sh(m.color)}' emissiveColor='${sh((m.emis || [0, 0, 0]).map((v) => Math.min(v, 1)))}' metallic='${f(m.metal || 0)}' roughness='${f(m.rough ?? 0.6)}'/></Appearance>${GEOM[m.mesh]}</Shape></Transform>`; }).join('\n');
  const routes = meshes.map((_, i) => `<ROUTE fromNode='PI' fromField='value_changed' toNode='M${i}' toField='set_translation'/><ROUTE fromNode='CI' fromField='value_changed' toNode='P${i}' toField='set_emissiveColor'/>`).join('');
  return `<X3D profile='Full' version='4.0'><Scene><NavigationInfo headlight='false'/>
<Background skyColor='${sh(sky.top)} ${sh(sky.horizon)}' skyAngle='1.57' groundColor='${sh(sky.ground)}'/>
<Viewpoint position='0 1.5 2' fieldOfView='${f(fov)}'/>
<DirectionalLight direction='${dir.map(f).join(' ')}' intensity='${f(Math.min(1, inten / 1.6))}' color='${sh(V.mul(L.col, 1 / (inten || 1)))}'/>
<DirectionalLight direction='0 -1 0.2' intensity='${f(Math.min(1, V.len(L.amb) * 1.5))}' color='${sh(V.norm(L.amb))}'/>
<PositionInterpolator DEF='PI' key='0' keyValue='0 0 0'/><ColorInterpolator DEF='CI' key='0' keyValue='0 0 0'/>
${shapes}
${routes}</Scene></X3D>`;
}

export class WgpuGlass {
  static async open(canvas) {
    const m = await load(), v = await m.Viewer.create(canvas, 'webgpu');
    const g = new WgpuGlass(); g.v = v; g.c = canvas;
    v.set_option('tone_map', 1); v.set_option('bloom', 0.05); v.set_option('headlight', 0);
    return g;
  }
  /** Load an act's environment; returns the handles for the per-frame edits. */
  load(meshes, env, fov, flat) {
    this.v.load_scene(sceneX3D(meshes, env, fov, flat));
    this.n = meshes.length; this.kinds = meshes.map((x) => x.mesh).join();
    this.th = Int32Array.from(meshes.map((_, i) => this.v.handle(`M${i}`)));
    this.mh = Int32Array.from(meshes.map((_, i) => this.v.handle(`P${i}`)));
    this.trs = new Float32Array(10 * this.n); this.mat = new Float32Array(8 * this.n);
  }
  /** True when the mesh list no longer matches what is loaded (another act, or a different count). */
  stale(meshes) { return meshes.length !== this.n || meshes.map((x) => x.mesh).join() !== this.kinds; }
  update(meshes) {
    meshes.forEach((m, i) => { const d = decompose(m.m); this.trs.set([...d.t, ...d.q, ...d.s], 10 * i); this.mat.set([...srgb(m.color), ...srgb(m.emis || [0, 0, 0]), m.metal || 0, m.rough ?? 0.6], 8 * i); });
    this.v.set_trs(this.th, this.trs); this.v.set_materials(this.mh, this.mat);
  }
  size() { const d = Math.min(devicePixelRatio || 1, 2), w = Math.max(2, Math.round(this.c.clientWidth * d)), h = Math.max(2, Math.round(this.c.clientHeight * d)); if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; this.v.resize(w, h); } }
  /** The atlas canvas as RGBA levels: level 0, then each half of the one before, drawn by the 2D canvas. */
  atlas(src) {
    let w = src.width, h = src.height, levels = 1 + Math.floor(Math.log2(Math.min(w, h) / 64)), cur = src;
    for (let l = 0; l < levels; l++) {
      const c = l === 0 ? src : Object.assign(document.createElement('canvas'), { width: w, height: h });
      if (l) { const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, w, h); }
      const px = c.getContext('2d').getImageData(0, 0, w, h).data;
      this.v.glass_atlas(w, h, l, levels, new Uint8Array(px.buffer));
      cur = c; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
    }
  }
  draw(cam, panels, texts, style, t) {
    this.size();
    this.v.set_camera(cam.at[0], cam.at[1], cam.at[2], cam.dist, cam.yaw, -cam.pitch);
    this.v.glass_panels(panels); this.v.glass_texts(texts); this.v.glass_style(style);
    this.v.frame(t);
  }
  free() { try { this.v.free(); } catch (e) { /* gone */ } }
}
