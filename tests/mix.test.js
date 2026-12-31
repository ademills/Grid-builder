import { describe, it, expect, beforeAll, vi } from 'vitest';
import { DOMParser as XmlParser } from '@xmldom/xmldom';
import { ALL_BUILTIN_ASSETS, DEFAULT_ENABLED_IDS } from '../src/builtinAssets';
import { fillGrid } from '../src/utils/binPack';
import { clearShare, pickShare, setShare, setOf, shares, weighAssets } from '../src/utils/mix';
import { DEFAULT_SHAPE_FIT, dressBlocks, geometryOf } from '../src/shapes/blocks';
import { mulberry32 } from '../src/utils/rng';

// Random colours, without the browser-only reading of the artwork.
const draw = (b, ctx) => { const r = mulberry32(b.colorSeed ?? 0); return Array.from({ length: 8 }, () => ctx.palette[ctx.mix ? pickShare(ctx.mix, r()) : Math.floor(r() * ctx.palette.length)]); };
vi.mock('../src/utils/blockColours', async (original) => ({ ...(await original()), blockSlotColours: (b, ctx) => draw(b, ctx) }));
beforeAll(() => { globalThis.DOMParser = XmlParser; });

describe('shares', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const pct = (mix) => shares(mix, ids).map(s => Math.round(s * 100));
  it('are even until one is set, and the rest split what is left', () => {
    expect(pct({})).toEqual([25, 25, 25, 25]);
    const one = setShare({}, ids, 'a', 70);
    expect(pct(one)).toEqual([70, 10, 10, 10]);
    expect(pct(setShare(one, ids, 'b', 20))).toEqual([70, 20, 5, 5]);
    expect(pct(clearShare(one, ['a']))).toEqual([25, 25, 25, 25]);
  });
  it('always add up, giving way to the one being moved', () => {
    const two = setShare(setShare({}, ids, 'a', 60), ids, 'b', 80);
    expect(pct(two)).toEqual([20, 80, 0, 0]);
    let all = {};
    for (const id of ids) all = setShare(all, ids, id, 25);
    expect(pct(setShare(all, ids, 'a', 40))).toEqual([40, 20, 20, 20]);
    expect(pct(setShare(setShare({}, ids, 'a', 100), ids, 'a', 40))).toEqual([40, 20, 20, 20]);
    expect(shares({ a: 0, b: 0, c: 0, d: 0 }, ids)).toEqual([0.25, 0.25, 0.25, 0.25]);
  });
});

const bold = ALL_BUILTIN_ASSETS.filter(a => DEFAULT_ENABLED_IDS.has(a.id));
const palette = ['#111111', '#eeeeee', '#4d34d3'];
const run = (assets, mix, connect = 50, n = 20, seed = 3) => dressBlocks(
  fillGrid(assets, { cols: n, rows: n }, 1, 0, [], seed).map((b, i) => ({ ...b, colorSeed: Math.imul(i + 1, 40503) >>> 3 })),
  { shapeFit: { ...DEFAULT_SHAPE_FIT, connect }, seed, pool: assets, colourCtx: { colorMode: 'random', palette, mix } });
const covered = (blocks, mix) => {
  const out = Object.fromEntries(palette.map(h => [h, 0]));
  for (const b of blocks) {
    const g = geometryOf(b), c = draw(b, { palette, mix });
    out[c[0]] += 1 - g.layers.reduce((n, l) => n + l.cover, 0);
    g.layers.forEach(l => { out[c[l.slot]] += l.cover; });
  }
  return palette.map(h => out[h] / blocks.length);
};

describe('fills follow the mix', () => {
  it.each([[[0.6, 0.3, 0.1], 50], [[0.9, 0.05, 0.05], 50], [[0.7, 0.3, 0], 100], [[0.1, 0.45, 0.45], 0]])('colours cover %j at Connect %i', (mix, connect) => {
    covered(run(bold, mix, connect), mix).forEach((v, i) => expect(Math.abs(v - mix[i]), `${palette[i]} covers ${v}`).toBeLessThan(0.03));
  });

  it('sets and shapes get their shares', () => {
    const other = ALL_BUILTIN_ASSETS.filter(a => a.theme.startsWith('Grid Shapes / 01'));
    expect(other.length).toBeGreaterThan(3);
    const circle = bold.find(a => a.name === 'Circle');
    const assets = weighAssets([...bold, ...other], { sets: { [setOf(bold[0])]: 80 }, shapes: { [circle.id]: 50 } });
    for (const connect of [0, 50, 100]) {
      const blocks = run(assets, null, connect);
      const part = (fn) => blocks.filter(fn).length / blocks.length;
      const isBold = new Set(bold.map(a => a.id));
      expect(Math.abs(part(b => isBold.has(b.assetId)) - 0.8)).toBeLessThan(0.03);
      expect(Math.abs(part(b => b.assetId === circle.id) - 0.4)).toBeLessThan(0.03);
    }
  });

  it('leaves one even set alone, and drops shapes at 0%', () => {
    expect(weighAssets(bold, { sets: {}, shapes: {} })).toBe(bold);
    expect(weighAssets(bold, { sets: {}, shapes: { [bold[2].id]: 0 } }).some(a => a.id === bold[2].id)).toBe(false);
  });
});
