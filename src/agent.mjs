// SemanticSensor: what an agent standing in the world can see of it, as a small document.
// Only nodes that carry a semantic trait are serialised; layout boxes stay out. The same
// snapshot feeds a scripted policy and, when the viewer allows it, Claude.
import { V } from './gl.mjs';
import { basis, world } from './space.mjs';

const r2 = (v) => +v.toFixed(2);

export function snapshot(sensor, stage, extras = []) {
  const out = { sensor: sensor.id, visibleEntities: [] };
  for (const e of extras) { const d = V.sub(e.pos, sensor.pos), dist = V.len(d); if (dist <= sensor.max && V.dot(V.norm(d), sensor.fwd) >= Math.cos(sensor.fov / 2)) out.visibleEntities.push({ id: e.id, trait: e.trait, distance: r2(dist) }); }
  for (const cv of stage.canvases) {
    if (cv.hidden) continue;
    const B = basis(cv), to = V.sub(sensor.pos, B.o), dist = V.len(to), dir = V.norm(V.sub(B.o, sensor.pos));
    const inCone = V.dot(dir, sensor.fwd) >= Math.cos(sensor.fov / 2), facing = V.dot(B.n, V.norm(to)) > 0.2;
    if (!inCone || dist > sensor.max || !facing) continue;
    const elements = [];
    for (const [n] of cv.walk()) {
      if (n === cv || !n.traits.length) continue;
      const e = { id: n.id, trait: n.traits[0] };
      if (n.text) e.text = n.text;
      if (n.label) e.label = n.label;
      if (n.action) e.action = n.action;
      if (n.value !== null && n.value !== undefined) e.value = typeof n.value === 'number' ? r2(n.value) : n.value;
      if (n.traits.includes('X3D:TactilePressable') || n.traits.includes('X3D:Toggle')) { e.enabled = n.enabled; e.pokeTargetWorld = world(B, n.rect.x + n.rect.w / 2, n.rect.y + n.rect.h / 2, 0).map(r2); }
      elements.push(e);
    }
    out.visibleEntities.push({ id: cv.id, trait: 'X3D:SpatialUI', distance: r2(dist), reachable: dist < 1.0, elements });
  }
  return out;
}

/** Everything about every node: what an agent would get without traits to filter by. */
export function fullDump(stage) {
  return stage.canvases.map((cv) => [...cv.walk()].map(([n]) => ({ id: n.id, kind: n.kind, rect: n.rect, text: n.text, look: n.look, layout: n.layout, value: n.value, traits: n.traits })));
}

/** The scripted keeper: if a readable says the pressure is critical and a pressable seals the airlock, press it. */
export function policy(snap) {
  const ui = snap.visibleEntities.filter((e) => e.trait === 'X3D:SpatialUI');
  for (const c of ui) {
    const alarm = c.elements.find((e) => /CRITICAL/i.test(e.text || '') || /critical/i.test(e.label || ''));
    const seal = c.elements.find((e) => e.action === 'SEAL_AIRLOCK' && e.enabled !== false);
    if (alarm && seal) return { press: seal.id, why: `${alarm.text || alarm.label} is showing and ${seal.id} seals the airlock` };
  }
  return { press: null, why: 'nothing on the glass asks for action' };
}

/** Only ids that are in the snapshot and pressable may be acted on: a guard against made-up targets. */
export function validate(snap, act) {
  if (!act || !act.press) return { ok: true, target: null };
  for (const c of snap.visibleEntities) for (const e of c.elements || []) if (e.id === act.press && e.pokeTargetWorld && e.enabled !== false) return { ok: true, target: e };
  return { ok: false, reason: `"${act.press}" is not a pressable element the keeper can see` };
}

/** Ask Claude for a decision from the snapshot alone. Returns null when this view cannot call Claude. */
export async function askClaude(snap, goal, signal) {
  let sample = null;
  try { sample = window.claude && (await window.claude.use('sample')); } catch (e) { sample = null; }
  if (!sample) return null;
  const prompt = `You are the keeper, a figure standing in a 3D space station. You perceive the world only through this JSON snapshot from your SemanticSensor:\n${JSON.stringify(snap)}\n\nYour goal: ${goal}\nDecide whether to press one button on the glass panel. Reply as JSON only: {"press": "<element id from the snapshot, or null>", "why": "<one short sentence>"}.`;
  const v = await sample.json(prompt, { modelTier: 'quick', signal });
  return v && typeof v === 'object' ? { press: v.press || null, why: String(v.why || '').slice(0, 200) } : null;
}
