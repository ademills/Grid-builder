import { K, Trace, areaOf, hits, pathData, rect, transform, unionPieces } from './curves';
import { UNIT } from './geometry';

// Whether any two shapes' boxes overlap. In a grid they only touch.
function anyOverlap(shapes) {
  const boxes = shapes.map(({ paints, matrix: [a, b, c, d, e, f] }) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const { contours } of paints) for (const { start, segs } of contours) for (const seg of [[start], ...segs]) {
      const [u, v] = seg[seg.length - 1]; // not the curves' handles, which can stick out
      const x = a * u + c * v + e, y = b * u + d * v + f;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return [x0, y0, x1, y1];
  }).sort((p, q) => p[0] - q[0]);
  const T = 0.05;
  return boxes.some((p, i) => {
    for (let j = i + 1; j < boxes.length && boxes[j][0] < p[2] - T; j++) {
      if (boxes[j][1] < p[3] - T && boxes[j][3] > p[1] + T) return true;
    }
    return false;
  });
}

// Joins every touching area of one colour into single outlines.
//
// shapes: [{ paints: [{ colour, contours }], matrix }] — each cell's painted
//   parts and background, and where it goes (in units of 500 per grid cell)
// → [{ colour, pieces: [path data], necks }], the colour covering most first.
//   necks: where areas only just join, for outlines to close (neckLines):
//   { ends: [x1, y1, x2, y2], length, graze, beside: [index of each colour next to it] }
// Plain data in and out, so it runs in workers/mergeWorker.js.
export function mergeShapes(shapes) {
  const apart = !anyOverlap(shapes);
  const byColour = new Map();
  for (const s of shapes) {
    for (const p of s.paints) {
      if (!p.colour || !p.contours.length) continue;
      const key = p.colour.toLowerCase();
      if (!byColour.has(key)) byColour.set(key, []);
      byColour.get(key).push([p.contours, s.matrix]);
    }
  }
  const groups = [...byColour].map(([colour, list]) => {
    const trace = new Trace();
    const flat = list.flatMap(([contours, matrix]) => {
      const paths = trace.flatten(transform(contours, matrix));
      // Outlines run one way and holes the other. A mirrored cell turns that
      // round, which would make it cancel its neighbours instead of joining.
      if (matrix[0] * matrix[3] - matrix[1] * matrix[2] < 0) for (const p of paths) p.reverse();
      return paths;
    });
    const necks = [];
    const pieces = unionPieces(flat, apart, 1, necks);
    return { colour, necks, flat, area: pieces.reduce((n, rings) => n + areaOf(rings), 0), pieces: pieces.map(rings => pathData(rings.map(r => trace.rebuild(r)))) };
  }).filter(c => c.pieces.length).sort((a, b) => b.area - a.area);
  return groups.map(({ colour, pieces, necks }, i) => ({
    colour, pieces,
    necks: necks.map(neck => ({ ...neck, beside: colourBeside(neck, groups, i) })),
  }));
}

// The colours just past each end of a neck, either side of the line.
function colourBeside({ ends: [x1, y1, x2, y2], length }, groups, own) {
  const dx = (x2 - x1) / length, dy = (y2 - y1) / length, off = Math.max(6, length);
  const spots = [[x1 - dx * off, y1 - dy * off], [x2 + dx * off, y2 + dy * off]].flatMap(([x, y]) => [[x - dy, y + dx], [x + dy, y - dx]]);
  return groups.flatMap((g, i) => (i !== own && spots.some(([x, y]) => hits(g.flat, x, y)) ? [i] : []));
}

// The lines that close a colour's necks under an outline, so its two sides
// don't pinch together: [{ ends }]. Each is as wide as what the outline takes
// from the area there: `width` (units) when centred, else both sides' worth.
// Beside the edge, that's only where the outline falls on this colour's side:
// next to colours painted after it. order: the place each colour is painted in.
export function neckLines(groups, index, { align, width }, order = (i) => i) {
  const wide = align === 'centre' ? width : width * 2;
  return groups[index].necks
    .filter(n => (n.graze || n.length <= wide) && (align === 'centre' || n.beside.some(i => order(i) > order(index))))
    .map(n => n.ends);
}

export const neckPath = (lines) => lines.map(([a, b, c, d]) => `M${+a.toFixed(2)} ${+b.toFixed(2)}L${+c.toFixed(2)} ${+d.toFixed(2)}`).join('');

// The outer edge of a set of blocks, as path data in the same units.
export function outerEdge(boxes) {
  const trace = new Trace();
  const paths = boxes.map(({ gridCol, gridRow, cols, rows }) => {
    const [r] = rect(cols * UNIT, rows * UNIT), dx = gridCol * UNIT * K, dy = gridRow * UNIT * K;
    return r.map(p => ({ X: p.X + dx, Y: p.Y + dy }));
  });
  return unionPieces(paths, true).map(rings => pathData(rings.map(r => trace.rebuild(r)))).join('');
}
