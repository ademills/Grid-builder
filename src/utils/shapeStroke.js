// Shape outlines (5.9) for Grid Pattern shapes: a document-wide outline plus
// per-shape overrides. Width is a percentage of one grid cell, so outlines
// scale with the grid. Align: 'centre' straddles the edge, 'inside' stays
// within the shape, 'outside' sits around it (a sticker look). With fill
// off, shapes are drawn as outlines only (line art), always centred.
// Joined shapes (shapes/merge.js) share their edges, so there the line sits on
// one side of each edge: outside is the side of the colour covering more.
//
// Document: shapeStroke = { enabled, width, hex, swatch, align, join, fill }
// Block:    stroke = undefined (the document's) | { off: true } | { width?, hex?, swatch?, align?, join? }

export const ALIGNS = ['inside', 'centre', 'outside'];
export const JOINS = [
  { key: 'round', label: 'Round' }, { key: 'miter', label: 'Sharp' }, { key: 'bevel', label: 'Bevel' },
];
// Sharp corners tighter than about 29° are bevelled, or their points would
// shoot off. The canvas and SVG default to different limits, so both are told.
export const MITER_LIMIT = 4;

// The outline a block is drawn with — { width (fraction of a cell), colour,
// align, join, fill } — or null for none.
export function resolveShapeStroke(block, doc, swatchMap = {}) {
  const own = block.stroke;
  if (own?.off) return null;
  const s = own ? { ...doc, enabled: true, ...own } : doc;
  if (!s?.enabled || !(s.width > 0)) return null;
  const fill = doc?.fill !== false;
  return {
    width: s.width / 100,
    colour: (s.swatch && swatchMap[s.swatch]) || s.hex || '#000000',
    align: fill && ALIGNS.includes(s.align) ? s.align : 'centre',
    join: JOINS.some(j => j.key === s.join) ? s.join : 'round',
    fill,
  };
}

// SVG attributes for one exported element of a shape whose outline is
// `stroke`: `unitWidth` is one cell in export units, `scale` the shape's fit
// (export units per shape unit). An inside outline also needs a clip path.
export function strokeAttributes(stroke, unitWidth, scale) {
  const attrs = {};
  if (!stroke.fill) attrs.fill = 'none';
  const w = (stroke.width * unitWidth) / scale;
  attrs.stroke = stroke.colour;
  attrs['stroke-width'] = String(+(stroke.align === 'centre' ? w : w * 2).toFixed(3));
  attrs['stroke-linejoin'] = stroke.join ?? 'round';
  if (stroke.join === 'miter') attrs['stroke-miterlimit'] = String(MITER_LIMIT);
  if (stroke.align === 'outside') attrs['paint-order'] = 'stroke';
  return attrs;
}
