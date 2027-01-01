// Turns an export SVG into the part map the treatment engine reads.
//
//   const map = await buildPartMap(svgEl, { width, height, background: '#0d0221' });
//   const F = build(map.art, map.w, map.h, map.id, hideBackgroundMatches);
//   const rgba = render(F, stack);
//
// Each distinct fill is drawn as a flat, un-antialiased index colour, then
// touching pixels of one fill are joined into numbered parts (0 = background).

const PAINTED = 'path,rect,circle,ellipse,polygon,polyline,line';

const paintOf = (el, prop) => {
  for (let n = el; n && n.getAttribute; n = n.parentNode) {
    const v = n.style?.getPropertyValue?.(prop) || n.getAttribute(prop);
    if (v && v !== 'inherit') return v.trim().toLowerCase();
  }
  return prop === 'fill' ? '#000000' : 'none';
};
const isNone = (v) => !v || v === 'none' || v === 'transparent';

let probe = null;
// Any CSS colour → #rrggbb (null for gradients and patterns).
function toHex(colour) {
  if (/^#[0-9a-f]{6}$/.test(colour)) return colour;
  if (colour.startsWith('url(')) return null;
  probe ??= document.createElement('canvas').getContext('2d');
  probe.fillStyle = '#000000';
  probe.fillStyle = colour;
  return /^#/.test(probe.fillStyle) ? probe.fillStyle : null;
}

// Spread the indexes out so a stray blended pixel can't pass for a real one.
const STEP = 8;
const encode = (i) => `rgb(${(i % 32) * STEP},${(Math.floor(i / 32) % 32) * STEP},${(Math.floor(i / 1024) % 32) * STEP})`;

export async function buildPartMap(svgEl, { width, height, background }) {
  const svg = svgEl.cloneNode(true);
  const bg = toHex(background.toLowerCase()) ?? '#ffffff';
  const colours = [bg];
  const unsupported = new Set();
  // From 1, so a shape painted in the background colour still gets its own index.
  const indexes = new Map();
  const indexOf = (hex) => { if (!indexes.has(hex)) indexes.set(hex, colours.push(hex) - 1); return indexes.get(hex); };
  // Read every colour first: children can inherit from groups changed below.
  // The artboard's own rect and the background image's tint aren't parts.
  for (const r of [...svg.querySelectorAll('rect')]) {
    if (r.parentNode === svg) r.remove();
    else if (!r.closest('mask') && toHex(paintOf(r, 'fill')) === bg && !r.closest('[data-layer="shapes"],#Shapes')) r.remove();
  }
  // Cutout's mask works by its own black and white, so it keeps them.
  for (const el of svg.querySelectorAll('mask *')) el.setAttribute('shape-rendering', 'crispEdges');
  const jobs = [...svg.querySelectorAll(PAINTED)].filter((el) => !el.closest('mask')).map((el) => ({ el, fill: paintOf(el, 'fill'), stroke: paintOf(el, 'stroke') }));
  for (const { el, fill, stroke } of jobs) {
    for (const [prop, value] of [['fill', fill], ['stroke', stroke]]) {
      el.style?.removeProperty?.(prop);
      if (isNone(value)) { el.setAttribute(prop, 'none'); continue; }
      const hex = toHex(value);
      if (!hex) { unsupported.add(value); el.setAttribute(prop, 'none'); continue; }
      el.setAttribute(prop, encode(indexOf(hex)));
    }
    el.setAttribute('shape-rendering', 'crispEdges');
  }
  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    for (const a of ['opacity', 'fill-opacity', 'stroke-opacity', 'filter']) { el.removeAttribute(a); el.style?.removeProperty?.(a); }
    el.style?.removeProperty?.('mix-blend-mode');
  }
  for (const im of [...svg.querySelectorAll('image')]) { unsupported.add('image'); im.remove(); }
  // Text boxes can't be read back from a canvas.
  for (const fo of [...svg.querySelectorAll('foreignObject')]) { unsupported.add('text'); fo.remove(); }
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('width', width); svg.setAttribute('height', height);

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  let data;
  try {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = width; c.height = height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = encode(0); ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    data = ctx.getImageData(0, 0, width, height).data;
  } finally { URL.revokeObjectURL(url); }
  return { ...labelParts(data, width, height, colours, 30 * (Math.max(width, height) / 1400) ** 2), unsupported: [...unsupported] };
}

// Pure: index pixels → { art, id, w, h }. Kept apart so it can be unit-tested.
export function labelParts(data, w, h, colours, minPixels = 30) {
  const N = w * h, flat = new Uint16Array(N), id = new Uint16Array(N), queue = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    const r = data[i * 4] / STEP, g = data[i * 4 + 1] / STEP, b = data[i * 4 + 2] / STEP;
    const k = r + g * 32 + b * 1024;
    flat[i] = Number.isInteger(r) && Number.isInteger(g) && Number.isInteger(b) && k < colours.length ? k : 65535;
  }
  // Blended or unknown pixels (the soft edge between radial repeat's copies)
  // take the colour of a solid pixel beside them, a shape's before the
  // background's, so a row of them doesn't cut through the shapes it crosses.
  const blended = [];
  for (let i = 0; i < N; i++) if (flat[i] === 65535) blended.push(i);
  const solid = blended.map((i) => {
    const x = i % w; let found = 65535;
    for (const j of [x ? i - 1 : -1, i - w, x < w - 1 ? i + 1 : -1, i + w]) {
      if (j < 0 || j >= N || flat[j] === 65535) continue;
      if (flat[j]) return flat[j];
      found = 0;
    }
    return found;
  });
  blended.forEach((i, n) => { flat[i] = solid[n]; });
  for (const i of blended) if (flat[i] === 65535) flat[i] = i % w && flat[i - 1] !== 65535 ? flat[i - 1] : i >= w && flat[i - w] !== 65535 ? flat[i - w] : 0;
  const cols = [], hid = [], specks = [], seen = new Uint8Array(N);
  for (let s = 0; s < N; s++) {
    if (seen[s]) continue;
    const colour = flat[s]; let a = 0, b = 0; queue[b++] = s; seen[s] = 1;
    while (a < b) {
      const i = queue[a++], x = i % w;
      if (x && !seen[i - 1] && flat[i - 1] === colour) { seen[i - 1] = 1; queue[b++] = i - 1; }
      if (x < w - 1 && !seen[i + 1] && flat[i + 1] === colour) { seen[i + 1] = 1; queue[b++] = i + 1; }
      if (i >= w && !seen[i - w] && flat[i - w] === colour) { seen[i - w] = 1; queue[b++] = i - w; }
      if (i < N - w && !seen[i + w] && flat[i + w] === colour) { seen[i + w] = 1; queue[b++] = i + w; }
    }
    // A speck joins whatever is around it, so it leaves no pinhole.
    if (b < minPixels) { specks.push(queue.slice(0, b)); continue; }
    if (!colour || cols.length >= 65534) continue;
    if (colours[colour] === colours[0]) hid.push(cols.length); // matches the background
    cols.push(colours[colour]);
    for (let q = 0; q < b; q++) id[queue[q]] = cols.length;
  }
  const speck = new Uint8Array(specks.length && N);
  for (const q of specks) for (const i of q) speck[i] = 1;
  for (const q of specks) {
    const votes = new Map();
    for (const i of q) {
      const x = i % w;
      for (const j of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < N - w ? i + w : i]) if (!speck[j]) votes.set(id[j], (votes.get(id[j]) ?? 0) + 1);
    }
    const most = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    for (const i of q) { id[i] = most; speck[i] = 0; }
  }
  return { art: { bg: colours[0], cols, hid }, id, w, h };
}
