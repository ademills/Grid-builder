import { describe, it, expect, beforeAll } from 'vitest';
import { DOMParser as XmlParser } from '@xmldom/xmldom';
import { ALL_BUILTIN_ASSETS } from '../src/builtinAssets';
import { shapeGeometry } from '../src/shapes/geometry';
import { hits, areaOf } from '../src/shapes/curves';

beforeAll(() => { globalThis.DOMParser = XmlParser; });
const named = (name) => ALL_BUILTIN_ASSETS.find(a => a.name === name);
const art = (d) => ({ id: `t${d}`, cols: 1, rows: 1, svgContent: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500"><path d="${d}"/></svg>` });
// How much of the left edge the shape itself reaches.
const contact = (g) => { let n = 0; for (let y = 0.5; y < 500; y++) if (hits(g.layers.flatMap(l => l.flat), 0.01, y)) n++; return n; };

describe('artwork meeting the edge of its cell', () => {
  it('a circle meets it like the coded one', () => {
    const coded = contact(shapeGeometry(named('Circle'), 1));
    expect(coded).toBeGreaterThan(15); // joined, with no hairline between
    expect(coded).toBeLessThan(30); // but not visibly cut flat
    expect(Math.abs(contact(shapeGeometry(named('Square Crater'), 1)) - coded)).toBeLessThan(4);
  });
  it('also when it touches partway along a curve', () => {
    const r = 250, a = r * Math.SQRT1_2, lo = 250 - a, hi = 250 + a; // points at 45°, not on the edges
    expect(contact(shapeGeometry(art(`M${lo} ${lo}A${r} ${r} 0 0 0 ${lo} ${hi}A${r} ${r} 0 0 0 ${hi} ${hi}A${r} ${r} 0 0 0 ${hi} ${lo}A${r} ${r} 0 0 0 ${lo} ${lo}Z`), 1))).toBeGreaterThan(15);
  });
  it('leaves bands, straight edges and points where they are', () => {
    expect(contact(shapeGeometry(art('M0 100H500V200H0Z'), 1))).toBe(100);
    expect(contact(shapeGeometry(art('M0 250A250 250 0 0 1 250 500H150A150 150 0 0 0 0 350Z'), 1))).toBe(100); // a quarter band
    expect(contact(shapeGeometry(art('M250 0L500 250L250 500L0 250Z'), 1))).toBeLessThan(2);
  });
  it('is hardly bigger, and only at full size', () => {
    const at = (s) => shapeGeometry(named('Square Crater'), s);
    expect(areaOf(at(1).layers[0].flat) / (Math.PI * 250 * 250 - 22500)).toBeCloseTo(1, 1);
    expect(contact(at(0.8))).toBe(0);
  });
});
