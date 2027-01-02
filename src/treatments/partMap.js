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

// Specks smaller than this join whatever is around them.
const minPixelsAt = (side) => 30 * (side / 1400) ** 2;

export async function buildPartMap(svgEl, { width, height, background }) {
  const art = await readArtwork(svgEl, { width, height, background });
  return { ...labelParts(art.rows(0, height), width, height, art.colours, art.minPixels), unsupported: art.unsupported };
}

// The artwork ready to be read at one size, in bands of rows if it's large:
// rows(y0, count) gives their index pixels (RGBA).
export async function readArtwork(svgEl, { width, height, background }) {
  const svg = svgEl.cloneNode(true);
  for (const el of [...svg.querySelectorAll('[data-mark]')]) el.remove(); // notes for outlines.js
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
  const img = new Image(); img.src = url;
  try { await img.decode(); } finally { URL.revokeObjectURL(url); }
  return {
    colours, unsupported: [...unsupported], minPixels: minPixelsAt(Math.max(width, height)),
    rows(y0, count) {
      const c = document.createElement('canvas'); c.width = width; c.height = count;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = encode(0); ctx.fillRect(0, 0, width, count);
      ctx.drawImage(img, 0, -y0, width, height);
      return ctx.getImageData(0, 0, width, count).data;
    },
  };
}

// Index pixels → each pixel's colour index.
function flatten(data, w, h, colours) {
  const N = w * h, flat = new Uint16Array(N);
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
  return flat;
}

// Calls each(pixels, count, colour) for every area of touching pixels of one
// colour. `pixels` is reused, so copy what's kept.
function eachArea(flat, w, h, each) {
  const N = w * h, queue = new Int32Array(N), seen = new Uint8Array(N);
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
    each(queue, b, colour);
  }
}

const mostVotes = (votes) => [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];

// A speck joins whatever is around it, so it leaves no pinhole.
function joinSpecks(specks, id, w, h) {
  const N = w * h, speck = new Uint8Array(specks.length && N);
  for (const q of specks) for (const i of q) speck[i] = 1;
  for (const q of specks) {
    const votes = new Map();
    for (const i of q) {
      const x = i % w;
      for (const j of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < N - w ? i + w : i]) if (!speck[j]) votes.set(id[j], (votes.get(id[j]) ?? 0) + 1);
    }
    const most = mostVotes(votes) ?? 0;
    for (const i of q) { id[i] = most; speck[i] = 0; }
  }
}

// Pure: index pixels → { art, id, w, h }. Kept apart so it can be unit-tested.
export function labelParts(data, w, h, colours, minPixels = 30) {
  const flat = flatten(data, w, h, colours), id = new Uint16Array(w * h);
  const cols = [], hid = [], specks = [];
  eachArea(flat, w, h, (pixels, count, colour) => {
    if (count < minPixels) { specks.push(pixels.slice(0, count)); return; }
    if (!colour || cols.length >= 65534) return;
    if (colours[colour] === colours[0]) hid.push(cols.length); // matches the background
    cols.push(colours[colour]);
    for (let q = 0; q < count; q++) id[pixels[q]] = cols.length;
  });
  joinSpecks(specks, id, w, h);
  return { art: { bg: colours[0], cols, hid }, id, w, h };
}

// Part numbers for one band of a large image (rows y0 to y0 + h of ht), the
// same as in `low`, a small part map of the whole page: each area takes the
// number of the part it lies over there.
export function labelSection(data, w, h, colours, minPixels, low, { y0, ht }) {
  const flat = flatten(data, w, h, colours), id = new Uint16Array(w * h), specks = [];
  const k = low.w / w, kY = low.h / ht;
  eachArea(flat, w, h, (pixels, count, colour) => {
    // An area cut off by the band's edge may be bigger than it looks.
    const cut = (y0 && pixels[0] < w) || (y0 + h < ht && pixels.subarray(0, count).some((i) => i >= (h - 1) * w));
    if (count < minPixels && !cut) { specks.push(pixels.slice(0, count)); return; }
    if (!colour) return;
    const vote = (reach) => {
      const votes = new Map(), step = Math.max(1, count >> 11);
      for (let q = 0; q < count; q += step) {
        const X = Math.floor((pixels[q] % w + 0.5) * k), Y = Math.floor((Math.floor(pixels[q] / w) + y0 + 0.5) * kY);
        for (let y = Math.max(0, Y - reach); y <= Math.min(low.h - 1, Y + reach); y++) for (let x = Math.max(0, X - reach); x <= Math.min(low.w - 1, X + reach); x++) {
          const part = low.id[y * low.w + x];
          if (part && low.art.cols[part - 1] === colours[colour]) votes.set(part, (votes.get(part) ?? 0) + 1);
        }
      }
      return mostVotes(votes);
    };
    const part = vote(0) ?? vote(3); // thin slivers can fall between the small map's pixels
    if (!part) { specks.push(pixels.slice(0, count)); return; }
    for (let q = 0; q < count; q++) id[pixels[q]] = part;
  });
  joinSpecks(specks, id, w, h);
  return id;
}
