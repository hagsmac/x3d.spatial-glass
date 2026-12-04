// Direct touch on glass: a fingertip, in a button's own frame (x, y across its face in mm,
// z in front of it in mm), pushes the button in. Four rules keep it honest:
//  front face: a poke counts only if the finger arrived from the front;
//  hysteresis: it fires at activation depth and re-arms only once back past release depth;
//  scroll: sideways drift before activation means the person is dragging, so the press is cancelled;
//  travel: the button cannot go further in than its travel.

export class Poke {
  constructor(o = {}) {
    this.activation = o.activation ?? 10; this.release = o.release ?? 6; this.travel = o.travel ?? 15;
    this.drift = o.drift ?? 8; this.front = o.front ?? true; this.hysteresis = o.hysteresis ?? true;
    this.w = o.w ?? 120; this.h = o.h ?? 56; this.margin = o.margin ?? 4;
    this.reset();
  }
  reset() { this.engaged = false; this.active = false; this.cancelled = false; this.prevZ = NaN; this.start = null; this.depth = 0; }
  /** One fingertip sample. Returns the events it caused: 'press', 'release', 'cancel'. */
  step(x, y, z) {
    const ev = [], inside = x >= -this.margin && x <= this.w + this.margin && y >= -this.margin && y <= this.h + this.margin;
    if (z > 0 || !inside) {
      if (this.active) ev.push('release');
      this.engaged = false; this.active = false; this.cancelled = false; this.start = null;
    } else if (!this.engaged && (!this.front || this.prevZ > 0)) {
      this.engaged = true; this.start = [x, y];
    }
    this.depth = this.engaged && !this.cancelled ? Math.min(this.travel, Math.max(0, -z)) : 0;
    if (this.engaged && !this.active && !this.cancelled && Math.hypot(x - this.start[0], y - this.start[1]) > this.drift && this.depth < this.activation) {
      this.cancelled = true; this.depth = 0; ev.push('cancel');
    }
    if (this.engaged && !this.cancelled) {
      if (!this.active && this.depth >= this.activation) { this.active = true; ev.push('press'); }
      else if (this.active && this.depth < (this.hysteresis ? this.release : this.activation)) { this.active = false; ev.push('release'); }
    }
    this.prevZ = z;
    return ev;
  }
}

/** Run a whole trace of [x, y, z] samples; count each event. */
export function run(trace, o) {
  const p = new Poke(o), n = { press: 0, release: 0, cancel: 0 };
  for (const [x, y, z] of trace) for (const e of p.step(x, y, z)) n[e]++;
  return n;
}

/** Deterministic noise for the traces, so every witness is repeatable. */
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5; }; }

/** A finger that comes in from the front, dwells around 10 mm deep with tremor, and leaves: one press, if the rules are right. */
export function tremorTrace(seed = 7, jitter = 3) {
  const r = rng(seed), t = [];
  for (let i = 0; i <= 20; i++) t.push([60, 28, 20 - i * 1.5]);              // approach to -10 mm
  for (let i = 0; i < 90; i++) t.push([60 + r() * 0.6, 28 + r() * 0.6, -10.5 + r() * jitter * 2]); // tremor across the threshold
  for (let i = 0; i <= 20; i++) t.push([60, 28, -10 + i * 1.5]);              // withdraw
  return t;
}
/** A hand pulled back through the panel from behind: nothing should fire. */
export function behindTrace() { const t = []; for (let i = 0; i <= 30; i++) t.push([60, 28, -30 + i * 0.6]); for (let i = 0; i <= 30; i++) t.push([60, 28, -12 + i * 1.2]); return t; }
/** A touch that slides 14 mm sideways while only 6 mm deep, then pushes on: a scroll, not a press. */
export function scrollTrace() { const t = []; for (let i = 0; i <= 10; i++) t.push([40, 28, 10 - i * 1.6]); for (let i = 0; i <= 14; i++) t.push([40 + i, 28, -6]); for (let i = 0; i <= 10; i++) t.push([54, 28, -6 - i]); for (let i = 0; i <= 10; i++) t.push([54, 28, -16 + i * 3]); return t; }

/** Critically damped spring toward a target depth, for mouse and agent presses that have no finger. */
export function spring(state, target, dt, k = 380) {
  const c = 2 * Math.sqrt(k);
  state.v = (state.v || 0) + (k * (target - state.x) - c * (state.v || 0)) * dt;
  state.x += state.v * dt;
  return state.x;
}
