import { describe, it, expect } from 'vitest';
import { DOMParser } from '@xmldom/xmldom';
import { deepest, joinOutlines, readOutlines } from '../src/treatments/outlines';

const parts = (body, hide = true) => {
  const svg = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 1400"><rect width="1400" height="1400" fill="#111111"/><g data-layer="shapes">${body}</g></svg>`, 'image/svg+xml').documentElement;
  return joinOutlines(readOutlines(svg, '#111111'), hide);
};
const box = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
const area = ({ rings }) => Math.abs(rings.reduce((s, r) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return s + a / 2; }, 0));
const sizes = (list) => list.map((p) => [p.colour, Math.round(area(p) / 100)]).sort();

describe('outlines', () => {
  it('join touching shapes of a colour and keep others apart', () => {
    expect(sizes(parts(box(0, 0, 200, 200, '#ff0000') + box(200, 0, 200, 200, '#ff0000') + box(400, 0, 200, 200, '#00ff00') + box(700, 0, 100, 100, '#ff0000'))))
      .toEqual([['#00ff00', 400], ['#ff0000', 100], ['#ff0000', 800]]);
  });
  it('cut away what is painted over, background colour included', () => {
    const art = box(0, 0, 400, 400, '#ff0000') + box(100, 100, 200, 200, '#111111') + box(150, 150, 50, 50, '#00ff00');
    expect(sizes(parts(art))).toEqual([['#00ff00', 25], ['#ff0000', 1200]]);
    expect(sizes(parts(art, false))).toEqual([['#00ff00', 25], ['#111111', 375], ['#ff0000', 1200]]);
  });
  it('follow clip paths, masks, strokes and transforms', () => {
    expect(sizes(parts(`<clipPath id="a">${box(0, 0, 100, 400, '#000000')}</clipPath><g clip-path="url(#a)">${box(0, 0, 400, 400, '#ff0000')}</g>`))).toEqual([['#ff0000', 400]]);
    expect(sizes(parts(`<defs><mask id="m">${box(0, 0, 1400, 1400, '#ffffff')}${box(0, 0, 100, 100, '#000000')}</mask></defs>${box(0, 0, 400, 400, '#ff0000', 'mask="url(#m)"')}`))).toEqual([['#ff0000', 1500]]);
    expect(sizes(parts('<path d="M100 100H500" fill="none" stroke="#ff0000" stroke-width="40"/>'))).toEqual([['#ff0000', 160]]);
    expect(sizes(parts(`<g transform="translate(100 100) scale(2)">${box(0, 0, 100, 100, '#ff0000')}</g>`))).toEqual([['#ff0000', 400]]);
  });
  it('place them from the page\'s centre, y up', () => {
    const [{ rings: [r] }] = parts(box(0, 0, 100, 100, '#ff0000')), xs = [...r].filter((_, i) => !(i % 2)), ys = [...r].filter((_, i) => i % 2);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map(Math.round)).toEqual([-700, -600, 600, 700]);
  });
  it('measure how deep a shape is', () => {
    const rect = (x, y, w, h) => Float64Array.from([x, y, x + w, y, x + w, y + h, x, y + h]);
    const near = (a, b) => expect(Math.abs(a - b) / b).toBeLessThan(0.06);
    near(deepest([rect(0, 0, 1000, 40)]), 20);
    near(deepest([rect(0, 0, 100, 100), rect(25, 25, 50, 50)]), 25 * 2 * (2 - Math.SQRT2) / 2);
    expect(deepest([rect(0, 0, 1000, 1000)])).toBe(80);
    near(deepest([Float64Array.from([0, 0, 900, 0, 900, 20, 120, 20, 120, 120, 0, 120])]), 120 / 2);
  });
});

describe("a shape's own chrome settings", () => {
  const look = (v) => `data-look='${JSON.stringify(v)}'`;
  const of = (list, colour) => list.filter((p) => p.colour === colour).map((p) => p.look);
  it('reach the whole joined part, the last one set winning', () => {
    const got = parts(`<g ${look({ horizon: 20, wave: 9, at: 2 })}>${box(0, 0, 200, 200, '#ff0000')}</g><g ${look({ horizon: 70, at: 1 })}>${box(200, 0, 200, 200, '#ff0000')}</g>${box(600, 0, 100, 100, '#ff0000')}`);
    expect(of(got, '#ff0000')).toEqual(expect.arrayContaining([{ horizon: 20, wave: 9, at: 2 }, null]));
  });
  it('leave a cell background shared with other cells alone', () => {
    const cell = (x, more) => `<g ${more}><g id="background">${box(x, 0, 200, 200, '#0000ff')}</g>${box(x + 50, 50, 100, 100, '#ff0000')}</g>`;
    const got = parts(cell(0, look({ horizon: 20, at: 1 })) + cell(200, '') + cell(400, ''));
    expect(of(got, '#0000ff')).toEqual([null]);
    expect(of(got, '#ff0000').filter(Boolean)).toHaveLength(1);
    // but take it if that's all there is to see
    expect(of(parts(cell(0, look({ horizon: 20, at: 1 })).replace('#ff0000', '#111111')), '#0000ff')[0]).toMatchObject({ horizon: 20 });
  });
  it('find shapes the app has joined from their marks', () => {
    const mark = `<g ${look({ horizon: 33, at: 1 })}><path data-mark="#ff0000" d="M0 0H200V200H0Z"/></g>`;
    expect(of(parts(`<g data-merged="#ff0000"><path d="M0 0H400V200H0Z" fill="#ff0000"/></g>${mark}`), '#ff0000')).toEqual([{ horizon: 33, at: 1 }]);
  });
});

describe('small shapes', () => {
  it('are kept, while slivers are dropped', () => {
    const tri = '<path d="M100 100H107L100 107Z" fill="#ff0000"/>';
    expect(parts(tri)).toHaveLength(1);
    expect(parts(box(100, 100, 300, 0.2, '#ff0000'))).toHaveLength(0);
  });
});

describe('rounded bends', () => {
  it('have no steps where they meet straight edges', () => {
    const list = parts('<path d="M100 100H500A43 43 0 0 1 500 186H236A50 50 0 0 0 186 236V600A43 43 0 0 1 100 600Z" fill="#ff0000"/>');
    expect(list).toHaveLength(1);
    const r = list[0].rings[0], n = r.length / 2, at = (i) => [r[(i % n) * 2], r[(i % n) * 2 + 1]], sharp = [];
    for (let i = 0; i < n; i++) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)], x = b[0] - a[0], y = b[1] - a[1], u = c[0] - b[0], v = c[1] - b[1];
      expect(Math.hypot(x, y)).toBeGreaterThan(0.09);
      if (Math.abs(Math.atan2(x * v - y * u, x * u + y * v)) > 0.3) sharp.push(b.map(Math.round));
    }
    expect(sharp).toEqual([[-600, 600]]); // only the real corner
  });
});
