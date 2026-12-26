/**
 * Pure, zero-dependency RGBA pixel filters and color-vision deficiency (CVD)
 * simulation engine. Usable directly in Web Workers, Node/Vitest, and Canvas
 * `ImageData` pipelines without DOM globals.
 *
 * Every function returns a new `Uint8ClampedArray` and never mutates the input
 * buffer. Alpha values are preserved across all filter presets and CVD modes.
 */

export interface RgbaImageBuffer {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

export type ColorBlindnessType =
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'achromatopsia';

export type FilterPreset =
  | 'grayscale'
  | 'sepia'
  | 'invert'
  | 'duotone'
  | 'posterize'
  | 'threshold'
  | 'emboss'
  | 'sharpen'
  | 'edge-detect'
  | 'vignette'
  | 'gamma'
  | 'solarize'
  | 'hue-shift'
  | 'pixelate'
  | 'brightness-contrast';

export interface PixelateRegion {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ImageFilterParams {
  /** Shadow color hex string for `duotone` (`#rgb` or `#rrggbb`). Default `'#0f172a'`. */
  readonly duotoneDark?: string | undefined;
  /** Highlight color hex string for `duotone` (`#rgb` or `#rrggbb`). Default `'#fbbf24'`. */
  readonly duotoneLight?: string | undefined;
  /** Quantization levels per channel for `posterize`, clamped to `2..16`. Default `4`. */
  readonly posterizeLevels?: number | undefined;
  /** Luminance/channel cutoff for `threshold` and `solarize`, clamped to `0..255`. Default `128`. */
  readonly threshold?: number | undefined;
  /** Radial darkening strength for `vignette`, clamped to `0..1`. Default `0.6`. */
  readonly vignetteStrength?: number | undefined;
  /**
   * Gamma exponent for `gamma`, clamped to `0.1..5`. Default `1.0` (identity).
   * Applied as `255 * (v / 255) ^ (1 / gamma)`, so values `> 1` brighten
   * midtones and values `< 1` darken them.
   */
  readonly gamma?: number | undefined;
  /** Hue rotation angle in degrees for `hue-shift`. Default `0` (identity). */
  readonly hueShiftDeg?: number | undefined;
  /** Square block size in pixels for `pixelate`, integer clamped to `>= 2`. Default `8`. */
  readonly pixelateBlockSize?: number | undefined;
  /** Optional target bounding box for `pixelate` manual redaction. Defaults to full image. */
  readonly region?: PixelateRegion | undefined;
  /** Brightness offset for `brightness-contrast`, clamped to `-100..100`. Default `0`. */
  readonly brightness?: number | undefined;
  /** Contrast adjustment for `brightness-contrast`, clamped to `-100..100`. Default `0`. */
  readonly contrast?: number | undefined;
}

type RgbTuple = readonly [number, number, number];
type Matrix3x3 = readonly [RgbTuple, RgbTuple, RgbTuple];

const DEFAULT_DUOTONE_DARK = '#0f172a';
const DEFAULT_DUOTONE_LIGHT = '#fbbf24';
const DEFAULT_POSTERIZE_LEVELS = 4;
const DEFAULT_THRESHOLD = 128;
const DEFAULT_VIGNETTE_STRENGTH = 0.6;
const DEFAULT_GAMMA = 1.0;
const DEFAULT_HUE_SHIFT_DEG = 0;
const DEFAULT_PIXELATE_BLOCK_SIZE = 8;
const DEFAULT_BRIGHTNESS = 0;
const DEFAULT_CONTRAST = 0;

/**
 * Rec. 709 luminance coefficients. Sum is exactly 1.0 so neutral grays remain invariant.
 */
const LUMA_R = 0.2126;
const LUMA_G = 0.7152;
const LUMA_B = 0.0722;

/**
 * Linear-sRGB 3x3 simulation matrices approximating complete dichromacy
 * (severity 1.0) per Machado, Oliveira, & Fernandes (2009), plus Rec. 709
 * luminance for achromatopsia. Row sums equal 1.0 (within 1e-6) so neutral
 * grays remain invariant.
 *
 * Limitation: matrix projection approximates typical dichromatic perception
 * on standard sRGB displays; it is not a clinical diagnostic tool and does not
 * account for individual cone variance, ambient lighting, or non-sRGB gamuts.
 */
const CVD_MATRICES: Readonly<Record<ColorBlindnessType, Matrix3x3>> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280015, 0.672501, 0.047484],
    [-0.01182, 0.04294, 0.96888],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.303899],
  ],
  achromatopsia: [
    [LUMA_R, LUMA_G, LUMA_B],
    [LUMA_R, LUMA_G, LUMA_B],
    [LUMA_R, LUMA_G, LUMA_B],
  ],
};

const EMBOSS_KERNEL: readonly number[] = [
  -2, -1, 0,
  -1, 1, 1,
  0, 1, 2,
];

const SHARPEN_KERNEL: readonly number[] = [
  0, -1, 0,
  -1, 5, -1,
  0, -1, 0,
];

const EDGE_DETECT_KERNEL: readonly number[] = [
  -1, -1, -1,
  -1, 8, -1,
  -1, -1, -1,
];

const SRGB_TO_LINEAR_LUT: Float64Array = (() => {
  const lut = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    lut[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  return lut;
})();

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
}

function finiteOrDefault(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

function assertValidImageBuffer(img: RgbaImageBuffer): void {
  if (
    !Number.isInteger(img.width) ||
    !Number.isInteger(img.height) ||
    img.width <= 0 ||
    img.height <= 0
  ) {
    throw new RangeError(
      `Invalid image dimensions (${img.width}x${img.height}): width and height must be positive integers.`
    );
  }
  const expectedLength = img.width * img.height * 4;
  if (!Number.isSafeInteger(expectedLength) || img.data.length !== expectedLength) {
    throw new RangeError(
      `Invalid RGBA buffer length (${img.data.length}): expected ${expectedLength} for ${img.width}x${img.height}.`
    );
  }
}

function parseHexRgb(hex: string): RgbTuple {
  const trimmed = hex.trim();
  const raw = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    const rChar = raw[0] ?? '0';
    const gChar = raw[1] ?? '0';
    const bChar = raw[2] ?? '0';
    return [
      Number.parseInt(rChar + rChar, 16),
      Number.parseInt(gChar + gChar, 16),
      Number.parseInt(bChar + bChar, 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    return [
      Number.parseInt(raw.slice(0, 2), 16),
      Number.parseInt(raw.slice(2, 4), 16),
      Number.parseInt(raw.slice(4, 6), 16),
    ];
  }
  throw new RangeError(`Invalid hex color "${hex}": expected #RGB or #RRGGBB.`);
}

function srgbNormalizedToLinear(value: number): number {
  const c = clamp(value, 0, 1);
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgbByte(value: number): number {
  const c = clamp(value, 0, 1);
  const srgb = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return clampByte(srgb * 255);
}

function readByte(data: Uint8ClampedArray, index: number): number {
  return data[index] ?? 0;
}

function applyConvolution3x3(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  kernel: readonly number[]
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  const maxX = width - 1;
  const maxY = height - 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;

      for (let ky = -1; ky <= 1; ky++) {
        const sy = clamp(y + ky, 0, maxY);
        const rowOffset = sy * width;
        const kRowOffset = (ky + 1) * 3;
        for (let kx = -1; kx <= 1; kx++) {
          const sx = clamp(x + kx, 0, maxX);
          const weight = kernel[kRowOffset + (kx + 1)] ?? 0;
          const srcIdx = (rowOffset + sx) * 4;
          sumR += readByte(data, srcIdx) * weight;
          sumG += readByte(data, srcIdx + 1) * weight;
          sumB += readByte(data, srcIdx + 2) * weight;
        }
      }

      const dstIdx = (y * width + x) * 4;
      out[dstIdx] = clampByte(sumR);
      out[dstIdx + 1] = clampByte(sumG);
      out[dstIdx + 2] = clampByte(sumB);
      out[dstIdx + 3] = readByte(data, dstIdx + 3);
    }
  }

  return out;
}

function shiftRgbHue(r: number, g: number, b: number, shiftDeg: number): RgbTuple {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) {
    return [r, g, b];
  }

  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h: number;
  if (max === rn) {
    h = ((gn - bn) / delta + (gn < bn ? 6 : 0)) * 60;
  } else if (max === gn) {
    h = ((bn - rn) / delta + 2) * 60;
  } else {
    h = ((rn - gn) / delta + 4) * 60;
  }

  h = (((h + shiftDeg) % 360) + 360) % 360;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) {
    rp = c;
    gp = x;
  } else if (h < 120) {
    rp = x;
    gp = c;
  } else if (h < 180) {
    gp = c;
    bp = x;
  } else if (h < 240) {
    gp = x;
    bp = c;
  } else if (h < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return [
    clampByte((rp + m) * 255),
    clampByte((gp + m) * 255),
    clampByte((bp + m) * 255),
  ];
}

function applyPixelate(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  blockSize: number,
  region: PixelateRegion | undefined
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const rawX0 = region ? Math.floor(finiteOrDefault(region.x, 0)) : 0;
  const rawY0 = region ? Math.floor(finiteOrDefault(region.y, 0)) : 0;
  const rawW = region ? finiteOrDefault(region.width, 0) : width;
  const rawH = region ? finiteOrDefault(region.height, 0) : height;

  if (rawW <= 0 || rawH <= 0) {
    return out;
  }

  const x0 = clamp(rawX0, 0, width);
  const y0 = clamp(rawY0, 0, height);
  const x1 = clamp(Math.ceil((region ? finiteOrDefault(region.x, 0) : 0) + rawW), 0, width);
  const y1 = clamp(Math.ceil((region ? finiteOrDefault(region.y, 0) : 0) + rawH), 0, height);

  if (x1 <= x0 || y1 <= y0) {
    return out;
  }

  for (let by = y0; by < y1; by += blockSize) {
    const ey = Math.min(by + blockSize, y1);
    for (let bx = x0; bx < x1; bx += blockSize) {
      const ex = Math.min(bx + blockSize, x1);
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;

      for (let py = by; py < ey; py++) {
        const rowOffset = py * width;
        for (let px = bx; px < ex; px++) {
          const idx = (rowOffset + px) * 4;
          const a = readByte(data, idx + 3);
          sumR += readByte(data, idx) * a;
          sumG += readByte(data, idx + 1) * a;
          sumB += readByte(data, idx + 2) * a;
          sumA += a;
        }
      }

      if (sumA === 0) {
        continue;
      }

      const avgR = clampByte(sumR / sumA);
      const avgG = clampByte(sumG / sumA);
      const avgB = clampByte(sumB / sumA);

      for (let py = by; py < ey; py++) {
        const rowOffset = py * width;
        for (let px = bx; px < ex; px++) {
          const idx = (rowOffset + px) * 4;
          out[idx] = avgR;
          out[idx + 1] = avgG;
          out[idx + 2] = avgB;
          out[idx + 3] = readByte(data, idx + 3);
        }
      }
    }
  }

  return out;
}

/**
 * Applies a pure pixel filter preset to an RGBA buffer and returns a new
 * `Uint8ClampedArray` without mutating the input. Alpha values are preserved.
 */
export function applyImageFilter(
  img: RgbaImageBuffer,
  preset: FilterPreset,
  params?: ImageFilterParams
): Uint8ClampedArray {
  assertValidImageBuffer(img);
  const { data, width, height } = img;
  const len = data.length;

  switch (preset) {
    case 'emboss':
      return applyConvolution3x3(data, width, height, EMBOSS_KERNEL);
    case 'sharpen':
      return applyConvolution3x3(data, width, height, SHARPEN_KERNEL);
    case 'edge-detect':
      return applyConvolution3x3(data, width, height, EDGE_DETECT_KERNEL);
    case 'pixelate': {
      const blockSize = Math.max(
        2,
        Math.round(finiteOrDefault(params?.pixelateBlockSize, DEFAULT_PIXELATE_BLOCK_SIZE))
      );
      return applyPixelate(data, width, height, blockSize, params?.region);
    }
    case 'grayscale': {
      const out = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        const luma = clampByte(
          LUMA_R * readByte(data, i) +
            LUMA_G * readByte(data, i + 1) +
            LUMA_B * readByte(data, i + 2)
        );
        out[i] = luma;
        out[i + 1] = luma;
        out[i + 2] = luma;
        out[i + 3] = readByte(data, i + 3);
      }
      return out;
    }
    case 'sepia': {
      const out = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        const r = readByte(data, i);
        const g = readByte(data, i + 1);
        const b = readByte(data, i + 2);
        out[i] = clampByte(0.393 * r + 0.769 * g + 0.189 * b);
        out[i + 1] = clampByte(0.349 * r + 0.686 * g + 0.168 * b);
        out[i + 2] = clampByte(0.272 * r + 0.534 * g + 0.131 * b);
        out[i + 3] = readByte(data, i + 3);
      }
      return out;
    }
    case 'invert': {
      const out = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        out[i] = 255 - readByte(data, i);
        out[i + 1] = 255 - readByte(data, i + 1);
        out[i + 2] = 255 - readByte(data, i + 2);
        out[i + 3] = readByte(data, i + 3);
      }
      return out;
    }
    case 'duotone': {
      const dark = parseHexRgb(params?.duotoneDark ?? DEFAULT_DUOTONE_DARK);
      const light = parseHexRgb(params?.duotoneLight ?? DEFAULT_DUOTONE_LIGHT);
      const out = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        const t =
          (LUMA_R * readByte(data, i) +
            LUMA_G * readByte(data, i + 1) +
            LUMA_B * readByte(data, i + 2)) /
          255;
        out[i] = clampByte(dark[0] + (light[0] - dark[0]) * t);
        out[i + 1] = clampByte(dark[1] + (light[1] - dark[1]) * t);
        out[i + 2] = clampByte(dark[2] + (light[2] - dark[2]) * t);
        out[i + 3] = readByte(data, i + 3);
      }
      return out;
    }
    case 'posterize': {
      const levels = clamp(
        Math.round(finiteOrDefault(params?.posterizeLevels, DEFAULT_POSTERIZE_LEVELS)),
        2,
        16
      );
      const intervals = levels - 1;
      const step = 255 / intervals;
      const lut = new Uint8ClampedArray(256);
      for (let v = 0; v < 256; v++) {
        lut[v] = clampByte(Math.round((v / 255) * intervals) * step);
      }
      const out = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        out[i] = readByte(lut, readByte(data, i));
        out[i + 1] = readByte(lut, readByte(data, i + 1));
        out[i + 2] = readByte(lut, readByte(data, i + 2));
        out[i + 3] = readByte(data, i + 3);
      }
      return out;
    }
    case 'threshold': {
      const cutoff = clamp(
        finiteOrDefault(params?.threshold, DEFAULT_THRESHOLD),
        0,
        255
      );
      const out = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        const luma =
          LUMA_R * readByte(data, i) +
          LUMA_G * readByte(data, i + 1) +
          LUMA_B * readByte(data, i + 2);
        const value = luma >= cutoff ? 255 : 0;
        out[i] = value;
        out[i + 1] = value;
        out[i + 2] = value;
        out[i + 3] = readByte(data, i + 3);
      }
      return out;
    }
    case 'vignette': {
      const strength = clamp(
        finiteOrDefault(params?.vignetteStrength, DEFAULT_VIGNETTE_STRENGTH),
        0,
        1
      );
      const cx = (width - 1) / 2;
      const cy = (height - 1) / 2;
      const maxDist = Math.hypot(cx, cy);
      const out = new Uint8ClampedArray(len);

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const dist = maxDist > 0 ? Math.hypot(x - cx, y - cy) / maxDist : 0;
          const factor = 1 - strength * dist * dist;
          const idx = (y * width + x) * 4;
          out[idx] = clampByte(readByte(data, idx) * factor);
          out[idx + 1] = clampByte(readByte(data, idx + 1) * factor);
          out[idx + 2] = clampByte(readByte(data, idx + 2) * factor);
          out[idx + 3] = readByte(data, idx + 3);
        }
      }
      return out;
    }
    case 'gamma': {
      const gamma = clamp(finiteOrDefault(params?.gamma, DEFAULT_GAMMA), 0.1, 5.0);
      const invGamma = 1 / gamma;
      const lut = new Uint8ClampedArray(256);
      for (let v = 0; v < 256; v++) {
        lut[v] = clampByte(Math.pow(v / 255, invGamma) * 255);
      }
      const out = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        out[i] = readByte(lut, readByte(data, i));
        out[i + 1] = readByte(lut, readByte(data, i + 1));
        out[i + 2] = readByte(lut, readByte(data, i + 2));
        out[i + 3] = readByte(data, i + 3);
      }
      return out;
    }
    case 'solarize': {
      const cutoff = clamp(
        finiteOrDefault(params?.threshold, DEFAULT_THRESHOLD),
        0,
        255
      );
      const out = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        const r = readByte(data, i);
        const g = readByte(data, i + 1);
        const b = readByte(data, i + 2);
        out[i] = r >= cutoff ? 255 - r : r;
        out[i + 1] = g >= cutoff ? 255 - g : g;
        out[i + 2] = b >= cutoff ? 255 - b : b;
        out[i + 3] = readByte(data, i + 3);
      }
      return out;
    }
    case 'hue-shift': {
      const shiftDeg =
        ((finiteOrDefault(params?.hueShiftDeg, DEFAULT_HUE_SHIFT_DEG) % 360) + 360) % 360;
      if (shiftDeg === 0) {
        return new Uint8ClampedArray(data);
      }
      const out = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        const [nr, ng, nb] = shiftRgbHue(
          readByte(data, i),
          readByte(data, i + 1),
          readByte(data, i + 2),
          shiftDeg
        );
        out[i] = nr;
        out[i + 1] = ng;
        out[i + 2] = nb;
        out[i + 3] = readByte(data, i + 3);
      }
      return out;
    }
    case 'brightness-contrast': {
      const brightness = clamp(
        finiteOrDefault(params?.brightness, DEFAULT_BRIGHTNESS),
        -100,
        100
      );
      const contrast = clamp(
        finiteOrDefault(params?.contrast, DEFAULT_CONTRAST),
        -100,
        100
      );
      const bOffset = (brightness / 100) * 255;
      const cScaled = (contrast / 100) * 255;
      const factor = (259 * (cScaled + 255)) / (255 * (259 - cScaled));
      const lut = new Uint8ClampedArray(256);
      for (let v = 0; v < 256; v++) {
        lut[v] = clampByte(factor * (v + bOffset - 128) + 128);
      }
      const out = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        out[i] = readByte(lut, readByte(data, i));
        out[i + 1] = readByte(lut, readByte(data, i + 1));
        out[i + 2] = readByte(lut, readByte(data, i + 2));
        out[i + 3] = readByte(data, i + 3);
      }
      return out;
    }
  }
}

function getCvdMatrix(type: ColorBlindnessType): Matrix3x3 {
  if (!Object.prototype.hasOwnProperty.call(CVD_MATRICES, type)) {
    throw new RangeError(`Unsupported color blindness type: "${String(type)}".`);
  }
  return CVD_MATRICES[type];
}

/**
 * Simulates color vision deficiency on a single sRGB triplet (`0..255` each)
 * using linear-sRGB 3x3 matrix projection (Machado et al. 2009, severity 1.0
 * approximation for dichromacy; Rec. 709 luminance for achromatopsia).
 */
export function simulateColorBlindnessRgb(
  r: number,
  g: number,
  b: number,
  type: ColorBlindnessType
): [number, number, number] {
  const m = getCvdMatrix(type);
  const rl = srgbNormalizedToLinear(r / 255);
  const gl = srgbNormalizedToLinear(g / 255);
  const bl = srgbNormalizedToLinear(b / 255);

  const rRow = m[0];
  const gRow = m[1];
  const bRow = m[2];

  return [
    linearToSrgbByte(rRow[0] * rl + rRow[1] * gl + rRow[2] * bl),
    linearToSrgbByte(gRow[0] * rl + gRow[1] * gl + gRow[2] * bl),
    linearToSrgbByte(bRow[0] * rl + bRow[1] * gl + bRow[2] * bl),
  ];
}

/**
 * Simulates color vision deficiency across an entire RGBA image buffer without
 * mutating the input. Alpha values are preserved verbatim.
 *
 * Approximates dichromatic perception in linear sRGB using 3x3 matrices
 * (Machado et al. 2009, severity 1.0) and Rec. 709 luminance for achromatopsia;
 * intended as a design/accessibility preview rather than clinical simulation.
 */
export function simulateColorBlindnessRgba(
  img: RgbaImageBuffer,
  type: ColorBlindnessType
): Uint8ClampedArray {
  assertValidImageBuffer(img);
  const m = getCvdMatrix(type);
  const rRow = m[0];
  const gRow = m[1];
  const bRow = m[2];
  const { data } = img;
  const len = data.length;
  const out = new Uint8ClampedArray(len);

  for (let i = 0; i < len; i += 4) {
    const rl = SRGB_TO_LINEAR_LUT[readByte(data, i)] ?? 0;
    const gl = SRGB_TO_LINEAR_LUT[readByte(data, i + 1)] ?? 0;
    const bl = SRGB_TO_LINEAR_LUT[readByte(data, i + 2)] ?? 0;

    out[i] = linearToSrgbByte(rRow[0] * rl + rRow[1] * gl + rRow[2] * bl);
    out[i + 1] = linearToSrgbByte(gRow[0] * rl + gRow[1] * gl + gRow[2] * bl);
    out[i + 2] = linearToSrgbByte(bRow[0] * rl + bRow[1] * gl + bRow[2] * bl);
    out[i + 3] = readByte(data, i + 3);
  }

  return out;
}
