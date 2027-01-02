import { FX, STACKS, by, def } from '../treatments/engine';

// Static treatments (Treatments panel), kept in a document's `effects` field:
// one at most in each of four slots, always drawn in this order. The looks
// themselves are in treatments/engine.js.

export const SLOTS = [
  { id: 'S', label: 'Surface' },
  { id: 'P', label: 'Print' },
  { id: 'C', label: 'Screen' },
  { id: 'W', label: 'Wear' },
];

const noSlots = () => ({ S: '', P: '', C: '', W: '' });

export function createDefaultEffects() {
  return {
    preview: true,
    hideMatches: true, // ignore shapes that match the background
    slots: noSlots(),
    params: {},        // { treatment id: its settings }, remembered while it's off
  };
}

// A treatment's settings with gaps and bad values filled from its defaults.
export function paramsFor(id, saved) {
  const out = def(id);
  for (const [key, , a, b] of by[id].p) {
    const v = saved?.[key];
    if (a === 'colour') { if (/^#[0-9a-f]{6}$/i.test(v)) out[key] = v; }
    else if (Array.isArray(a) ? a.includes(v) : Number.isFinite(v)) out[key] = Array.isArray(a) ? v : Math.min(b, Math.max(a, v));
  }
  return out;
}

// Keeps what's valid of a saved { slots, params }.
export function cleanStack(saved) {
  const slots = noSlots();
  for (const s of SLOTS) if (by[saved?.slots?.[s.id]]?.slot === s.id) slots[s.id] = saved.slots[s.id];
  const params = {};
  for (const { id } of FX) if (saved?.params?.[id]) params[id] = paramsFor(id, saved.params[id]);
  return { slots, params };
}

// Settings from a file. The effects from before v1.18 (no `slots`) are dropped.
export function mergeEffects(saved) {
  const base = createDefaultEffects();
  if (!saved?.slots) return base;
  return { preview: saved.preview ?? base.preview, hideMatches: saved.hideMatches ?? base.hideMatches, ...cleanStack(saved) };
}

export const effectsActive = (fx) => !!fx?.slots && SLOTS.some(s => fx.slots[s.id]);

// Treatments that paint the whole page, so there's no transparent background to keep.
const PAINTS_PAGE = new Set(['sticker', 'wheat', 'enamel', 'riso', 'halftone', 'letter', 'xerox', 'crt', 'worn']);
export const paintsPage = (fx) => effectsActive(fx) && SLOTS.some(s => PAINTS_PAGE.has(fx.slots[s.id]));

// Whether a transparent image keeps the glow around its shapes: the chromes do, unless something's drawn over them.
export const keepsGlow = (fx) => { const ids = SLOTS.map(s => fx?.slots?.[s.id]).filter(Boolean); return ids.length === 1 && !!by[ids[0]]?.gl; };

// What the engine draws: [{ id, p }] in slot order.
export const stackOf = (fx) => SLOTS.map(s => fx?.slots?.[s.id]).filter(Boolean).map(id => ({ id, p: paramsFor(id, fx.params?.[id]) }));

// A preset is the chosen treatments and their settings, never the artwork.
export const presetOf = (fx) => {
  const stack = stackOf(fx);
  return { slots: { ...noSlots(), ...fx.slots }, params: Object.fromEntries(stack.map(({ id, p }) => [id, p])) };
};
export const withPreset = (fx, preset) => {
  const { slots, params } = cleanStack(preset);
  return { ...fx, slots, params: { ...fx.params, ...params } };
};

export const STARTERS = STACKS.map((s, i) => ({
  id: `starter-${i}`, name: s.n, thumb: `s${i}`,
  slots: { ...noSlots(), ...Object.fromEntries(s.s.map(({ id }) => [by[id].slot, id])) },
  params: Object.fromEntries(s.s.map(({ id, p }) => [id, paramsFor(id, p)])),
}));
