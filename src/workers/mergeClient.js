import { canMerge, mergeInput } from '../shapes/blocks';

// Main-thread side of mergeWorker.js.

let worker = null;
let nextId = 0;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./mergeWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const resolve = pending.get(data.id);
      pending.delete(data.id);
      resolve?.(data);
    };
    worker.onerror = (e) => {
      for (const resolve of pending.values()) resolve({ error: e.message });
      pending.clear();
      worker.terminate();
      worker = null;
    };
  }
  return worker;
}

// Resolves to { ids, groups, edge }: the blocks that were joined, and one group per
// colour, { colour, pieces: [path data] }, in units of 500 per grid cell from
// the grid's corner (`edge` is the outline of them all). null when there's nothing to join or it failed.
export function mergeBlocks(blocks, colourCtx) {
  const joined = blocks.filter(canMerge);
  if (!joined.length) return Promise.resolve(null);
  const id = ++nextId;
  return new Promise(resolve => {
    pending.set(id, ({ groups, edge, error }) => {
      if (error) console.error('Merging shapes failed:', error);
      resolve(error ? null : { ids: new Set(joined.map(b => b.id)), groups, edge });
    });
    getWorker().postMessage({
      id, shapes: mergeInput(joined, colourCtx),
      boxes: joined.map(({ gridCol, gridRow, cols, rows }) => ({ gridCol, gridRow, cols, rows })),
    });
  });
}
