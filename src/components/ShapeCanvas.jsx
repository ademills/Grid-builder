import { useLayoutEffect, useRef, useState } from 'react';
import { getShapeModel } from '../utils/shapeModel';
import { blockSlotColours } from '../utils/blockColours';
import { wireframeRects } from '../utils/layouts';
import { effectsActive } from '../effects/effectDefs';
import { vectorFit } from '../utils/meanderBlocks';
import { createEffectsRenderer } from '../effects/effectsRenderer';
import { radialOn, wedgePoints, copyMatrix } from '../utils/kaleidoscope';
import { MITER_LIMIT, resolveShapeStroke } from '../utils/shapeStroke';
import { blockMatrix } from '../utils/blockTransform';
import { imageColoursFor } from '../utils/imageColours';
import { UNIT } from '../shapes/geometry';
import { neckLines, neckPath } from '../shapes/merge';
import { canMerge } from '../shapes/blocks';
import styles from './Canvas.module.css';

// Draws the artboard and its shapes with the 2D canvas API instead of one SVG
// element per shape. Two canvases sit under the editor's SVG layer:
//   background — artboard colour, background image and grid lines (View › Grid)
//   shapes     — every visible shape block, drawn from cached Path2D models
//                (utils/shapeModel.js) in the colours its colour mode gives,
//                plus layout wireframes
// Image and text blocks, selection outlines and other
// overlays stay in the SVG layer above. Export still builds SVG, so exported
// files don't depend on this renderer.

const BLEND = (mode) => (!mode || mode === 'normal' ? 'source-over' : mode);
const isShape = (b) => !b.type && !b.hidden;

// Block colours change only with the block or the colour settings, so they're
// cached per block object.
const slotCache = new WeakMap();   // block → { ctx, colours }
const vectorPaths = new WeakMap(); // vector block → Path2D

function slotColoursFor(block, colourCtx) {
  const hit = slotCache.get(block);
  if (hit && hit.ctx === colourCtx) return hit.colours;
  const colours = blockSlotColours(block, colourCtx) ?? [];
  slotCache.set(block, { ctx: colourCtx, colours });
  return colours;
}

const imageElements = new Map(); // src → HTMLImageElement
function loadImage(src, onLoad) {
  let img = imageElements.get(src);
  if (!img) {
    img = new Image();
    img.onload = onLoad;
    img.src = src;
    imageElements.set(src, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

// ── Drawing ──────────────────────────────────────────────────────────────────

function drawBackground(ctx, p, image) {
  const { workArea, canvasBg, backdropSettings: bd, gridComputed, gridSettings, gridCells, showGrid = true } = p;
  ctx.fillStyle = canvasBg ?? '#ffffff';
  ctx.fillRect(0, 0, workArea.width, workArea.height);

  if (image && bd) {
    const { width: W, height: H } = workArea;
    const iw = image.naturalWidth, ih = image.naturalHeight;
    ctx.save();
    ctx.globalAlpha = bd.opacity ?? 1;
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (bd.fit === 'stretch') {
      ctx.drawImage(image, 0, 0, W, H);
    } else {
      const s = bd.fit === 'cover' ? Math.max(W / iw, H / ih) : Math.min(W / iw, H / ih);
      ctx.drawImage(image, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s);
    }
    ctx.restore();
    if (bd.tintOpacity > 0) {
      ctx.save();
      ctx.globalAlpha = bd.tintOpacity;
      ctx.fillStyle = bd.tintColour;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  // Grid lines (never exported; View › Grid hides them).
  if (gridComputed && showGrid) {
    const { cellSize, rows, cols, gridOriginX: gx, gridOriginY: gy, gridW, gridH } = gridComputed;
    ctx.beginPath();
    if (gridCells) {
      // Linework's hexagon, triangle or Voronoi cells, in design units (100 per grid cell).
      const k = cellSize / 100;
      for (const P of gridCells) {
        P.forEach(([x, y], i) => (i ? ctx.lineTo(gx + x * k, gy + y * k) : ctx.moveTo(gx + x * k, gy + y * k)));
        ctx.closePath();
      }
    } else {
      for (let c = 0; c <= cols; c++) { ctx.moveTo(gx + c * cellSize, gy); ctx.lineTo(gx + c * cellSize, gy + gridH); }
      for (let r = 0; r <= rows; r++) { ctx.moveTo(gx, gy + r * cellSize); ctx.lineTo(gx + gridW, gy + r * cellSize); }
    }
    ctx.strokeStyle = 'rgba(0, 100, 220, 0.2)';
    ctx.lineWidth = 0.75;
    ctx.stroke();
    if (gridSettings?.borderPct > 0) {
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = 'rgba(0, 100, 220, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(gx, gy, gridW, gridH);
      ctx.setLineDash([]);
    }
  }
}

// The colour of each element of `block`.
function elementColours(block, model, box, p) {
  if (p.colourCtx.colorMode === 'image' && p.imagePixels) {
    return imageColoursFor(block, model, box, p.imagePixels, p.colourRemap);
  }
  const slots = slotColoursFor(block, p.colourCtx);
  return model.elements.map(el => (el.paintable ? (slots[el.slot] ?? el.fixed) : el.fixed));
}

// Strokes `path` as an outline (utils/shapeStroke.js) of `width` in the
// current units: outside is drawn before the fill (the fill covers its inner
// half), centre and inside after it (inside clipped to the shape).
function strokeOutline(ctx, path, rule, colour, width, align, join) {
  ctx.strokeStyle = colour;
  ctx.lineJoin = join;
  ctx.miterLimit = MITER_LIMIT;
  if (align === 'inside') {
    ctx.save();
    ctx.clip(path, rule);
    ctx.lineWidth = width * 2;
    ctx.stroke(path);
    ctx.restore();
    return;
  }
  ctx.lineWidth = align === 'outside' ? width * 2 : width;
  ctx.stroke(path);
}

// Paints one block on its own (used for blocks with opacity or a blend mode).
// `base` is the view transform [k, ox, oy]: device px = artboard px × k + offset.
// `stroke` is its outline (width in artboard px) or null.
function paintBlock(ctx, block, model, box, colours, base, stroke) {
  const [a, b, c, d, e, f] = blockMatrix(block, model.vb, box);
  const [k, ox, oy] = base;
  ctx.setTransform(a * k, b * k, c * k, d * k, e * k + ox, f * k + oy);
  const w = stroke ? stroke.px / Math.hypot(a, b) : 0;   // in shape units
  model.elements.forEach((el, i) => {
    if (!colours[i]) return;
    ctx.globalAlpha = el.opacity;
    if (stroke?.align === 'outside') strokeOutline(ctx, el.path, el.rule, stroke.colour, w, 'outside', stroke.join);
    if (!stroke || stroke.fill) {
      ctx.fillStyle = colours[i];
      ctx.fill(el.path, el.rule);
    }
    if (stroke && stroke.align !== 'outside') strokeOutline(ctx, el.path, el.rule, stroke.colour, w, stroke.align, stroke.join);
  });
  ctx.globalAlpha = 1;
}

// The merged shapes to draw, in artboard coordinates, if they're this design's.
// With outlines on, the last ones stay up while new ones are made, so the
// lines between joined shapes don't flash in and out.
const mergedPaths = new WeakMap(); // merged → { regions: [{ colour, path }], edge, groups }, 500 units a cell
function mergedFor(p) {
  const { merged, blocks, mergeCtx, holdMerged } = p;
  if (!merged || (!holdMerged && (merged.blocks !== blocks || merged.colourCtx !== mergeCtx))) return null;
  if (!mergedPaths.has(merged)) {
    mergedPaths.set(merged, {
      regions: merged.groups.map(g => ({ colour: g.colour, path: new Path2D(g.pieces.join('')) })),
      edge: new Path2D(merged.edge),
      groups: merged.groups,
    });
  }
  const { cellSize, gridOriginX, gridOriginY } = p.gridComputed;
  const m = new DOMMatrix([cellSize / UNIT, 0, 0, cellSize / UNIT, gridOriginX, gridOriginY]);
  const outline = resolveShapeStroke({}, p.shapeStroke, p.swatchMap);
  const place = (path) => { const placed = new Path2D(); placed.addPath(path, m); return placed; };
  const { regions, edge, groups } = mergedPaths.get(merged);
  const order = outline?.align === 'inside' ? (i) => -i : undefined;
  const necks = (i) => place(new Path2D(neckPath(neckLines(groups, i, { align: outline.align, width: outline.width * UNIT }, order))));
  return {
    regions: regions.map(({ colour, path }, i) => ({ colour, path: place(path), necks: outline && necks(i) })),
    edge: place(edge),
    stroke: outline && { ...outline, px: outline.width * cellSize },
  };
}

// Regions share their edges, so each is drawn a hair over its own (in its
// own colour) to hide the seam. An outline beside the edge is drawn under its
// region: what's painted after covers the other half. Regions come biggest
// first, so outlines fall outside the smaller ones; the other way round,
// inside them, with the edge of the whole design to add.
function drawJoined(ctx, { regions, edge, stroke }, k, dpr) {
  ctx.globalAlpha = 1;
  if (stroke && stroke.align !== 'centre') {
    const inside = stroke.align === 'inside';
    ctx.save();
    if (inside) ctx.clip(edge, 'evenodd');
    for (const { path, colour, necks } of inside ? [...regions].reverse() : regions) {
      strokeOutline(ctx, path, 'evenodd', stroke.colour, stroke.px, 'outside', stroke.join);
      ctx.fillStyle = colour;
      ctx.fill(path, 'evenodd');
      ctx.stroke(necks);
    }
    ctx.restore();
    if (inside) strokeOutline(ctx, edge, 'evenodd', stroke.colour, stroke.px, 'inside', stroke.join);
    return;
  }
  ctx.lineJoin = 'round';
  if (!stroke || stroke.fill) {
    ctx.lineWidth = (0.6 * dpr) / k;
    for (const { path, colour } of regions) {
      ctx.fillStyle = ctx.strokeStyle = colour;
      ctx.fill(path, 'evenodd');
      ctx.stroke(path);
    }
  }
  if (stroke) {
    for (const { path } of regions) strokeOutline(ctx, path, 'evenodd', stroke.colour, stroke.px, 'centre', stroke.join);
    ctx.lineCap = 'round';
    for (const { necks } of regions) ctx.stroke(necks);
    ctx.lineCap = 'butt';
  }
}

// Shapes on a grid never overlap, so paint order only matters within a
// block. That lets every block's n-th element be filled together, one
// combined path per colour: tens of fill calls instead of tens of thousands.
// Batches are in artboard coordinates, so panning and zooming reuse them.
//   layers[n]  = Map(key → { path, colour, alpha, rule })
//   strokes[n] = Map(key → { path, colour, alpha, rule, px, align }) — outlines
//   own        = blocks with opacity or a blend mode, composited one by one
//   joined     = { regions: [{ path, colour }], edge, stroke } — shapes merged by
//                colour (hooks/useMergedShapes.js), or null while they're
//                drawn one by one
function buildBatches(p) {
  const { cellSize, gridOriginX: gx, gridOriginY: gy } = p.gridComputed;
  const layers = [];
  const strokes = [];
  const own = [];
  // Cutout: only the shapes themselves are holes, not the cells behind them.
  const cut = !!p.backdropSettings?.cutout;
  const joined = mergedFor(p);
  for (const block of p.blocks) {
    if (!isShape(block) || (joined && canMerge(block))) continue;
    const model = getShapeModel(block.svgContent);
    if (!model) continue;
    const box = { x: gx + block.gridCol * cellSize, y: gy + block.gridRow * cellSize, w: block.cols * cellSize, h: block.rows * cellSize };
    let colours = elementColours(block, model, box, p);
    if (cut) colours = colours.map((c, i) => (model.elements[i].bg ? null : c));
    const outline = resolveShapeStroke(block, p.shapeStroke, p.swatchMap);
    const stroke = outline && { ...outline, px: outline.width * cellSize };
    if ((block.opacity ?? 1) < 1 || BLEND(block.blendMode) !== 'source-over') {
      own.push({ block, model, box, colours, stroke });
      continue;
    }
    const m = new DOMMatrix(blockMatrix(block, model.vb, box));
    model.elements.forEach((el, i) => {
      const colour = colours[i];
      if (!colour) return;
      if (!stroke || stroke.fill) {
        const layer = layers[i] ??= new Map();
        const key = `${colour}|${el.opacity}|${el.rule}`;
        let batch = layer.get(key);
        if (!batch) layer.set(key, batch = { path: new Path2D(), colour, alpha: el.opacity, rule: el.rule });
        batch.path.addPath(el.path, m);
      }
      if (stroke) {
        const layer = strokes[i] ??= new Map();
        const key = `${stroke.colour}|${stroke.px}|${stroke.align}|${stroke.join}|${el.opacity}|${el.rule}`;
        let batch = layer.get(key);
        if (!batch) layer.set(key, batch = { path: new Path2D(), colour: stroke.colour, alpha: el.opacity, rule: el.rule, px: stroke.px, align: stroke.align, join: stroke.join });
        batch.path.addPath(el.path, m);
      }
    });
  }
  return { layers, strokes, own, joined };
}

// View › Outline: every shape as a 1px line along its path, no fills or
// outlines, opacity or blend modes.
const OUTLINE_INK = '#1b1b1b';
function drawOutlines(ctx, p, batches, view, dpr) {
  const k = dpr * view.scale;
  ctx.setTransform(k, 0, 0, k, dpr * view.x, dpr * view.y);
  ctx.strokeStyle = OUTLINE_INK;
  ctx.lineWidth = 1 / view.scale;
  ctx.lineJoin = 'round';
  for (const { path } of batches.joined?.regions ?? []) ctx.stroke(path);
  for (const layer of batches.layers) for (const batch of layer?.values() ?? []) ctx.stroke(batch.path);
  for (const { block, model, box } of batches.own) {
    const m = new DOMMatrix(blockMatrix(block, model.vb, box));
    for (const el of model.elements) {
      const path = new Path2D();
      path.addPath(el.path, m);
      ctx.stroke(path);
    }
  }
}

// Radial repeat (v1.16): the whole artboard's shapes and vector / image
// blocks drawn once offscreen (up to 4096 px a side, so copies of parts off
// screen are there too), then drawn back `count` times, each clipped to the
// source wedge and turned (or mirrored) into place.
let radialScratch = null;
function drawRadial(ctx, p, batches, view, dpr, onImage) {
  const { width: W, height: H } = p.workArea;
  const ks = Math.min(dpr * view.scale, 4096 / Math.max(W, H));
  radialScratch ??= document.createElement('canvas');
  const sw = Math.max(1, Math.ceil(W * ks)), sh = Math.max(1, Math.ceil(H * ks));
  if (radialScratch.width !== sw) radialScratch.width = sw;
  if (radialScratch.height !== sh) radialScratch.height = sh;
  const sc = radialScratch.getContext('2d');
  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.clearRect(0, 0, sw, sh);
  const whole = { x: 0, y: 0, scale: ks };
  drawShapes(sc, { ...p, visibleRect: null }, batches, whole, 1);
  drawLayerBlocks(sc, p, whole, 1, onImage);

  const k = dpr * view.scale;
  const count = Math.min(24, Math.round(p.radialRepeat.count));
  const wedge = wedgePoints(W / 2, H / 2, Math.hypot(W, H), count, 0.0015);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let i = 0; i < count; i++) {
    const [a, b, c, d, e, f] = copyMatrix(i, count, !!p.radialRepeat.mirror, W / 2, H / 2);
    ctx.save();
    ctx.setTransform(k, 0, 0, k, dpr * view.x, dpr * view.y); // artboard -> screen
    ctx.transform(a, b, c, d, e, f); // the copy's place, in artboard units
    ctx.beginPath();
    wedge.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(radialScratch, 0, 0, W, H);
    ctx.restore();
  }
}

let scratch = null; // reused canvas for blocks drawn with opacity or a blend mode

function drawShapes(ctx, p, batches, view, dpr) {
  const { cellSize, gridOriginX: gx, gridOriginY: gy } = p.gridComputed;
  const k = dpr * view.scale;
  const base = [k, dpr * view.x, dpr * view.y];

  ctx.setTransform(k, 0, 0, k, base[1], base[2]);
  if (batches.joined) drawJoined(ctx, batches.joined, k, dpr);
  // Per element layer: outside outlines, then fills, then the other outlines.
  const outlines = (n, outside) => {
    for (const s of batches.strokes[n]?.values() ?? []) {
      if ((s.align === 'outside') !== outside) continue;
      ctx.globalAlpha = s.alpha;
      strokeOutline(ctx, s.path, s.rule, s.colour, s.px, s.align, s.join);
    }
  };
  for (let n = 0; n < Math.max(batches.layers.length, batches.strokes.length); n++) {
    outlines(n, true);
    for (const batch of batches.layers[n]?.values() ?? []) {
      ctx.globalAlpha = batch.alpha;
      ctx.fillStyle = batch.colour;
      ctx.fill(batch.path, batch.rule);
    }
    outlines(n, false);
  }
  ctx.globalAlpha = 1;

  // Opacity and blend modes apply to a block as a whole (like an SVG group),
  // so those blocks are drawn alone first, then composited.
  const vr = p.visibleRect;
  for (const { block, model, box, colours, stroke } of batches.own) {
    if (vr && (box.x + box.w < vr.left || box.x > vr.right || box.y + box.h < vr.top || box.y > vr.bottom)) continue;
    const dx = Math.floor(view.x * dpr + box.x * k), dy = Math.floor(view.y * dpr + box.y * k);
    const dw = Math.ceil(box.w * k) + 2, dh = Math.ceil(box.h * k) + 2;
    if (dw > 4096 || dh > 4096) { paintBlock(ctx, block, model, box, colours, base, stroke); continue; }
    scratch ??= document.createElement('canvas');
    if (scratch.width < dw) scratch.width = dw;
    if (scratch.height < dh) scratch.height = dh;
    const sc = scratch.getContext('2d');
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.clearRect(0, 0, dw, dh);
    paintBlock(sc, block, model, box, colours, [k, view.x * dpr - dx, view.y * dpr - dy], stroke);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = block.opacity ?? 1;
    ctx.globalCompositeOperation = BLEND(block.blendMode);
    ctx.drawImage(scratch, 0, 0, dw, dh, dx, dy, dw, dh);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // Layout wireframe placeholders paint over the shapes.
  ctx.setTransform(k, 0, 0, k, base[1], base[2]);
  for (const block of p.blocks) {
    if (block.type !== 'wireframe' || block.hidden) continue;
    const x = gx + block.gridCol * cellSize, y = gy + block.gridRow * cellSize, w = block.cols * cellSize, h = block.rows * cellSize;
    ctx.save();
    if (block.rotation) { ctx.translate(x + w / 2, y + h / 2); ctx.rotate((block.rotation * Math.PI) / 180); ctx.translate(-x - w / 2, -y - h / 2); }
    ctx.fillStyle = 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, y, w, h);
    for (const r of wireframeRects(block.slotRole, block.align)) {
      ctx.fillStyle = `rgba(0,0,0,${r.shade})`;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x + r.x * w, y + r.y * h, r.w * w, r.h * h, Math.min(w, h) * 0.015);
      else ctx.rect(x + r.x * w, y + r.y * h, r.w * w, r.h * h);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Draws the image and vector blocks (which the SVG layer shows normally).
function drawLayerBlocks(ctx, p, view, dpr, onImage) {
  if (!p.gridComputed) return;
  const k = dpr * view.scale;
  const { cellSize, gridOriginX: gx, gridOriginY: gy } = p.gridComputed;
  ctx.setTransform(k, 0, 0, k, dpr * view.x, dpr * view.y);
  for (const b of p.blocks) {
    if (b.hidden) continue;
    const x = gx + b.gridCol * cellSize, y = gy + b.gridRow * cellSize, w = b.cols * cellSize, h = b.rows * cellSize;
    if (b.type === 'vector') {
      let path = vectorPaths.get(b);
      if (!path) vectorPaths.set(b, path = new Path2D(b.d));
      const { s, tx, ty } = vectorFit(b, { x, y, w, h });
      ctx.save();
      ctx.globalAlpha = b.opacity ?? 1;
      ctx.globalCompositeOperation = BLEND(b.blendMode);
      ctx.transform(s, 0, 0, s, tx, ty);
      if (b.blur > 0) ctx.filter = `blur(${b.blur * s * k}px)`;
      ctx.fillStyle = b.fill;
      ctx.fill(path);
      ctx.restore();
      continue;
    }
    if (b.type !== 'image' || !b.imageSrc) continue;
    const img = loadImage(b.imageSrc, onImage);
    if (!img) continue;
    const iw = img.naturalWidth || w, ih = img.naturalHeight || h;
    ctx.save();
    ctx.globalAlpha = b.opacity ?? 1;
    ctx.globalCompositeOperation = BLEND(b.blendMode);
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (b.imageFit === 'stretch') ctx.drawImage(img, x, y, w, h);
    else {
      const s = b.imageFit === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
      ctx.drawImage(img, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s);
    }
    ctx.restore();
  }
}

// Cutout (7.3): the overlay colour, or null when Cutout is off.
const cutoutColour = (p) => (p.backdropSettings?.cutout
  ? (p.backdropSettings.cutoutSwatch && p.swatchMap?.[p.backdropSettings.cutoutSwatch]) || p.backdropSettings.cutoutHex || '#111111'
  : null);

// Turns what's on the shapes canvas into holes in a solid overlay over the
// artboard, so the background (the image) shows through the shapes.
function cutOut(ctx, p, view, dpr, colour) {
  const k = dpr * view.scale;
  ctx.setTransform(k, 0, 0, k, dpr * view.x, dpr * view.y);
  ctx.globalCompositeOperation = 'source-out';
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, p.workArea.width, p.workArea.height);
  ctx.globalCompositeOperation = 'source-over';
}

// Live raster effects: the background, shapes and image blocks are composited
// into one canvas, which the effects shader draws onto the visible effects
// canvas (the other two are hidden while it shows).
let composite = null;
function drawEffects(renderer, p, bg, fg, view, dpr, onImage) {
  composite ??= document.createElement('canvas');
  if (composite.width !== bg.width) composite.width = bg.width;
  if (composite.height !== bg.height) composite.height = bg.height;
  const ctx = composite.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, composite.width, composite.height);
  ctx.drawImage(bg, 0, 0);
  ctx.globalCompositeOperation = BLEND(p.blendMode);
  const cssFilter = fg.style.filter;
  if (cssFilter && !cssFilter.includes('url(')) ctx.filter = cssFilter;
  ctx.drawImage(fg, 0, 0);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-over';

  // Image and vector blocks (e.g. Meander strands) live in the SVG layer, so
  // draw them here too — unless Cutout already drew them into the shapes.
  const k = dpr * view.scale;
  if (!cutoutColour(p) && !radialOn(p.radialRepeat)) drawLayerBlocks(ctx, p, view, dpr, onImage);
  renderer.render(composite, p.effects, {
    k, off: [dpr * view.x, dpr * view.y], artSize: p.workArea, outW: bg.width, outH: bg.height,
  });
}

// Sizes a canvas to the viewport at device resolution and sets the view.
function prepare(canvas, viewport, view, dpr) {
  const w = Math.max(1, Math.round(viewport.width * dpr)), h = Math.max(1, Math.round(viewport.height * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.x, dpr * view.y);
  return ctx;
}

export function ShapeCanvas(props) {
  const { viewportSize, blendMode } = props;
  const bgRef = useRef(null);
  const fgRef = useRef(null);
  const fxRef = useRef(null);
  const fxRenderer = useRef(undefined); // undefined: not tried yet; null: no WebGL
  const latest = useRef(props);
  const staticKey = useRef(null);  // batches for the current static content
  const [, setImageTick] = useState(0);

  const draw = () => {
    const p = latest.current;
    if (!p.viewportSize || !bgRef.current || !fgRef.current) return;
    const dpr = window.devicePixelRatio || 1;
    const image = p.backdropSrc && !p.outline ? loadImage(p.backdropSrc, () => setImageTick(t => t + 1)) : null;
    const bg = prepare(bgRef.current, p.viewportSize, p.viewTransform, dpr);
    drawBackground(bg, p.outline ? { ...p, canvasBg: '#ffffff', backdropSettings: null } : p, image);
    const fg = prepare(fgRef.current, p.viewportSize, p.viewTransform, dpr);
    if (!p.gridComputed) return;
    if (p.outline) {
      bgRef.current.style.visibility = '';
      fgRef.current.style.visibility = '';
      if (fxRef.current) fxRef.current.style.display = 'none';
    }
    // Per-shape blend modes blend with what's behind them, so the background
    // is drawn into the shapes canvas too — unless a whole-layer blend mode
    // is in play, which applies to the shapes alone.
    const ownBlend = p.blocks.some(b => isShape(b) && b.blendMode && b.blendMode !== 'normal');
    const layerEffect = p.blendMode && p.blendMode !== 'normal';
    const cutout = cutoutColour(p);
    if (ownBlend && !layerEffect && !cutout && !p.outline) drawBackground(fg, p, image);
    // Static content: rebuild only when the shapes or their colours change.
    const key = staticKey.current;
    if (!key || key.blocks !== p.blocks || key.colourCtx !== p.colourCtx || key.imagePixels !== p.imagePixels
      || key.colourRemap !== p.colourRemap || key.gridComputed !== p.gridComputed
      || key.shapeStroke !== p.shapeStroke || key.swatchMap !== p.swatchMap || key.merged !== p.merged || key.mergeCtx !== p.mergeCtx || key.holdMerged !== p.holdMerged || key.cutout !== !!p.backdropSettings?.cutout) {
      staticKey.current = {
        blocks: p.blocks, colourCtx: p.colourCtx, imagePixels: p.imagePixels, colourRemap: p.colourRemap,
        gridComputed: p.gridComputed, shapeStroke: p.shapeStroke, swatchMap: p.swatchMap, merged: p.merged, mergeCtx: p.mergeCtx, holdMerged: p.holdMerged, cutout: !!p.backdropSettings?.cutout,
        batches: buildBatches(p),
      };
    }
    const batches = staticKey.current.batches;
    if (p.outline) { drawOutlines(fg, p, batches, p.viewTransform, dpr); return; }
    drawShapes(fg, p, batches, p.viewTransform, dpr);
    if (cutout) {
      drawLayerBlocks(fg, p, p.viewTransform, dpr, () => setImageTick(t => t + 1));
      cutOut(fg, p, p.viewTransform, dpr, cutout);
    }
    // Radial repeat: not in Outline (which shows the paths as built) or with Cutout.
    if (radialOn(p.radialRepeat) && !cutout) drawRadial(fg, p, batches, p.viewTransform, dpr, () => setImageTick(t => t + 1));

    const live = effectsActive(p.effects) && p.effects.preview && fxRef.current;
    if (live && fxRenderer.current === undefined) {
      try { fxRenderer.current = createEffectsRenderer(fxRef.current); } catch (err) { console.error(err); fxRenderer.current = null; }
    }
    const showFx = live && !!fxRenderer.current;
    bgRef.current.style.visibility = showFx ? 'hidden' : '';
    fgRef.current.style.visibility = showFx ? 'hidden' : '';
    if (fxRef.current) fxRef.current.style.display = showFx ? '' : 'none';
    if (showFx) drawEffects(fxRenderer.current, p, bgRef.current, fgRef.current, p.viewTransform, dpr, () => setImageTick(t => t + 1));
  };

  // Redraw whenever anything drawn changes (React re-renders the editor for
  // each of these). Layout effect, so the canvas and SVG layer stay in step.
  useLayoutEffect(() => {
    latest.current = props;
    draw();
  });

  if (!viewportSize) return null;
  const fgStyle = {
    mixBlendMode: blendMode && blendMode !== 'normal' && !props.outline ? blendMode : undefined,
  };
  return (
    <>
      <canvas ref={bgRef} className={styles.layerCanvas} style={{ width: viewportSize.width, height: viewportSize.height }} />
      <canvas ref={fgRef} className={styles.layerCanvas} style={{ width: viewportSize.width, height: viewportSize.height, ...fgStyle }} />
      <canvas ref={fxRef} className={styles.layerCanvas} style={{ width: viewportSize.width, height: viewportSize.height, display: 'none' }} />
    </>
  );
}
