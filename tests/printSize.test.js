import { describe, it, expect } from 'vitest';
import { formatPrinted, highestDpi, printedSize, withDpi } from '../src/utils/printSize';

const A4 = { width: 595, height: 842 };
const px = (p, dpi) => [p.width, p.height].map(v => Math.round(v * dpi));

describe('printed size', () => {
  it('is the artboard\'s own size, a paper size or a typed width', () => {
    expect(formatPrinted(printedSize(A4, 'artboard'), 'mm')).toBe('210 × 297 mm');
    expect(formatPrinted(printedSize(A4, 'a2'), 'mm')).toBe('420 × 594 mm');
    expect(formatPrinted(printedSize(A4, 'custom', 10), 'in')).toBe('10 × 14.15 in');
    expect(px(printedSize(A4, 'artboard'), 300)).toEqual([2479, 3508]);
  });

  it('fits inside the paper, turned to match, without stretching', () => {
    expect(formatPrinted(printedSize({ width: 500, height: 500 }, 'a2'), 'mm')).toBe('420 × 420 mm');
    expect(formatPrinted(printedSize({ width: 842, height: 595 }, 'a3'), 'mm')).toBe('420 × 297 mm');
  });

  it('suggests the highest DPI that fits', () => {
    const at = (size) => highestDpi(printedSize(A4, size), 8400);
    expect(['a4', 'a3', 'a2', 'a1', 'a0'].map(at)).toEqual([600, 300, 300, 250, 150]);
    expect(highestDpi(printedSize(A4, 'custom', 100), 8400)).toBeUndefined();
  });
});

describe('withDpi', () => {
  it('adds a pHYs chunk after a PNG\'s header', async () => {
    const png = new Uint8Array(40).map((_, i) => i);
    png.set([0x89, 0x50, 0x4e, 0x47]);
    const out = new Uint8Array(await (await withDpi(new Blob([png]), 300)).arrayBuffer());
    expect(out.length).toBe(61);
    // 11,811 px a metre, with the checksum other software writes for it
    expect([...out.slice(33, 54)]).toEqual([0, 0, 0, 9, 112, 72, 89, 115, 0, 0, 46, 35, 0, 0, 46, 35, 1, 120, 165, 63, 118]);
    expect([...out.slice(54)]).toEqual([...png.slice(33)]);
  });

  it('sets a JPEG\'s density, and leaves files alone without a DPI', async () => {
    const jpeg = new Uint8Array(40);
    jpeg.set([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1]);
    const blob = new Blob([jpeg]);
    const out = new Uint8Array(await (await withDpi(blob, 300)).arrayBuffer());
    expect(out.length).toBe(40);
    expect([...out.slice(13, 18)]).toEqual([1, 1, 44, 1, 44]);
    expect(await withDpi(blob, undefined)).toBe(blob);
  });
});
