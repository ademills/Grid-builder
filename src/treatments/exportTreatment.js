import { buildPartMap, readArtwork } from './partMap';
import { createTreatmentWorker } from '../workers/treatmentClient';
import { by, needsOutlines, span } from './engine';
import { readOutlines } from './outlines';
import { stackOf } from '../effects/effectDefs';

// Draws a treated image for PNG / JPEG export, always at full size.

export const MAX_TREATED_SIDE = 16384; // the browser's canvas limit

// Above this an image is drawn in sections, to keep memory in hand.
const WHOLE_SIDE = 4200;
const OVERVIEW_SIDE = 2800;
// Pixels drawn at once, overlap included, for one section on its own or for
// each of two at a time. Each pixel needs 100 to 200 bytes while it's drawn,
// and a page that runs out of memory crashes, so these are kept well inside.
const SECTION_PIXELS = 40e6, PAIR_PIXELS = 24e6;

// Small images are drawn at up to twice their size and scaled down, for
// finer edges; past 4,200 px that costs more than it shows.
export function treatedSize({ width, height }) {
  const side = Math.max(width, height);
  const k = Math.max(1, Math.min(2, WHOLE_SIDE / side));
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

// The bands a large image is drawn in: each keeps rows from…to, and draws
// y0…y1, which overlaps its neighbours by as far as the treatments look.
// deep: how deep the deepest shape is. `pair`: two are drawn at a time. `k` is
// under 1 when the overlap alone is too much (a very long extrude on a very
// large image): it's then drawn at k times the size and enlarged.
export function sectionsOf({ width, height }, stack, deep) {
  for (let k = 1; ; k -= 0.02) {
    const w = Math.round(width * k), h = Math.round(height * k), u = Math.max(w, h) / 1400;
    // The fewest bands that each stay within `pixels`, or null if none do.
    const split = (pixels) => {
      for (let count = Math.ceil(w * h / pixels); h / count > 200; count++) {
        const bands = Array.from({ length: count }, (_, n) => {
          const from = Math.round(h * n / count), to = Math.round(h * (n + 1) / count);
          const [y0, y1] = span(stack, deep, from, to, h, u);
          return { from, to, y0, y1 };
        });
        if (bands.every(b => (b.y1 - b.y0) * w <= pixels)) return bands;
      }
      return null;
    };
    const one = split(SECTION_PIXELS), two = split(PAIR_PIXELS);
    if (!one && k > 0.3) continue;
    // Two small sections at a time beat one large one unless they're mostly overlap.
    const pair = !!two && two.length > 1 && two.length * PAIR_PIXELS < one.length * SECTION_PIXELS * 2;
    return { bands: pair ? two : one, pair, k, width: w, height: h };
  }
}

// Resolves to a canvas of width × height, or null if cancelled. `onStep(text,
// done)` reports progress (done: 0–1). Returns { promise, cancel }.
export function exportTreated({ svgEl, width, height, background, effects, transparent, onStep }) {
  const workers = [createTreatmentWorker()];
  const stack = stackOf(effects), hide = effects.hideMatches;
  const outlines = needsOutlines(stack) ? readOutlines(svgEl, background) : null;
  let cancelled = false;
  const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  const drawWhole = async () => {
    const names = ['Reading the shapes', 'Measuring the shapes', ...stack.map(s => by[s.id].n), 'Saving'];
    const step = (n) => onStep(names[n], n / names.length);
    step(0);
    const map = { ...await buildPartMap(svgEl, { ...treatedSize({ width, height }), background }), outlines };
    if (cancelled) return null;
    step(1);
    const result = await workers[0].draw({ map, hide, stack, transparent, onStep: (n) => step(n + 2) });
    if (!result || cancelled) return null;
    step(names.length - 1);
    const full = canvasOf(result.w, result.h);
    full.getContext('2d').putImageData(new ImageData(result.rgba, result.w, result.h), 0, 0);
    const out = canvasOf(width, height), ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(full, 0, 0, width, height);
    return out;
  };

  const drawSections = async () => {
    onStep('Reading the shapes', 0);
    const k = OVERVIEW_SIDE / Math.max(width, height);
    const map = { ...await buildPartMap(svgEl, { width: Math.round(width * k), height: Math.round(height * k), background }), outlines };
    if (cancelled) return null;
    const seen = await workers[0].overview({ map, hide, stack });
    if (!seen || cancelled) return null;
    const { bands, pair, k: size, width: w, height: h } = sectionsOf({ width, height }, stack, seen.deep);
    const art = await readArtwork(svgEl, { width: w, height: h, background });
    const out = canvasOf(w, h), ctx = out.getContext('2d');
    let next = 0, done = 0;
    const progress = () => onStep(`Drawing in ${bands.length} sections, ${done} done`, (done + 0.3) / (bands.length + 0.6));
    progress();
    const lane = async (worker) => {
      while (next < bands.length && !cancelled) {
        const { from, to, y0, y1 } = bands[next++];
        const part = { data: art.rows(y0, y1 - y0), w, h: y1 - y0, y0, ht: h, from, to, colours: art.colours, minPixels: art.minPixels };
        const result = await worker.section({ part, hide, stack, transparent });
        if (!result || cancelled) return;
        ctx.putImageData(new ImageData(result.rgba, result.w, result.h), 0, from);
        done++; progress();
      }
    };
    const second = async () => {
      const worker = createTreatmentWorker(); workers.push(worker);
      if (await worker.overview({ map, hide, stack })) await lane(worker);
    };
    await Promise.all([lane(workers[0]), pair && second()]);
    if (cancelled || done < bands.length) return null;
    onStep('Saving', 0.95);
    if (size === 1) return out;
    const full = canvasOf(width, height), to = full.getContext('2d');
    to.imageSmoothingQuality = 'high';
    to.drawImage(out, 0, 0, width, height);
    return full;
  };

  const work = async () => {
    try { return await (Math.max(width, height) > WHOLE_SIDE ? drawSections() : drawWhole()); } finally { workers.forEach(w => w.dispose()); }
  };
  return { promise: work(), cancel() { cancelled = true; workers.forEach(w => w.cancel()); } };
}
