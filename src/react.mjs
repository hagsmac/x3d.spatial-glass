// React, shadcn/ui recipes and Tailwind, extended into 3D.
// The app is ordinary React with Tailwind classes, rendered by react-dom into a real (small,
// visible) DOM. The browser does the layout; the projector reads each element's box, colour,
// radius, role and ARIA state and lays a glass node on it. Six new utilities give the classes
// a third dimension: lift-N (mm off the parent), glass-N (frost %), press-N (travel mm),
// glow-N, solid, and elevate-N (a soft shadow on the plane behind).
import { Node, TRAIT } from './model.mjs';
import { cssLin } from './space.mjs';
import * as C from './vendor/xst/color.mjs';

const load = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(`could not load ${src}`)); document.head.append(s); });
export const LIBS = {
  react: 'https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js',
  reactDom: 'https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js',
  tailwind: 'https://cdn.tailwindcss.com/3.4.16',
};
export async function loadReact() {
  await load(LIBS.tailwind);
  window.tailwind.config = { important: '#twin', corePlugins: { preflight: false }, theme: { extend: {
    colors: Object.fromEntries(['border', 'input', 'ring', 'background', 'foreground'].map((k) => [k, `hsl(var(--${k}) / <alpha-value>)`]).concat(
      ['primary', 'secondary', 'destructive', 'muted', 'accent', 'card'].map((k) => [k, { DEFAULT: `hsl(var(--${k}) / <alpha-value>)`, foreground: `hsl(var(--${k}-foreground) / <alpha-value>)` }]))),
    borderRadius: { xl: 'calc(var(--radius) + 4px)', lg: 'var(--radius)', md: 'calc(var(--radius) - 2px)', sm: 'calc(var(--radius) - 4px)' } } } };
  await load(LIBS.react); await load(LIBS.reactDom);
  return { React: window.React, ReactDOM: window.ReactDOM };
}

/** shadcn theme variables (HSL triples) from the style tokens: one grammar themes React too. */
export function shadcnVars(th) {
  const hsl = (hex) => { const [r, g, b] = C.hexToRgb(hex), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0; if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return `${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%`; };
  const p = th.hex, onAlert = C.contrast(p.ink, p.alert) >= C.contrast(p.ground, p.alert) ? p.ink : p.ground;
  return { background: hsl(p.ground), foreground: hsl(p.ink), card: hsl(p.plate), 'card-foreground': hsl(p.ink), primary: hsl(p.accent), 'primary-foreground': hsl(th.onAccent),
    secondary: hsl(p.mass), 'secondary-foreground': hsl(p.ink), muted: hsl(p.mass), 'muted-foreground': hsl(C.mix(p.ink, p.plate, 0.35)), accent: hsl(p.mass), 'accent-foreground': hsl(p.ink),
    destructive: hsl(p.alert), 'destructive-foreground': hsl(onAlert), border: hsl(C.mix(p.ink, p.plate, 0.75)), input: hsl(C.mix(p.ink, p.plate, 0.7)), ring: hsl(p.accent), radius: '0.75rem' };
}

/** The airlock app: shadcn Card, Badge, Progress, Switch and Button, in plain React. */
export function AirlockApp(React, bridge) {
  const h = React.createElement, { useState, useEffect, useRef } = React;
  const cx = (...a) => a.filter(Boolean).join(' ');
  const Card = (p) => h('div', { ...p, className: cx('rounded-xl border bg-card/40 text-card-foreground shadow lift-0 glass-70', p.className) });
  const Badge = ({ tone, children }) => h('div', { 'data-semantic': '1', className: cx('inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold shadow lift-2 solid', tone === 'alert' ? 'border-transparent bg-destructive text-destructive-foreground glow-60' : 'border-transparent bg-primary text-primary-foreground') }, children);
  const Button = ({ variant, className, ...p }) => h('button', { ...p, className: cx('inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium h-10 px-4 shadow-sm press-12 lift-3', variant === 'destructive' ? 'bg-destructive text-destructive-foreground solid glow-40' : 'border border-input bg-background/30 glass-80', className) });
  const Progress = ({ value, label }) => h('div', { role: 'progressbar', 'aria-valuenow': Math.round(value * 100), 'aria-label': label, className: 'relative h-2.5 w-full overflow-hidden rounded-full bg-primary/20 lift-1' }, h('div', { className: 'h-full bg-primary', style: { width: `${Math.round(value * 100)}%` } }));
  const Switch = ({ checked, onChange, label, id }) => h('button', { id, role: 'switch', 'aria-checked': checked, 'aria-label': label, onClick: () => onChange(!checked), className: cx('inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent lift-2', checked ? 'bg-primary' : 'bg-input') }, h('span', { className: cx('block h-5 w-5 rounded-full bg-background shadow', checked ? 'translate-x-5' : 'translate-x-0') }));
  return function App() {
    const [p, setP] = useState(0.33), [sealed, setSealed] = useState(false), [vent, setVent] = useState(true), [log, setLog] = useState(['08:41 pressure loss detected in cargo bay']);
    const st = useRef({}); st.current = { sealed, vent };
    useEffect(() => { const id = setInterval(() => setP((x) => Math.max(0.12, Math.min(1, x + (st.current.sealed ? 0.012 : st.current.vent ? -0.0035 : -0.0012)))), 200); return () => clearInterval(id); }, []);
    const critical = p < 0.36 && !sealed, kpa = (p * 101.3).toFixed(1);
    useEffect(() => { bridge.state({ critical, sealed, p }); }, [critical, sealed, p]);
    const stamp = () => new Date().toTimeString().slice(0, 5);
    const seal = () => { if (sealed) return; const w = bridge.who(); setSealed(true); setLog((l) => [`${stamp()} seal engaged by ${w}`, ...l].slice(0, 4)); bridge.emit('seal'); };
    const reset = () => { const w = bridge.who(); setSealed(false); setP(0.33); setLog((l) => [`${stamp()} reset by ${w}`, ...l].slice(0, 4)); };
    return h(Card, { 'aria-label': 'Airlock terminal', className: 'w-[460px] p-6 flex flex-col gap-4' },
      h('div', { className: 'flex items-center justify-between' },
        h('div', { className: 'flex flex-col gap-1' }, h('div', { role: 'heading', className: 'text-lg font-semibold leading-none tracking-tight' }, 'Airlock 3 · cargo bay'), h('div', { className: 'text-sm text-muted-foreground' }, 'Outer door, deck C')),
        h(Badge, { tone: critical ? 'alert' : 'ok' }, critical ? 'PRESSURE CRITICAL' : sealed ? 'SEALED' : 'NOMINAL')),
      h('div', { className: 'flex flex-col gap-2' },
        h('div', { className: 'flex items-center justify-between text-sm' }, h('span', null, 'Cabin pressure'), h('span', { className: 'font-semibold tabular-nums' }, `${kpa} kPa`)),
        h(Progress, { value: p, label: 'Cabin pressure' })),
      h('div', { className: 'flex items-center justify-between rounded-lg border bg-background/20 px-4 py-3 glass-85 lift-1' },
        h('div', { className: 'flex flex-col' }, h('span', { className: 'text-sm font-medium' }, 'Auto-vent'), h('span', { className: 'text-xs text-muted-foreground' }, vent ? 'Bleeding to space' : 'Holding')),
        h(Switch, { id: 'vent_switch', checked: vent, onChange: (v) => { setVent(v); bridge.emit('vent'); }, label: 'Auto-vent' })),
      h('div', { className: 'flex gap-3' },
        h(Button, { id: 'seal_btn', variant: 'destructive', className: 'flex-1', 'data-action': 'SEAL_AIRLOCK', 'aria-label': 'Engage emergency seal', disabled: sealed, onClick: seal }, sealed ? 'Seal engaged' : 'Engage emergency seal'),
        h(Button, { id: 'reset_btn', onClick: reset, 'data-action': 'RESET', 'aria-label': 'Reset the drill' }, 'Reset')),
      h('div', { className: 'flex flex-col gap-1 text-xs text-muted-foreground' }, log.map((s, i) => h('div', { key: s + i, 'data-semantic': i === 0 ? '1' : undefined }, s))));
  };
}

const UTIL = { lift: 'lift', glass: 'frost', press: 'travel', glow: 'glow', elevate: 'shadow' };
const SKIP = new Set(['SCRIPT', 'STYLE']);

/** Read the rendered DOM under `root` into the canvas node's tree. Nodes keep their identity across calls. */
export class Projector {
  constructor(root, cv, theme) { this.root = root; this.cv = cv; this.theme = theme; this.map = new WeakMap(); this.k = 0; this.dirty = true; new MutationObserver(() => { this.dirty = true; }).observe(root, { subtree: true, childList: true, attributes: true, characterData: true }); }
  nodeFor(key, kind, make) { let n = this.map.get(key); if (!n || n.kind !== kind) { n = make(); this.map.set(key, n); } n.children = []; return n; }
  run() {
    const R = this.root.getBoundingClientRect(), s = this.root.offsetWidth / R.width || 1, cv = this.cv;
    cv.rect = { x: 0, y: 0, w: this.root.offsetWidth, h: this.root.offsetHeight }; cv.children = [];
    const rel = (r) => ({ x: (r.left - R.left) * s, y: (r.top - R.top) * s, w: r.width * s, h: r.height * s });
    const visit = (el, parent) => {
      if (SKIP.has(el.tagName)) return;
      const cs = getComputedStyle(el), role = el.getAttribute('role') || (el.tagName === 'BUTTON' ? 'button' : null);
      const bg = cssLin(cs.backgroundColor), bw = parseFloat(cs.borderTopWidth) || 0, cls = [...el.classList];
      const kind = role === 'switch' ? 'switch' : role === 'progressbar' ? 'progress' : role === 'button' ? 'button' : (bg && bg[3] > 0.01) || bw > 0 ? 'panel' : null;
      let here = parent;
      if (kind) {
        if (!el.id) el.id = `el${++this.k}`;
        const n = this.nodeFor(el, kind, () => new Node(kind, { id: el.id }));
        n.el = el; n.rect = rel(el.getBoundingClientRect());
        const look = { radius: parseFloat(cs.borderTopLeftRadius) || 0, border: bw > 0 ? 1 : 0.45 };
        for (const c of cls) { const m = c.match(/^(lift|glass|press|glow|elevate)-(\d+)$/); if (m) look[UTIL[m[1]]] = m[1] === 'glass' || m[1] === 'glow' ? +m[2] / 100 : m[1] === 'elevate' ? +m[2] / 10 : +m[2]; }
        if (cls.includes('solid')) look.solid = true;
        if (/shadow/.test(el.className) && look.shadow === undefined) look.shadow = 0.35;
        const tint = bg || [0, 0, 0, 0];
        look.bg = look.solid ? [tint[0], tint[1], tint[2], 1] : [tint[0], tint[1], tint[2], Math.max(0.06, tint[3] * 0.9)];
        if (look.frost === undefined) look.frost = this.theme.frost;
        if (kind === 'progress') { const bar = el.firstElementChild, fg = bar ? cssLin(getComputedStyle(bar).backgroundColor) : null; look.bg = fg ? [fg[0], fg[1], fg[2], 1] : look.bg; n.value = +(el.getAttribute('aria-valuenow') || 0) / 100; }
        if (kind === 'switch') { n.value = el.getAttribute('aria-checked') === 'true'; const on = cssLin(cs.backgroundColor); look.on = on ? [on[0], on[1], on[2], 1] : [0.3, 0.5, 1, 1]; look.off = on ? [on[0], on[1], on[2], 1] : [0.2, 0.2, 0.25, 1]; }
        n.look = look; n.enabled = !el.disabled;
        n.label = el.getAttribute('aria-label') || ''; n.action = el.dataset.action || '';
        n.traits = TRAIT[kind] && kind !== 'panel' ? [TRAIT[kind]] : n.label ? ['X3D:Labelled'] : [];
        parent.add(n); here = n;
        if (kind === 'switch' || kind === 'progress') return;
      }
      // the element's own text, as one text node over exactly the box the browser set it in
      const own = [...el.childNodes].filter((t) => t.nodeType === 3 && t.textContent.trim());
      if (own.length) {
        const rg = document.createRange(); rg.setStartBefore(own[0]); rg.setEndAfter(own[own.length - 1]);
        const r = rel(rg.getBoundingClientRect()), col = cs.color.match(/\d+(\.\d+)?/g).map(Number);
        const t = this.nodeFor(own[0], 'text', () => new Node('text', { id: `${el.id || `el${++this.k}`}_t` }));
        if (!el.id) el.id = t.id.replace(/_t$/, '');
        t.text = own.map((x) => x.textContent).join('').replace(/\s+/g, ' ').trim();
        t.rect = { x: r.x - 0.5, y: r.y, w: r.w + 2, h: r.h };
        const tops = new Set([...rg.getClientRects()].map((q) => Math.round(q.top)));
        t.look = { size: parseFloat(cs.fontSize), weight: cs.fontWeight, family: cs.fontFamily, color: `rgb(${col[0]},${col[1]},${col[2]})`, opacity: col[3] ?? 1, oneLine: tops.size <= 1 };
        t.traits = here.kind === 'button' ? [] : ['X3D:Readable']; // a button's caption is its label, not a separate reading
        here.add(t);
      }
      for (const c of el.children) visit(c, here);
    };
    for (const c of this.root.children) visit(c, cv);
    this.dirty = false;
  }
}
