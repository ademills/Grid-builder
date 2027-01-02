import { buildPartMap } from './partMap';
import { readOutlines } from './outlines';
import { needsOutlines } from './engine';
import { createTreatmentWorker } from '../workers/treatmentClient';

// Keeps a treated picture of the artwork up to date for the canvas: a small
// draft as soon as it can after every change, then the full preview once
// changes stop. Changes made while a draft is drawn are picked up when it
// ends. Zooming in redraws sharper, without a draft. The last picture stays
// until the next is ready.

const SETTLE = 250; // ms without changes before the full preview
const DRAFT_SIDE = 700;
// Long sides a preview is drawn at, in px. Past the last, zooming in only
// enlarges it: time and memory go up with the square of this.
export const PREVIEW_SIDES = [1000, 1400, 2000];

// The smallest of them that's sharp with the artboard shown at `scale` device px per unit.
export function previewSide({ width, height }, scale) {
  const shown = Math.max(width, height) * scale;
  return PREVIEW_SIDES.find(s => s >= shown) ?? PREVIEW_SIDES.at(-1);
}

const sizeOf = ({ width, height }, side) => {
  const k = side / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
};
const sameLook = (a, b) => !!a && !!b && a.source === b.source && a.key === b.key && a.hide === b.hide;

function toCanvas({ rgba, w, h }) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
  return canvas;
}

// emit(changes): some of { image, busy, error, matches, unsupported }.
export function createLiveTreatment(emit) {
  const drafts = createTreatmentWorker(), finals = createTreatmentWorker();
  let want = null;    // { source, workArea, side, background, hide, stack, key }, null when off
  let drawn = null;   // the `want` the picture was last made from
  let art = null;     // { source, side, map, svg }
  let running = false;
  let timer = 0;
  let disposed = false;

  const mapFor = async (w) => {
    const withOutlines = (map, svg) => (needsOutlines(w.stack) && !map.outlines ? { ...map, outlines: readOutlines(svg, w.background) } : map);
    if (art?.source === w.source && art.side === w.side) return (art.map = withOutlines(art.map, art.svg));
    const svg = art?.source === w.source ? art.svg : await w.source();
    const known = art?.source === w.source ? { outlines: art.map.outlines } : {}; // the same at any size
    const map = withOutlines({ ...await buildPartMap(svg, { ...sizeOf(w.workArea, w.side), background: w.background }), ...known }, svg);
    art = { source: w.source, side: w.side, map, svg };
    if (!disposed) emit({ matches: map.art.hid.length > 0, unsupported: map.unsupported });
    return map;
  };
  const failed = (err) => {
    console.error('Treatment failed:', err);
    emit({ busy: false, error: err.message });
  };

  const finish = async () => {
    const w = want;
    try {
      const map = await mapFor(w);
      if (want !== w) return;
      const result = await finals.draw({ map, hide: w.hide, stack: w.stack });
      if (result && want === w) emit({ image: toCanvas(result), busy: false, error: null });
    } catch (err) {
      if (want === w) failed(err);
    }
  };

  const run = async () => {
    if (running) return;
    running = true;
    while (want && !sameLook(want, drawn)) {
      let w = want;
      try {
        const map = await mapFor(w);
        // Newer settings for the same artwork go straight in.
        if (want?.source === w.source) w = want;
        const step = Math.max(2, Math.round(Math.max(map.w, map.h) / DRAFT_SIDE));
        const result = want && await drafts.draw({ map, step, hide: w.hide, stack: w.stack });
        if (result && want) emit({ image: toCanvas(result), error: null });
      } catch (err) {
        if (want) failed(err);
      }
      drawn = w;
    }
    running = false;
    if (want) { clearTimeout(timer); timer = setTimeout(finish, SETTLE); }
  };

  return {
    update(next) {
      // Zooming out keeps the sharper picture there is, or the one on its way.
      if (sameLook(next, want) && next.side <= want.side) return;
      want = next;
      clearTimeout(timer);
      finals.cancel();
      if (!next) { drawn = null; emit({ busy: false }); return; }
      emit({ busy: true });
      run();
    },
    dispose() {
      disposed = true;
      want = null;
      clearTimeout(timer);
      drafts.dispose();
      finals.dispose();
    },
  };
}
