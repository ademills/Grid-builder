// Grid Pattern's default shapes, drawn in code. A cell is 500 × 500.
//   kind  'size'  — takes the Contained / Edge / Cropped sizes, scaled from
//                   `at` (the cell's centre unless given)
//         'split' — takes a split ratio t (0–1) instead of a size
//         'fixed' — always as drawn
//   turns   — turning it changes how it looks
//   rotate  — turned at random to begin with (each document can change it)
//   round   — a curve only grazes the cell's edge, so at Edge size it runs a
//             touch over (geometry.js) and meets its neighbours properly
//   draw(t) → path data, filled nonzero (overlaps join);  cut → a hole

const C = 500, H = 250;
const box = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
const poly = (...p) => `M${p.map(q => q.join(' ')).join('L')}Z`;
const circle = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}Z`;
const ngon = (n, r, off = 0) => poly(...Array.from({ length: n }, (_, i) => {
  const a = ((off + (i * 360) / n) * Math.PI) / 180;
  return [H + r * Math.cos(a), H + r * Math.sin(a)];
}));
// A band of width t × cell round the bottom left (or top right) corner,
// meeting both sides at their middles.
const bandBL = (t) => { const o = H + (C * t) / 4, i = H - (C * t) / 4; return `M0 ${C - o}A${o} ${o} 0 0 1 ${o} ${C}L${i} ${C}A${i} ${i} 0 0 0 0 ${C - i}Z`; };
const bandTR = (t) => { const o = H + (C * t) / 4, i = H - (C * t) / 4; return `M${C} ${o}A${o} ${o} 0 0 1 ${C - o} 0L${C - i} 0A${i} ${i} 0 0 0 ${C} ${i}Z`; };

export const BOLD_SHAPES = [
  // Nothing but the cell's background, which joins its neighbours' like any other.
  { id: 'blank', name: 'Blank', kind: 'fixed', turns: false, draw: () => '' },
  { id: 'half', name: 'Half', kind: 'split', turns: true, rotate: true, draw: t => box(0, C * (1 - t), C, C * t) },
  { id: 'diagonal', name: 'Diagonal', kind: 'fixed', turns: true, rotate: true, draw: () => poly([0, 0], [C, C], [0, C]) },
  { id: 'corner', name: 'Corner', kind: 'split', turns: true, rotate: true, draw: t => box(0, C * (1 - t), C * t, C * t) },
  { id: 'checker', name: 'Checker', kind: 'fixed', turns: true, rotate: true, draw: () => box(0, 0, H, H) + box(H, H, H, H) },
  { id: 'stripes', name: 'Stripes', kind: 'split', turns: true, rotate: true, draw: t => box(0, 0, C, H * t) + box(0, H, C, H * t) },
  { id: 'diagonal-stripes', name: 'Diagonal stripes', kind: 'split', turns: true, rotate: true,
    draw: t => [0, 1, 2, 3].map(i => { const a = H * i, b = a + H * t; return poly([a, 0], [b, 0], [b - 2 * C, 2 * C], [a - 2 * C, 2 * C]); }).join('') },
  { id: 'arc-band', name: 'Arc band', kind: 'split', turns: true, rotate: true, draw: bandBL },
  { id: 'double-arc', name: 'Double arc', kind: 'split', turns: true, rotate: true, draw: t => bandBL(t) + bandTR(t) },
  { id: 'steps', name: 'Steps', kind: 'fixed', turns: true, rotate: true, draw: () => [0, 1, 2, 3].map(i => box(0, 125 * i, 125 * (i + 1), 125)).join('') },
  { id: 'hourglass', name: 'Hourglass', kind: 'fixed', turns: true, rotate: true, draw: () => poly([0, 0], [C, 0], [H, H]) + poly([0, C], [H, H], [C, C]) },
  { id: 'pinwheel', name: 'Pinwheel', kind: 'fixed', turns: false,
    draw: () => poly([0, 0], [H, 0], [H, H]) + poly([C, 0], [C, H], [H, H]) + poly([C, C], [H, C], [H, H]) + poly([0, C], [0, H], [H, H]) },
  { id: 'quarter-circle', name: 'Quarter circle', kind: 'size', at: [0, C], turns: true, rotate: true, draw: () => `M0 ${C}V0A${C} ${C} 0 0 1 ${C} ${C}Z` },
  { id: 'half-circle', round: true, name: 'Half circle', kind: 'size', at: [H, C], turns: true, rotate: true, draw: () => `M0 ${C}A${H} ${H} 0 0 1 ${C} ${C}Z` },
  { id: 'circle', round: true, name: 'Circle', kind: 'size', turns: false, draw: () => circle(H, H, H) },
  { id: 'square', name: 'Square', kind: 'size', turns: false, draw: () => box(0, 0, C, C) },
  { id: 'diamond', name: 'Diamond', kind: 'size', turns: false, draw: () => poly([H, 0], [C, H], [H, C], [0, H]) },
  { id: 'triangle', name: 'Triangle', kind: 'size', turns: true, draw: () => poly([H, 0], [C, C], [0, C]) },
  { id: 'hexagon', name: 'Hexagon', kind: 'size', turns: true, draw: () => ngon(6, H) },
  { id: 'octagon', name: 'Octagon', kind: 'size', turns: false, draw: () => ngon(8, H / Math.cos(Math.PI / 8), 22.5) },
  { id: 'arch', round: true, name: 'Arch', kind: 'size', turns: true, rotate: true, draw: () => `M0 ${C}V${H}A${H} ${H} 0 0 1 ${C} ${H}V${C}Z` },
  { id: 'three-quarter-circle', round: true, name: 'Three-quarter circle', kind: 'size', turns: true, rotate: true, draw: () => `M${H} ${H}H${C}A${H} ${H} 0 1 1 ${H} 0Z` },
  { id: 'petal', round: true, name: 'Petal', kind: 'size', turns: true, rotate: true, draw: () => `M0 0H${H}A${H} ${H} 0 1 1 0 ${H}Z` },
  { id: 'leaf', name: 'Leaf', kind: 'size', turns: true, rotate: true, draw: () => `M0 0A${C} ${C} 0 0 1 ${C} ${C}A${C} ${C} 0 0 1 0 0Z` },
  { id: 'ring', round: true, name: 'Ring', kind: 'size', turns: false, draw: () => circle(H, H, H), cut: () => circle(H, H, 150) },
];
