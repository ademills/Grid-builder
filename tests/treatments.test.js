import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FX, STACKS, build, render, def } from '../src/treatments/engine';
import { labelParts } from '../src/treatments/partMap';
import { shrinkMap } from '../src/treatments/shrinkMap';
import { previewSide } from '../src/treatments/liveTreatment';
import { treatedSize } from '../src/treatments/exportTreatment';
import { createDefaultEffects, effectsActive, mergeEffects, paintsPage, presetOf, stackOf, withPreset, STARTERS } from '../src/effects/effectDefs';
import { parseProject, serializeProject, PROJECT_VERSION } from '../src/store/projectFormat';
import { createDefaultDocState } from '../src/store/docDefaults';

// A page in partMap's index colours: 0 background, 1 and 2 shapes, 3 a shape
// painted in the background's colour.
const W = 120, H = 90;
const COLOURS = ['#0d0221', '#ff2975', '#00e5ff', '#0d0221'];
function page(draw) {
  const data = new Uint8ClampedArray(W * H * 4);
  const rect = (x, y, w, h, k) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data[(j * W + i) * 4] = k * 8; };
  draw(rect, data);
  return data;
}
const art = () => labelParts(page((rect) => {
  rect(10, 10, 40, 20, 1); rect(60, 10, 40, 20, 1); rect(10, 50, 60, 30, 2); rect(80, 50, 20, 20, 3);
}), W, H, COLOURS);

describe('labelParts', () => {
  it('numbers each separate area and lists those in the background colour', () => {
    const map = art();
    expect(map.art).toEqual({ bg: '#0d0221', cols: ['#ff2975', '#ff2975', '#00e5ff', '#0d0221'], hid: [3] });
    expect(map.id[15 * W + 20]).toBe(1);
    expect(map.id[15 * W + 70]).toBe(2);
    expect(map.id[60 * W + 20]).toBe(3);
    expect(map.id[0]).toBe(0);
  });

  it('drops specks and gives blended pixels a neighbour\'s part', () => {
    const map = labelParts(page((rect, data) => {
      rect(10, 10, 40, 20, 1); rect(100, 80, 3, 3, 2);
      data[(15 * W + 20) * 4] = 5; // between two index colours
    }), W, H, COLOURS);
    expect(map.art.cols).toEqual(['#ff2975']);
    expect(map.id[15 * W + 20]).toBe(1);
    expect(map.id[81 * W + 101]).toBe(0);
  });

  it('fills pinholes and specks with the part around them', () => {
    const map = labelParts(page((rect) => {
      rect(10, 10, 40, 20, 1); rect(20, 15, 3, 3, 0); rect(30, 15, 3, 3, 2); rect(70, 10, 40, 40, 1); rect(80, 20, 10, 10, 0);
    }), W, H, COLOURS);
    expect(map.art.cols).toEqual(['#ff2975', '#ff2975']);
    expect([21, 31, 85].map(x => map.id[(x === 85 ? 25 : 16) * W + x])).toEqual([1, 1, 0]);
  });

  it('joins shapes across a soft seam', () => {
    const map = labelParts(page((rect, data) => {
      rect(10, 10, 20, 40, 1); rect(60, 10, 20, 40, 2);
      for (let x = 0; x < W; x++) data[(30 * W + x) * 4] = 3; // a whole blended row
    }), W, H, COLOURS);
    expect(map.art.cols).toEqual(['#ff2975', '#00e5ff']);
    expect([0, 15, 45, 70].map(x => map.id[30 * W + x])).toEqual([0, 1, 0, 2]);
  });

  it('halves without renumbering', () => {
    const half = shrinkMap(art(), 2);
    expect([half.w, half.h]).toEqual([60, 45]);
    expect(half.id[30 * 60 + 10]).toBe(3);
  });
});

describe('treatments', () => {
  const map = art();
  const F = build(map.art, map.w, map.h, map.id, true);
  // Every setting at one end: the lowest value and first choice, or the highest and last.
  const ends = (f, top) => Object.fromEntries(f.p.map(([key, , a, b]) => [key, Array.isArray(a) ? a.at(top ? -1 : 0) : top ? b : a]));
  const draws = (stack) => {
    const out = render(F, stack);
    expect(out).toHaveLength(W * H * 4);
    expect(new Set(out).size).toBeGreaterThan(2);
  };

  it('has 20', () => expect(FX).toHaveLength(20));
  it.each(FX.map(f => [f.id, f]))('%s draws at its defaults, minimum and maximum', (id, f) => {
    for (const p of [def(id), ends(f, false), ends(f, true)]) draws([{ id, p }]);
  });
  it.each(STACKS.map(s => [s.n, s]))('%s draws', (_, s) => draws(s.s));
});

describe('treatment settings', () => {
  const old = { preview: false, seed: 4, halftone: { on: true, size: 10, angle: 45, mono: false }, riso: { on: true, offset: 4 } };

  it('drops the effects from before v1.18', () => expect(mergeEffects(old)).toEqual(createDefaultEffects()));

  it('opens a project with old effects and changes nothing else', () => {
    const { effects, ...state } = createDefaultDocState('knotwork');
    const open = (fx) => parseProject(JSON.stringify({ version: PROJECT_VERSION, mode: 'knotwork', name: 'Old', state: { ...JSON.parse(serializeProject({ mode: 'knotwork', name: 'Old', state: { ...state, effects } })).state, effects: fx } })).state;
    const opened = open(old);
    expect(effectsActive(opened.effects)).toBe(false);
    expect(opened).toEqual(open(undefined));
  });

  it('keeps treatments through save and open, without bad values', () => {
    const fx = { ...createDefaultEffects(), slots: { S: 'chrome', P: 'chrome', C: 'nope', W: 'worn' }, params: { chrome: { bevel: 9999, tint: 10 }, worn: { folds: 'Sideways' }, nope: {} } };
    const merged = mergeEffects(JSON.parse(JSON.stringify(fx)));
    expect(merged.slots).toEqual({ S: 'chrome', P: '', C: '', W: 'worn' });
    expect(merged.params.chrome).toEqual({ ...def('chrome'), bevel: 70, tint: 10 });
    expect(merged.params.worn).toEqual(def('worn'));
    expect(merged.params.nope).toBeUndefined();
  });

  it('stacks in slot order with every setting filled in', () => {
    const fx = { ...createDefaultEffects(), slots: { W: 'worn', C: '', P: 'riso', S: 'neon' }, params: { neon: { width: 3 } } };
    expect(stackOf(fx).map(s => s.id)).toEqual(['neon', 'riso', 'worn']);
    expect(stackOf(fx)[0].p).toEqual({ ...def('neon'), width: 3 });
  });

  it('applies a starter without forgetting other treatments\' settings', () => {
    const fx = { ...createDefaultEffects(), hideMatches: false, params: { neon: { width: 3 } } };
    const next = withPreset(fx, STARTERS[0]);
    expect(next.slots).toEqual({ S: 'chrome', P: '', C: 'crt', W: '' });
    expect(next.params.chrome).toEqual({ ...def('chrome'), tint: 30, glints: 8 });
    expect(next.params.neon.width).toBe(3);
    expect(next.hideMatches).toBe(false);
  });
});

describe('treatment presets', () => {
  const saved = {};
  beforeEach(() => {
    for (const k of Object.keys(saved)) delete saved[k];
    vi.stubGlobal('localStorage', { getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } });
    vi.resetModules();
  });

  it('save, load, rename and delete, with treatments only', async () => {
    const fx = { ...createDefaultEffects(), slots: { S: 'paper', P: '', C: 'crt', W: '' }, params: { paper: { height: 9 }, neon: { width: 3 } } };
    const first = (await import('../src/store/treatmentStore')).useTreatmentStore;
    first.getState().addPreset('Mine', presetOf(fx));
    expect(Object.keys(saved)).toEqual(['mps-treatments']);

    vi.resetModules();
    const again = (await import('../src/store/treatmentStore')).useTreatmentStore;
    const [p] = again.getState().presets;
    expect(Object.keys(p).sort()).toEqual(['createdAt', 'id', 'name', 'params', 'slots']);
    expect(p.slots).toEqual(fx.slots);
    expect(p.params).toEqual({ paper: { ...def('paper'), height: 9 }, crt: def('crt') });
    again.getState().renamePreset(p.id, 'Ours');
    expect(again.getState().presets[0].name).toBe('Ours');
    again.getState().deletePreset(p.id);
    expect(JSON.parse(saved['mps-treatments'])).toEqual([]);
  });
});

describe('preview size', () => {
  const A4 = { width: 595, height: 842 };
  it('goes up with zoom, to a limit', () => {
    expect([0.1, 1, 1.5, 2.2, 20].map(z => previewSide(A4, z))).toEqual([1000, 1000, 1400, 2000, 2000]);
  });
});

describe('treated export', () => {
  it('draws at twice the size, up to the limit', () => {
    expect(treatedSize({ width: 595, height: 842 })).toEqual({ width: 1190, height: 1684 });
    expect(treatedSize({ width: 2380, height: 3368 })).toEqual({ width: 2968, height: 4200 });
    expect(treatedSize({ width: 4760, height: 6736 })).toEqual({ width: 4760, height: 6736 });
    expect(treatedSize({ width: 9520, height: 13472 })).toEqual({ width: 5936, height: 8400 });
  });
  it('knows which treatments paint the whole page', () => {
    const on = (slots) => ({ ...createDefaultEffects(), slots: { S: '', P: '', C: '', W: '', ...slots } });
    expect(paintsPage(on({ S: 'chrome' }))).toBe(false);
    expect(paintsPage(on({ S: 'sticker' }))).toBe(true);
    expect(paintsPage(on({ S: 'chrome', W: 'worn' }))).toBe(true);
    expect(paintsPage(on({}))).toBe(false);
  });
});

describe('transparent treatments', () => {
  it('clears the background and softens the edge between', () => {
    const { art: a, id } = labelParts(page((rect, data) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x - 60, y - 45) < 30) data[(y * W + x) * 4] = 8;
    }), W, H, COLOURS);
    const F = build(a, W, H, id, true), stack = [{ id: 'chrome', p: {} }];
    const clear = render(F, stack, undefined, true), solid = render(F, stack);
    const alphas = Array.from({ length: W * H }, (_, i) => clear[i * 4 + 3]);
    expect([alphas[0], alphas[45 * W + 60]]).toEqual([0, 255]);
    expect(alphas.some(v => v > 0 && v < 255)).toBe(true);
    expect(solid.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
  });
});
