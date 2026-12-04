// The worlds behind the glass: an airlock corridor open to a planet, a quiet studio for
// the Material ladder, an observatory deck for the Vue mixer; and the keeper, a figure
// whose right arm reaches with two-bone IK.
import { M, V } from './gl.mjs';
import { lin } from './space.mjs';

const seg = (a, b, r) => { // a cylinder from a to b of radius r
  const y = V.sub(b, a), L = V.len(y), yn = V.norm(y), t = Math.abs(yn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], x = V.norm(V.cross(t, yn)), z = V.cross(x, yn), m = V.mul(V.add(a, b), 0.5);
  return [x[0] * r * 2, x[1] * r * 2, x[2] * r * 2, 0, yn[0] * L, yn[1] * L, yn[2] * L, 0, z[0] * r * 2, z[1] * r * 2, z[2] * r * 2, 0, m[0], m[1], m[2], 1];
};
const ball = (c, r) => M.trs(c, [0, 0, 0], [r * 2, r * 2, r * 2]);

export function airlock(th, t, st = {}) {
  const p = th.hex, mass = lin(p.mass), plate = lin(p.plate), accent = lin(p.accent), alert = lin(p.alert), out = [];
  const add = (mesh, m, color, o = {}) => out.push({ mesh, m, color, ...o });
  add('box', M.trs([0, -0.02, -2], [0, 0, 0], [3.2, 0.04, 9]), V.mul(plate, 0.7), { grid: 1.4, emis: V.mul(accent, 0.5), rough: 0.5 });
  for (let i = 0; i < 7; i++) { // ribs of the corridor
    const z = 1.4 - i * 1.15, a = st.sealed ? 0 : 0;
    for (const s of [-1, 1]) { add('box', M.trs([s * 1.55, 1.2, z], [0, 0, 0], [0.12, 2.4, 0.16]), mass, { rough: 0.35, metal: 0.6 }); add('box', M.trs([s * 1.42, 2.25, z], [0, 0, s * 0.6], [0.4, 0.1, 0.16]), mass, { rough: 0.35, metal: 0.6 }); }
    add('box', M.trs([0, 2.48, z], [0, 0, 0], [2.4, 0.1, 0.16]), mass, { rough: 0.4, metal: 0.5 });
    add('box', M.trs([0, 2.41, z], [0, 0, 0], [1.6, 0.02, 0.05]), [0, 0, 0], { emis: V.mul(lin(p.ink), 1.2 + a) });
  }
  for (const s of [-1, 1]) for (const h of [0.35, 0.55]) add('cyl', M.trs([s * 1.38, h, -2], [Math.PI / 2, 0, 0], [0.07, 9, 0.07]), V.mul(mass, 1.4), { rough: 0.25, metal: 0.8 });
  // beacons: pulse in the alert colour while pressure is critical
  const pulse = st.critical ? 0.5 + 0.5 * Math.sin(t * 6) : 0.05;
  for (const s of [-1, 1]) for (const z of [0.8, -1.5, -3.8]) add('sphere', ball([s * 1.3, 2.05, z], 0.07), alert, { emis: V.mul(alert, 2.5 * pulse) });
  // the outer door: two halves that close when sealed
  const close = st.door ?? 0;
  for (const s of [-1, 1]) add('box', M.trs([s * (0.36 + 0.9 * (1 - close)), 1.2, -5.6], [0, 0, 0], [0.74, 2.4, 0.1]), V.mul(mass, 1.2), { rough: 0.3, metal: 0.7 });
  add('box', M.trs([0, 1.2, -5.62], [0, 0, 0], [0.02, 2.3, 0.105]), [0, 0, 0], { emis: V.mul(alert, close * 1.5) });
  // the view: a planet and its moon
  add('sphere', M.trs([5, -6, -60], [0, t * 0.01, 0], [44, 44, 44]), V.mul(lin(p.sequential?.[1] || p.haze), 0.8), { emis: V.mul(lin(p.haze), 0.4), rough: 0.9 });
  add('sphere', M.trs([-16, 9, -70], [0, 0, 0], [5, 5, 5]), V.mul(lin(p.ink), 0.6), { rough: 0.9 });
  return out;
}

export function studio(th, t) {
  const p = th.hex, out = [], add = (mesh, m, color, o = {}) => out.push({ mesh, m, color, ...o });
  add('box', M.trs([0, -0.02, -1], [0, 0, 0], [8, 0.04, 8]), V.mul(lin(p.plate), 0.9), { rough: 0.8, grid: 0.25, emis: V.mul(lin(p.accent), 0.25) });
  add('box', M.trs([0, 1.6, -1.4], [0, 0, 0], [6, 3.2, 0.05]), V.mul(V.add(lin(p.ground), lin(p.mass)), 0.45), { rough: 0.95 });
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + t * 0.05; add('sphere', ball([Math.cos(a) * 2.2, 1.1 + Math.sin(a * 2 + t * 0.3) * 0.5, -1.2 + Math.sin(a) * 0.3], 0.12), lin(p.categorical[i % p.categorical.length]), { emis: V.mul(lin(p.categorical[i % p.categorical.length]), 0.9), rough: 0.3 }); }
  return out;
}

export function deck(th, t) {
  const p = th.hex, out = [], add = (mesh, m, color, o = {}) => out.push({ mesh, m, color, ...o });
  add('cyl', M.trs([0, -0.05, -0.6], [0, 0, 0], [7, 0.1, 7]), V.mul(lin(p.plate), 0.8), { rough: 0.4, metal: 0.4, grid: 0.6, emis: V.mul(lin(p.accent), 0.4) });
  const planets = p.categorical.slice(0, 5);
  planets.forEach((c, i) => { const r = 2.4 + i * 0.55, a = t * (0.25 / (i + 1)) + i * 1.3; add('sphere', ball([Math.cos(a) * r, 1.4 + Math.sin(i) * 0.4, -2 + Math.sin(a) * r * 0.5], 0.12 + i * 0.03), lin(c), { emis: V.mul(lin(c), 0.6), rough: 0.5 }); });
  add('sphere', ball([-1.6, 2.3, -3.2], 0.3), lin(p.accent), { emis: V.mul(lin(p.accent), 1.6) });
  return out;
}

/** The keeper: a figure standing at `pos` facing `yaw`, right fingertip reaching for `reach` (or resting). */
export class Keeper {
  constructor(pos, yaw = 0) { this.pos = pos; this.yaw = yaw; this.reach = null; this.tip = null; this.look = null; }
  rot(v) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; }
  local(v) { return V.add(this.pos, this.rot(v)); }
  meshes(th, t) {
    const p = th.hex, body = V.mul(lin(p.mass), 1.6), skin = V.mul(lin(p.ink), 0.55), eye = lin(p.accent), out = [];
    const add = (mesh, m, color, o = {}) => out.push({ mesh, m, color, rough: 0.45, metal: 0.3, ...o });
    const breathe = Math.sin(t * 1.6) * 0.006, hip = this.local([0, 0.95, 0]), chest = this.local([0, 1.38 + breathe, 0]), head = this.local([0, 1.68 + breathe, 0]);
    for (const s of [-1, 1]) { const h = this.local([0.1 * s, 0.95, 0]), f = this.local([0.12 * s, 0.05, 0.02]); add('cyl', seg(h, f, 0.065), body); add('box', M.trs(V.add(f, [0, -0.02, 0]), [0, this.yaw, 0], [0.12, 0.05, 0.24]), body); }
    add('cyl', seg(hip, chest, 0.17), body); add('sphere', ball(chest, 0.2), body);
    add('cyl', seg(chest, head, 0.05), skin); add('sphere', ball(head, 0.12), skin);
    for (const s of [-1, 1]) add('sphere', ball(V.add(head, this.rot([0.045 * s, 0.02, 0.105])), 0.022), eye, { emis: V.mul(eye, 3) });
    // left arm at rest
    const ls = this.local([-0.24, 1.48 + breathe, 0]), le = this.local([-0.29, 1.18, 0.04]), lw = this.local([-0.28, 0.9, 0.08]);
    add('cyl', seg(ls, le, 0.045), body); add('cyl', seg(le, lw, 0.04), body); add('sphere', ball(lw, 0.05), skin);
    // right arm: two bones to the fingertip
    const sh = this.local([0.24, 1.48 + breathe, 0]), A = 0.31, B = 0.33;
    const rest = this.local([0.3, 0.92, 0.1]), target = this.reach || rest;
    let d = V.sub(target, sh); const L = Math.min(V.len(d), A + B - 1e-3); d = V.mul(V.norm(d), L);
    const cosA = (A * A + L * L - B * B) / (2 * A * L), ang = Math.acos(Math.max(-1, Math.min(1, cosA)));
    const pole = V.norm(V.sub(this.local([0.6, 0.7, -0.4]), sh)), axis = V.norm(V.cross(d, pole)), dn = V.norm(d), perp = V.norm(V.cross(axis, dn));
    const elbow = V.add(sh, V.add(V.mul(dn, Math.cos(ang) * A), V.mul(perp, -Math.sin(ang) * A))), tip = V.add(sh, d);
    add('cyl', seg(sh, elbow, 0.045), body); add('sphere', ball(elbow, 0.05), body); add('cyl', seg(elbow, tip, 0.035), body);
    add('sphere', ball(tip, 0.028), skin, { emis: this.reach ? V.mul(eye, 0.8) : [0, 0, 0] });
    this.tip = tip; this.head = head;
    return out;
  }
}
