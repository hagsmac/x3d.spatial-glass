// Spatial Glass: React + shadcn + Tailwind, Vue and Material 3, extended into 3D glass,
// themed by the Style Loom grammar, read by an agent through a SemanticSensor, and written
// out as X3D. Every claim on the page is recomputed here with a control that must fail.
import { Glass, V } from './gl.mjs';
import { Stage, themeOf, glassRules, lin, basis, world, local } from './space.mjs';
import { Node, Bus, toX3D, fromX3D, fingerprint } from './model.mjs';
import { layout, compareWithBrowser } from './layout.mjs';
import { Poke, run, tremorTrace, behindTrace, scrollTrace } from './tactile.mjs';
import { snapshot, fullDump, policy, validate, askClaude } from './agent.mjs';
import { airlock, studio, deck, Keeper } from './env.mjs';
import { loadReact, AirlockApp, Projector, shadcnVars } from './react.mjs';
import { loadVue, spatialRenderer, Mixer } from './vue.mjs';
import { loadM3, scheme, ladder, LEVELS, MM_PER_DP } from './m3.mjs';
import * as G from './vendor/xst/grammar.mjs';
import { repair } from './vendor/xst/repair.mjs';
import * as C from './vendor/xst/color.mjs';
import CATALOGUE from './vendor/xst/catalogue.jsonld';
import AUTHORED from './vendor/xst/authored.jsonld';
import CITY from './vendor/xst/node-city.scene.json';

const $ = (id) => document.getElementById(id);
const el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
const F = (v, d = 2) => (Number.isFinite(v) ? (+v).toFixed(d) : String(v));
const ex = (v) => (v === 0 ? '0' : Math.abs(v) < 1e-3 ? v.toExponential(1) : F(v, 3));
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

/* ---------- styles: the Style Loom catalogue and its operators ---------- */
const STYLES = CATALOGUE['@graph'], AUTH = Object.fromEntries(AUTHORED['@graph'].map((s) => [s['@id'], s]));
const S = { i: 0, authored: false, inverted: false };
function styleNow() {
  let s = S.authored ? (AUTH[STYLES[S.i]['@id']] || STYLES[S.i]) : STYLES[S.i];
  if (S.inverted) s = G.invert(s);
  return G.resolve(s);
}
let TH = null;
function retheme() {
  const s = styleNow(); TH = themeOf(s); TH.lin = lin; TH.style = s;
  Object.assign(gl.env, TH.env);
  const L = G.lint(s, CITY), gr = glassRules(s, TH), bad = L.rules.filter((r) => r.applies && !r.pass).map((r) => r.id).concat(gr.filter((r) => !r.pass).map((r) => r.id));
  $('verdict').textContent = `· ${s.label}${S.inverted ? ' inverted' : ''}${S.authored ? ', as authored' : ''}: ${L.passed}/${L.applicable} grammar, ${gr.filter((r) => r.pass).length}/2 glass${bad.length ? ` · fails ${bad.join(' ')}` : ''}`;
  document.documentElement.dataset.theme = TH.low ? 'dark' : 'light';
  document.documentElement.style.setProperty('--acc', TH.low ? s.palette.accent : C.oklchToHex([Math.min(0.5, C.hexToOklch(s.palette.accent)[0]), C.hexToOklch(s.palette.accent)[1], C.hexToOklch(s.palette.accent)[2]]));
  const vars = shadcnVars(TH); for (const [k, v] of Object.entries(vars)) $('twin').style.setProperty(`--${k}`, v);
  if (act && act.retheme) act.retheme();
  [...$('chips').children].forEach((b, i) => b.setAttribute('aria-pressed', i === S.i));
  scheduleWitness();
}

/* ---------- the stage ---------- */
const cvs = $('cv');
let gl;
try { gl = new Glass(cvs); } catch (e) { $('st').textContent = `This page needs WebGL2: ${e.message}`; throw e; }
const stage = new Stage(gl), bus = new Bus();
const cam = { yaw: 0, pitch: -0.1, dist: 0.95, at: [0, 1.3, 0], fov: 0.78 }, tgt = { ...cam, at: cam.at.slice() };
const keeper = new Keeper([0.4, 0, 0.38], -2.05);
let act = null, who = 'pointer';
const bridge = { who: () => who, emit: (f) => bus.emit('seal_btn', f === 'seal' ? 'touchTime' : 'set_vent', true, who), state: (s) => { airState.critical = s.critical; airState.sealed = s.sealed; airState.p = s.p; } };
const airState = { critical: true, sealed: false, door: 0, p: 0.33 };

/* ---------- act 1: airlock (React + shadcn + Tailwind) ---------- */
const air = { id: 'airlock', name: 'Airlock · React', title: 'A React app, in glass', sub: 'shadcn/ui components and Tailwind classes, rendered by React, laid out by the browser, then lifted into 3D glass. Six new Tailwind utilities add the third dimension. The keeper reads the panel through a SemanticSensor and can press it with its own hand.', cv: new Node('canvas', { id: 'AirlockTerminal', pos: [0, 1.36, 0.18], yaw: 0, pitch: 0 }), ready: false,
  camera: { yaw: -0.62, pitch: -0.06, dist: 1.75, at: [0.22, 1.12, 0.26] },
  async start() {
    if (this.ready) return;
    $('st').textContent = 'Loading React, ReactDOM and Tailwind…';
    const { React, ReactDOM } = await loadReact();
    ReactDOM.createRoot($('twin')).render(React.createElement(AirlockApp(React, bridge)));
    this.proj = new Projector($('twin'), this.cv, TH);
    bus.route('seal_btn', 'touchTime', 'OuterDoor', 'set_close'); bus.sink('OuterDoor', 'set_close', () => { airState.doorT = 1; });
    $('st').textContent = ''; this.ready = true;
  },
  retheme() { if (this.proj) { this.proj.theme = TH; this.proj.dirty = true; } },
  frame(t, dt) {
    if (this.proj && (this.proj.dirty || (this.k = (this.k || 0) + 1) % 15 === 0)) this.proj.run();
    airState.door += ((airState.sealed ? 1 : 0) - airState.door) * Math.min(1, dt * 1.8);
    gl.env.meshes = [...airlock(TH, t, airState), ...keeper.meshes(TH, t)];
  },
  canvases() { return [this.cv]; },
};

/* ---------- act 2: Vue, no DOM ---------- */
const mix = { id: 'mixer', name: 'Mixer · Vue', title: 'Vue, with no DOM at all', sub: 'A custom Vue renderer whose host elements are X3D Spatial Glass nodes. Vue’s reactivity decides what changed; a flex engine written for headless runtimes lays it out; the same tree reads out as X3D, live.', cv: new Node('canvas', { id: 'MixerCanvas', pos: [0, 1.32, -0.05], yaw: 0, pitch: -0.05 }), ready: false,
  camera: { yaw: -0.1, pitch: -0.1, dist: 1.2, at: [0.1, 1.3, -0.05] },
  async start() {
    if (this.ready) return;
    $('st').textContent = 'Loading Vue…';
    const Vue = await loadVue();
    this.Vue = Vue; const { R, ops } = spatialRenderer(Vue); this.ops = ops;
    this.state = Vue.reactive({ epoch: 0, ch: [['Life support', 70], ['Hydroponics', 45], ['Comms array', 30], ['Lab freezers', 40], ['Thrusters', 90]].map(([name, max], i) => ({ name, max, v: [0.8, 0.6, 0.5, 0.7, 0.35][i], on: true })) });
    this.themeRef = Vue.shallowRef(TH);
    R.createApp(Mixer(Vue, () => this.themeRef.value, this.state)).mount(this.cv);
    $('st').textContent = ''; this.ready = true;
  },
  retheme() { if (this.themeRef) this.themeRef.value = TH; },
  frame(t) { const root = this.cv.children.find((c) => !c.ghost); if (root) { layout(root, 0, 0); this.cv.rect = { x: 0, y: 0, w: root.rect.w, h: root.rect.h }; } gl.env.meshes = deck(TH, t); },
  canvases() { return [this.cv]; },
};

/* ---------- act 3: Material 3 elevation ---------- */
const m3 = { id: 'm3', name: 'Depth · Material 3', title: 'Material elevation, made real', sub: 'Material 3 fakes depth with six levels of tint and shadow. Here each level is lifted its dp × 2 mm off the sheet and casts its shadow on it. Colour roles come from Google’s material-color-utilities, seeded by the style’s accent. Tap a card to raise it.', raised: new Set(), ready: false,
  camera: { yaw: 0.62, pitch: -0.3, dist: 1.7, at: [0.12, 1.12, -0.55] },
  async start() { if (this.ready) return; $('st').textContent = 'Loading material-color-utilities…'; this.M = await loadM3(); $('st').textContent = ''; this.ready = true; this.build(); },
  build() { if (!this.M) return; this.sc = scheme(this.M, TH.accent, TH.low); this.cv = ladder(this.sc, TH, lin, this.raised); const sh = this.cv.children[0]; layout(sh, 0, 0); this.cv.rect = { x: 0, y: 0, w: sh.rect.w, h: sh.rect.h }; this.wire(); },
  wire() { for (const [n] of this.cv.walk()) if (n.kind === 'button') n.on = { press: () => { if (n.id === 'm3_fab') { if (this.raised.size === 6) this.raised.clear(); else LEVELS.forEach((_, i) => this.raised.add(i)); } else if (n.id.startsWith('m3_card')) { const i = +n.id.slice(7); this.raised.has(i) ? this.raised.delete(i) : this.raised.add(i); } this.build(); } }; },
  retheme() { this.build(); },
  frame(t) { gl.env.meshes = studio(TH, t); },
  canvases() { return this.cv ? [this.cv] : []; },
};

const ACTS = [air, mix, m3];

/* ---------- interaction ---------- */
let drag = null;
cvs.addEventListener('pointerdown', (e) => {
  cvs.setPointerCapture(e.pointerId);
  const h = stage.pick(e.clientX, e.clientY);
  if (h) { stage.held = h.n; drag = { node: h.n, x: e.clientX, y: e.clientY }; if (h.n.kind === 'slider') slide(h, e); return; }
  drag = { orbit: true, x: e.clientX, y: e.clientY };
});
cvs.addEventListener('pointermove', (e) => {
  if (drag && drag.orbit) { tgt.yaw -= (e.clientX - drag.x) * 0.004; tgt.pitch = Math.max(-0.7, Math.min(0.5, tgt.pitch - (e.clientY - drag.y) * 0.003)); drag.x = e.clientX; drag.y = e.clientY; return; }
  if (drag && drag.node && drag.node.kind === 'slider') { const h = stage.pick(e.clientX, e.clientY, true); slideAt(drag.node, e); return; }
  const h = stage.pick(e.clientX, e.clientY); stage.hover = h ? h.n : null; cvs.style.cursor = h ? 'pointer' : 'grab';
  const any = stage.pick(e.clientX, e.clientY, true); if (any) { const r = gl.ray(e.clientX, e.clientY); pointerGlow = [...V.add(r.o, V.mul(r.d, any.t)), h ? 0.9 : 0.45]; } else pointerGlow = [0, 0, 0, 0];
});
let pointerGlow = [0, 0, 0, 0];
cvs.addEventListener('pointerup', (e) => {
  if (drag && drag.node) { const h = stage.pick(e.clientX, e.clientY); if (h && h.n === drag.node && drag.node.kind !== 'slider') press(drag.node, 'pointer'); }
  stage.held = null; drag = null;
});
cvs.addEventListener('wheel', (e) => { e.preventDefault(); tgt.dist = Math.max(0.35, Math.min(3.2, tgt.dist * Math.exp(e.deltaY * 0.0015))); }, { passive: false });
function slideAt(n, e) { const cv = act.canvases()[0], B = basis(cv), { o, d } = gl.ray(e.clientX, e.clientY), dn = V.dot(d, B.n); if (Math.abs(dn) < 1e-6) return; const t = V.dot(V.sub(B.o, o), B.n) / dn, [x] = local(B, V.add(o, V.mul(d, t))); const v = Math.max(0, Math.min(1, (x - n.rect.x - 13) / (n.rect.w - 26))); if (n.on && n.on.input) n.on.input(v); bus.emit(n.id, 'value_changed', +v.toFixed(3), 'pointer'); }
function slide(h, e) { slideAt(h.n, e); }
/** One press, from whoever: React elements get a real click, Vue and plain nodes their handler, and the bus hears it. */
function press(n, source) {
  if (!n.enabled) return;
  who = source;
  if (n.el) n.el.click(); else if (n.on && n.on.press) n.on.press();
  if (!n.el || n.action !== 'SEAL_AIRLOCK') bus.emit(n.id, n.kind === 'switch' ? 'set_toggle' : 'touchTime', true, source);
  who = 'pointer';
}
// keyboard: tab through the canvas's controls, Enter or Space presses
let focusI = -1;
cvs.tabIndex = 0;
cvs.addEventListener('keydown', (e) => {
  const list = act.canvases().flatMap((c) => [...c.walk()].map(([n]) => n)).filter((n) => ['button', 'switch'].includes(n.kind) && n.enabled);
  if (e.key === 'Tab' && list.length) { e.preventDefault(); focusI = (focusI + (e.shiftKey ? -1 : 1) + list.length) % list.length; stage.hover = list[focusI]; $('st').textContent = ''; }
  else if ((e.key === 'Enter' || e.key === ' ') && stage.hover) { e.preventDefault(); press(stage.hover, 'keyboard'); }
  else if (e.key === 'ArrowLeft') tgt.yaw += 0.1; else if (e.key === 'ArrowRight') tgt.yaw -= 0.1;
});

/* ---------- the keeper ---------- */
let reach = null;
async function keeperAct(useClaude) {
  if (act !== air || reach) return;
  const sensor = keeperSensor(), snap = snapshot(sensor, stage, [{ id: 'Player', trait: 'X3D:Avatar', pos: eye() }]);
  let dec = policy(snap), src = 'keeper', note = '';
  if (useClaude) {
    $('agentsay').textContent = 'Asking Claude, with the snapshot only…';
    try { const c = await askClaude(snap, 'keep the crew safe; the cargo bay is losing pressure'); if (!c) note = 'Claude is not available in this view, so the scripted keeper acts. '; else { dec = c; src = 'claude-keeper'; } }
    catch (e) { note = `Claude could not answer (${e.code || e.message}), so the scripted keeper acts. `; }
  }
  const v = validate(snap, dec);
  if (!v.ok) { $('agentsay').textContent = `${note}Refused: ${v.reason}.`; return; }
  if (!v.target) { $('agentsay').textContent = `${note}The keeper does nothing: ${dec.why}`; return; }
  $('agentsay').textContent = `${note}${src === 'claude-keeper' ? 'Claude' : 'The keeper'}: ${dec.why}`;
  const n = air.cv.find(v.target.id); if (!n) return;
  reach = { n, t: 0, src, poke: new Poke({ w: n.rect.w, h: n.rect.h, travel: n.look.travel ?? 12, activation: Math.min(10, (n.look.travel ?? 12) * 0.75), release: Math.min(6, (n.look.travel ?? 12) * 0.45) }) };
}
function keeperSensor() { return { id: 'KeeperEyes', pos: keeper.head || keeper.local([0, 1.68, 0]), fwd: V.norm(keeper.rot([0, -0.25, 1])), fov: 1.9, max: 2.5 }; }
function eye() { const c = Math.cos(cam.pitch); return V.add(cam.at, [Math.sin(cam.yaw) * c * cam.dist, -Math.sin(cam.pitch) * cam.dist, Math.cos(cam.yaw) * c * cam.dist]); }
function stepReach(dt) {
  if (!reach) { keeper.reach = null; return; }
  const r = reach, B = basis(air.cv), cx = r.n.rect.x + r.n.rect.w / 2, cy = r.n.rect.y + r.n.rect.h / 2;
  r.t += dt;
  // approach to 40 mm in front, push to 13 mm deep, hold, withdraw
  const z = r.t < 1.1 ? 40 + (1 - r.t / 1.1) * 260 : r.t < 1.6 ? 40 - (r.t - 1.1) / 0.5 * 53 : r.t < 1.9 ? -13 : r.t < 2.6 ? -13 + (r.t - 1.9) / 0.7 * 120 : null;
  if (z === null) { r.n.fingered = false; r.n.press = 0; reach = null; keeper.reach = null; gl.fingers[1] = [0, 0, 0, 0]; return; }
  const target = world(B, cx, cy, Math.max(z, -13));
  keeper.reach = r.t < 1.1 ? V.mix(keeper.local([0.3, 0.95, 0.15]), target, r.t / 1.1) : target;
  const tip = keeper.tip || target, [lx, ly, lz] = local(B, tip);
  for (const ev of r.poke.step(lx - r.n.rect.x, ly - r.n.rect.y, lz)) if (ev === 'press') press(r.n, r.src);
  r.n.fingered = true; r.n.press = r.poke.depth;
  gl.fingers[1] = [...tip, Math.max(0, 1 - Math.max(0, lz) / 90)];
}

/* ---------- witnesses ---------- */
const row = (title, measured, pass, note, control) => ({ title, measured, pass, note, control });
let wTimer = 0;
function scheduleWitness() { clearTimeout(wTimer); wTimer = setTimeout(() => witness().catch((e) => showRows([row('Witnesses could not run', String(e.message || e), false, '', false)])), 500); }
function showRows(rows) {
  $('wit').replaceChildren(...rows.map((r) => { const k = r.pass === null ? 'note' : r.control ? (r.pass ? 'ctl' : 'far') : r.pass ? 'ok' : 'far'; const v = r.pass === null ? 'NOTE' : r.control ? (r.pass ? 'FAILS, AS IT MUST' : 'CONTROL PASSED') : r.pass ? 'AGREE' : 'FAR'; return el('div', { className: `w ${k}` }, el('div', { className: 't' }, el('span', { textContent: r.title }), el('span', { className: 'v', textContent: v })), el('div', { className: 'm', textContent: r.measured }), r.note ? el('div', { className: 'n', textContent: r.note }) : ''); }));
}
async function witness() {
  const rows = [], s = TH.style, L = G.lint(s, CITY), gr = glassRules(s, TH);
  if (act === air && air.ready) {
    air.proj.run(); stage.sync();
    // a click in 3D reaches React: on the seal button, and 1.5 mm outside its rounded corner
    const btn = [...air.cv.walk()].map(([n]) => n).find((n) => n.action === 'SEAL_AIRLOCK');
    if (btn && btn.enabled) {
      const B = basis(air.cv), depth = (() => { let d = 0; for (let a = btn.parent; a; a = a.parent) d++; return d; })(), z = stage.zOf(btn, depth), toScreen = (w) => { const p = gl.VP, v = [w[0], w[1], w[2], 1], o = [0, 0, 0, 0]; for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[r] += p[k * 4 + r] * v[k]; const R = cvs.getBoundingClientRect(); return [R.left + (o[0] / o[3] * 0.5 + 0.5) * R.width, R.top + (0.5 - o[1] / o[3] * 0.5) * R.height]; };
      const rad = Math.min(btn.look.radius ?? 6, btn.rect.h / 2), off = rad * (1 - Math.SQRT1_2) - 1.5;
      const inS = toScreen(world(B, btn.rect.x + btn.rect.w / 2, btn.rect.y + btn.rect.h / 2, z)), outS = toScreen(world(B, btn.rect.x + off, btn.rect.y + off, z));
      const hitIn = stage.pick(...inS), hitOut = stage.pick(...outS);
      rows.push(row('A click on the glass reaches React', hitIn && hitIn.n === btn ? `the ray at the button’s centre lands on ${btn.id}, the element React rendered` : 'the ray missed', !!(hitIn && hitIn.n === btn), 'picked against the rounded-box shape in the canvas plane, then dispatched as a real DOM click'));
      rows.push(row('Control: 1.5 mm outside the rounded corner', hitOut ? `landed on ${hitOut.n.id}` : 'lands on nothing', !hitOut || hitOut.n !== btn, 'the corner radius is honoured, not the bounding box', true));
    } else rows.push(row('A click on the glass reaches React', 'the seal is engaged; press Reset to rerun', null, ''));
    const tr = run(tremorTrace()), trN = run(tremorTrace(), { hysteresis: false });
    rows.push(row('A trembling finger presses once', `${tr.press} press from 90 samples dithering ±3 mm around 10 mm deep`, tr.press === 1, 'fires at 10 mm, re-arms only after 6 mm (Schmitt trigger)'));
    rows.push(row('Control: one threshold, no hysteresis', `${trN.press} presses from the same finger`, trN.press > 1, 'the double-click jitter the deadband removes', true));
    const bh = run(behindTrace()), bhN = run(behindTrace(), { front: false });
    rows.push(row('A hand pulled back through the glass presses nothing', `${bh.press} presses`, bh.press === 0, 'only a finger that arrived from the front engages'));
    rows.push(row('Control: no front-face rule', `${bhN.press} press`, bhN.press > 0, 'the phantom click from behind', true));
    const sc = run(scrollTrace()), scN = run(scrollTrace(), { drift: Infinity });
    rows.push(row('A sideways drag is a scroll, not a press', `${sc.press} presses, ${sc.cancel} cancel`, sc.press === 0 && sc.cancel === 1, '14 mm sideways while 6 mm deep, before the 10 mm activation depth'));
    rows.push(row('Control: no drift rule', `${scN.press} press`, scN.press === 1, 'the same drag would have fired', true));
    const sn = snapshot(keeperSensor(), stage, [{ id: 'Player', trait: 'X3D:Avatar', pos: eye() }]), ui = sn.visibleEntities.find((e) => e.trait === 'X3D:SpatialUI');
    const sb = JSON.stringify(sn).length, fb = JSON.stringify(fullDump(stage)).length, pol = policy(sn);
    rows.push(row('The keeper reads the glass', ui ? `${ui.elements.length} elements with traits; decides: ${pol.press ? `press ${pol.press}` : 'nothing'}` : 'sees no panel', !!ui && (airState.critical ? !!pol.press : true), `${sb.toLocaleString()} bytes against ${fb.toLocaleString()} for every node with its layout; about ${Math.round(sb / 4)} tokens (characters / 4, an estimate)`));
    const away = { ...keeperSensor(), fwd: V.mul(keeperSensor().fwd, -1) }, sa = snapshot(away, stage, []);
    rows.push(row('Control: the keeper turned away', `${sa.visibleEntities.filter((e) => e.trait === 'X3D:SpatialUI').length} panels seen`, sa.visibleEntities.every((e) => e.trait !== 'X3D:SpatialUI'), 'the sensor is a cone, not a dump of the scene', true));
    const bad = validate(sn, { press: 'airlock_override_9' });
    rows.push(row('Control: an action on an id the keeper cannot see', bad.ok ? 'accepted' : 'refused', !bad.ok, 'what a model reply must pass before the arm moves', true));
    const seals = bus.log.filter((x) => x.node === 'seal_btn' && x.field === 'touchTime');
    const srcs = [...new Set(seals.map((x) => x.source))];
    rows.push(row('One ROUTE, whoever presses', seals.length ? `seal_btn.touchTime fired by ${srcs.join(', ')}; the door ROUTE followed each time` : 'press the seal, or let the keeper act, then Reset and try the other', srcs.length >= 2 ? true : null, 'pointer, keyboard and the keeper’s finger go through the same field'));
    rtRows(rows, air.cv);
  } else if (act === mix && mix.ready) {
    const root = mix.cv.children.find((c) => !c.ghost); layout(root, 0, 0);
    const a = compareWithBrowser(root, $('probe'));
    rows.push(row('The headless layout agrees with the browser', `largest difference ${F(a.worst, 2)} px over ${[...root.walk()].length} boxes`, a.worst < 1, 'the same tree written as CSS flexbox and laid out by this browser; 1 px is 1 mm on the glass'));
    const keep = root.layout.gap; root.layout.gap = 0; layout(root, 0, 0); root.layout.gap = keep; const b = compareWithBrowser(root, $('probe')); layout(root, 0, 0);
    rows.push(row('Control: the engine ignores gap', `largest difference ${F(b.worst, 1)} px`, b.worst > 5, 'one rule dropped must show', true));
    const snapN = () => Object.fromEntries([...mix.cv.walk()].map(([n]) => [n.id, JSON.stringify([n.text, n.value])]));
    const s0 = snapN(), o0 = mix.ops.n; mix.state.ch[2].v = mix.state.ch[2].v > 0.5 ? 0.31 : 0.69; await mix.Vue.nextTick(); const one = mix.ops.n - o0, s1 = snapN(), moved = Object.keys(s1).filter((k) => s0[k] !== s1[k]);
    const o1 = mix.ops.n; mix.state.epoch++; await mix.Vue.nextTick(); const all = mix.ops.n - o1, nodes = [...mix.cv.walk()].length - 1;
    rows.push(row('Moving one fader patches a handful of nodes', `${one} host operations, on ${moved.length} of ${nodes} nodes: ${moved.join(', ')}`, one > 0 && one <= 8, 'counted inside the custom renderer; one component per channel, styles made once per theme'));
    rows.push(row('Control: remount the tree', `${all} host operations`, all >= nodes, 'what re-rendering everything costs', true));
    const sn = snapshot({ id: 'Probe', pos: eye(), fwd: V.norm(V.sub(mix.cv.pos, eye())), fov: 2, max: 4 }, stage, []), ui = sn.visibleEntities[0], f2 = ui && ui.elements.find((e) => e.id === 'mx_fader2');
    rows.push(row('An agent reads the faders as values', f2 ? `${f2.label}: ${f2.value}, reactive state ${F(mix.state.ch[2].v, 2)}` : 'not seen', !!f2 && Math.abs(f2.value - mix.state.ch[2].v) < 0.006, 'X3D:Slidable carries its value; no pixels are read'));
    rtRows(rows, mix.cv);
  } else if (act === m3 && m3.ready && m3.cv) {
    const lifts = LEVELS.map(([dp]) => dp * MM_PER_DP), mono = lifts.every((v, i) => !i || v > lifts[i - 1]);
    rows.push(row('Each level stands further off the sheet', `${lifts.join(', ')} mm for levels 0 to 5`, mono, `M3 levels 0, 1, 3, 6, 8, 12 dp, × ${MM_PER_DP} mm; shadows grow with them`));
    const flat = LEVELS.map(() => 0), flatMono = flat.every((v, i) => !i || v > flat[i - 1]);
    rows.push(row('Control: M3 on a flat screen', `${flat.join(', ')} mm`, !flatMono, 'tint and shadow only, all on one plane: nothing to stand off', true));
    const per = STYLES.map((st) => { const sc = scheme(m3.M, G.resolve(st).palette.accent, C.lightness(G.resolve(st).palette.ground) < 0.5); return [C.contrast(sc.onPrimary, sc.primary), C.contrast(G.resolve(st).palette.ink, G.resolve(st).palette.accent)]; });
    const mn = Math.min(...per.map((x) => x[0])), under = per.filter((x) => x[1] < 4.5).length;
    rows.push(row('M3 roles keep button labels legible in every style', `on-primary on primary: lowest ${F(mn, 2)}:1 over 12 seeds`, mn >= 4.5, 'scheme from material-color-utilities 0.3.0 (HCT tones); WCAG 2.x contrast'));
    rows.push(row('Control: the style’s own ink on its accent', `${under} of 12 styles under 4.5:1`, under > 0, 'why the tonal roles are worth having', true));
    rtRows(rows, m3.cv);
  } else rows.push(row('Loading', 'the act is starting', null, ''));
  // the grammar, for whatever style is on
  rows.push(row(`Style grammar: ${s.label}`, `${L.passed} of ${L.applicable} rules pass${L.ok ? '' : `; fails ${L.rules.filter((r) => r.applies && !r.pass).map((r) => `${r.id} ${r.name}`).join(', ')}`}`, L.ok, 'x3d.style grammar G1–G14, run unchanged from x3d.loom'));
  for (const r of gr) rows.push(row(`${r.id} ${r.name}`, `${F(r.measured, 2)}:1`, r.pass, r.need));
  const nn = AUTH['xst:neon-noir'] ? G.lint(AUTH['xst:neon-noir'], CITY) : null;
  if (nn) rows.push(row('Control: Neon Noir as first authored', `${nn.passed} of ${nn.applicable}; fails ${nn.rules.filter((r) => r.applies && !r.pass).map((r) => r.id).join(' ')}`, !nn.ok, 'the Style Loom demo found its categories too close for deutan readers; repair fixed it', true));
  showRows(rows);
}
function rtRows(rows, cv) {
  const x = toX3D(cv, bus), back = fromX3D(x).root, a = fingerprint(cv), b = fingerprint(back);
  rows.push(row('The glass writes out as X3D and reads back the same', a === b ? `${[...cv.walk()].length} nodes, ids, boxes, text, traits and values identical` : 'differs', a === b, `${(x.length / 1024).toFixed(1)} KiB of X3D 4.1 with a proposed SpatialUI component`));
  const cut = x.replace(/ loom:traits='[^']*'/, ''), c = fingerprint(fromX3D(cut).root);
  rows.push(row('Control: one traits attribute removed', c === a ? 'still identical' : 'the fingerprint differs', c !== a, 'the comparison sees a single missing trait', true));
}

/* ---------- chrome ---------- */
ACTS.forEach((a) => $('acts').append(el('button', { textContent: a.name, onclick: () => go(a) })));
STYLES.forEach((s, i) => { const p = G.resolve(s).palette; $('chips').append(el('button', { title: s.label, ariaLabel: `Style: ${s.label}`, style: `background: linear-gradient(135deg, ${p.ground} 0 45%, ${p.plate} 45% 60%, ${p.accent} 60% 80%, ${p.ink} 80%)`, onclick: () => { S.i = i; retheme(); } })); });
const opBtn = (label, key, title) => { const b = el('button', { textContent: label, title, onclick: () => { S[key] = !S[key]; b.setAttribute('aria-pressed', S[key]); retheme(); } }); b.setAttribute('aria-pressed', 'false'); return b; };
$('ops').append(opBtn('Invert', 'inverted', 'Flip lightness: the grammar operator from Style Loom'), opBtn('As first authored', 'authored', 'The style before repair, as its author wrote it'));
$('fold').onclick = () => { const o = $('side').dataset.open !== '0'; $('side').dataset.open = o ? '0' : '1'; $('fold').textContent = o ? 'Show' : 'Hide'; $('fold').setAttribute('aria-expanded', String(!o)); };
$('act-keeper').onclick = () => keeperAct(false);
$('act-claude').onclick = () => keeperAct(true);
let srcOpen = false;
$('srcbtn').onclick = () => { srcOpen = !srcOpen; $('src').hidden = !srcOpen; srcTick(); };
$('srcclose').onclick = () => { srcOpen = false; $('src').hidden = true; };
function srcTick() { if (!srcOpen || !act) return; const cv = act.canvases()[0]; if (!cv) return; const x = toX3D(cv, bus); $('srcpre').textContent = x; $('srcmeta').textContent = `${[...cv.walk()].length} nodes${act === mix ? ` · Vue host operations so far ${mix.ops.n}` : ''}`; }
setInterval(srcTick, 700);

async function go(a) {
  act = a; [...$('acts').children].forEach((b, i) => b.setAttribute('aria-pressed', ACTS[i] === a));
  $('ttl').textContent = a.title; $('sub').textContent = a.sub;
  $('agentbar').hidden = a !== air; $('twinwrap').hidden = a !== air;
  Object.assign(tgt, a.camera, { at: a.camera.at.slice() });
  stage.canvases = []; showRows([row('Loading', 'starting this act', null, '')]);
  try { await a.start(); } catch (e) { $('st').textContent = `${a.name} could not start: ${e.message}`; showRows([row('This act needs its library', String(e.message), null, 'the page loads React, Vue, Tailwind and material-color-utilities from public CDNs')]); return; }
  if (act !== a) return;
  stage.canvases = a.canvases(); a.retheme && a.retheme(); scheduleWitness();
}

/* ---------- loop ---------- */
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
  const k = 1 - Math.exp(-dt * 8); for (const key of ['yaw', 'pitch', 'dist']) cam[key] += (tgt[key] - cam[key]) * k; cam.at = V.mix(cam.at, tgt.at, k);
  if (act) { act.frame(t, dt); if (act.canvases) stage.canvases = act.canvases(); }
  stepReach(dt); stage.tick(dt);
  if (stage.canvases.length) stage.sync();
  const e = eye(); gl.fingers[0] = pointerGlow;
  gl.render({ eye: e, at: cam.at, fov: cam.fov }, t);
  requestAnimationFrame(loop);
}
retheme();
go(air);
requestAnimationFrame(loop);
window.SpatialGlass = { stage, bus, gl, acts: { air, mix, m3 }, witness, snapshot: () => snapshot(keeperSensor(), stage, []) };
