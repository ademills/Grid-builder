// Draws treatments off the main thread (treatments/engine.js). Keeps the last
// artwork's part map and fields, so a changed setting only redraws.
import { build, render } from '../treatments/engine';
import { shrinkMap } from '../treatments/shrinkMap';

let map = null;
let fields = new Map(); // `${step}|${hide}` → fields

self.onmessage = ({ data: { id, map: next, step, hide, stack, transparent } }) => {
  try {
    if (next) { map = next; fields = new Map(); }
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
