// Vue 3, with no DOM at all: a custom renderer whose host elements are Spatial Glass nodes.
// Vue's reactivity decides what changed; the renderer counts every host operation it is
// asked for, so the page can show that moving one fader patches a handful of nodes, not the tree.
import { Node, TRAIT } from './model.mjs';

export const VUE = 'https://cdnjs.cloudflare.com/ajax/libs/vue/3.4.21/vue.global.prod.min.js';
export function loadVue() { return new Promise((ok, no) => { if (window.Vue) return ok(window.Vue); const s = document.createElement('script'); s.src = VUE; s.crossOrigin = 'anonymous'; s.onload = () => ok(window.Vue); s.onerror = () => no(new Error('could not load Vue')); document.head.append(s); }); }

export function spatialRenderer(Vue) {
  const ops = { n: 0, kinds: {} };
  const count = (k) => { ops.n++; ops.kinds[k] = (ops.kinds[k] || 0) + 1; };
  const R = Vue.createRenderer({
    createElement(type) { count('create'); const n = new Node(type); if (TRAIT[type] && type !== 'canvas' && type !== 'text') n.traits = [TRAIT[type]]; return n; },
    createText(text) { count('create'); const n = new Node('text', { text }); n.ghost = !text.trim(); return n; },
    createComment() { count('create'); return new Node('text', { ghost: true }); },
    setText(n, text) { count('text'); n.text = text; n.ghost = !text.trim(); },
    setElementText(n, text) { count('text'); n.text = text; },
    insert(el, parent, anchor) { count('insert'); if (el.parent) el.parent.children.splice(el.parent.children.indexOf(el), 1); el.parent = parent; const i = anchor ? parent.children.indexOf(anchor) : -1; if (i < 0) parent.children.push(el); else parent.children.splice(i, 0, el); },
    remove(el) { count('remove'); const p = el.parent; if (p) { p.children.splice(p.children.indexOf(el), 1); el.parent = null; } },
    patchProp(el, key, prev, next) {
      count('prop');
      if (/^on[A-Z]/.test(key)) { (el.on || (el.on = {}))[key.slice(2).toLowerCase()] = next; return; }
      if (key === 'traits') { el.traits = next || []; return; }
      el[key] = next;
    },
    parentNode(n) { return n.parent; },
    nextSibling(n) { const p = n.parent; if (!p) return null; return p.children[p.children.indexOf(n) + 1] || null; },
  });
  return { R, ops };
}

// Layout and trait objects keep one identity for the life of the page, so Vue never sees them change.
const LAY = { root: { dir: 'column', gap: 12, pad: 22, w: 600 }, head: { dir: 'row', justify: 'between', align: 'center' }, load: { h: 10 }, row: { dir: 'row', gap: 14, align: 'center', pad: [8, 14] }, name: { w: 132 }, fader: { grow: 1, h: 28 }, kw: { w: 64 }, brk: { w: 46, h: 26 }, actions: { dir: 'row', gap: 12, justify: 'end' }, btn: { pad: [10, 18] } };
const READ = ['X3D:Readable'], NONE = {};

/** The station power mixer: one component per channel, styles computed once per theme, so moving
 *  one fader re-renders that channel and the totals, and nothing else. */
export function Mixer(Vue, theme, state) {
  const { h, computed } = Vue, CAP = 210;
  const styles = computed(() => {
    const th = theme(), txt = (o) => ({ color: th.ink, family: th.family, size: 15, ...o });
    return {
      glass: { bg: th.glass, radius: 22, frost: th.frost, border: th.border, shadow: 0.5, lift: 0 },
      title: txt({ size: 22, weight: 650 }), titleText: th.upper ? 'STATION POWER' : 'Station power',
      total: [txt({ size: 17, weight: 600, color: th.accent }), txt({ size: 17, weight: 600, color: th.alert })],
      load: [{ bg: [...th.lin(th.accent), 1], radius: 5 }, { bg: [...th.lin(th.alert), 1], radius: 5 }],
      row: { bg: [...th.lin(th.mass), 0.22], radius: 14, frost: th.frost, border: 0.5, lift: 2 }, name: txt({ weight: 550 }), kw: txt({ align: 'right', size: 14 }),
      fader: th.hex.categorical.map((c) => ({ bg: [...th.lin(c), 1], travel: 3 })), brk: { on: [...th.lin(th.accent), 1], off: [...th.lin(th.mass), 1], travel: 3 },
      bal: { bg: [...th.lin(th.mass), 0.5], radius: 12, frost: th.frost, color: th.ink, family: th.family, size: 15, align: 'center', weight: 600, travel: 10 },
      shed: { bg: [...th.lin(th.accent), 1], solid: true, radius: 12, color: th.onAccent, family: th.family, size: 15, align: 'center', weight: 650, glow: 0.3, travel: 10 },
    };
  });
  const Row = {
    props: ['c', 'i'],
    setup(p) {
      const onInput = (v) => { p.c.v = v; }, onPress = () => { p.c.on = !p.c.on; };
      return () => { const S = styles.value, c = p.c, i = p.i; return h('panel', { id: `mx_row${i}`, layout: LAY.row, look: S.row }, [
        h('text', { id: `mx_name${i}`, text: c.name, layout: LAY.name, look: S.name }),
        h('slider', { id: `mx_fader${i}`, value: c.v, layout: LAY.fader, label: `${c.name} power`, look: S.fader[i % S.fader.length], onInput }),
        h('text', { id: `mx_kw${i}`, text: `${Math.round(c.v * c.max)} kW`, layout: LAY.kw, look: S.kw, traits: READ }),
        h('switch', { id: `mx_brk${i}`, value: c.on, layout: LAY.brk, label: `${c.name} breaker`, look: S.brk, onPress }),
      ]); };
    },
  };
  return {
    setup() {
      const total = computed(() => state.ch.reduce((s, c) => s + (c.on ? c.v * c.max : 0), 0));
      const balance = () => { const on = state.ch.filter((x) => x.on), share = CAP * 0.9 / on.length; on.forEach((x) => { x.v = Math.min(1, share / x.max); }); };
      const shed = () => { const big = state.ch.filter((x) => x.on).sort((a, b) => b.v * b.max - a.v * a.max)[0]; if (big) big.v = Math.max(0, big.v - 0.25); };
      return () => {
        const S = styles.value, over = total.value > CAP ? 1 : 0;
        return h('panel', { id: 'mixer', key: state.epoch, layout: LAY.root, look: S.glass, label: 'Station power mixer' }, [
          h('panel', { id: 'mx_head', layout: LAY.head, look: NONE }, [
            h('text', { id: 'mx_title', text: S.titleText, look: S.title, traits: READ }),
            h('text', { id: 'mx_total', text: `${Math.round(total.value)} / ${CAP} kW`, look: S.total[over], traits: READ }),
          ]),
          h('progress', { id: 'mx_load', value: Math.min(1, total.value / CAP), layout: LAY.load, look: S.load[over], label: 'Load against capacity' }),
          ...state.ch.map((c, i) => h(Row, { key: c.name, c, i })),
          h('panel', { id: 'mx_actions', layout: LAY.actions, look: NONE }, [
            h('button', { id: 'mx_balance', text: 'Balance', action: 'BALANCE_LOAD', label: 'Balance the load', layout: LAY.btn, look: S.bal, onPress: balance }),
            h('button', { id: 'mx_shed', text: 'Shed load', action: 'SHED_LOAD', label: 'Shed the largest load', layout: LAY.btn, look: S.shed, onPress: shed }),
          ]),
        ]);
      };
    },
  };
}
