import { describe, it, expect } from 'vitest';
import {
  computeCenterCropRect,
  computeDHashFrom9x8Rgba,
  computeDHashFromRgba,
  computeRotatedDimensions,
  computeSpriteSheetLayout,
  hammingDistanceHex,
} from '@/src/lib/image-worker-helpers';

function makeHorizontalGradient(width: number, height: number, reversed = false): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const val = reversed ? Math.round(((width - 1 - x) / Math.max(1, width - 1)) * 255) : Math.round((x / Math.max(1, width - 1)) * 255);
      const off = (y * width + x) * 4;
      data[off] = val;
      data[off + 1] = val;
      data[off + 2] = val;
      data[off + 3] = 255;
    }
  }
  return data;
}

describe('image-worker-helpers', () => {
  it('computes deterministic 64-bit dHash for gradients and maximal Hamming distance on horizontal reversal', () => {
    const asc = makeHorizontalGradient(9, 8, false);
    const desc = makeHorizontalGradient(9, 8, true);

    const hashAsc = computeDHashFrom9x8Rgba(asc);
    const hashDesc = computeDHashFrom9x8Rgba(desc);

    expect(hashAsc).toBe('ffffffffffffffff');
    expect(hashDesc).toBe('0000000000000000');
    expect(hammingDistanceHex(hashAsc, hashAsc)).toBe(0);
    expect(hammingDistanceHex(hashAsc, hashDesc)).toBe(64);
  });

  it('downsamples arbitrary-size RGBA images for dHash and rejects invalid inputs', () => {
    const imgA = makeHorizontalGradient(36, 24, false);
    const imgB = makeHorizontalGradient(18, 12, false);
    expect(computeDHashFromRgba(imgA, 36, 24)).toBe(computeDHashFromRgba(imgB, 18, 12));

    expect(() => computeDHashFrom9x8Rgba(new Uint8ClampedArray(16))).toThrow(/RGBA bytes/);
    expect(() => computeDHashFromRgba(new Uint8ClampedArray(16), 0, 10)).toThrow(/Invalid image dimensions/);
    expect(() => hammingDistanceHex('fff', 'ffff')).toThrow(/equal-length/);
  });

  it('computes clamped center-crop rectangles accurately', () => {
    expect(computeCenterCropRect(1000, 800, 400, 200)).toEqual({ x: 300, y: 300, width: 400, height: 200 });
    // Oversized crop clamps cleanly to source bounds
    expect(computeCenterCropRect(300, 200, 500, 500)).toEqual({ x: 0, y: 0, width: 300, height: 200 });
    expect(() => computeCenterCropRect(0, 200, 100, 100)).toThrow(/Invalid source dimensions/);
    expect(() => computeCenterCropRect(200, 200, -1, 100)).toThrow(/Invalid crop dimensions/);
  });

  it('computes rotated dimensions and sprite-sheet layout coordinates', () => {
    expect(computeRotatedDimensions(800, 600, 1)).toEqual({ width: 600, height: 800 });
    expect(computeRotatedDimensions(800, 600, 2)).toEqual({ width: 800, height: 600 });
    expect(computeRotatedDimensions(800, 600, -1)).toEqual({ width: 600, height: 800 });

    const layout = computeSpriteSheetLayout(128, 64, 2, 2, 4);
    expect(layout.width).toBe(260);
    expect(layout.height).toBe(132);
    expect(layout.positions).toEqual([
      { x: 0, y: 0 },
      { x: 132, y: 0 },
      { x: 0, y: 68 },
      { x: 132, y: 68 },
    ]);
    expect(() => computeSpriteSheetLayout(0, 64)).toThrow(/Invalid sprite tile dimensions/);
  });
});
