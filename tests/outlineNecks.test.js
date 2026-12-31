import { describe, it, expect } from 'vitest';
import { mergeShapes, neckLines } from '../src/shapes/merge';
import { shapeGeometry } from '../src/shapes/geometry';
import { ALL_BUILTIN_ASSETS } from '../src/builtinAssets';

const named = (n) => ALL_BUILTIN_ASSETS.find(a => a.name === n);
// Shapes at [name, col, row, scale, size, quarter turns], all yellow on red.
const merge = (...cells) => mergeShapes(cells.map(([name, col, row, scale = 1, size, turns = 0]) => {
  const g = shapeGeometry(named(name), size), S = 500 * scale, x = col * 500, y = row * 500;
  const matrix = [[scale, 0, 0, scale, x, y], [0, scale, -scale, 0, x + S, y], [-scale, 0, 0, -scale, x + S, y + S], [0, -scale, scale, 0, x, y + S]][turns];
  return { matrix, paints: [{ colour: '#ff0000', contours: g.bg.contours }, ...g.layers.map(l => ({ colour: '#ffff00', contours: l.contours }))] };
}));
const lines = (groups, stroke, order) => neckLines(groups, groups.findIndex(g => g.colour === '#ffff00'), stroke, order);
const centre = (width) => ({ align: 'centre', width });

describe('outlines where shapes only just join', () => {
  it('close circles that touch, however thin the outline', () => {
    const [[x1, y1, x2, y2], ...more] = lines(merge(['Circle', 0, 0], ['Ring', 0, 1]), centre(5));
    expect(more).toEqual([]);
    expect([y1, y2]).toEqual([500, 500]);
    expect((x1 + x2) / 2).toBeCloseTo(250, 0);
    expect(Math.abs(x2 - x1)).toBeLessThan(30);
  });
  it('and scaled ones', () => {
    expect(lines(merge(['Circle', 0, 0, 2], ['Circle', 2, 0, 2]), centre(25))).toHaveLength(1);
  });
  it('leave properly joined shapes open', () => {
    const bands = merge(['Half', 0, 0, 1, 0.5], ['Half', 1, 0, 1, 0.5]);
    expect(lines(bands, centre(50))).toEqual([]);
    // Two bands meeting across 125 units.
    expect(lines(merge(['Arc band', 0, 0, 1, 0.5], ['Arc band', 1, 0, 1, 0.5, 3]), centre(50))).toEqual([]);
  });
  it('beside the edge, close them only on the side the outline is on', () => {
    const groups = merge(['Circle', 0, 0], ['Circle', 0, 1]); // yellow covers more, so it's painted first
    expect(groups[0].colour).toBe('#ffff00');
    expect(lines(groups, { align: 'outside', width: 25 })).toHaveLength(1);
    expect(lines(groups, { align: 'inside', width: 25 }, i => -i)).toEqual([]);
  });
});
