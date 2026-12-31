import { getShapeModel } from './shapeModel';

// Image colour mode: each paintable part of a shape takes the average image
// colour at its anchor points, exactly as export (colorizeSvgByImage)
// samples it. Shared by the canvas and the colour-tolerance remap.

const cache = new WeakMap();  // block → { pixels, remap, colours }

const toHex = (r, g, b) => `#${[r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

export function imageColoursFor(block, model, box, pixels, remap = null) {
  const hit = cache.get(block);
  if (hit && hit.pixels === pixels && hit.remap === remap && hit.x === box.x && hit.y === box.y && hit.w === box.w) return hit.colours;
  const { data, width, height, scaleX = 1, scaleY = 1 } = pixels;
  const [vbX, vbY, vbW, vbH] = model.vb;
  const s = Math.min(box.w / vbW, box.h / vbH);
  const ox = box.x + (box.w - vbW * s) / 2 - vbX * s;
  const oy = box.y + (box.h - vbH * s) / 2 - vbY * s;
  const colours = model.elements.map(el => {
    if (!el.paintable || !el.pts.length) return el.fixed && remap ? (remap[el.fixed] ?? el.fixed) : el.fixed;
    let r = 0, g = 0, b = 0;
    for (const [x, y] of el.pts) {
      const px = Math.max(0, Math.min(Math.round((ox + x * s) * scaleX), width - 1));
      const py = Math.max(0, Math.min(Math.round((oy + y * s) * scaleY), height - 1));
      const i = (py * width + px) * 4;
      r += data[i]; g += data[i + 1]; b += data[i + 2];
    }
    const n = el.pts.length;
    const hex = toHex(r / n, g / n, b / n);
    return remap ? (remap[hex] ?? hex) : hex;
  });
  cache.set(block, { pixels, remap, x: box.x, y: box.y, w: box.w, colours });
  return colours;
}

const boxOf = (b, { cellSize, gridOriginX, gridOriginY }) => ({
  x: gridOriginX + b.gridCol * cellSize, y: gridOriginY + b.gridRow * cellSize, w: b.cols * cellSize, h: b.rows * cellSize,
});

// One shape's colours, in drawing order: its background's, then each layer's.
export function blockImageColours(block, grid, pixels, remap) {
  const model = getShapeModel(block.svgContent);
  return model && imageColoursFor(block, model, boxOf(block, grid), pixels, remap);
}

// Every colour the image gives the placed shapes, for buildColourRemap.
export function sampledColours(blocks, grid, pixels) {
  if (!grid || !pixels) return [];
  return blocks.flatMap(b => {
    const model = b.type || b.hidden ? null : getShapeModel(b.svgContent);
    if (!model) return [];
    const colours = imageColoursFor(b, model, boxOf(b, grid), pixels);
    return colours.filter((c, i) => c && model.elements[i].paintable && model.elements[i].pts.length);
  });
}
