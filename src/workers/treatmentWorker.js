// Draws treatments off the main thread (treatments/engine.js). Keeps the last
// artwork's part map and fields, so a changed setting only redraws.
import { build, render, deepest, needsOutlines, overview, section, setSurface } from '../treatments/engine';
import { labelSection } from '../treatments/partMap';
import { joinOutlines } from '../treatments/outlines';
import { shrinkMap } from '../treatments/shrinkMap';

let map = null;
let fields = new Map(); // `${step}|${hide}` → fields
let parts = new Map();  // hide → the artwork's outlines
let plan = null;        // a large export's overview, which its sections read

// The graphics card's treatments: loaded when first used, and started again
// if the graphics card is reset (a driver update, or the computer sleeping).
let surfaces = null;
const startSurfaces = async () => {
  if (surfaces && !surfaces.lost()) return;
  const { createSurfaces } = await import('../treatments/gl/surfaces');
  surfaces?.dispose();
  surfaces = createSurfaces();
};
const surface = (hide) => (job) => {
  if (!parts.has(hide)) parts.set(hide, joinOutlines(map.outlines, hide));
  return surfaces.paint({ parts: parts.get(hide), bg: map.art.bg, ...job });
};

async function draw({ id, map: next, step, hide, stack, transparent, whole, part }) {
  if (next) { map = next; fields = new Map(); parts = new Map(); }
  if (needsOutlines(stack)) { await startSurfaces(); setSurface(surface(hide)); }
  if (whole) {
    plan = overview(map.art, map.w, map.h, map.id, hide, stack);
    return [{ id, deep: deepest(plan) }];
  }
  if (part) {
    // Rows y0 to y0 + h are drawn, and from…to of the whole image kept: the rest is overlap.
    const { data, w, h, y0, ht, from, to, colours, minPixels } = part;
    const ids = labelSection(data, w, h, colours, minPixels, map, { y0, ht });
    const rgba = section(map.art, w, h, ids, hide, stack, plan, { y0, ht, from, to }, undefined, transparent);
    return [{ id, rgba, w, h: to - from }, [rgba.buffer]];
  }
  // On its own, one of the graphics card's needs none of the pixel fields.
  if (stack.length === 1 && needsOutlines(stack)) {
    self.postMessage({ id, step: 0 });
    const w = Math.max(1, Math.floor(map.w / step)), h = Math.max(1, Math.floor(map.h / step));
    const rgba = surface(hide)({ id: stack[0].id, p: stack[0].p, w, ht: h, y0: 0, y1: h, transparent });
    return [{ id, rgba, w, h }, [rgba.buffer]];
  }
  const key = `${step}|${hide}`;
  if (!fields.has(key)) {
    const m = step > 1 ? shrinkMap(map, step) : map;
    fields.set(key, build(m.art, m.w, m.h, m.id, hide));
  }
  const F = fields.get(key);
  let n = 0;
  const rgba = render(F, stack, () => self.postMessage({ id, step: n++ }), transparent);
  return [{ id, rgba, w: F.w, h: F.h }, [rgba.buffer]];
}

// One at a time: starting the graphics card takes a moment the first time.
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(() => draw(data)).then(
    ([message, transfer]) => self.postMessage(message, transfer ?? []),
    (err) => self.postMessage({ id: data.id, error: String(err?.message ?? err) }),
  );
};
