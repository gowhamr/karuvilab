import { describe, expect, it } from 'vitest';
import {
  applyImageFilter,
  simulateColorBlindnessRgb,
  simulateColorBlindnessRgba,
  type ColorBlindnessType,
  type FilterPreset,
  type RgbaImageBuffer,
} from '@/src/lib/image-filters';

const ALL_PRESETS: readonly FilterPreset[] = [
  'grayscale',
  'sepia',
  'invert',
  'duotone',
  'posterize',
  'threshold',
  'emboss',
  'sharpen',
  'edge-detect',
  'vignette',
  'gamma',
  'solarize',
  'hue-shift',
  'pixelate',
  'brightness-contrast',
];

const ALL_CVD_TYPES: readonly ColorBlindnessType[] = [
  'protanopia',
  'deuteranopia',
  'tritanopia',
  'achromatopsia',
];

function makeBuffer(
  width: number,
  height: number,
  pixelAt: (x: number, y: number) => readonly [number, number, number, number]
): RgbaImageBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelAt(x, y);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }
  return { data, width, height };
}

function makeSampleImage(): RgbaImageBuffer {
  return makeBuffer(6, 6, (x, y) => [
    x * 50,
    y * 50,
    ((x + y) * 25) % 256,
    (x * 37 + y * 41) % 256,
  ]);
}

function rgbDistance(
  a: readonly [number, number, number],
  b: readonly [number, number, number]
): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe('image-filters engine', () => {
  describe('input validation', () => {
    it('rejects non-positive, non-integer dimensions and mismatched buffer lengths', () => {
      const four = new Uint8ClampedArray(4);
      expect(() => applyImageFilter({ data: four, width: 0, height: 1 }, 'grayscale')).toThrow(RangeError);
      expect(() => applyImageFilter({ data: four, width: 1, height: -2 }, 'invert')).toThrow(RangeError);
      expect(() => applyImageFilter({ data: four, width: 1.5, height: 1 }, 'sepia')).toThrow(RangeError);
      expect(() => applyImageFilter({ data: new Uint8ClampedArray(8), width: 1, height: 1 }, 'gamma')).toThrow(RangeError);
      expect(() => simulateColorBlindnessRgba({ data: four, width: 2, height: 2 }, 'protanopia')).toThrow(RangeError);
      expect(() => simulateColorBlindnessRgba({ data: four, width: 0, height: 0 }, 'deuteranopia')).toThrow(RangeError);
    });

    it('rejects invalid duotone hex colors and unsupported CVD modes at runtime', () => {
      const img = makeSampleImage();
      expect(() => applyImageFilter(img, 'duotone', { duotoneDark: 'not-a-color' })).toThrow(RangeError);
      expect(() => applyImageFilter(img, 'duotone', { duotoneLight: '#12345' })).toThrow(RangeError);
      expect(() =>
        simulateColorBlindnessRgb(120, 80, 40, 'invalid' as ColorBlindnessType)
      ).toThrow(RangeError);
    });
  });

  describe('non-mutation and alpha preservation across all presets', () => {
    it('never mutates input data and preserves every alpha byte for all 15 filter presets', () => {
      const img = makeSampleImage();
      const snapshot = new Uint8ClampedArray(img.data);

      for (const preset of ALL_PRESETS) {
        const out = applyImageFilter(img, preset);
        expect(out).not.toBe(img.data);
        expect(out.length).toBe(img.data.length);
        expect(img.data).toEqual(snapshot);

        for (let i = 3; i < out.length; i += 4) {
          expect(out[i]).toBe(img.data[i]);
        }
      }
    });

    it('never mutates input data and preserves alpha for all CVD simulation types', () => {
      const img = makeSampleImage();
      const snapshot = new Uint8ClampedArray(img.data);

      for (const type of ALL_CVD_TYPES) {
        const out = simulateColorBlindnessRgba(img, type);
        expect(out).not.toBe(img.data);
        expect(out.length).toBe(img.data.length);
        expect(img.data).toEqual(snapshot);

        for (let i = 3; i < out.length; i += 4) {
          expect(out[i]).toBe(img.data[i]);
        }
      }
    });
  });

  describe('per-preset invariants', () => {
    it('grayscale outputs equal RGB channels using Rec. 709 luma', () => {
      const img = makeBuffer(2, 1, (x) => (x === 0 ? [255, 0, 0, 200] : [0, 255, 0, 120]));
      const out = applyImageFilter(img, 'grayscale');
      expect(out[0]).toBe(out[1]);
      expect(out[1]).toBe(out[2]);
      expect(out[0]).toBe(54);
      expect(out[3]).toBe(200);
      expect(out[4]).toBe(out[5]);
      expect(out[5]).toBe(out[6]);
      expect(out[4]).toBe(182);
      expect(out[7]).toBe(120);
    });

    it('sepia shifts neutral white and pure red toward warm sepia tones', () => {
      const img = makeBuffer(1, 1, () => [200, 100, 50, 255]);
      const out = applyImageFilter(img, 'sepia');
      expect(out[0]).toBeGreaterThan(out[1] ?? 0);
      expect(out[1]).toBeGreaterThan(out[2] ?? 0);
      expect(Array.from(out)).toEqual([165, 147, 114, 255]);
    });

    it('invert is an exact involution', () => {
      const img = makeSampleImage();
      const once = applyImageFilter(img, 'invert');
      const twice = applyImageFilter({ data: once, width: img.width, height: img.height }, 'invert');
      expect(twice).toEqual(img.data);
    });

    it('duotone maps black to dark hex and white to light hex (supporting #RGB shorthand)', () => {
      const img = makeBuffer(2, 1, (x) => (x === 0 ? [0, 0, 0, 255] : [255, 255, 255, 180]));
      const out = applyImageFilter(img, 'duotone', {
        duotoneDark: '#00f',
        duotoneLight: '#ffaa00',
      });
      expect(Array.from(out)).toEqual([0, 0, 255, 255, 255, 170, 0, 180]);
    });

    it('posterize restricts distinct channel values and clamps levels to 2..16', () => {
      const img = makeBuffer(256, 1, (x) => [x, x, x, 255]);
      const out2 = applyImageFilter(img, 'posterize', { posterizeLevels: 1 });
      const distinct2 = new Set<number>();
      for (let i = 0; i < out2.length; i += 4) distinct2.add(out2[i] ?? -1);
      expect(Array.from(distinct2).sort((a, b) => a - b)).toEqual([0, 255]);

      const out4 = applyImageFilter(img, 'posterize', { posterizeLevels: 4 });
      const distinct4 = new Set<number>();
      for (let i = 0; i < out4.length; i += 4) distinct4.add(out4[i] ?? -1);
      expect(Array.from(distinct4).sort((a, b) => a - b)).toEqual([0, 85, 170, 255]);

      const outClamped = applyImageFilter(img, 'posterize', { posterizeLevels: 99 });
      const distinct16 = new Set<number>();
      for (let i = 0; i < outClamped.length; i += 4) distinct16.add(outClamped[i] ?? -1);
      expect(distinct16.size).toBe(16);
    });

    it('threshold outputs strictly binary 0 or 255 RGB values', () => {
      const img = makeBuffer(4, 1, (x) => [x * 70, x * 70, x * 70, 255]);
      const out = applyImageFilter(img, 'threshold', { threshold: 100 });
      expect(Array.from(out)).toEqual([
        0, 0, 0, 255,
        0, 0, 0, 255,
        255, 255, 255, 255,
        255, 255, 255, 255,
      ]);
    });

    it('emboss and sharpen preserve uniform images and enhance edges', () => {
      const flat = makeBuffer(5, 5, () => [120, 120, 120, 255]);
      expect(applyImageFilter(flat, 'emboss')).toEqual(flat.data);
      expect(applyImageFilter(flat, 'sharpen')).toEqual(flat.data);

      const step = makeBuffer(5, 5, (x) => (x < 2 ? [40, 40, 40, 255] : [200, 200, 200, 255]));
      const embossed = applyImageFilter(step, 'emboss');
      const sharpened = applyImageFilter(step, 'sharpen');
      expect(embossed).not.toEqual(step.data);
      expect(sharpened).not.toEqual(step.data);
      // Edge pixel on the bright side (x=2, y=2) gets boosted by sharpen above 200
      const edgeIdx = (2 * 5 + 2) * 4;
      expect(sharpened[edgeIdx] ?? 0).toBeGreaterThan(200);
    });

    it('edge-detect produces black on uniform images and non-zero responses on boundaries', () => {
      const flat = makeBuffer(5, 5, () => [90, 140, 210, 255]);
      const flatOut = applyImageFilter(flat, 'edge-detect');
      for (let i = 0; i < flatOut.length; i += 4) {
        expect(flatOut[i]).toBe(0);
        expect(flatOut[i + 1]).toBe(0);
        expect(flatOut[i + 2]).toBe(0);
      }

      const step = makeBuffer(5, 5, (x) => (x < 2 ? [0, 0, 0, 255] : [255, 255, 255, 255]));
      const stepOut = applyImageFilter(step, 'edge-detect');
      const edgeIdx = (2 * 5 + 2) * 4;
      expect(stepOut[edgeIdx] ?? 0).toBeGreaterThan(0);
    });

    it('vignette keeps center pixel unchanged, darkens corners, and handles 1x1 safely', () => {
      const img = makeBuffer(5, 5, () => [200, 200, 200, 255]);
      const out = applyImageFilter(img, 'vignette', { vignetteStrength: 0.75 });
      const centerIdx = (2 * 5 + 2) * 4;
      const cornerIdx = 0;
      expect(out[centerIdx]).toBe(200);
      expect(out[cornerIdx]).toBe(50);

      const single = makeBuffer(1, 1, () => [180, 120, 60, 255]);
      expect(applyImageFilter(single, 'vignette', { vignetteStrength: 1 })).toEqual(single.data);
    });

    it('gamma is identity at 1.0, brightens midtones above 1.0, darkens below 1.0, and clamps bounds', () => {
      const img = makeBuffer(3, 1, (x) => (x === 0 ? [0, 0, 0, 255] : x === 1 ? [128, 128, 128, 255] : [255, 255, 255, 255]));
      expect(applyImageFilter(img, 'gamma', { gamma: 1.0 })).toEqual(img.data);

      const brighter = applyImageFilter(img, 'gamma', { gamma: 2.2 });
      expect(brighter[0]).toBe(0);
      expect(brighter[4] ?? 0).toBeGreaterThan(128);
      expect(brighter[8]).toBe(255);

      const darker = applyImageFilter(img, 'gamma', { gamma: 0.5 });
      expect(darker[4] ?? 0).toBeLessThan(128);

      // Out-of-range gamma clamps to 0.1..5.0
      expect(applyImageFilter(img, 'gamma', { gamma: 0.001 })).toEqual(
        applyImageFilter(img, 'gamma', { gamma: 0.1 })
      );
      expect(applyImageFilter(img, 'gamma', { gamma: 20 })).toEqual(
        applyImageFilter(img, 'gamma', { gamma: 5.0 })
      );
    });

    it('solarize leaves values below threshold unchanged and inverts values at or above threshold', () => {
      const img = makeBuffer(3, 1, (x) => (x === 0 ? [100, 100, 100, 255] : x === 1 ? [128, 128, 128, 255] : [255, 255, 255, 255]));
      const out = applyImageFilter(img, 'solarize', { threshold: 128 });
      expect(Array.from(out)).toEqual([
        100, 100, 100, 255,
        127, 127, 127, 255,
        0, 0, 0, 255,
      ]);
    });

    it('hue-shift rotates chromatic hues, leaves 0/360 identity, and preserves grays', () => {
      const img = makeBuffer(2, 1, (x) => (x === 0 ? [255, 0, 0, 255] : [128, 128, 128, 200]));
      expect(applyImageFilter(img, 'hue-shift', { hueShiftDeg: 0 })).toEqual(img.data);
      expect(applyImageFilter(img, 'hue-shift', { hueShiftDeg: 360 })).toEqual(img.data);

      const plus120 = applyImageFilter(img, 'hue-shift', { hueShiftDeg: 120 });
      expect(Array.from(plus120)).toEqual([0, 255, 0, 255, 128, 128, 128, 200]);

      const minus120 = applyImageFilter(img, 'hue-shift', { hueShiftDeg: -120 });
      expect(Array.from(minus120)).toEqual([0, 0, 255, 255, 128, 128, 128, 200]);
    });

    it('pixelate averages blocks and region mode only modifies pixels inside the target box', () => {
      const img = makeBuffer(6, 6, (x, y) => [x * 40, y * 40, (x + y) * 20, 255]);
      const full = applyImageFilter(img, 'pixelate', { pixelateBlockSize: 2 });
      expect(full[0]).toBe(full[4]);
      expect(full[1]).toBe(full[5]);
      expect(full[0]).toBe(full[6 * 4]);

      const region = { x: 2, y: 2, width: 2, height: 2 };
      const redacted = applyImageFilter(img, 'pixelate', {
        pixelateBlockSize: 2,
        region,
      });

      for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) {
          const idx = (y * img.width + x) * 4;
          const inside =
            x >= region.x &&
            x < region.x + region.width &&
            y >= region.y &&
            y < region.y + region.height;
          if (!inside) {
            expect(redacted.slice(idx, idx + 4)).toEqual(img.data.slice(idx, idx + 4));
          }
        }
      }

      // The 2x2 target box averages (2,2), (3,2), (2,3), (3,3) -> (100, 100, 100)
      const boxIdx = (2 * 6 + 2) * 4;
      expect(Array.from(redacted.slice(boxIdx, boxIdx + 4))).toEqual([100, 100, 100, 255]);
      expect(Array.from(redacted.slice((3 * 6 + 3) * 4, (3 * 6 + 3) * 4 + 4))).toEqual([
        100, 100, 100, 255,
      ]);

      // Empty or out-of-bounds region returns an untouched copy
      expect(
        applyImageFilter(img, 'pixelate', { region: { x: 10, y: 10, width: 4, height: 4 } })
      ).toEqual(img.data);
      expect(
        applyImageFilter(img, 'pixelate', { region: { x: 1, y: 1, width: 0, height: 3 } })
      ).toEqual(img.data);

      // Block size < 2 clamps to 2
      expect(applyImageFilter(img, 'pixelate', { pixelateBlockSize: 1 })).toEqual(full);
    });

    it('brightness-contrast is identity at 0/0, shifts brightness, and flattens at contrast -100', () => {
      const img = makeBuffer(2, 1, (x) => (x === 0 ? [80, 128, 180, 255] : [40, 128, 220, 190]));
      expect(applyImageFilter(img, 'brightness-contrast', { brightness: 0, contrast: 0 })).toEqual(
        img.data
      );

      const brighter = applyImageFilter(img, 'brightness-contrast', { brightness: 20 });
      expect(brighter[0] ?? 0).toBeGreaterThan(80);

      const highContrast = applyImageFilter(img, 'brightness-contrast', { contrast: 50 });
      expect(highContrast[0] ?? 0).toBeLessThan(80);
      expect(highContrast[1]).toBe(128);
      expect(highContrast[2] ?? 0).toBeGreaterThan(180);

      const flat = applyImageFilter(img, 'brightness-contrast', { contrast: -100 });
      expect(Array.from(flat)).toEqual([128, 128, 128, 255, 128, 128, 128, 190]);
    });
  });

  describe('color-blindness LMS/Machado simulation', () => {
    it('keeps pure black, pure white, and all neutral grays invariant across every CVD mode', () => {
      for (const type of ALL_CVD_TYPES) {
        for (let v = 0; v <= 255; v++) {
          const [r, g, b] = simulateColorBlindnessRgb(v, v, v, type);
          expect(r).toBe(v);
          expect(g).toBe(v);
          expect(b).toBe(v);
        }
      }
    });

    it('collapses red vs green chromatic separation under protanopia and deuteranopia', () => {
      const red = [180, 70, 60] as const;
      const green = [70, 180, 60] as const;
      const rgDiff = (c: readonly [number, number, number]) => c[0] - c[1];
      const baselineRgSep = Math.abs(rgDiff(red) - rgDiff(green));

      const protanRed = simulateColorBlindnessRgb(...red, 'protanopia');
      const protanGreen = simulateColorBlindnessRgb(...green, 'protanopia');
      const deutanRed = simulateColorBlindnessRgb(...red, 'deuteranopia');
      const deutanGreen = simulateColorBlindnessRgb(...green, 'deuteranopia');
      const tritanRed = simulateColorBlindnessRgb(...red, 'tritanopia');
      const tritanGreen = simulateColorBlindnessRgb(...green, 'tritanopia');

      // Opponent red-green (R - G) separation collapses almost completely under L/M dichromacy
      const protanRgSep = Math.abs(rgDiff(protanRed) - rgDiff(protanGreen));
      const deutanRgSep = Math.abs(rgDiff(deutanRed) - rgDiff(deutanGreen));
      const tritanRgSep = Math.abs(rgDiff(tritanRed) - rgDiff(tritanGreen));

      expect(protanRgSep).toBeLessThan(baselineRgSep * 0.15);
      expect(deutanRgSep).toBeLessThan(baselineRgSep * 0.15);
      expect(tritanRgSep).toBeGreaterThan(baselineRgSep * 0.7);

      // Matched-luminance confusion pairs also collapse in Euclidean RGB distance
      const deutanPairA = [195, 75, 60] as const;
      const deutanPairB = [80, 140, 60] as const;
      const deutanDist = rgbDistance(
        simulateColorBlindnessRgb(...deutanPairA, 'deuteranopia'),
        simulateColorBlindnessRgb(...deutanPairB, 'deuteranopia')
      );
      expect(deutanDist).toBeLessThan(rgbDistance(deutanPairA, deutanPairB) * 0.25);

      const protanPairA = [220, 90, 60] as const;
      const protanPairB = [70, 125, 60] as const;
      const protanDist = rgbDistance(
        simulateColorBlindnessRgb(...protanPairA, 'protanopia'),
        simulateColorBlindnessRgb(...protanPairB, 'protanopia')
      );
      expect(protanDist).toBeLessThan(rgbDistance(protanPairA, protanPairB) * 0.25);
    });

    it('collapses blue vs green separation under tritanopia and produces distinct outputs per mode', () => {
      const blue = [40, 130, 220] as const;
      const green = [40, 160, 120] as const;
      const baseline = rgbDistance(blue, green);
      const tritan = rgbDistance(
        simulateColorBlindnessRgb(...blue, 'tritanopia'),
        simulateColorBlindnessRgb(...green, 'tritanopia')
      );
      expect(tritan).toBeLessThan(baseline * 0.5);

      const sample = [220, 60, 90] as const;
      const outputs = ALL_CVD_TYPES.map((type) =>
        simulateColorBlindnessRgb(...sample, type).join(',')
      );
      expect(new Set(outputs).size).toBe(ALL_CVD_TYPES.length);

      const [ar, ag, ab] = simulateColorBlindnessRgb(...sample, 'achromatopsia');
      expect(ar).toBe(ag);
      expect(ag).toBe(ab);
    });

    it('matches simulateColorBlindnessRgb pixel-for-pixel in simulateColorBlindnessRgba', () => {
      const img = makeSampleImage();
      for (const type of ALL_CVD_TYPES) {
        const out = simulateColorBlindnessRgba(img, type);
        for (let i = 0; i < img.data.length; i += 4) {
          const expected = simulateColorBlindnessRgb(
            img.data[i] ?? 0,
            img.data[i + 1] ?? 0,
            img.data[i + 2] ?? 0,
            type
          );
          expect(Array.from(out.slice(i, i + 4))).toEqual([
            expected[0],
            expected[1],
            expected[2],
            img.data[i + 3],
          ]);
        }
      }
    });
  });
});
