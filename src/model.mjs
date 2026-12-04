// Spatial Glass nodes: the X3D side of the page. A SpatialCanvas holds a tree of panels,
// text, buttons, switches and sliders laid out in canvas pixels (1 px = 1 mm in the world).
// Nodes carry semantic traits, fields fire through a ROUTE bus, and the whole tree writes
// itself out as X3D and reads back.

export const KINDS = {
  canvas: 'SpatialCanvas', panel: 'SpatialPanel', text: 'SpatialText', button: 'SpatialButton',
  switch: 'SpatialSwitch', slider: 'SpatialSlider', progress: 'SpatialProgress',
};
const BY_TAG = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [v, k]));

/** The trait a kind carries unless told otherwise; decoration carries none. */
export const TRAIT = {
  canvas: 'X3D:SpatialUI', button: 'X3D:TactilePressable', switch: 'X3D:Toggle',
  slider: 'X3D:Slidable', progress: 'X3D:Readable', text: 'X3D:Readable',
};

let seq = 0;
export class Node {
  constructor(kind, o = {}) {
    this.kind = kind;
    this.id = o.id || `${kind}_${++seq}`;
    this.rect = { x: 0, y: 0, w: 0, h: 0 };
    this.children = [];
    this.parent = null;
    this.text = '';
    this.label = '';            // what a reader or an agent is told it is for
    this.action = '';           // semantic action name, e.g. SEAL_AIRLOCK
    this.value = null;          // switch: bool; slider, progress: 0..1
    this.enabled = true;
    this.traits = [];
    this.look = {};             // bg [r g b a], radius, frost, lift, press, glow, border, color, size, weight, family, align
    this.layout = {};           // for the headless engine: dir, gap, pad, justify, align, w, h, grow
    this.press = 0;             // current depression, mm
    this.hover = 0;
    Object.assign(this, o);
  }
  add(...c) { for (const n of c) { n.parent = this; this.children.push(n); } return this; }
  *walk(depth = 0) { yield [this, depth]; for (const c of this.children) yield* c.walk(depth + 1); }
  find(id) { for (const [n] of this.walk()) if (n.id === id) return n; return null; }
  /** Absolute rect in canvas pixels. Child rects are stored relative to the canvas already. */
  get semantic() { return this.traits.length > 0 || !!this.label; }
}

/** The ROUTE bus. Every event lands in the log with who caused it, so a person's press and an agent's press can be compared. */
export class Bus {
  constructor() { this.routes = []; this.log = []; this.sinks = new Map(); }
  route(fromNode, fromField, toNode, toField) { this.routes.push({ fromNode, fromField, toNode, toField }); }
  sink(node, field, fn) { this.sinks.set(`${node}.${field}`, fn); }
  emit(node, field, value, source = 'scene') {
    const t = performance.now() / 1000;
    this.log.push({ t, node, field, value, source });
    if (this.log.length > 400) this.log.shift();
    for (const r of this.routes) if (r.fromNode === node && r.fromField === field) {
      const f = this.sinks.get(`${r.toNode}.${r.toField}`);
      if (f) f(value, source);
    }
  }
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const num = (v) => +(+v).toFixed(2);
const lookStr = (k) => Object.entries(k).filter(([, v]) => v !== undefined && v !== null && v !== '')
  .map(([a, v]) => `${a}: ${Array.isArray(v) ? v.map(num).join(' ') : typeof v === 'number' ? num(v) : v}`).join('; ');
const parseLook = (s) => Object.fromEntries((s || '').split(';').map((x) => x.trim()).filter(Boolean).map((x) => {
  const i = x.indexOf(':'), k = x.slice(0, i).trim(), v = x.slice(i + 1).trim();
  const ns = v.split(/\s+/).map(Number);
  return [k, ns.every((n) => Number.isFinite(n)) ? (ns.length > 1 ? ns : ns[0]) : v];
}));

/** The canvas tree as X3D: one element per node, layout, look, traits and semantics as attributes. */
export function toX3D(canvas, bus, o = {}) {
  const lines = [];
  const el = (n, d) => {
    const pad = '  '.repeat(d + 2), tag = KINDS[n.kind];
    const a = [`DEF='${esc(n.id)}'`, `rect='${[n.rect.x, n.rect.y, n.rect.w, n.rect.h].map(num).join(' ')}'`];
    if (n.kind === 'canvas') a.push(`translation='${(n.pos || [0, 0, 0]).map(num).join(' ')}'`, `yaw='${num(n.yaw || 0)}'`, `pixelScale='0.001'`);
    if (n.text) a.push(`text='${esc(n.text)}'`);
    if (n.label) a.push(`semanticLabel='${esc(n.label)}'`);
    if (n.action) a.push(`action='${esc(n.action)}'`);
    if (n.value !== null && n.value !== undefined) a.push(`value='${typeof n.value === 'boolean' ? n.value : num(n.value)}'`);
    if (n.traits.length) a.push(`loom:traits='${n.traits.join(' ')}'`);
    const l = lookStr(n.look); if (l) a.push(`style='${esc(l)}'`);
    if (!n.children.length) { lines.push(`${pad}<${tag} ${a.join(' ')}/>`); return; }
    lines.push(`${pad}<${tag} ${a.join(' ')}>`);
    n.children.forEach((c) => el(c, d + 1));
    lines.push(`${pad}</${tag}>`);
  };
  el(canvas, 0);
  const routes = (bus ? bus.routes : []).filter((r) => canvas.find(r.fromNode) || canvas.find(r.toNode))
    .map((r) => `    <ROUTE fromNode='${esc(r.fromNode)}' fromField='${r.fromField}' toNode='${esc(r.toNode)}' toField='${r.toField}'/>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<X3D profile='Immersive' version='4.1' xmlns:loom='https://x3d.loom/traits'>
  <head>
    <component name='SpatialUI' level='2'/><!-- proposed component, not in ISO/IEC 19775-1 -->
    <meta name='generator' content='Spatial Glass, ${esc(o.by || 'x3d.loom')}'/>
  </head>
  <Scene>
${lines.join('\n')}
${routes.join('\n')}
  </Scene>
</X3D>`;
}

/** Read X3D written by toX3D back into nodes, so the round trip can be checked. */
export function fromX3D(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('not well-formed');
  const scene = doc.getElementsByTagName('Scene')[0];
  const read = (e) => {
    const kind = BY_TAG[e.tagName];
    if (!kind) return null;
    const g = (k) => e.getAttribute(k);
    const r = (g('rect') || '0 0 0 0').split(/\s+/).map(Number);
    const n = new Node(kind, { id: g('DEF'), rect: { x: r[0], y: r[1], w: r[2], h: r[3] }, text: g('text') || '', label: g('semanticLabel') || '', action: g('action') || '' });
    const v = g('value'); if (v !== null) n.value = v === 'true' ? true : v === 'false' ? false : +v;
    n.traits = (g('loom:traits') || '').split(/\s+/).filter(Boolean);
    n.look = parseLook(g('style'));
    if (kind === 'canvas') { n.pos = (g('translation') || '0 0 0').split(/\s+/).map(Number); n.yaw = +(g('yaw') || 0); }
    for (const c of e.children) { const k = read(c); if (k) n.add(k); }
    return n;
  };
  const root = [...scene.children].map(read).find(Boolean);
  const routes = [...scene.getElementsByTagName('ROUTE')].map((e) => ['fromNode', 'fromField', 'toNode', 'toField'].map((k) => e.getAttribute(k)).join(' '));
  return { root, routes };
}

/** A canonical fingerprint of a tree, for comparing a round trip: kinds, ids, rects to 0.01, text, traits, semantics. */
export function fingerprint(root) {
  const out = [];
  for (const [n, d] of root.walk()) out.push([d, n.kind, n.id, [n.rect.x, n.rect.y, n.rect.w, n.rect.h].map(num).join(','), n.text, n.label, n.action, n.traits.join('+'), n.value === null || n.value === undefined ? '' : typeof n.value === 'boolean' ? n.value : num(n.value)].join('|'));
  return out.join('\n');
}
