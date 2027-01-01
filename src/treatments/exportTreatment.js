import { buildPartMap } from './partMap';
import { createTreatmentWorker } from '../workers/treatmentClient';
import { by } from './engine';
import { stackOf } from '../effects/effectDefs';

// Draws a treated image for PNG / JPEG export.

// Longest side a treatment is drawn at: every full-size array is 4 bytes a
// pixel and a stack uses a dozen or more. Larger images are enlarged from this.
export const MAX_DRAWN_SIDE = 8400;
export const MAX_TREATED_SIDE = 16384; // the browser's canvas limit

// Small images are drawn at up to twice their size and scaled down, for
// finer edges; past 4,200 px that costs more than it shows.
export function treatedSize({ width, height }) {
  const side = Math.max(width, height);
  const k = Math.min(MAX_DRAWN_SIDE, Math.max(side, Math.min(side * 2, 4200))) / side;
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

// Resolves to a canvas of width × height, or null if cancelled. `onStep(text,
// done)` reports progress (done: 0–1). Returns { promise, cancel }.
export function exportTreated({ svgEl, width, height, background, effects, transparent, onStep }) {
  const worker = createTreatmentWorker();
  const stack = stackOf(effects);
  const names = ['Reading the shapes', 'Measuring the shapes', ...stack.map(s => by[s.id].n), 'Saving'];
  const step = (n) => onStep(names[n], n / names.length);
  let cancelled = false;

  const work = async () => {
    try {
      step(0);
      const map = await buildPartMap(svgEl, { ...treatedSize({ width, height }), background });
      if (cancelled) return null;
      step(1);
      const result = await worker.draw({ map, hide: effects.hideMatches, stack, transparent, onStep: (n) => step(n + 2) });
      if (!result || cancelled) return null;
      step(names.length - 1);
      const full = document.createElement('canvas');
      full.width = result.w; full.height = result.h;
      full.getContext('2d').putImageData(new ImageData(result.rgba, result.w, result.h), 0, 0);
      const out = document.createElement('canvas');
      out.width = width; out.height = height;
      const ctx = out.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(full, 0, 0, width, height);
      return out;
    } finally {
      worker.dispose();
    }
  };
  return { promise: work(), cancel() { cancelled = true; worker.cancel(); } };
}
