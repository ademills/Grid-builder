// Draws treatments off the main thread (treatments/engine.js). Keeps the last
// artwork's part map and fields, so a changed setting only redraws.
import { build, render, deepest, overview, section } from '../treatments/engine';
import { labelSection } from '../treatments/partMap';
import { shrinkMap } from '../treatments/shrinkMap';

let map = null;
let fields = new Map(); // `${step}|${hide}` → fields
let plan = null;        // a large export's overview, which its sections read

self.onmessage = ({ data: { id, map: next, step, hide, stack, transparent, whole, part } }) => {
  try {
    if (next) { map = next; fields = new Map(); }
    if (whole) {
      plan = overview(map.art, map.w, map.h, map.id, hide, stack);
      self.postMessage({ id, deep: deepest(plan) });
      return;
    }
    if (part) {
      // Rows y0 to y0 + h are drawn, and from…to of the whole image kept: the rest is overlap.
      const { data, w, h, y0, ht, from, to, colours, minPixels } = part;
      const ids = labelSection(data, w, h, colours, minPixels, map, { y0, ht });
      const rgba = section(map.art, w, h, ids, hide, stack, plan, { y0, ht, from, to }, undefined, transparent);
      self.postMessage({ id, rgba, w, h: to - from }, [rgba.buffer]);
      return;
    }
    const key = `${step}|${hide}`;
    if (!fields.has(key)) {
      const m = step > 1 ? shrinkMap(map, step) : map;
      fields.set(key, build(m.art, m.w, m.h, m.id, hide));
    }
    const F = fields.get(key);
    let n = 0;
    const rgba = render(F, stack, () => self.postMessage({ id, step: n++ }), transparent);
    self.postMessage({ id, rgba, w: F.w, h: F.h }, [rgba.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String(err?.message ?? err) });
  }
};
