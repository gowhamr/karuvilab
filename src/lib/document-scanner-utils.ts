/**
 * Pure TypeScript Document & Book Scanner Image Processing Engine.
 * Zero external dependencies — runs inside Web Workers (OffscreenCanvas)
 * or main-thread Canvas fallback, and is directly unit-testable in Node/jsdom.
 */

export type ScanMode = "document" | "book";
export type BookReadingOrder = "ltr" | "rtl";
export type ScanFilter = "original" | "magic" | "grayscale" | "bw";

export interface NormalizedPoint {
  x: number; // 0..1
  y: number; // 0..1
}

/** [TopLeft, TopRight, BottomRight, BottomLeft] in normalized 0..1 coordinates */
export type QuadCorners = [
  NormalizedPoint,
  NormalizedPoint,
  NormalizedPoint,
  NormalizedPoint,
];

export interface ScanProcessOptions {
  mode?: ScanMode;
  readingOrder?: BookReadingOrder;
  bookSplitRatio?: number; // 0.35..0.65 (default 0.5)
  corners?: QuadCorners;
  deskewAngleDeg?: number; // -15..+15
  autoDeskew?: boolean;
  filter?: ScanFilter;
  maxDimension?: number;
}

export interface ProcessedScanRgbaPage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export const FULL_FRAME_CORNERS: QuadCorners = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export const DEFAULT_SCAN_CORNERS: QuadCorners = [
  { x: 0.06, y: 0.06 },
  { x: 0.94, y: 0.06 },
  { x: 0.94, y: 0.94 },
  { x: 0.06, y: 0.94 },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem8x8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]!]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col]![col]!);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r]![col]!);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }

    if (maxVal < 1e-10) return null;

    if (pivotRow !== col) {
      const tmp = M[col]!;
      M[col] = M[pivotRow]!;
      M[pivotRow] = tmp;
    }

    const pivot = M[col]![col]!;
    for (let j = col; j <= n; j++) {
      M[col]![j] = M[col]![j]! / pivot;
    }

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r]![col]!;
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) {
        M[r]![j] = M[r]![j]! - factor * M[col]![j]!;
      }
    }
  }

  return M.map((row) => row[n]!);
}

/**
 * Computes a 3x3 planar homography matrix mapping `fromPts` (4 points) -> `toPts` (4 points).
 */
export function computeHomography(
  fromPts: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint],
  toPts: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint]
): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x, y } = fromPts[i]!;
    const { x: u, y: v } = toPts[i]!;

    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);

    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const h = solveLinearSystem8x8(A, b);
  if (!h) {
    return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  }
  return [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!, 1];
}

/**
 * Computes output pixel dimensions from a normalized quad on a source image,
 * capped at `maxDimension` to keep memory bounded on mobile devices.
 */
export function computeTargetDimensionsFromQuad(
  corners: QuadCorners,
  srcW: number,
  srcH: number,
  maxDimension: number = 2200
): { width: number; height: number } {
  const pts = corners.map((c) => ({
    x: clamp(c.x, 0, 1) * srcW,
    y: clamp(c.y, 0, 1) * srcH,
  }));

  const dist = (a: NormalizedPoint, b: NormalizedPoint) =>
    Math.hypot(a.x - b.x, a.y - b.y);

  const topW = dist(pts[0]!, pts[1]!);
  const botW = dist(pts[3]!, pts[2]!);
  const leftH = dist(pts[0]!, pts[3]!);
  const rightH = dist(pts[1]!, pts[2]!);

  let width = Math.max(32, Math.round((topW + botW) / 2));
  let height = Math.max(32, Math.round((leftH + rightH) / 2));

  const maxSide = Math.max(width, height);
  if (maxSide > maxDimension) {
    const scale = maxDimension / maxSide;
    width = Math.max(32, Math.round(width * scale));
    height = Math.max(32, Math.round(height * scale));
  }

  return { width, height };
}

/**
 * Checks whether a 4-point polygon is strictly convex and covers enough area.
 */
export function isValidConvexQuad(corners: QuadCorners): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const p0 = corners[i]!;
    const p1 = corners[(i + 1) % 4]!;
    const p2 = corners[(i + 2) % 4]!;
    const cross =
      (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
    if (Math.abs(cross) < 1e-6) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }

  // Shoelace area check (normalized 0..1)
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const p0 = corners[i]!;
    const p1 = corners[(i + 1) % 4]!;
    area += p0.x * p1.y - p1.x * p0.y;
  }
  area = Math.abs(area) / 2;
  return area >= 0.08;
}

/**
 * Heuristic document boundary detector using downsampled Sobel gradient projections.
 * Always returns a valid convex QuadCorners (falling back safely to DEFAULT_SCAN_CORNERS).
 */
export function detectDocumentQuadFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): QuadCorners {
  if (width < 16 || height < 16) return DEFAULT_SCAN_CORNERS;

  const targetSide = 128;
  const scale = Math.min(1, targetSide / Math.max(width, height));
  const dw = Math.max(16, Math.round(width * scale));
  const dh = Math.max(16, Math.round(height * scale));

  // Downsample to grayscale
  const gray = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(height - 1, Math.floor((y / dh) * height));
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(width - 1, Math.floor((x / dw) * width));
      const idx = (sy * width + sx) * 4;
      gray[y * dw + x] =
        0.299 * rgba[idx]! + 0.587 * rgba[idx + 1]! + 0.114 * rgba[idx + 2]!;
    }
  }

  // Compute Sobel gradient magnitude
  const grad = new Float32Array(dw * dh);
  let gradSum = 0;
  let gradCount = 0;
  for (let y = 1; y < dh - 1; y++) {
    for (let x = 1; x < dw - 1; x++) {
      const gx =
        -gray[(y - 1) * dw + (x - 1)]! +
        gray[(y - 1) * dw + (x + 1)]! -
        2 * gray[y * dw + (x - 1)]! +
        2 * gray[y * dw + (x + 1)]! -
        gray[(y + 1) * dw + (x - 1)]! +
        gray[(y + 1) * dw + (x + 1)]!;
      const gy =
        -gray[(y - 1) * dw + (x - 1)]! -
        2 * gray[(y - 1) * dw + x]! -
        gray[(y - 1) * dw + (x + 1)]! +
        gray[(y + 1) * dw + (x - 1)]! +
        2 * gray[(y + 1) * dw + x]! +
        gray[(y + 1) * dw + (x + 1)]!;
      const mag = Math.hypot(gx, gy);
      grad[y * dw + x] = mag;
      gradSum += mag;
      gradCount++;
    }
  }

  const threshold = Math.max(35, (gradSum / Math.max(1, gradCount)) * 2.1);

  // Locate extreme high-gradient corners in each quadrant
  const halfW = dw / 2;
  const halfH = dh / 2;
  let tl: NormalizedPoint | null = null;
  let tr: NormalizedPoint | null = null;
  let br: NormalizedPoint | null = null;
  let bl: NormalizedPoint | null = null;
  let tlScore = -Infinity;
  let trScore = -Infinity;
  let brScore = -Infinity;
  let blScore = -Infinity;

  for (let y = 2; y < dh - 2; y++) {
    for (let x = 2; x < dw - 2; x++) {
      if (grad[y * dw + x]! < threshold) continue;
      const nx = x / (dw - 1);
      const ny = y / (dh - 1);

      if (x < halfW && y < halfH) {
        const s = -nx - ny; // closest to (0,0)
        if (s > tlScore) {
          tlScore = s;
          tl = { x: nx, y: ny };
        }
      } else if (x >= halfW && y < halfH) {
        const s = nx - ny; // closest to (1,0)
        if (s > trScore) {
          trScore = s;
          tr = { x: nx, y: ny };
        }
      } else if (x >= halfW && y >= halfH) {
        const s = nx + ny; // closest to (1,1)
        if (s > brScore) {
          brScore = s;
          br = { x: nx, y: ny };
        }
      } else {
        const s = -nx + ny; // closest to (0,1)
        if (s > blScore) {
          blScore = s;
          bl = { x: nx, y: ny };
        }
      }
    }
  }

  if (tl && tr && br && bl) {
    const candidate: QuadCorners = [tl, tr, br, bl];
    if (isValidConvexQuad(candidate)) {
      return candidate;
    }
  }

  return DEFAULT_SCAN_CORNERS;
}

/**
 * Estimates dominant skew angle (-10..+10 degrees) via horizontal projection profile variance.
 * Higher row-sum variance corresponds to crisp horizontal text lines.
 */
export function estimateDeskewAngleFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): number {
  if (width < 32 || height < 32) return 0;

  const targetSide = 160;
  const scale = Math.min(1, targetSide / Math.max(width, height));
  const dw = Math.max(24, Math.round(width * scale));
  const dh = Math.max(24, Math.round(height * scale));

  // Inverted luminance (dark text -> high intensity)
  const ink = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(height - 1, Math.floor((y / dh) * height));
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(width - 1, Math.floor((x / dw) * width));
      const idx = (sy * width + sx) * 4;
      const lum =
        0.299 * rgba[idx]! + 0.587 * rgba[idx + 1]! + 0.114 * rgba[idx + 2]!;
      ink[y * dw + x] = 255 - lum;
    }
  }

  const cx = dw / 2;
  const cy = dh / 2;

  const scoreAngle = (deg: number): number => {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rowSums = new Float64Array(dh);

    for (let y = 0; y < dh; y++) {
      const dy = y - cy;
      let sum = 0;
      for (let x = 0; x < dw; x++) {
        const dx = x - cx;
        const sx = Math.round(cx + dx * cos + dy * sin);
        const sy = Math.round(cy - dx * sin + dy * cos);
        if (sx >= 0 && sx < dw && sy >= 0 && sy < dh) {
          sum += ink[sy * dw + sx]!;
        }
      }
      rowSums[y] = sum;
    }

    let mean = 0;
    for (let y = 0; y < dh; y++) mean += rowSums[y]!;
    mean /= dh;

    let variance = 0;
    for (let y = 0; y < dh; y++) {
      const diff = rowSums[y]! - mean;
      variance += diff * diff;
    }
    return variance / dh;
  };

  const zeroScore = scoreAngle(0);
  let bestDeg = 0;
  let bestScore = zeroScore;

  for (let deg = -10; deg <= 10; deg += 0.5) {
    if (deg === 0) continue;
    const s = scoreAngle(deg);
    if (s > bestScore) {
      bestScore = s;
      bestDeg = deg;
    }
  }

  // Only apply auto-deskew if improvement over 0° is meaningful (>3%)
  return bestScore > zeroScore * 1.03 ? bestDeg : 0;
}

/**
 * Warps a source RGBA buffer using 4 normalized corners (TL, TR, BR, BL)
 * and optional center deskew rotation in a single bilinear resampling pass.
 */
export function warpPerspectiveAndDeskewRgba(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  corners: QuadCorners,
  deskewAngleDeg: number,
  outW: number,
  outH: number
): Uint8ClampedArray {
  const dst = new Uint8ClampedArray(outW * outH * 4);

  const dstPts: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint] = [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 },
  ];
  const srcPts: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint] = [
    { x: clamp(corners[0].x, 0, 1) * (srcW - 1), y: clamp(corners[0].y, 0, 1) * (srcH - 1) },
    { x: clamp(corners[1].x, 0, 1) * (srcW - 1), y: clamp(corners[1].y, 0, 1) * (srcH - 1) },
    { x: clamp(corners[2].x, 0, 1) * (srcW - 1), y: clamp(corners[2].y, 0, 1) * (srcH - 1) },
    { x: clamp(corners[3].x, 0, 1) * (srcW - 1), y: clamp(corners[3].y, 0, 1) * (srcH - 1) },
  ];

  const H = computeHomography(dstPts, srcPts);
  const h0 = H[0]!, h1 = H[1]!, h2 = H[2]!;
  const h3 = H[3]!, h4 = H[4]!, h5 = H[5]!;
  const h6 = H[6]!, h7 = H[7]!, h8 = H[8]!;

  const rad = (-deskewAngleDeg * Math.PI) / 180;
  const hasDeskew = Math.abs(deskewAngleDeg) > 0.01;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = (outW - 1) / 2;
  const cy = (outH - 1) / 2;

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      let ux = x;
      let uy = y;
      if (hasDeskew) {
        const dx = x - cx;
        const dy = y - cy;
        ux = cx + dx * cos - dy * sin;
        uy = cy + dx * sin + dy * cos;
      }

      const denom = h6 * ux + h7 * uy + h8;
      const sx = (h0 * ux + h1 * uy + h2) / denom;
      const sy = (h3 * ux + h4 * uy + h5) / denom;
      const outIdx = (y * outW + x) * 4;

      if (sx < 0 || sy < 0 || sx > srcW - 1 || sy > srcH - 1) {
        // Fill out-of-bounds margins with clean paper white
        dst[outIdx] = 255;
        dst[outIdx + 1] = 255;
        dst[outIdx + 2] = 255;
        dst[outIdx + 3] = 255;
        continue;
      }

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const y1 = Math.min(srcH - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      dst[outIdx] = Math.round(
        src[i00]! * w00 + src[i10]! * w10 + src[i01]! * w01 + src[i11]! * w11
      );
      dst[outIdx + 1] = Math.round(
        src[i00 + 1]! * w00 + src[i10 + 1]! * w10 + src[i01 + 1]! * w01 + src[i11 + 1]! * w11
      );
      dst[outIdx + 2] = Math.round(
        src[i00 + 2]! * w00 + src[i10 + 2]! * w10 + src[i01 + 2]! * w01 + src[i11 + 2]! * w11
      );
      dst[outIdx + 3] = 255;
    }
  }

  return dst;
}

/**
 * Builds an O(W*H) integral image (summed-area table) of grayscale luminance.
 */
function buildLuminanceIntegral(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): { lum: Uint8Array; integral: Float64Array } {
  const lum = new Uint8Array(width * height);
  const integral = new Float64Array((width + 1) * (height + 1));
  const stride = width + 1;

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const l = Math.round(
        0.299 * rgba[idx]! + 0.587 * rgba[idx + 1]! + 0.114 * rgba[idx + 2]!
      );
      lum[y * width + x] = l;
      rowSum += l;
      integral[(y + 1) * stride + (x + 1)] =
        integral[y * stride + (x + 1)]! + rowSum;
    }
  }

  return { lum, integral };
}

function getBoxMean(
  integral: Float64Array,
  width: number,
  height: number,
  x: number,
  y: number,
  radius: number
): number {
  const x0 = Math.max(0, x - radius);
  const y0 = Math.max(0, y - radius);
  const x1 = Math.min(width - 1, x + radius);
  const y1 = Math.min(height - 1, y + radius);
  const stride = width + 1;
  const area = (x1 - x0 + 1) * (y1 - y0 + 1);
  const sum =
    integral[(y1 + 1) * stride + (x1 + 1)]! -
    integral[y0 * stride + (x1 + 1)]! -
    integral[(y1 + 1) * stride + x0]! +
    integral[y0 * stride + x0]!;
  return sum / area;
}

/**
 * Applies a scan enhancement filter ('original', 'magic', 'grayscale', 'bw') to an RGBA buffer.
 */
export function applyScanFilterToRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  filter: ScanFilter
): Uint8ClampedArray {
  if (filter === "original") {
    return new Uint8ClampedArray(rgba);
  }

  const out = new Uint8ClampedArray(rgba.length);
  const total = width * height;

  if (filter === "grayscale") {
    const lum = new Uint8Array(total);
    const hist = new Uint32Array(256);
    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const l = clamp(
        Math.round(0.299 * rgba[p]! + 0.587 * rgba[p + 1]! + 0.114 * rgba[p + 2]!),
        0,
        255
      );
      lum[i] = l;
      hist[l]!++;
    }

    // 2%..98% percentile contrast stretch
    const lowTarget = total * 0.02;
    const highTarget = total * 0.98;
    let cum = 0;
    let minL = 0;
    let maxL = 255;
    for (let v = 0; v < 256; v++) {
      cum += hist[v]!;
      if (cum >= lowTarget) {
        minL = v;
        break;
      }
    }
    cum = 0;
    for (let v = 255; v >= 0; v--) {
      cum += hist[v]!;
      if (total - cum <= highTarget) {
        maxL = v;
        break;
      }
    }
    const span = Math.max(16, maxL - minL);

    for (let i = 0; i < total; i++) {
      const val = clamp(Math.round(((lum[i]! - minL) / span) * 255), 0, 255);
      const p = i * 4;
      out[p] = val;
      out[p + 1] = val;
      out[p + 2] = val;
      out[p + 3] = 255;
    }
    return out;
  }

  const { lum, integral } = buildLuminanceIntegral(rgba, width, height);
  const radius = clamp(Math.round(Math.min(width, height) * 0.04), 8, 36);

  if (filter === "bw") {
    // Adaptive local threshold (Bradley-Roth / Sauvola-like mean offset)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const localMean = getBoxMean(integral, width, height, x, y, radius);
        const v = lum[idx]! < localMean * 0.9 - 4 ? 0 : 255;
        const p = idx * 4;
        out[p] = v;
        out[p + 1] = v;
        out[p + 2] = v;
        out[p + 3] = 255;
      }
    }
    return out;
  }

  // 'magic': Illumination-normalized document color enhancement
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      const localBg = Math.max(40, getBoxMean(integral, width, height, x, y, radius));
      const gain = clamp(242 / localBg, 0.85, 2.4);

      const r = clamp(Math.round((rgba[p]! * gain - 128) * 1.15 + 128), 0, 255);
      const g = clamp(Math.round((rgba[p + 1]! * gain - 128) * 1.15 + 128), 0, 255);
      const b = clamp(Math.round((rgba[p + 2]! * gain - 128) * 1.15 + 128), 0, 255);

      out[p] = r;
      out[p + 1] = g;
      out[p + 2] = b;
      out[p + 3] = 255;
    }
  }
  return out;
}

/**
 * Splits a two-page book spread RGBA buffer horizontally into two individual pages.
 */
export function splitSpreadRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  splitRatio: number = 0.5,
  readingOrder: BookReadingOrder = "ltr"
): [ProcessedScanRgbaPage, ProcessedScanRgbaPage] {
  const ratio = clamp(splitRatio, 0.35, 0.65);
  const splitX = clamp(Math.round(width * ratio), 16, width - 16);

  const leftW = splitX;
  const rightW = width - splitX;

  const leftData = new Uint8ClampedArray(leftW * height * 4);
  const rightData = new Uint8ClampedArray(rightW * height * 4);

  for (let y = 0; y < height; y++) {
    const srcRowStart = y * width * 4;
    const leftRowStart = y * leftW * 4;
    const rightRowStart = y * rightW * 4;

    leftData.set(
      rgba.subarray(srcRowStart, srcRowStart + leftW * 4),
      leftRowStart
    );
    rightData.set(
      rgba.subarray(srcRowStart + leftW * 4, srcRowStart + width * 4),
      rightRowStart
    );
  }

  const leftPage: ProcessedScanRgbaPage = { data: leftData, width: leftW, height };
  const rightPage: ProcessedScanRgbaPage = { data: rightData, width: rightW, height };

  return readingOrder === "rtl" ? [rightPage, leftPage] : [leftPage, rightPage];
}

/**
 * Executes the full scanner processing pipeline on an RGBA frame:
 * 1. Perspective warp from 4 corners + optional auto/manual deskew
 * 2. Scan enhancement filter
 * 3. Optional 2-page book spread split
 */
export function processScanRgbaPipeline(
  srcRgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  options: ScanProcessOptions = {}
): { pages: ProcessedScanRgbaPage[]; appliedDeskewDeg: number } {
  const corners =
    options.corners && isValidConvexQuad(options.corners)
      ? options.corners
      : FULL_FRAME_CORNERS;
  const maxDimension = options.maxDimension ?? 2200;
  const filter = options.filter ?? "magic";
  const mode = options.mode ?? "document";
  const readingOrder = options.readingOrder ?? "ltr";
  const bookSplitRatio = options.bookSplitRatio ?? 0.5;

  const { width: outW, height: outH } = computeTargetDimensionsFromQuad(
    corners,
    srcW,
    srcH,
    maxDimension
  );

  // First pass perspective warp without deskew if autoDeskew needs clean crop
  let deskewDeg = clamp(options.deskewAngleDeg ?? 0, -15, 15);
  const initialWarp = warpPerspectiveAndDeskewRgba(
    srcRgba,
    srcW,
    srcH,
    corners,
    options.autoDeskew ? 0 : deskewDeg,
    outW,
    outH
  );

  let warped = initialWarp;
  if (options.autoDeskew) {
    const estimated = estimateDeskewAngleFromRgba(initialWarp, outW, outH);
    deskewDeg = estimated;
    if (Math.abs(estimated) > 0.01) {
      warped = warpPerspectiveAndDeskewRgba(
        srcRgba,
        srcW,
        srcH,
        corners,
        estimated,
        outW,
        outH
      );
    }
  }

  const filtered = applyScanFilterToRgba(warped, outW, outH, filter);

  if (mode === "book") {
    const pages = splitSpreadRgba(
      filtered,
      outW,
      outH,
      bookSplitRatio,
      readingOrder
    );
    return { pages, appliedDeskewDeg: deskewDeg };
  }

  return {
    pages: [{ data: filtered, width: outW, height: outH }],
    appliedDeskewDeg: deskewDeg,
  };
}
