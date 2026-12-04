// Material Design 3, with its elevation made real. M3 describes depth as six levels in dp
// and fakes it on a flat screen with a tinted surface and a shadow. Here level n is lifted
// n's dp in millimetres times two off the card behind it, keeps the M3 surface tint, and casts
// its shadow onto the plane below. Colour roles come from Google's own
// material-color-utilities, seeded from the style's accent.
import { Node } from './model.mjs';
import * as C from './vendor/xst/color.mjs';

export const MCU = 'https://cdn.jsdelivr.net/npm/@material/material-color-utilities@0.3.0/+esm';
let mcu = null;
export async function loadM3() { if (!mcu) mcu = await import(MCU); return mcu; }

/** M3 elevation levels: dp, and the surface-tint opacity the spec pairs with each. */
export const LEVELS = [[0, 0], [1, 0.05], [3, 0.08], [6, 0.11], [8, 0.12], [12, 0.14]];
export const MM_PER_DP = 2;

/** The M3 scheme for a seed colour, as hex strings for the roles the ladder uses. */
export function scheme(M, seed, dark) {
  const t = M.themeFromSourceColor(M.argbFromHex(seed)), s = dark ? t.schemes.dark : t.schemes.light, x = (k) => M.hexFromArgb(s[k]);
  return { primary: x('primary'), onPrimary: x('onPrimary'), primaryContainer: x('primaryContainer'), onPrimaryContainer: x('onPrimaryContainer'), secondaryContainer: x('secondaryContainer'), onSecondaryContainer: x('onSecondaryContainer'), surface: x('surface'), onSurface: x('onSurface'), onSurfaceVariant: x('onSurfaceVariant'), surfaceTint: x('primary'), outline: x('outline'), tertiary: x('tertiary'), onTertiary: x('onTertiary') };
}

/** The ladder: six cards from level 0 to 5, each lifted and tinted by its level, plus a FAB and two buttons. */
export function ladder(sc, th, lin, raised) {
  const fam = th.family, root = new Node('canvas', { id: 'm3', pos: [0, 1.25, -0.55], yaw: 0, pitch: -0.08 });
  const surf = (lvl) => C.mix(sc.surface, sc.surfaceTint, LEVELS[lvl][1]);
  const txt = (s, o = {}) => new Node('text', { text: s, look: { color: sc.onSurface, family: fam, size: 15, ...o }, traits: ['X3D:Readable'] });
  const head = new Node('panel', { id: 'm3_head', layout: { dir: 'row', justify: 'between', align: 'center' } }).add(
    txt('Material 3 · elevation, made real', { size: 22, weight: 600 }),
    new Node('button', { id: 'm3_fab', text: '+', label: 'Raise every card', action: 'RAISE_ALL', layout: { w: 56, h: 56 }, look: { bg: [...lin(sc.primaryContainer), 1], solid: true, radius: 16, color: sc.onPrimaryContainer, size: 28, weight: 500, align: 'center', lift: 12 * MM_PER_DP / 2, shadow: 0.55, travel: 8, family: fam }, traits: ['X3D:TactilePressable'] }));
  const row = new Node('panel', { id: 'm3_row', layout: { dir: 'row', gap: 14 } });
  LEVELS.forEach(([dp, tint], i) => {
    const lvl = raised.has(i) ? 5 : i, lift = LEVELS[lvl][0] * MM_PER_DP;
    const card = new Node('button', { id: `m3_card${i}`, label: `Level ${i} card`, action: 'RAISE', layout: { dir: 'column', gap: 6, pad: 14, w: 132, h: 168, justify: 'between' }, look: { bg: [...lin(surf(lvl)), 1], solid: true, radius: 12, lift, shadow: lvl ? 0.35 + lvl * 0.06 : 0, border: 0.3, travel: 4 }, traits: ['X3D:TactilePressable'] });
    card.add(txt(`Level ${i}`, { weight: 600, size: 16 }), txt(`${dp} dp → ${lift} mm`, { size: 13, color: sc.onSurfaceVariant }), txt(`tint ${Math.round(LEVELS[lvl][1] * 100)} %`, { size: 13, color: sc.onSurfaceVariant }));
    row.add(card);
  });
  const btns = new Node('panel', { id: 'm3_btns', layout: { dir: 'row', gap: 12, justify: 'end' } }).add(
    new Node('button', { id: 'm3_filled', text: 'Filled', label: 'Filled button', action: 'NOOP', layout: { pad: [10, 22] }, look: { bg: [...lin(sc.primary), 1], solid: true, radius: 20, color: sc.onPrimary, family: fam, size: 15, weight: 600, align: 'center', lift: 2, travel: 6 }, traits: ['X3D:TactilePressable'] }),
    new Node('button', { id: 'm3_tonal', text: 'Tonal', label: 'Tonal button', action: 'NOOP', layout: { pad: [10, 22] }, look: { bg: [...lin(sc.secondaryContainer), 1], solid: true, radius: 20, color: sc.onSecondaryContainer, family: fam, size: 15, weight: 600, align: 'center', lift: 1, travel: 6 }, traits: ['X3D:TactilePressable'] }));
  const sheet = new Node('panel', { id: 'm3_sheet', layout: { dir: 'column', gap: 18, pad: 24, w: 940 }, look: { bg: [...lin(sc.surface), 0.82], radius: 28, frost: 0.85, border: 0.4 } }).add(head, row, btns);
  root.add(sheet);
  return root;
}
