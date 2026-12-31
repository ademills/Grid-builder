import { describe, it, expect, beforeAll, vi } from 'vitest';
import { DOMParser as XmlParser } from '@xmldom/xmldom';
import { ALL_BUILTIN_ASSETS, DEFAULT_ENABLED_IDS } from '../src/builtinAssets';
import { assetById } from '../src/utils/assetRegistry';
import { fillGrid } from '../src/utils/binPack';
import { DEFAULT_SHAPE_FIT, dressBlocks, refitBlocks, withShape, suits, geometryOf, canMerge, mergeInput } from '../src/shapes/blocks';
import { fillsCell } from '../src/shapes/geometry';
import { mergeShapes } from '../src/shapes/merge';
import { createDefaultDocState } from '../src/store/docDefaults';
import { parseProject, serializeProject } from '../src/store/projectFormat';

// Colouring reads the artwork with browser-only DOM calls, so here a seed
// simply picks two of four colours.
vi.mock('../src/utils/blockColours', async (original) => ({
  ...(await original()),
  blockSlotColours: (b) => { const s = b.colorSeed ?? 0, four = ['#111111', '#eeeeee', '#4d34d3', '#adeeee'], i = s % 4; return [four[i], four[(i + 1 + (s >> 3) % 3) % 4]]; },
}));

beforeAll(() => { globalThis.DOMParser = XmlParser; });

const bold = ALL_BUILTIN_ASSETS.filter(a => DEFAULT_ENABLED_IDS.has(a.id));
const byName = (n) => bold.find(a => a.name === n);
const colourCtx = { colorMode: 'none', palette: [], bgOptions: [], swatchMap: {} };
const fit = (changes) => ({ ...DEFAULT_SHAPE_FIT, connect: 0, ...changes });
const strip = (bs) => bs.map(({ id, ...b }) => { void id; return b; });
const place = (pool, options, n = 10) => dressBlocks(
  fillGrid(pool, { cols: n, rows: n }, 1, 0, [], 5).map((b, i) => ({ ...b, colorSeed: Math.imul(i + 1, 40503) >>> 3, colorOffset: 0 })),
  { shapeFit: fit(), shapeColours: {}, shapeTurns: {}, seed: 5, colourCtx, pool, ...options });

describe('the built-in catalogue', () => {
  it('has the bold set, with Blank, switched on and the SVG sets off', () => {
    expect(bold.map(a => a.name)).toContain('Blank');
    expect(bold.every(a => a.shape)).toBe(true);
    expect(new Set(ALL_BUILTIN_ASSETS.map(a => a.id)).size).toBe(ALL_BUILTIN_ASSETS.length);
    expect(ALL_BUILTIN_ASSETS.filter(a => a.theme.startsWith('Grid Shapes')).length).toBeGreaterThanOrEqual(500);
    expect(ALL_BUILTIN_ASSETS.some(a => /^\d+ [A-Z]/.test(a.name))).toBe(false);
  });
});

describe('putting another shape in a block', () => {
  const asset = (cols, rows) => ({ id: `${cols}x${rows}`, cols, rows });
  const block = (cols, rows, assetId = 'none') => ({ cols, rows, assetId });
  it('works at any whole scale of the shape', () => {
    expect(suits(block(1, 1), asset(1, 1))).toBe(true);
    expect(suits(block(2, 2), asset(1, 1))).toBe(true);
    expect(suits(block(4, 2), asset(2, 1))).toBe(true);
    expect(suits(block(2, 2), asset(2, 1))).toBe(false);
    expect(suits(block(3, 3), asset(2, 2))).toBe(false);
    expect(suits(block(1, 1), asset(2, 2))).toBe(false);
  });
  it('and in a region of any proportions, for shapes like the one in it', () => {
    expect(suits(block(5, 3, byName('Circle').id), asset(1, 1))).toBe(true);
    expect(suits(block(5, 3, byName('Circle').id), asset(2, 1))).toBe(false);
  });
});

describe('dressing a fill', () => {
  it('uses only the sizes and splits that are on', () => {
    const blocks = place(bold, { shapeFit: fit({ modes: { contained: true, edge: false, cropped: false }, contained: 70, ratios: { half: false, thirds: true, quarters: true } }) });
    for (const b of blocks) {
      const kind = assetById(b.assetId).shape.kind;
      if (kind === 'size') expect([b.fit, b.size]).toEqual(['contained', 0.7]);
      if (kind === 'split') expect([0.25, 1 / 3, 2 / 3, 0.75]).toContain(b.size);
    }
  });

  it('leaves out shapes that would fill the cell', () => {
    const only = { modes: { contained: false, edge: true, cropped: false } };
    expect(place(bold, { shapeFit: fit(only) }).some(b => fillsCell(geometryOf(b)))).toBe(false);
    expect(place([byName('Square')], { shapeFit: fit(only) }).every(b => b.fit === 'contained')).toBe(true);
    expect(place([byName('Square')], { shapeFit: fit({ ...only, skipFull: false }) }).every(b => fillsCell(geometryOf(b)))).toBe(true);
  });

  it('only turns the shapes allowed to turn', () => {
    const half = byName('Half');
    expect(place([half]).some(b => b.rotation)).toBe(true);
    expect(place([half], { shapeTurns: { [half.id]: false } }).some(b => b.rotation)).toBe(false);
    expect(place([byName('Triangle')]).some(b => b.rotation)).toBe(false);
  });

  it('covers a region of any proportions, background and all', () => {
    const [b] = dressBlocks([{ id: 'a', assetId: byName('Circle').id, cols: 3, rows: 2, gridCol: 0, gridRow: 0, colorSeed: 1 }], { shapeFit: fit({ modes: { edge: true } }), colourCtx });
    const g = geometryOf(b);
    expect([g.w, g.h]).toEqual([750, 500]);
    const areas = mergeShapes(mergeInput([b], colourCtx));
    expect(areas.map(a => a.pieces.length)).toEqual([1, 2]); // the circle reaches both edges and parts the background
    expect(areas[1].pieces.join()).toContain('1500');
    expect(b.svgContent).toContain('viewBox="0 0 750 500"');
  });

  it('gives the same design for the same seed', () => {
    const o = { shapeFit: fit({ connect: 60 }) };
    expect(strip(place(bold, o))).toEqual(strip(place(bold, o)));
  });

  it('carries on from cell to cell the more Connect asks for it', () => {
    const areas = (connect) => mergeShapes(mergeInput(place(bold, { shapeFit: fit({ connect }) }, 14), colourCtx)).reduce((n, c) => n + c.pieces.length, 0);
    expect(areas(80)).toBeLessThan(areas(0) * 0.8);
  });

  it('is quick on a big grid', () => {
    const t = performance.now();
    place(bold, { shapeFit: fit({ connect: 50 }) }, 40);
    expect(performance.now() - t).toBeLessThan(2500);
  });
});

describe('placed shapes', () => {
  it('follow the size sliders, but not when sized by hand or locked', () => {
    const circle = byName('Circle');
    const b = withShape({ id: 'a', cols: 1, rows: 1, gridCol: 0, gridRow: 0 }, circle, {});
    const blocks = [b, { ...b, id: 'b', fit: 'own', size: 0.5 }, { ...b, id: 'c', locked: true }];
    const doc = { shapeFit: fit({ contained: 60 }), shapeColours: {} };
    const next = refitBlocks(blocks, doc);
    expect(next.map(x => x.size)).toEqual([0.6, 0.5, 0.8]);
    expect(next[0].svgContent).not.toBe(b.svgContent);
    expect(refitBlocks(next, doc)).toBe(next);
  });

  it('merge unless they are see-through or have their own outline', () => {
    const b = withShape({ id: 'a', cols: 1, rows: 1, gridCol: 0, gridRow: 0 }, byName('Blank'), {});
    expect(canMerge(b)).toBe(true);
    expect(canMerge({ ...b, opacity: 0.5 })).toBe(false);
    expect(canMerge({ ...b, stroke: { width: 2 } })).toBe(false);
  });

  it('are made again from a saved file', () => {
    const state = createDefaultDocState('gridBuilder');
    state.placedBlocks = place(bold, {}, 4);
    const text = serializeProject({ id: 'x', mode: 'gridBuilder', name: 'T', state });
    expect(text).not.toContain('<svg');
    expect(parseProject(text).state.placedBlocks).toEqual(state.placedBlocks);
  });

  it('start from the default set when a file only knows shapes that are gone', () => {
    const state = createDefaultDocState('gridBuilder');
    state.enabledAssetIds = new Set(['builtin::Default::1x1::Basic Geometric 1']);
    const text = serializeProject({ id: 'x', mode: 'gridBuilder', name: 'T', state });
    expect(parseProject(text).state.enabledAssetIds).toEqual(DEFAULT_ENABLED_IDS);
  });
});
