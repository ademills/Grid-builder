import { it, expect, beforeAll, vi } from 'vitest';
import { DOMParser as XmlParser } from '@xmldom/xmldom';
import { ALL_BUILTIN_ASSETS, DEFAULT_ENABLED_IDS } from '../src/builtinAssets';
import { fillGrid } from '../src/utils/binPack';
import { DEFAULT_SHAPE_FIT, dressBlocks, geometryOf } from '../src/shapes/blocks';
import { layerAtPoint } from '../src/shapes/geometry';
import { blockMatrix } from '../src/utils/blockTransform';
import { mulberry32 } from '../src/utils/rng';

// Random colours, without the browser-only reading of the artwork.
const palette = ['#111111', '#eeeeee', '#4d34d3'];
const colours = (b) => { const r = mulberry32(b.colorSeed ?? 0); return Array.from({ length: 3 }, () => palette[Math.floor(r() * 3)]); };
vi.mock('../src/utils/blockColours', async (original) => ({ ...(await original()), blockSlotColours: (b) => colours(b) }));
beforeAll(() => { globalThis.DOMParser = XmlParser; });

const bold = ALL_BUILTIN_ASSETS.filter(a => DEFAULT_ENABLED_IDS.has(a.id));
const all = { half: true, thirds: true, quarters: true };
const n = 14;

// Joins with a small step in them: a mismatch of 3–20% of a cell between two
// stretches where the colours match. Per 100 joins.
function nearMisses(connect, scale) {
  let steps = 0, joins = 0;
  for (let seed = 1; seed < 5; seed++) {
    const blocks = dressBlocks(fillGrid(bold, { cols: n, rows: n }, scale, 40, [], seed).map((b, i) => ({ ...b, colorSeed: Math.imul(i + 1, 40503) >>> 3 })),
      { shapeFit: { ...DEFAULT_SHAPE_FIT, connect, ratios: all }, seed, pool: bold, colourCtx: { colorMode: 'random', palette } });
    const at = new Map();
    for (const b of blocks) {
      const g = geometryOf(b), c = colours(b);
      const [m0, m1, m2, m3, m4, m5] = blockMatrix(b, [0, 0, g.w, g.h], { x: b.gridCol * 500, y: b.gridRow * 500, w: b.cols * 500, h: b.rows * 500 }), det = m0 * m3 - m1 * m2;
      const colour = (x, y) => c[layerAtPoint(g, (m3 * (x - m4) - m2 * (y - m5)) / det, (m0 * (y - m5) - m1 * (x - m4)) / det)];
      for (let i = 0; i < b.cols; i++) for (let j = 0; j < b.rows; j++) at.set(`${b.gridCol + i},${b.gridRow + j}`, { b, colour });
    }
    const join = (p, q, along) => {
      if (!p || !q || p.b === q.b) return;
      joins++;
      for (let s = 2.5, run = -1; s < 500; s += 5) {
        const [[x, y], [u, v]] = along(s);
        if (p.colour(x, y) === q.colour(u, v)) { if (run > 2 && run <= 20) steps++; run = 0; } else if (run >= 0) run++;
      }
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const X = i * 500, Y = j * 500, here = at.get(`${i},${j}`);
      join(here, at.get(`${i + 1},${j}`), s => [[X + 497, Y + s], [X + 503, Y + s]]);
      join(here, at.get(`${i},${j + 1}`), s => [[X + s, Y + 497], [X + s, Y + 503]]);
    }
  }
  return (steps / joins) * 100;
}

it.each([[50, 1], [50, 2], [100, 2]])('Connect %i avoids shapes that almost line up (scale up to %i)', (connect, scale) => {
  expect(nearMisses(connect, scale)).toBeLessThan(6);
});
