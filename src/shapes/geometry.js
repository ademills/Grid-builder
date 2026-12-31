import { K, Trace, RULE, parsePath, pathData, transform, union, subtract, intersect, dropSeams, cutAtBox, areaOf, rect, hits } from './curves';
import { artParts } from './svgParts';

// A shape's outlines at a size, trimmed to its cell: what the generator
// draws, merges and lines up with its neighbours.
//
// Shapes come from two places and work the same way from here on:
//   asset.shape      — drawn in code (boldShapes.js)
//   asset.svgContent — SVG artwork (svgParts.js): the artboard is the cell at 100%
//
// An SVG with several parts can take one colour, one per group, or one per
// part ('single' | 'group' | 'part').

export const UNIT = 500; // one grid cell
export const COLOUR_MODES = { single: 'One colour', group: 'By group', part: 'By shape' };
export const SPLITS = { half: [1 / 2], thirds: [1 / 3, 2 / 3], quarters: [1 / 4, 3 / 4] };

export const kindOf = (asset) => asset?.shape?.kind ?? 'size';
export const defaultSize = (asset) => (kindOf(asset) === 'split' ? 0.5 : 1);
export const canTurn = (asset) => asset?.shape?.turns ?? true;
export const turnsByDefault = (asset) => !!asset?.shape?.rotate;

// The SVG's parts, read once; null when there's nothing usable in it.
const partsCache = new Map(); // markup → parts | null
export function partsOf(asset) {
  if (asset.shape) return null;
  const text = asset.svgContent ?? '';
  if (!partsCache.has(text)) {
    let parts = null;
    try { parts = artParts(text, (asset.cols ?? 1) * UNIT, (asset.rows ?? 1) * UNIT); } catch { /* not a readable SVG */ }
    partsCache.set(text, parts?.length ? parts : null);
  }
  return partsCache.get(text);
}

// How many colours a shape takes in each mode.
export function colourCounts(asset) {
  const own = (partsOf(asset) ?? []).filter(p => !p.fixed);
  return { single: 1, group: new Set(own.map(p => p.group)).size || 1, part: own.length || 1 };
}
export const defaultColours = (asset) => asset?.colours ?? 'single';

// Artwork is often a rounding error short of the cell's edge, which would leave
// a hairline between neighbours. Points this close to it (units) go onto it.
const SNAP = 0.6;
// (Points already past it stay there, and are trimmed.)
const snap = (v, from, size) => (v > from && v - from <= SNAP ? from : v < from + size && from + size - v <= SNAP ? from + size : v);

// A circle that just reaches the edge touches it at a single point, which reads
// as a gap. This much bigger (and trimmed) it touches along a twentieth of the
// side, yet is cut by too little to look flat: a quarter of a unit.
const OVER = 1.001;

// The same for artwork, where making all of it bigger would put bands and corners
// out of line with the neighbours: only curves that run along the cell's edge
// where they meet it are pushed over it (with their handles).
const PUSH = ((OVER - 1) * UNIT) / 2;

// A curve in two at each place it touches an edge between its ends.
function splitAtEdges(from, seg, w, h) {
  if (seg[0] !== 'C') return [seg];
  const q = [from, ...seg.slice(1)], cuts = [];
  for (const [i, size] of [[0, w], [1, h]]) {
    const [a, b, c, d] = q.map(p => p[i]);
    const A = d - 3 * c + 3 * b - a, B = 2 * (c - 2 * b + a), C = b - a; // slope ÷ 3
    const root = Math.sqrt(Math.max(0, B * B - 4 * A * C));
    for (const t of Math.abs(A) < 1e-6 ? [-C / B] : [(-B + root) / (2 * A), (-B - root) / (2 * A)]) {
      if (!(t > 0.01 && t < 0.99)) continue;
      const u = 1 - t, v = u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
      if (Math.abs(v) <= SNAP || Math.abs(v - size) <= SNAP) cuts.push(t);
    }
  }
  const out = [];
  let rest = q, done = 0;
  const mix = (p, r, t) => [p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t];
  for (const cut of cuts.sort((x, y) => x - y)) {
    const t = (cut - done) / (1 - done);
    if (t < 0.01) continue;
    const [p0, p1, p2, p3] = rest;
    const l1 = mix(p0, p1, t), m = mix(p1, p2, t), r2 = mix(p2, p3, t), l2 = mix(l1, m, t), r1 = mix(m, r2, t), at = mix(l2, r1, t);
    out.push(['C', l1, l2, at]);
    rest = [at, r1, r2, p3];
    done = cut;
  }
  out.push(['C', ...rest.slice(1)]);
  return out;
}

function pushOver(contours, w, h) {
  // The edges a point is on: [-1 | 0 | 1, -1 | 0 | 1]
  const side = (v, size) => (Math.abs(v) <= SNAP ? -1 : Math.abs(v - size) <= SNAP ? 1 : 0);
  return contours.map(({ start, segs: drawn }) => {
    const segs = drawn.flatMap((g, i) => splitAtEdges(i ? drawn[i - 1][drawn[i - 1].length - 1] : start, g, w, h));
    const moves = new Map(); // point → [dx, dy]
    const move = (p, d) => { const m = moves.get(p) ?? [0, 0]; moves.set(p, [m[0] || d[0], m[1] || d[1]]); };
    const ends = segs.map(g => g[g.length - 1]);
    const last = ends.length - 1;
    const closed = last >= 0 && Math.hypot(ends[last][0] - start[0], ends[last][1] - start[1]) < 0.01;
    // Every point where two pieces meet, with the curve handles on either side.
    const joints = [[start, closed ? ends[last] : null, closed ? segs[last] : null, segs[0]]];
    ends.forEach((p, i) => { if (i < last || !closed) joints.push([p, null, segs[i], segs[i + 1]]); });
    for (const [p, twin, before, after] of joints) {
      const handles = [before?.length > 2 ? before[before.length - 2] : null, after?.length > 2 ? after[1] : null];
      const on = [side(p[0], w), side(p[1], h)];
      for (const q of handles) {
        if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) < 1) continue;
        const d = [on[0] && side(q[0], w) === on[0] ? on[0] * PUSH : 0, on[1] && side(q[1], h) === on[1] ? on[1] * PUSH : 0];
        if (!d[0] && !d[1]) continue;
        for (const r of [p, twin, q]) if (r) move(r, d);
      }
    }
    if (!moves.size) return { start, segs };
    const at = (p) => { const m = moves.get(p); return m ? [p[0] + m[0], p[1] + m[1]] : p; };
    return { start: at(start), segs: segs.map(g => [g[0], ...g.slice(1).map(at)]) };
  });
}

const cache = new Map(); // `${id}|${size}|${mode}` → geometry
const LIMIT = 4000;

// → { w, h, layers: [{ slot, fixed, contours, flat }], bg: { contours, flat }, cover, key }
//   layers — the painted parts, never overlapping; slot 1, 2 … (0 is the
//            background), or fixed: the hex a part always keeps
//   bg     — the rest of the cell;  cover — the share of the cell painted
//   flat   — the same outline in straight pieces (Clipper paths)
// aspect: width ÷ height of the area to cover when it isn't the shape's own
// (Mondrian and Golden Ratio regions); the background reaches its edges.
export function shapeGeometry(asset, size = defaultSize(asset), mode = defaultColours(asset), aspect = null) {
  const kind = kindOf(asset);
  const s = kind === 'fixed' ? 1 : Math.round(size * 1000) / 1000;
  const w0 = (asset.cols ?? 1) * UNIT, h0 = (asset.rows ?? 1) * UNIT;
  const wide = aspect ?? w0 / h0;
  const w = Math.max(w0, Math.round(h0 * wide)), h = Math.max(h0, Math.round(w0 / wide));
  const key = `${asset.id}|${s}|${asset.shape ? '' : mode}|${w}x${h}`;
  const known = cache.get(key);
  if (known && known.art === asset.svgContent) return known;

  const dx = (w - w0) / 2, dy = (h - h0) / 2;
  const trace = new Trace();
  const place = (contours) => {
    const k = kind !== 'size' ? 1 : s === 1 && asset.shape?.round ? OVER : s;
    if (k === 1 && !dx && !dy) return contours;
    const [x, y] = asset.shape?.at ?? [w0 / 2, h0 / 2];
    return transform(contours, [k, 0, 0, k, x * (1 - k) + dx, y * (1 - k) + dy]);
  };
  const onto = ([x, y]) => [snap(x, dx, w0), snap(y, dy, h0)];
  const snapped = (contours) => contours.map(c => ({ start: onto(c.start), segs: c.segs.map(g => [g[0], ...g.slice(1).map(onto)]) }));
  const flat = (contours, rule) => union(trace.flatten(cutAtBox(snapped(place(contours)), dx, dy, dx + w0, dy + h0)), RULE[rule] ?? RULE.nonzero);

  let painted; // [{ slot, fixed, flat }]
  if (asset.shape) {
    let p = flat(parsePath(asset.shape.draw(s)));
    if (asset.shape.cut) p = subtract(p, flat(parsePath(asset.shape.cut(s))));
    painted = [{ slot: 1, flat: p }];
  } else {
    const parts = partsOf(asset);
    if (!parts) return null;
    // Later parts are drawn over earlier ones, so they cut them.
    const own = parts.map(p => ({ ...p, flat: flat(s === 1 ? pushOver(p.contours, w0, h0) : p.contours, p.rule) }));
    for (let i = own.length - 2, above = own[own.length - 1].flat; i >= 0; i--) {
      const mine = own[i].flat;
      own[i].flat = subtract(mine, above);
      above = union([...above, ...mine]);
    }
    const groups = [...new Set(own.filter(p => !p.fixed).map(p => p.group))];
    const bySlot = new Map();
    let n = 0;
    for (const p of own) {
      const slot = p.fixed ? `f${p.fixed}` : mode === 'part' ? ++n : mode === 'group' ? groups.indexOf(p.group) + 1 : 1;
      if (!bySlot.has(slot)) bySlot.set(slot, { slot: p.fixed ? -1 : slot, fixed: p.fixed ?? null, flat: [] });
      bySlot.get(slot).flat.push(...p.flat);
    }
    painted = [...bySlot.values()].map(l => ({ ...l, flat: union(l.flat) })).sort((a, b) => a.slot - b.slot);
  }

  const cell = rect(w, h);
  // The shape itself never leaves its own box, whatever it's placed in.
  const box = w === w0 && h === h0 ? cell : rect(w0, h0).map(r => r.map(p => ({ X: p.X + Math.round(dx * K), Y: p.Y + Math.round(dy * K) })));
  const layers = painted.map(l => ({ ...l, flat: tidy(intersect(l.flat, box)) }));
  const bg = tidy(subtract(cell, layers.flatMap(l => l.flat)));
  const curved = (paths) => paths.map(p => trace.rebuild(p));
  const geometry = {
    key, art: asset.svgContent, w, h,
    layers: layers.map(l => ({ ...l, contours: curved(l.flat), cover: areaOf(l.flat) / (w * h) })),
    bg: { flat: bg, contours: curved(bg) },
    cover: 1 - areaOf(bg) / (w * h),
  };
  if (cache.size >= LIMIT) cache.clear();
  cache.set(key, geometry);
  return geometry;
}

// Outlines without seams and running the right way round, so neighbours can
// join. Very fine artwork can defeat it; that keeps the outlines it had.
function tidy(paths) {
  const clean = dropSeams(paths, true);
  return Math.abs(areaOf(clean) - areaOf(paths)) < 1 ? clean : paths;
}

// No background to speak of is left: the cell looks solid.
export const fillsCell = (geometry) => !!geometry && geometry.cover > 0.997;

// The size at which a code-drawn shape fills its cell, or Infinity if it
// never does by 200%. (It only ever covers more as it grows.)
const fullAt = new Map();
export function fillsAt(asset) {
  if (kindOf(asset) !== 'size') return Infinity;
  if (!fullAt.has(asset.id)) {
    const full = (pct) => fillsCell(shapeGeometry(asset, pct / 100));
    let at = Infinity;
    if (full(200)) {
      let lo = 0, hi = 200;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (full(mid)) hi = mid; else lo = mid; }
      at = hi;
    }
    fullAt.set(asset.id, at);
  }
  return fullAt.get(asset.id);
}

// The painted layer at a point (cell units), counted from 1; 0 is the background.
export function layerAtPoint(geometry, x, y) {
  return geometry.layers.findIndex(l => hits(l.flat, x, y)) + 1;
}

// ── As SVG ───────────────────────────────────────────────────────────────────
// The markup every other part of the app works from: a Background layer
// (slot 0) and a Shapes layer, one path per colour slot. A slot with nothing
// left to show keeps an empty path, so slots are numbered the same at every size.
const INKS = ['#4d34d3', '#adeeee', '#ececec', '#ff8f7a', '#f6c945', '#8b7be2'];
export function shapeMarkup(asset, size, mode, aspect) {
  const g = shapeGeometry(asset, size, mode, aspect);
  if (!g) return asset.svgContent ?? '';
  if (g.markup) return g.markup;
  const path = (l, ink, slot) => `<path fill="${ink}" fill-rule="evenodd"${slot >= 0 ? ` data-slot="${slot}"` : ''} d="${pathData(l.contours)}"/>`;
  g.markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.w} ${g.h}"><g id="Background">${path(g.bg, INKS[0], 0)}</g><g id="Shapes">`
    + `${g.layers.map(l => path(l, l.fixed ?? INKS[1 + ((l.slot - 1) % (INKS.length - 1))], l.slot)).join('')}</g></svg>`;
  return g.markup;
}


