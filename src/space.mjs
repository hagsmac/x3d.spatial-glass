// The stage: canvases placed in the world, their node trees turned into glass and text
// instances every frame, picking, hover and press, and a style turned into light and tokens.
import { V } from './gl.mjs';
import { wrap, lineH, font } from './layout.mjs';
import { spring } from './tactile.mjs';
import * as C from './vendor/xst/color.mjs';

export const lin = (hex) => C.hexToRgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const cssToRgb = (s) => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0] / 255, p[1] / 255, p[2] / 255, p[3] ?? 1]; };
export const cssLin = (s) => { const c = cssToRgb(s); return c ? [...c.slice(0, 3).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)), c[3]] : null; };

/** World basis of a canvas: origin at its centre, right, up and the normal it faces along. */
export function basis(cv) {
  const y = cv.yaw || 0, p = cv.pitch || 0, r = [Math.cos(y), 0, -Math.sin(y)], n0 = [Math.sin(y), 0, Math.cos(y)];
  const up = V.sub(V.mul([0, 1, 0], Math.cos(p)), V.mul(n0, Math.sin(p))), n = V.add(V.mul(n0, Math.cos(p)), V.mul([0, 1, 0], Math.sin(p)));
  return { o: cv.pos || [0, 0, 0], r, up, n, W: cv.rect.w, H: cv.rect.h };
}
/** Canvas pixel (x, y) at z mm in front of the canvas, in metres. */
export function world(B, x, y, z = 0) { return V.add(V.add(V.add(B.o, V.mul(B.r, (x - B.W / 2) * 0.001)), V.mul(B.up, (B.H / 2 - y) * 0.001)), V.mul(B.n, z * 0.001)); }
export function local(B, w) { const d = V.sub(w, B.o); return [V.dot(d, B.r) * 1000 + B.W / 2, B.H / 2 - V.dot(d, B.up) * 1000, V.dot(d, B.n) * 1000]; }

const sdRB = (px, py, w, h, r) => { const qx = Math.abs(px) - w / 2 + r, qy = Math.abs(py) - h / 2 + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const INTERACTIVE = new Set(['button', 'switch', 'slider']);

export class Stage {
  constructor(gl) { this.gl = gl; this.canvases = []; this.hover = null; this.held = null; this.springs = new Map(); this.extra = []; }
  zOf(n, d) { let z = d * 0.6 + (n.look.lift || 0) - (n.press || 0); for (let a = n.parent; a; a = a.parent) z += (a.look.lift || 0) - (a.press || 0); return z; }
  /** Rebuild the instance buffers from every canvas tree. */
  sync() {
    const P = [], T = [], A = this.gl.atlas;
    const push = (B, x, y, w, h, z, o) => {
      const c = world(B, x + w / 2, y + h / 2, z);
      P.push(...c, 0, ...V.mul(B.r, w * 0.001), 0, ...V.mul(B.up, h * 0.001), 0, w, h, o.radius ?? 12, o.frost ?? 0.6, ...(o.tint || [0.1, 0.12, 0.16, 0.4]), o.kind || 0, o.glow || 0, o.border ?? 1, o.fill ?? 0, o.hover || 0, o.blur ?? 8, o.shadow || 0, o.pressed || 0);
    };
    const text = (B, n, x, y, w, h, z) => {
      const L = n.look, col = L.color || '#ffffff', tx = L.upper ? n.text.toUpperCase() : n.text;
      const key = `${tx}|${font(L)}|${col}|${w.toFixed(1)}|${L.align || ''}`;
      const uv = A.put(key, w, h, (g) => { g.font = font(L); g.fillStyle = col; g.textBaseline = 'middle'; const { lines } = L.oneLine ? { lines: [tx] } : wrap(tx, L, w + 0.5), lh = lineH(L); g.textAlign = L.align === 'center' ? 'center' : L.align === 'right' ? 'right' : 'left'; const ox = L.align === 'center' ? w / 2 : L.align === 'right' ? w : 0; const top = (h - lines.length * lh) / 2; lines.forEach((s, i) => g.fillText(s, ox, top + lh * (i + 0.5))); });
      if (!uv) return;
      const c = world(B, x + w / 2, y + h / 2, z + 0.35);
      T.push(...c, 0, ...V.mul(B.r, w * 0.001), 0, ...V.mul(B.up, h * 0.001), 0, ...uv, 1, 1, 1, L.opacity ?? 1);
    };
    for (const cv of this.canvases) {
      if (cv.hidden) continue;
      const B = cv.B = basis(cv), order = [];
      for (const [n, d] of cv.walk()) order.push([n, d]);
      order.sort((a, b) => this.zOf(a[0], a[1]) - this.zOf(b[0], b[1]));
      for (const [n, d] of order) {
        const L = n.look, r = n.rect, z = this.zOf(n, d), hv = this.hover === n ? 1 : 0, pr = (n.press || 0) / 15;
        if (L.shadow && (L.lift || 0) > 0.5) push(B, r.x + (L.lift * 0.25), r.y + L.lift * 0.6, r.w, r.h, z - L.lift - 0.2, { kind: 4, radius: L.radius, blur: 4 + L.lift * 0.9, shadow: L.shadow });
        if (n.kind === 'switch') {
          push(B, r.x, r.y, r.w, r.h, z, { kind: 1, radius: r.h / 2, tint: n.value ? L.on : L.off, border: 0.6, hover: hv });
          const k = r.h - 6; push(B, r.x + 3 + (n.value ? r.w - r.h : 0), r.y + 3, k, k, z + 0.5, { kind: 1, radius: k / 2, tint: L.knob || [0.95, 0.95, 0.97, 1], border: 0.4 });
        } else if (n.kind === 'slider') {
          const th = 8, ty = r.y + (r.h - th) / 2; push(B, r.x, ty, r.w, th, z, { kind: 2, radius: 4, tint: L.bg, fill: n.value, border: 0.5, frost: 0.7 });
          const k = Math.min(r.h, 26), kx = r.x + n.value * (r.w - k); push(B, kx, r.y + (r.h - k) / 2, k, k, z + 0.6 - (n.press || 0) * 0.2, { kind: 1, radius: k / 2, tint: L.knob || [0.96, 0.96, 0.98, 1], hover: hv, border: 0.5 });
        } else if (n.kind === 'progress') {
          push(B, r.x, r.y, r.w, r.h, z, { kind: 2, radius: L.radius ?? r.h / 2, tint: L.bg, fill: n.value ?? 0, border: 0.5, frost: 0.7 });
        } else if (L.bg && n.kind !== 'text') {
          push(B, r.x, r.y, r.w, r.h, z, { kind: L.solid ? 1 : L.outline ? 3 : 0, radius: L.radius, frost: L.frost, tint: L.bg, glow: (L.glow || 0) + (n.hot || 0), border: L.border ?? 1, hover: hv, pressed: pr });
        }
        if (n.text && r.w > 0 && r.h > 0) text(B, n, r.x, r.y, r.w, r.h, z);
      }
    }
    for (const e of this.extra) P.push(...e);
    this.P = new Float32Array(P); this.T = new Float32Array(T);
    this.gl.setPanels(this.P, P.length / 28);
    this.gl.setTexts(this.T, T.length / 20);
  }
  /** The topmost interactive node under a pixel, with where on it the ray landed. */
  pick(px, py, all = false) {
    const ray = this.gl.ray(px, py); if (ray.none) return null; const { o, d } = ray;
    let best = null;
    for (const cv of this.canvases) {
      if (cv.hidden || !cv.B) continue;
      const B = cv.B, dn = V.dot(d, B.n); if (Math.abs(dn) < 1e-6) continue;
      const t = V.dot(V.sub(B.o, o), B.n) / dn; if (t <= 0) continue;
      const [x, y] = local(B, V.add(o, V.mul(d, t)));
      for (const [n] of cv.walk()) {
        if (!(all || INTERACTIVE.has(n.kind)) || n.kind === 'canvas' || !n.enabled) continue;
        const r = n.rect, rad = Math.min(n.look.radius ?? 12, r.w / 2, r.h / 2);
        if (sdRB(x - r.x - r.w / 2, y - r.y - r.h / 2, r.w, r.h, rad) <= 0 && (!best || t < best.t - 1e-6 || (Math.abs(t - best.t) < 1e-6))) best = { n, t, x: x - r.x, y: y - r.y, cv };
      }
    }
    return best;
  }
  /** Ease every pressed or held control toward where it should be. */
  tick(dt) {
    for (const cv of this.canvases) for (const [n] of cv.walk()) {
      if (!INTERACTIVE.has(n.kind) || n.fingered) continue;
      const s = this.springs.get(n) || { x: n.press || 0, v: 0 }; this.springs.set(n, s);
      n.press = Math.max(0, spring(s, this.held === n ? (n.look.travel ?? 12) : 0, Math.min(dt, 1 / 30)));
    }
  }
}

/** A Style Loom style as light, air and UI tokens. */
export function themeOf(s) {
  const p = s.palette, low = C.lightness(p.ground) < 0.5;
  const az = (s.light.azimuth || 220) * Math.PI / 180, el = (s.light.elevation || 42) * Math.PI / 180;
  const fam = { SANS: 'Inter, system-ui, -apple-system, sans-serif', SERIF: 'Georgia, "Times New Roman", serif', TYPEWRITER: 'ui-monospace, Menlo, monospace' }[s.type.family] || 'system-ui, sans-serif';
  const glass = [...lin(p.plate), low ? 0.42 : 0.55];
  // Text on the accent: whichever of ink and ground reads better.
  const onAccent = C.contrast(p.ink, p.accent) >= C.contrast(p.ground, p.accent) ? p.ink : p.ground;
  return {
    env: { sky: { top: lin(p.sky[0]), horizon: lin(p.sky[p.sky.length - 1]), ground: lin(p.ground), stars: low ? 1 : 0.15 },
      light: { dir: [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], col: V.mul([1, 0.98, 0.95], 1.6 * s.light.intensity), amb: V.mul(V.add(lin(p.haze), [0.04, 0.04, 0.05]), 0.9 + s.light.ambient) },
      fog: s.air.fog === 'none' ? 0.004 : 0.09 / (s.air.range || 3), haze: lin(p.haze), rim: V.mul(lin(p.ink), 0.9), glow: lin(p.accent), bloom: low ? 0.05 + s.surface.glow * 0.08 : 0.01, exposure: low ? 1.15 : 0.98, tone: low ? 0 : 1 },
    hex: p, glass, ink: p.ink, accent: p.accent, alert: p.alert, mass: p.mass, onAccent, family: fam, upper: s.type.case === 'upper',
    frost: 0.45 + 0.4 * (s.surface.roughness ?? 0.7), border: s.line.edges === 'none' ? 0.55 : 1, glow: s.surface.glow || 0, low,
  };
}

/** The two rules glass adds to the grammar: ink reads on glass over this sky, and text reads on the accent. */
export function glassRules(s, th) {
  const p = s.palette, back = C.mix(p.ground, p.haze, 0.5), seen = C.mix(back, p.plate, th.glass[3]);
  const g15 = C.contrast(p.ink, seen), g16 = C.contrast(th.onAccent, p.accent);
  return [
    { id: 'S1', name: 'Ink reads on glass', pass: g15 >= 4.5, measured: g15, need: '>= 4.5:1, ink on the plate tint over the sky (WCAG 2.x)' },
    { id: 'S2', name: 'Labels read on the accent', pass: g16 >= 4.5, measured: g16, need: '>= 4.5:1, the better of ink and ground on the accent' },
  ];
}
