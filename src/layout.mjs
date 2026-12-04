// A headless flex layout for SpatialCanvas trees, for when there is no DOM to ask
// (the Vue renderer, an agent, a native runtime). It covers the subset the page uses:
// direction, gap, padding, justify-content, align-items, fixed sizes, flex-grow and
// wrapped text. The witness lays the same tree out in the browser's own CSS engine
// and compares every rectangle.

const ctx = (() => { const c = document.createElement('canvas'); return c.getContext('2d'); })();
export const font = (l) => `${l.weight || 400} ${l.size || 14}px ${l.family || 'system-ui, sans-serif'}`;
export const lineH = (l) => Math.round((l.size || 14) * 1.25);

/** Greedy word wrap at `max` px; returns the lines and the widest. */
export function wrap(text, l, max = Infinity) {
  ctx.font = font(l);
  const words = String(text).split(/\s+/).filter(Boolean), lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(t).width > max) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur || !lines.length) lines.push(cur);
  const width = Math.max(...lines.map((s) => ctx.measureText(s).width));
  return { lines, width };
}

const pad = (L) => { const p = L.pad ?? 0; return Array.isArray(p) ? (p.length === 2 ? [p[0], p[1], p[0], p[1]] : p) : [p, p, p, p]; };

/** Content size of a node laid out without constraint (max-content), or with a cross limit for text. */
function measure(n, limitW) {
  const L = n.layout, [pt, pr, pb, pl] = pad(L);
  if (n.kind === 'text' || (n.text && !n.children.some((c) => !c.ghost))) {
    const w = L.w ?? Math.min(limitW ?? Infinity, wrap(n.text, n.look).width);
    const { lines } = wrap(n.text, n.look, (L.w ?? limitW ?? Infinity) + 0.01);
    return { w: (L.w ?? w) + pl + pr, h: L.h ?? lines.length * lineH(n.look) + pt + pb };
  }
  const row = L.dir === 'row', gap = L.gap || 0, kids = n.children.filter((c) => !c.ghost);
  let main = 0, cross = 0;
  const innerLimit = limitW !== undefined ? limitW - pl - pr : L.w !== undefined ? L.w - pl - pr : undefined;
  kids.forEach((c, i) => {
    const m = measure(c, row ? undefined : innerLimit);
    main += (row ? m.w : m.h) + (i ? gap : 0);
    cross = Math.max(cross, row ? m.h : m.w);
  });
  return { w: L.w ?? (row ? main : cross) + pl + pr, h: L.h ?? (row ? cross : main) + pt + pb };
}

/** Lay `n` out in the box (x, y, w, h); writes n.rect for it and every descendant, in canvas pixels. */
export function layout(n, x = 0, y = 0, w, h) {
  const L = n.layout;
  if (w === undefined || h === undefined) { const m = measure(n); w = w ?? m.w; h = h ?? m.h; }
  n.rect = { x, y, w, h };
  if (!n.children.some((c) => !c.ghost)) return n;
  const [pt, pr, pb, pl] = pad(L), row = L.dir === 'row', gap = L.gap || 0;
  const iw = w - pl - pr, ih = h - pt - pb, mainAvail = row ? iw : ih, crossAvail = row ? ih : iw;
  const kids = n.children.filter((c) => !c.ghost);
  const sizes = kids.map((c) => measure(c, row ? undefined : (c.layout.w === undefined && (L.align ?? 'stretch') === 'stretch' ? iw : undefined)));
  let used = sizes.reduce((s, m) => s + (row ? m.w : m.h), 0) + gap * (kids.length - 1);
  const grow = kids.reduce((s, c) => s + (c.layout.grow || 0), 0);
  const free = mainAvail - used;
  const mains = sizes.map((m, i) => (row ? m.w : m.h) + (grow > 0 && free > 0 ? free * (kids[i].layout.grow || 0) / grow : 0));
  used = mains.reduce((s, v) => s + v, 0) + gap * (kids.length - 1);
  const rest = Math.max(0, mainAvail - used), j = L.justify || 'start';
  let cur = j === 'center' ? rest / 2 : j === 'end' ? rest : 0;
  const step = j === 'between' && kids.length > 1 ? rest / (kids.length - 1) : 0;
  kids.forEach((c, i) => {
    const al = c.layout.self || L.align || 'stretch';
    const fixedCross = row ? c.layout.h : c.layout.w;
    let cs = al === 'stretch' && fixedCross === undefined ? crossAvail : (row ? sizes[i].h : sizes[i].w);
    if (!row && al === 'stretch' && fixedCross === undefined && (c.kind === 'text' || c.text)) cs = crossAvail;
    const co = al === 'center' ? (crossAvail - cs) / 2 : al === 'end' ? crossAvail - cs : 0;
    let mainSize = mains[i];
    if (!row && (c.kind === 'text' || (c.text && !c.children.length)) && c.layout.h === undefined) {
      // a wrapped text in a column takes the height its final width gives it
      mainSize = wrap(c.text, c.look, cs - (pad(c.layout)[1] + pad(c.layout)[3])).lines.length * lineH(c.look) + pad(c.layout)[0] + pad(c.layout)[2] + (mains[i] - sizes[i].h);
    }
    const cx = row ? x + pl + cur : x + pl + co, cy = row ? y + pt + co : y + pt + cur;
    layout(c, cx, cy, row ? mainSize : cs, row ? cs : mainSize);
    cur += mainSize + gap + step;
  });
  return n;
}

/** The same tree as real DOM with the same rules in CSS, for the browser to lay out. */
export function toDOM(n) {
  const L = n.layout, e = document.createElement('div'), s = e.style, [pt, pr, pb, pl] = pad(L);
  s.boxSizing = 'border-box'; s.flexShrink = '0'; s.minWidth = '0'; s.minHeight = '0';
  s.padding = `${pt}px ${pr}px ${pb}px ${pl}px`;
  if (L.w !== undefined) s.width = `${L.w}px`;
  if (L.h !== undefined) s.height = `${L.h}px`;
  if (L.grow) s.flexGrow = String(L.grow);
  if (L.self) s.alignSelf = { start: 'flex-start', end: 'flex-end', center: 'center', stretch: 'stretch' }[L.self];
  if (n.kind === 'text' || (n.text && !n.children.length)) {
    s.font = font(n.look); s.lineHeight = `${lineH(n.look)}px`; s.whiteSpace = 'normal'; s.overflowWrap = 'normal';
    e.textContent = n.text;
  } else {
    s.display = 'flex'; s.flexDirection = L.dir === 'row' ? 'row' : 'column'; s.gap = `${L.gap || 0}px`;
    s.justifyContent = { start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between' }[L.justify || 'start'];
    s.alignItems = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' }[L.align || 'stretch'];
    n.children.filter((c) => !c.ghost).forEach((c) => e.append(toDOM(c)));
  }
  e.dataset.id = n.id;
  return e;
}

/** Largest disagreement, in px, between this engine's rects and the browser's for the same tree. */
export function compareWithBrowser(root, host) {
  const d = toDOM(root);
  d.style.position = 'absolute'; d.style.left = '0'; d.style.top = '0';
  host.replaceChildren(d);
  const o = d.getBoundingClientRect();
  let worst = 0, where = '';
  for (const [n] of root.walk()) {
    const e = n === root ? d : d.querySelector(`[data-id="${n.id}"]`);
    if (!e) continue;
    const r = e.getBoundingClientRect(), b = [r.left - o.left, r.top - o.top, r.width, r.height], a = [n.rect.x - root.rect.x, n.rect.y - root.rect.y, n.rect.w, n.rect.h];
    const m = Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    if (m > worst) { worst = m; where = n.id; }
  }
  host.replaceChildren();
  return { worst, where };
}
