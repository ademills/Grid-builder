// Main-thread side of workers/fillWorker.js. Shapes travel to the worker as
// footprints only ({ id, name, cols, rows, weight }), so messages stay small; the
// returned blocks get their artwork from dressBlocks (shapes/blocks.js).

const footprint = ({ id, name, cols, rows, weight }) => ({ id, name, cols, rows, weight });
const strip = (b) => { const r = { ...b }; delete r.svgContent; return r; };

let worker = null;
let nextId = 0;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./fillWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const resolve = pending.get(data.id);
      pending.delete(data.id);
      resolve?.(data);
    };
    worker.onerror = (e) => {
      for (const resolve of pending.values()) resolve({ error: `The fill failed: ${e.message}` });
      pending.clear();
      worker.terminate();
      worker = null;
    };
  }
  return worker;
}

// Resolves to { blocks } (without svgContent) or { error }.
// packSeed: when set, the fill's random choices (which shape goes where)
// come from this seed, so the same settings give the same layout.
// regionPlan (Colour Regions): [{ cells: ["c,r"], assets, maxScale, scaleFreq }].
export function runFillInWorker({ fillId, settings, grid, assets, imagePixels, layoutMask, maxScale, scaleFreq, existing = [], maskCells = null, packSeed = null, regionPlan = null }) {
  const id = ++nextId;
  const request = {
    fillId, settings, grid, maxScale, scaleFreq, maskCells, packSeed,
    regionPlan: regionPlan?.map(r => ({ ...r, assets: r.assets.map(footprint) })) ?? null,
    assets: assets.map(footprint),
    imagePixels: imagePixels ? { data: imagePixels.data, width: imagePixels.width, height: imagePixels.height, scaleX: imagePixels.scaleX, scaleY: imagePixels.scaleY } : null,
    layoutMask: layoutMask ? [...layoutMask] : null,
    existing: existing.map(strip),
  };
  return new Promise((resolve) => {
    pending.set(id, (res) => {
      if (res.error) { resolve({ error: res.error }); return; }
      resolve({ blocks: res.blocks });
    });
    getWorker().postMessage({ id, request });
  });
}
