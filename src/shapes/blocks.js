import { assetById } from '../utils/assetRegistry';
import { blockSlotColours, isShapeBlock } from '../utils/blockColours';
import { blockMatrix } from '../utils/blockTransform';
import { hashCell } from '../utils/binPack';
import { mulberry32 } from '../utils/rng';
import { isWeighted, pickAsset } from '../utils/mix';
import {
  UNIT, SPLITS, kindOf, defaultSize, canTurn, turnsByDefault, defaultColours,
  shapeGeometry, shapeMarkup, fillsCell, layerAtPoint,
} from './geometry';

// Placed shapes and the generator's shape settings.
//
// A shape block keeps what its artwork is made from:
//   assetId, size — 1 = the cell; a split ratio (0–1) for split shapes
//   fit  — where size came from: 'contained' | 'edge' | 'cropped' follow the
//          document's sliders, 'split' is a ratio, 'own' was set by hand
//   cm   — how many colours it takes ('group' | 'part'; absent = one)
// svgContent is that artwork, generated (artOf) and never saved.
//
// Document settings:
//   shapeFit     — { modes, contained, crop, skipFull, ratios, connect }
//   shapeColours — { assetId: colour mode }
//   shapeTurns   — { assetId: true | false }
//   mergeShapes  — join touching areas of one colour (see merge.js)

export const FITS = ['contained', 'edge', 'cropped'];
export const DEFAULT_SHAPE_FIT = {
  modes: { contained: true, edge: true, cropped: false },
  contained: 80, crop: 125, skipFull: true,
  ratios: { half: true, thirds: false, quarters: false },
  connect: 50,
};

export const colourModeOf = (asset, shapeColours) => shapeColours?.[asset.id] ?? defaultColours(asset);
export const turnsOf = (asset, shapeTurns) => canTurn(asset) && (shapeTurns?.[asset.id] ?? turnsByDefault(asset));
export const sizeOfFit = (fit, shapeFit) => (fit === 'contained' ? shapeFit.contained / 100 : fit === 'cropped' ? shapeFit.crop / 100 : 1);
const enabledFits = (shapeFit) => { const on = FITS.filter(m => shapeFit.modes[m]); return on.length ? on : ['edge']; };
const enabledRatios = (shapeFit) => { const on = Object.keys(SPLITS).filter(k => shapeFit.ratios[k]); return on.length ? on : ['half']; };
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

export function geometryOf(block) {
  const asset = block.type ? null : assetById(block.assetId);
  return asset ? shapeGeometry(asset, block.size ?? defaultSize(asset), block.cm ?? 'single', block.cols / block.rows) : null;
}

// A block's artwork as SVG markup.
export function artOf(block) {
  const asset = assetById(block.assetId);
  return asset ? shapeMarkup(asset, block.size ?? defaultSize(asset), block.cm ?? 'single', block.cols / block.rows) : block.svgContent ?? '';
}
export const withArt = (block) => ({ ...block, svgContent: artOf(block) });

const setMode = (block, asset, shapeColours) => {
  const cm = colourModeOf(asset, shapeColours);
  if (cm === 'single') delete block.cm; else block.cm = cm;
  return block;
};

// Whether `asset` can go in a block as it stands: it's the block's proportions
// (at any whole scale), or has the footprint of the shape already there.
export function suits(block, asset) {
  const cols = asset.cols ?? 1, rows = asset.rows ?? 1, scale = block.cols / cols;
  if (scale === block.rows / rows && Number.isInteger(scale)) return true;
  const now = block.type ? null : assetById(block.assetId);
  return !!now && (now.cols ?? 1) === cols && (now.rows ?? 1) === rows;
}

// The block showing another shape, keeping its size where that still means
// something. Colour pins go: slots differ from shape to shape.
export function withShape(block, asset, { shapeFit = DEFAULT_SHAPE_FIT, shapeColours } = {}) {
  const next = { ...block, assetId: asset.id, name: asset.name };
  delete next.slotPins;
  const kind = kindOf(asset);
  if (kind === 'fixed') { next.size = 1; delete next.fit; }
  else if (kind === 'split') {
    if (block.fit !== 'split') { next.fit = 'split'; next.size = SPLITS[enabledRatios(shapeFit)[0]][0]; }
  } else if (block.fit !== 'own' && !FITS.includes(block.fit)) {
    next.fit = enabledFits(shapeFit)[0];
    next.size = sizeOfFit(next.fit, shapeFit);
  }
  return withArt(setMode(next, asset, shapeColours));
}

// ── Following the document's settings ────────────────────────────────────────

// Placed shapes after a size slider or a colour mode changed: the same
// design, resized or recoloured in place. Locked shapes stay as they are.
// Returns `blocks` itself when nothing changes.
export function refitBlocks(blocks, { shapeFit, shapeColours }) {
  let changed = false;
  const out = blocks.map(b => {
    if (b.type || b.locked) return b;
    const asset = assetById(b.assetId);
    if (!asset) return b;
    const size = FITS.includes(b.fit) ? sizeOfFit(b.fit, shapeFit) : b.size;
    const mode = colourModeOf(asset, shapeColours);
    if (size === b.size && mode === (b.cm ?? 'single')) return b;
    changed = true;
    const next = setMode({ ...b, size }, asset, shapeColours);
    if ((next.cm ?? 'single') !== (b.cm ?? 'single') && b.slotPins) {
      // Only the background's pin still points at the same part.
      if (b.slotPins[0]) next.slotPins = { 0: b.slotPins[0] }; else delete next.slotPins;
    }
    return withArt(next);
  });
  return changed ? out : blocks;
}

// ── Dressing a fill ──────────────────────────────────────────────────────────

const N = 50; // points looked at along each cell's edge
const NEAR = N / 5; // a mismatch shorter than this between two matches is a step
const STEP = 1.2; // what one costs, where a perfect side scores 1.9
const sideCache = new Map();

// Which layer a shape shows along each side of its footprint, as placed:
// [top, right, bottom, left], left to right / top to bottom, N per cell.
// -1 where the artwork doesn't reach.
function sidesOf(geometry, block) {
  const { cols, rows, rotation = 0, flipX, flipY } = block;
  const key = `${geometry.key}|${cols}x${rows}|${rotation}|${flipX ? 1 : 0}${flipY ? 1 : 0}`;
  const known = sideCache.get(key);
  if (known && known.geometry === geometry) return known.sides;
  const [a, b, c, d, e, f] = blockMatrix(block, [0, 0, geometry.w, geometry.h], { x: 0, y: 0, w: cols * UNIT, h: rows * UNIT });
  const det = a * d - b * c;
  const at = (x, y) => {
    const u = (d * (x - e) - c * (y - f)) / det, v = (a * (y - f) - b * (x - e)) / det;
    return u < 0 || v < 0 || u > geometry.w || v > geometry.h ? -1 : layerAtPoint(geometry, u, v);
  };
  const along = (cells, fn) => Array.from({ length: cells * N }, (_, i) => fn(((i + 0.5) * UNIT) / N));
  const W = cols * UNIT, H = rows * UNIT, in_ = 2;
  const sides = [along(cols, t => at(t, in_)), along(rows, t => at(W - in_, t)), along(cols, t => at(t, H - in_)), along(rows, t => at(in_, t))];
  if (sideCache.size > 6000) sideCache.clear();
  sideCache.set(key, { geometry, sides });
  return sides;
}

// Keeps count of how much each colour, set and shape has covered, so a fill
// can lean towards the shares asked for. Picking at random by share isn't
// enough: shapes avoid their background's colour, and lining up with the
// neighbours favours some shapes. null when everything is even.
function keepTally({ pool, colourCtx }) {
  const mix = colourCtx?.colorMode === 'random' ? colourCtx.mix : null;
  const weighted = isWeighted(pool);
  if (!mix && !weighted) return null;
  const share = new Map(), painted = new Map();
  mix?.forEach((s, i) => { const hex = colourCtx.palette[i]; share.set(hex, (share.get(hex) ?? 0) + s); });
  let area = 0;
  // Only shapes of one footprint stand in for each other, so each footprint
  // keeps a count of its own.
  const groups = new Map(), byId = new Map();
  if (weighted) for (const a of pool) {
    const k = `${a.cols}x${a.rows}`;
    if (!groups.has(k)) groups.set(k, { weight: 0, cells: 0, share: new Map(), used: new Map() });
    const g = groups.get(k);
    g.weight += a.weight;
    for (const key of [a.id, `set:${a.set}`]) g.share.set(key, (g.share.get(key) ?? 0) + a.weight);
    byId.set(a.id, [g, `set:${a.set}`]);
  }
  const cellsOf = (b) => b.cols * b.rows;
  const each = (block, geometry, colours, fn) => {
    const cells = cellsOf(block);
    fn(colours[0], (1 - geometry.layers.reduce((n, l) => n + l.cover, 0)) * cells);
    geometry.layers.forEach((l, i) => fn(colours[i + 1], l.cover * cells));
  };
  return {
    add(block, geometry, colours) {
      const cells = cellsOf(block);
      area += cells;
      each(block, geometry, colours, (hex, a) => painted.set(hex, (painted.get(hex) ?? 0) + a));
      const [g, set] = byId.get(block.assetId) ?? [];
      if (!g) return;
      g.cells += cells;
      for (const key of [block.assetId, set]) g.used.set(key, (g.used.get(key) ?? 0) + cells);
    },
    // How far placing this would leave things from what was asked for.
    cost(block, geometry, colours) {
      const cells = cellsOf(block);
      let total = 0;
      if (mix) {
        const mine = new Map();
        each(block, geometry, colours, (hex, a) => mine.set(hex, (mine.get(hex) ?? 0) + a));
        for (const [hex, s] of share) {
          const off = Math.abs((painted.get(hex) ?? 0) + (mine.get(hex) ?? 0) - s * (area + cells)) / cells;
          total += Math.max(0, off - 1) ** 2; // within a cell's worth is close enough
        }
      }
      const [g, set] = byId.get(block.assetId) ?? [];
      if (g) for (const key of [block.assetId, set]) {
        total += ((g.used.get(key) ?? 0) - (g.share.get(key) / g.weight) * g.cells) / cells;
      }
      return total;
    },
  };
}

const layerColours = (geometry, colours) => [colours[0], ...geometry.layers.map(l => l.fixed ?? colours[l.slot])];

// Chooses each new shape's size, turn and colours — and, the more `connect`
// asks for it, a turn, colours or another shape that carry the pattern on
// from its neighbours.
//   blocks    — new blocks from a fill (or a stamp), with colour seeds
//   around    — shapes already on the grid, to line up with
//   seed      — makes the choices repeatable, cell by cell
//   colourCtx — as blockSlotColours takes it
//               (its `mix` sets how much of the area each colour should take)
//   pool      — shapes that may stand in for the ones placed; null to keep them.
//               With weights (utils/mix.js), how much each should take
//   coloursOnly — choose colour seeds, and leave everything else as it is
export function dressBlocks(blocks, { shapeFit, shapeColours, shapeTurns, around = [], seed = null, colourCtx, pool = null, coloursOnly = false, turn = true }) {
  const base = seed ?? Math.floor(Math.random() * 0x80000000);
  const fits = enabledFits(shapeFit), ratios = enabledRatios(shapeFit);
  const connect = Math.min(1, Math.max(0, shapeFit.connect / 100));
  const tally = keepTally({ pool: coloursOnly ? null : pool, colourCtx });
  const tries = Math.max(1 + Math.round(connect * 24), tally ? 12 : 1);
  const byFootprint = new Map();
  for (const a of pool ?? []) {
    const k = `${a.cols}x${a.rows}`;
    if (!byFootprint.has(k)) byFootprint.set(k, []);
    byFootprint.get(k).push(a);
  }

  const edges = new Map(); // `${side}${col},${row}` → [colour | null, is it a shape's] × N, for shapes in place
  const put = (block, geometry, colours) => {
    const sides = sidesOf(geometry, block);
    for (let s = 0; s < 4; s++) {
      const across = s % 2 === 0, cells = across ? block.cols : block.rows;
      for (let i = 0; i < cells; i++) {
        const c = across ? block.gridCol + i : block.gridCol + (s === 1 ? block.cols - 1 : 0);
        const r = across ? block.gridRow + (s === 2 ? block.rows - 1 : 0) : block.gridRow + i;
        edges.set(`${s}${c},${r}`, sides[s].slice(i * N, (i + 1) * N).map(l => [l < 0 ? null : colours[l], l > 0]));
      }
    }
  };
  // How well a shape's edges carry on into its neighbours': the same colour
  // either side of the line, and better still where two shapes meet. Shapes
  // that almost line up look like a mistake, so a small step counts against it.
  const score = (block, geometry, colours) => {
    const sides = sidesOf(geometry, block);
    let total = 0;
    for (let s = 0; s < 4; s++) {
      const across = s % 2 === 0, cells = across ? block.cols : block.rows;
      for (let i = 0; i < cells; i++) {
        const c = across ? block.gridCol + i : s === 1 ? block.gridCol + block.cols : block.gridCol - 1;
        const r = across ? (s === 2 ? block.gridRow + block.rows : block.gridRow - 1) : block.gridRow + i;
        const theirs = edges.get(`${(s + 2) % 4}${c},${r}`);
        if (!theirs) continue;
        let same = 0, joined = 0, broken = 0, steps = 0, run = -1; // run: mismatches since the last match
        for (let k = 0; k < N; k++) {
          const l = sides[s][i * N + k], [colour, shape] = theirs[k];
          if (l >= 0 && colour && colours[l] === colour) {
            same++;
            if (l > 0 && shape) joined++;
            // One point out is only where a slope crosses the line.
            if (run > 1 && run <= NEAR) steps++;
            run = 0;
          } else { broken++; if (run >= 0) run++; }
        }
        total += (same / N + (joined ? 0.9 : 0) - (joined ? (0.5 * broken) / N : 0) - STEP * steps) / cells;
      }
    }
    return total;
  };
  const look = (block, geometry) => layerColours(geometry, blockSlotColours(block, colourCtx) ?? []);

  if (connect || tally) for (const b of around) {
    if (!isShapeBlock(b)) continue;
    const g = geometryOf(b);
    if (!g) continue;
    const colours = look(b, g);
    if (connect) put(b, g, colours);
    tally?.add(b, g, colours);
  }

  return blocks.map(block => {
    const first = block.type ? null : assetById(block.assetId);
    if (!first) return block;
    const rng = mulberry32(hashCell(base ^ 0x3c6ef372, block.gridCol, block.gridRow));
    const others = coloursOnly ? null : byFootprint.get(`${first.cols}x${first.rows}`) ?? null;
    const fit = pick(rng, fits);
    let best = null, top = -Infinity;
    // Extra goes are for choices that hide a part or fill the whole cell.
    for (let i = 0, kept = 0; kept < tries && i < tries + 12; i++) {
      const asset = i && others && (connect === 0 || rng() < 0.5 + connect / 2) ? pickAsset(others, rng()) : first;
      const kind = kindOf(asset);
      const next = { ...block, assetId: asset.id, name: asset.name };
      if (coloursOnly) { /* as placed */ }
      else if (kind === 'split') { next.fit = 'split'; next.size = pick(rng, SPLITS[pick(rng, ratios)]); }
      else if (kind === 'size') { next.fit = fit; next.size = sizeOfFit(fit, shapeFit); }
      else next.size = 1;
      if (!coloursOnly) setMode(next, asset, shapeColours);
      if (turn && !coloursOnly && turnsOf(asset, shapeTurns)) {
        const r = (next.cols === next.rows ? 90 * Math.floor(rng() * 4) : 180 * Math.floor(rng() * 2)) % 360;
        if (r) next.rotation = r;
      }
      if (i) next.colorSeed = Math.floor(rng() * 0x80000000);
      let geometry = geometryOf(next);
      if (!geometry) { best ??= withArt(next); break; }
      // A size that fills the cell: another shape, else this one contained.
      if (shapeFit.skipFull && !coloursOnly && fillsCell(geometry)) {
        if (best || (others && i < 11)) continue;
        if (kind === 'size') {
          next.fit = 'contained';
          next.size = sizeOfFit('contained', shapeFit);
          geometry = geometryOf(next);
        }
      }
      next.svgContent = artOf(next);
      const colours = look(next, geometry);
      // Parts in the background's colour can't be seen.
      const parts = colours.filter((_, n) => n > 0 && geometry.layers[n - 1].flat.length);
      const lost = parts.length ? parts.filter(c => c === colours[0]).length / parts.length : 0;
      const s = (connect ? score(next, geometry, colours) + rng() * 0.5 : 0) - 3 * lost - (tally?.cost(next, geometry, colours) ?? 0);
      if (s > top) { top = s; best = { next, geometry, colours }; }
      if (!lost) kept++;
    }
    if (!best?.next) return best ?? withArt(block);
    if (connect) put(best.next, best.geometry, best.colours);
    tally?.add(best.next, best.geometry, best.colours);
    return best.next;
  });
}

// ── Merging ──────────────────────────────────────────────────────────────────

// Shapes that can be joined to their neighbours: solid, ordinary, and without
// an outline of their own.
export const canMerge = (b) => isShapeBlock(b) && !b.hidden && (b.opacity ?? 1) >= 1
  && (!b.blendMode || b.blendMode === 'normal') && !b.stroke && !!geometryOf(b);

// What merge.js needs of each of `blocks`, in units of 500 per grid cell.
// colourCtx.coloursOf(block) gives the background's colour then each layer's,
// where they don't come from slots (Image colours).
export function mergeInput(blocks, colourCtx) {
  return blocks.map(b => {
    const g = geometryOf(b);
    const colours = colourCtx.coloursOf?.(b) ?? layerColours(g, blockSlotColours(b, colourCtx) ?? []);
    return {
      matrix: blockMatrix(b, [0, 0, g.w, g.h], { x: b.gridCol * UNIT, y: b.gridRow * UNIT, w: b.cols * UNIT, h: b.rows * UNIT }),
      paints: [{ colour: colours[0], contours: g.bg.contours }, ...g.layers.map((l, i) => ({ colour: colours[i + 1], contours: l.contours }))],
    };
  });
}

