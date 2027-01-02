// Print export: paper sizes, and the DPI written into PNG and JPEG files so
// other software opens them at their printed size. Artboards are in points.

const MM_PER_IN = 25.4;

export const PAPERS = [
  { key: 'a5', label: 'A5', w: 148, h: 210 },
  { key: 'a4', label: 'A4', w: 210, h: 297 },
  { key: 'a3', label: 'A3', w: 297, h: 420 },
  { key: 'a2', label: 'A2', w: 420, h: 594 },
  { key: 'a1', label: 'A1', w: 594, h: 841 },
  { key: 'a0', label: 'A0', w: 841, h: 1189 },
  { key: 'letter', label: 'US Letter', w: 215.9, h: 279.4 },
  { key: 'tabloid', label: 'US Tabloid', w: 279.4, h: 431.8 },
];
export const DPIS = [150, 200, 250, 300, 600];

// Printed size in inches, keeping the artboard's proportions. size: 'artboard',
// 'custom' (width, in inches) or a paper's key, turned to match the artboard.
export function printedSize(art, size, width) {
  let k = 1 / 72;
  if (size === 'custom') k = width / art.width;
  const paper = PAPERS.find(p => p.key === size);
  if (paper) {
    const [w, h] = art.width > art.height ? [paper.h, paper.w] : [paper.w, paper.h];
    k = Math.min(w / art.width, h / art.height) / MM_PER_IN;
  }
  return { width: art.width * k, height: art.height * k };
}

// The highest choice of DPI that keeps both sides within `limit` px, if any.
export const highestDpi = (printed, limit) =>
  DPIS.findLast(d => Math.round(Math.max(printed.width, printed.height) * d) <= limit);

export function formatPrinted({ width, height }, unit) {
  const n = (v) => +(unit === 'in' ? v.toFixed(2) : (v * MM_PER_IN).toFixed(0));
  return `${n(width)} × ${n(height)} ${unit}`;
}

function crc32(bytes) {
  let c = ~0;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

// The same image with its DPI set: a pHYs chunk in a PNG, the JFIF header in a
// JPEG. Canvas always writes a plain header, so those are the only cases.
export async function withDpi(blob, dpi) {
  if (!dpi) return blob;
  const head = new Uint8Array(await blob.slice(0, 33).arrayBuffer());
  if (head[0] === 0x89 && head[1] === 0x50) {
    const chunk = new Uint8Array(21), view = new DataView(chunk.buffer);
    const perMetre = Math.round(dpi / 0.0254);
    view.setUint32(0, 9);
    chunk.set([0x70, 0x48, 0x59, 0x73], 4); // pHYs
    view.setUint32(8, perMetre);
    view.setUint32(12, perMetre);
    chunk[16] = 1; // per metre
    view.setUint32(17, crc32(chunk.subarray(4, 17)));
    return new Blob([head, chunk, blob.slice(33)], { type: blob.type }); // after IHDR
  }
  if (head[0] === 0xff && head[1] === 0xd8 && head[3] === 0xe0 && head[6] === 0x4a) {
    head.set([1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255], 13);
    return new Blob([head, blob.slice(33)], { type: blob.type });
  }
  return blob;
}
