import { describe, it, expect, beforeAll } from 'vitest';
import { DOMParser as XmlParser } from '@xmldom/xmldom';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BOLD_SHAPES } from '../src/shapes/boldShapes';
import { hits, parsePath, pathData, Trace, union, areaOf } from '../src/shapes/curves';
import { shapeGeometry, shapeMarkup, fillsAt, colourCounts, fillsCell } from '../src/shapes/geometry';
import { mergeShapes } from '../src/shapes/merge';

beforeAll(() => { globalThis.DOMParser = XmlParser; });

const asset = (id) => ({ id: `test::${id}`, cols: 1, rows: 1, shape: BOLD_SHAPES.find(s => s.id === id) });
const drawn = (id, art, more) => ({ id: `art::${id}`, cols: 1, rows: 1, svgContent: art, ...more });
const areaOfPath = (d) => areaOf(union(new Trace().flatten(parsePath(d))));
const place = (a, col, row, colours = ['#111111', '#eeeeee'], size) => {
  const g = shapeGeometry(a, size);
  return { matrix: [1, 0, 0, 1, col * 500, row * 500], paints: [{ colour: colours[0], contours: g.bg.contours }, ...g.layers.map(l => ({ colour: colours[l.slot], contours: l.contours }))] };
};

describe('Shapes drawn in code', () => {
  it('cover their cell exactly, shape plus background', () => {
    for (const s of BOLD_SHAPES) for (const size of s.kind === 'split' ? [0.25, 1 / 3, 0.5, 0.75] : [0.8, 1, 1.25]) {
      const g = shapeGeometry(asset(s.id), size);
      const total = [g.bg, ...g.layers].reduce((n, l) => n + areaOf(l.flat), 0);
      expect(Math.abs(total - 250000), `${s.id} at ${size}`).toBeLessThan(5);
      if (s.id === 'blank') expect(g.cover).toBe(0);
      else expect(g.cover, `${s.id} at ${size}`).toBeGreaterThan(0.05);
    }
  });

  it('meet a neighbour along a line, not at a point, when they are round', () => {
    const out = mergeShapes([place(asset('ring'), 0, 0), place(asset('circle'), 0, 1), place(asset('double-arc'), 0, 2, undefined, 0.5)]);
    expect(out.find(c => c.colour === '#eeeeee').pieces.length).toBe(2); // one run, and the arc's other band
  });

  it('take their size: a contained circle is 80% across', () => {
    expect(shapeGeometry(asset('circle'), 0.8).cover).toBeCloseTo((Math.PI * 0.4 ** 2), 2);
  });

  it('keep true curves, whole or cropped', () => {
    const curves = (d) => (d.match(/C/g) ?? []).length;
    const whole = pathData(shapeGeometry(asset('circle'), 1).layers[0].contours);
    expect(curves(whole)).toBe(4);
    expect(whole.match(/L/g).length).toBe(4); // the short flats where it meets each side
    expect(curves(pathData(shapeGeometry(asset('circle'), 0.8).layers[0].contours))).toBe(4);
    const cropped = shapeGeometry(asset('circle'), 1.25);
    const d = pathData(cropped.layers[0].contours);
    expect(d.length).toBeLessThan(700);
    expect(Math.abs(areaOfPath(d) - areaOf(cropped.layers[0].flat))).toBeLessThan(60);
  });

  it('say when they fill the cell', () => {
    expect(fillsAt(asset('square'))).toBe(100);
    expect(fillsAt(asset('circle'))).toBeGreaterThan(130);
    expect(fillsAt(asset('circle'))).toBeLessThanOrEqual(141);
    expect(fillsAt(asset('ring'))).toBe(Infinity);
    expect(fillsAt(asset('half'))).toBe(Infinity);
    expect(fillsCell(shapeGeometry(asset('square'), 1))).toBe(true);
  });

  it('are written as a background and one path per colour, even when nothing is left behind them', () => {
    const svg = shapeMarkup(asset('square'), 1.2);
    expect(svg.match(/data-slot="\d"/g)).toEqual(['data-slot="0"', 'data-slot="1"']);
    expect(svg).toContain('id="Background"');
  });
});

describe('SVG artwork', () => {
  const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${inner}</svg>`;
  it('ignores the Background layer and keeps its place on the artboard', () => {
    const g = shapeGeometry(drawn('bg', svg('<g id="Background"><rect width="100" height="100"/></g><g id="Shapes"><rect x="25" y="25" width="50" height="50"/></g>')), 1);
    expect(g.cover).toBeCloseTo(0.25, 4);
    expect(g.layers[0].contours[0].segs.length).toBe(4);
  });

  it('colours as one, by group or by shape', () => {
    const art = svg('<g id="Shapes"><g><rect width="20" height="20"/><rect x="30" width="20" height="20"/></g><g><rect x="60" width="20" height="20"/></g></g>');
    const a = drawn('groups', art);
    expect(colourCounts(a)).toEqual({ single: 1, group: 2, part: 3 });
    expect(shapeGeometry(a, 1, 'single').layers.length).toBe(1);
    expect(shapeGeometry(a, 1, 'group').layers.map(l => l.slot)).toEqual([1, 2]);
    expect(shapeGeometry(a, 1, 'part').layers.map(l => l.slot)).toEqual([1, 2, 3]);
  });

  it('lets later shapes cut earlier ones, so colours never overlap', () => {
    const a = drawn('over', svg('<rect width="100" height="100" fill="#111"/><rect x="40" y="40" width="20" height="20" fill="#e22"/>'));
    const [under, over] = shapeGeometry(a, 1, 'part').layers;
    expect(areaOf(over.flat)).toBeCloseTo(10000, 0);
    expect(areaOf(under.flat)).toBeCloseTo(240000, 0);
  });

  it('keeps colours the import dialog was told to keep', () => {
    const a = drawn('keep', svg('<g id="shape"><rect width="50" height="50" style="fill:#ff0000" data-slot="0"/><rect x="50" width="50" height="50" style="fill:#00ff00"/></g>'), { colours: 'group' });
    const g = shapeGeometry(a, 1);
    expect(g.layers.map(l => [l.slot, l.fixed])).toEqual([[-1, '#00ff00'], [1, null]]);
    expect(shapeMarkup(a, 1)).toContain('fill="#00ff00"');
  });

  it('reads every built-in SVG shape', () => {
    const root = 'src/assets/svgs';
    const files = readdirSync(root, { recursive: true }).map(String).filter(f => f.endsWith('.svg'));
    expect(files.length).toBeGreaterThan(500);
    for (const f of files) {
      const [, cols, rows] = /[\\/](\d+)x(\d+)[\\/]/.exec(f);
      const a = { id: f, cols: +cols, rows: +rows, svgContent: readFileSync(join(root, f), 'utf8') };
      const g = shapeGeometry(a, 1, 'part');
      expect(g?.layers.length, f).toBeGreaterThan(0);
      expect(g.cover, f).toBeGreaterThan(0.02);
      const total = [g.bg, ...g.layers].reduce((n, l) => n + areaOf(l.flat), 0);
      expect(Math.abs(total - g.w * g.h), f).toBeLessThan(20);
      // The curves written out cover what the straight pieces did.
      for (const l of g.layers) expect(Math.abs(areaOfPath(pathData(l.contours)) - areaOf(l.flat)), f).toBeLessThan(250);
    }
  }, 60000);
});

describe('Merging', () => {
  it('joins four quarter circles into one circle of four curves', () => {
    const q = asset('quarter-circle');
    const turn = (deg, col, row) => {
      const a = (deg * Math.PI) / 180, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)), base = place(q, 0, 0);
      return { ...base, matrix: [c, s, -s, c, 250 - c * 250 + s * 250 + col * 500, 250 - s * 250 - c * 250 + row * 500] };
    };
    // Each cell's corner is at the middle of the 2 × 2 grid.
    const out = mergeShapes([turn(0, 1, 0), turn(90, 1, 1), turn(180, 0, 1), turn(270, 0, 0)]);
    const disc = out.find(c => c.colour === '#eeeeee');
    expect(disc.pieces.length).toBe(1);
    expect((disc.pieces[0].match(/C/g) ?? []).length).toBe(4);
    expect(disc.pieces[0]).not.toContain('L');
    expect(out.find(c => c.colour === '#111111').pieces.length).toBe(4);
  });

  it('joins a mirrored cell to its neighbour', () => {
    const h = asset('half');
    const a = place(h, 0, 0), b = { ...place(h, 0, 0), matrix: [-1, 0, 0, 1, 1000, 0] };
    const out = mergeShapes([a, b]);
    expect(out.map(c => c.pieces.length)).toEqual([1, 1]);
    expect(areaOfPath(out[1].pieces[0])).toBeCloseTo(250000, 0);
  });

  // Edges two same-coloured pieces share, or one piece has twice: there should be none.
  const seams = (out) => out.flatMap(({ colour, pieces }) => {
    const lines = pieces.flatMap((d, n) => parsePath(d).flatMap(({ start, segs }) => {
      let pos = start;
      const own = [];
      for (const s of [...segs, ['L', start]]) {
        const end = s[s.length - 1];
        if (s[0] === 'L') own.push({ n, a: pos, b: end });
        pos = end;
      }
      return own;
    }));
    const found = [];
    lines.forEach((p, i) => lines.slice(i + 1).forEach(q => {
      for (const k of [0, 1]) {
        if (Math.abs(p.a[k] - p.b[k]) > 0.05 || Math.abs(q.a[k] - q.b[k]) > 0.05 || Math.abs(p.a[k] - q.a[k]) > 0.05) continue;
        const o = 1 - k;
        const from = Math.max(Math.min(p.a[o], p.b[o]), Math.min(q.a[o], q.b[o])), to = Math.min(Math.max(p.a[o], p.b[o]), Math.max(q.a[o], q.b[o]));
        if (to - from > 0.5) found.push(`${colour} ${p.n}|${q.n} ${'xy'[k]}=${p.a[k]} ${from}–${to}`);
      }
    }));
    return found;
  });

  it('leaves no seams, whatever sits next to what', () => {
    let seed = 11;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor((seed / 0x7fffffff) * n); };
    const turns = [[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, 500, 0], [-1, 0, 0, -1, 500, 500], [0, -1, 1, 0, 0, 500], [-1, 0, 0, 1, 500, 0]];
    for (let go = 0; go < 60; go++) {
      const cells = [];
      for (let r = 0; r < 12; r++) for (let c = 0; c < 9; c++) {
        const s = BOLD_SHAPES[rnd(BOLD_SHAPES.length)], flip = rnd(2);
        const cell = place(asset(s.id), c, r, flip ? ['#111111', '#eeeeee'] : ['#eeeeee', '#111111'], s.kind === 'split' ? [0.25, 1 / 3, 0.5, 0.75][rnd(4)] : [0.8, 1, 1.25][rnd(3)]);
        const t = turns[rnd(5)];
        cells.push({ ...cell, matrix: [t[0], t[1], t[2], t[3], t[4] + c * 500, t[5] + r * 500] });
      }
      const out = mergeShapes(cells);
      expect(seams(out), `grid ${go}`).toEqual([]);
      // Every spot keeps the colour its own cell gave it.
      const flat = out.map(({ colour, pieces }) => ({ colour, pieces: pieces.map(d => new Trace().flatten(parsePath(d))) }));
      for (let i = 0; i < 150; i++) {
        const n = rnd(108), { matrix: m, paints } = cells[n], u = 3 + rnd(494) + 0.37, v = 3 + rnd(494) + 0.61;
        const own = paints.map(p => ({ colour: p.colour, flat: new Trace().flatten(p.contours) }));
        if ([[-2, 0], [2, 0], [0, -2], [0, 2]].some(([a, b]) => own.some(p => hits(p.flat, u, v) !== hits(p.flat, u + a, v + b)))) continue; // too near an edge
        const was = own.filter(p => hits(p.flat, u, v)).map(p => p.colour);
        const x = m[0] * u + m[2] * v + m[4], y = m[1] * u + m[3] * v + m[5];
        expect(flat.filter(c => c.pieces.some(p => hits(p, x, y))).map(c => c.colour), `grid ${go} at ${x} ${y}`).toEqual(was);
      }
      const total = out.flatMap(c => c.pieces).reduce((n, d) => n + areaOf(union(new Trace().flatten(parsePath(d)), 0)), 0);
      expect(Math.abs(total / (108 * 250000) - 1), `grid ${go}`).toBeLessThan(0.0005);
    }
  });

  it('keeps every bit of a busy grid, and is quick', () => {
    const colours = ['#111111', '#eeeeee', '#4d34d3', '#adeeee'];
    let seed = 7;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor((seed / 0x7fffffff) * n); };
    const cells = [];
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
      const s = BOLD_SHAPES[rnd(BOLD_SHAPES.length)], i = rnd(4);
      cells.push(place(asset(s.id), c, r, [colours[i], colours[(i + 1 + rnd(3)) % 4]], s.kind === 'split' ? 0.5 : [0.8, 1, 1.25][rnd(3)]));
    }
    const t = performance.now();
    const out = mergeShapes(cells);
    expect(performance.now() - t).toBeLessThan(3000);
    let total = 0;
    for (const { pieces } of out) for (const d of pieces) {
      const trace = new Trace();
      total += areaOf(union(trace.flatten(parsePath(d)), 0)); // even-odd: holes stay holes
    }
    expect(Math.abs(total / (400 * 250000) - 1)).toBeLessThan(0.0005);
    // Far fewer outlines than drawing each cell's parts on their own.
    const apart = cells.reduce((n, c) => n + mergeShapes([c]).reduce((m, k) => m + k.pieces.length, 0), 0);
    expect(out.flatMap(c => c.pieces).length).toBeLessThan(apart * 0.7);
  });
});
