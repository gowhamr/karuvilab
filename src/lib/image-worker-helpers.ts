/**
 * Pure, zero-dependency image worker geometry and perceptual hashing helpers.
 * Shared between src/workers/karuvi.worker.ts and Node/Vitest unit tests.
 */

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SpriteSheetLayout {
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  cols: number;
  rows: number;
  gap: number;
  positions: Array<{ x: number; y: number }>;
}

/**
 * Computes a 64-bit difference hash (dHash) from a 9x8 RGBA image buffer.
 * Uses Rec. 709 luminance so grayscale comparisons are perceptually weighted.
 * Returns a 16-character lowercase hexadecimal string.
 */
export function computeDHashFrom9x8Rgba(rgba: Uint8ClampedArray | Uint8Array): string {
  const expectedBytes = 9 * 8 * 4;
  if (rgba.byteLength < expectedBytes) {
    throw new Error(`Expected at least ${expectedBytes} RGBA bytes for 9x8 dHash, got ${rgba.byteLength}.`);
  }

  const luma = new Float64Array(9 * 8);
  for (let i = 0; i < 9 * 8; i++) {
    const off = i * 4;
    const r = rgba[off]!;
    const g = rgba[off + 1]!;
    const b = rgba[off + 2]!;
    luma[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // Pack 64 gradient bits (8 rows x 8 horizontal comparisons) into 16 hex nibbles.
  let hex = '';
  let nibble = 0;
  let bitCount = 0;
  for (let y = 0; y < 8; y++) {
    const rowOff = y * 9;
    for (let x = 0; x < 8; x++) {
      const bit = luma[rowOff + x]! < luma[rowOff + x + 1]! ? 1 : 0;
      nibble = (nibble << 1) | bit;
      bitCount++;
      if (bitCount === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bitCount = 0;
      }
    }
  }
  return hex;
}

/**
 * Computes a 64-bit dHash from an arbitrary-size RGBA buffer via nearest-neighbor
 * grid sampling into 9x8 (useful for direct Node/Vitest evaluation without Canvas).
 */
export function computeDHashFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): string {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error(`Invalid image dimensions for dHash: ${width}x${height}.`);
  }
  if (rgba.byteLength < width * height * 4) {
    throw new Error(`RGBA buffer too small for ${width}x${height} image.`);
  }

  const grid = new Uint8ClampedArray(9 * 8 * 4);
  for (let gy = 0; gy < 8; gy++) {
    const syStart = Math.floor((gy * height) / 8);
    const syEnd = Math.max(syStart + 1, Math.floor(((gy + 1) * height) / 8));
    for (let gx = 0; gx < 9; gx++) {
      const sxStart = Math.floor((gx * width) / 9);
      const sxEnd = Math.max(sxStart + 1, Math.floor(((gx + 1) * width) / 9));

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let count = 0;
      for (let y = syStart; y < Math.min(syEnd, height); y++) {
        for (let x = sxStart; x < Math.min(sxEnd, width); x++) {
          const off = (y * width + x) * 4;
          rSum += rgba[off]!;
          gSum += rgba[off + 1]!;
          bSum += rgba[off + 2]!;
          count++;
        }
      }
      const dstOff = (gy * 9 + gx) * 4;
      grid[dstOff] = Math.round(rSum / count);
      grid[dstOff + 1] = Math.round(gSum / count);
      grid[dstOff + 2] = Math.round(bSum / count);
      grid[dstOff + 3] = 255;
    }
  }
  return computeDHashFrom9x8Rgba(grid);
}

/**
 * Computes Hamming distance between two equal-length hexadecimal hash strings.
 */
export function hammingDistanceHex(hashA: string, hashB: string): number {
  const a = hashA.trim().toLowerCase();
  const b = hashB.trim().toLowerCase();
  if (a.length !== b.length || a.length === 0 || !/^[0-9a-f]+$/.test(a) || !/^[0-9a-f]+$/.test(b)) {
    throw new Error('Hamming distance requires two equal-length non-empty hex strings.');
  }
  let distance = 0;
  for (let i = 0; i < a.length; i++) {
    let diff = parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16);
    while (diff > 0) {
      distance += diff & 1;
      diff >>>= 1;
    }
  }
  return distance;
}

/**
 * Computes a bounded center-crop rectangle clamped to source image dimensions.
 */
export function computeCenterCropRect(
  srcWidth: number,
  srcHeight: number,
  targetWidth: number,
  targetHeight: number
): CropRect {
  if (!Number.isFinite(srcWidth) || !Number.isFinite(srcHeight) || srcWidth <= 0 || srcHeight <= 0) {
    throw new Error(`Invalid source dimensions: ${srcWidth}x${srcHeight}.`);
  }
  if (!Number.isFinite(targetWidth) || !Number.isFinite(targetHeight) || targetWidth <= 0 || targetHeight <= 0) {
    throw new Error(`Invalid crop dimensions: ${targetWidth}x${targetHeight}.`);
  }
  const safeSrcW = Math.floor(srcWidth);
  const safeSrcH = Math.floor(srcHeight);
  const width = Math.max(1, Math.min(safeSrcW, Math.floor(targetWidth)));
  const height = Math.max(1, Math.min(safeSrcH, Math.floor(targetHeight)));
  const x = Math.floor((safeSrcW - width) / 2);
  const y = Math.floor((safeSrcH - height) / 2);
  return { x, y, width, height };
}

/**
 * Computes output dimensions after rotating by a multiple of 90 degrees.
 */
export function computeRotatedDimensions(
  width: number,
  height: number,
  quarterTurns: number = 1
): { width: number; height: number } {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error(`Invalid dimensions for rotation: ${width}x${height}.`);
  }
  const norm = ((Math.trunc(quarterTurns) % 4) + 4) % 4;
  return norm % 2 === 1 ? { width: height, height: width } : { width, height };
}

/**
 * Computes layout coordinates for a sprite/contact sheet grid.
 */
export function computeSpriteSheetLayout(
  tileWidth: number,
  tileHeight: number,
  cols: number = 2,
  rows: number = 2,
  gap: number = 0
): SpriteSheetLayout {
  if (!Number.isInteger(tileWidth) || !Number.isInteger(tileHeight) || tileWidth <= 0 || tileHeight <= 0) {
    throw new Error(`Invalid sprite tile dimensions: ${tileWidth}x${tileHeight}.`);
  }
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols <= 0 || rows <= 0) {
    throw new Error(`Invalid sprite grid dimensions: ${cols}x${rows}.`);
  }
  const safeGap = Number.isInteger(gap) && gap >= 0 ? gap : 0;
  const positions: Array<{ x: number; y: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      positions.push({
        x: c * (tileWidth + safeGap),
        y: r * (tileHeight + safeGap),
      });
    }
  }
  return {
    width: cols * tileWidth + (cols - 1) * safeGap,
    height: rows * tileHeight + (rows - 1) * safeGap,
    tileWidth,
    tileHeight,
    cols,
    rows,
    gap: safeGap,
    positions,
  };
}
