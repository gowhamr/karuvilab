/**
 * Pure zero-dependency 1D Barcode Encoder & XML-safe SVG Renderer.
 * Supports EAN-13, UPC-A, and Code 128B (ASCII 32..126).
 */

export type BarcodeSymbology = 'ean13' | 'upca' | 'code128b';

export interface EncodedBarcode {
  symbology: BarcodeSymbology;
  /** Full normalized payload (includes check digit for EAN-13 / UPC-A). */
  value: string;
  /** Binary module pattern where '1' is a dark bar and '0' is a light space. */
  pattern: string;
  /** Total module count (equals pattern.length). */
  modules: number;
  /** Check digit (0..9 for EAN-13/UPC-A; modulo-103 checksum 0..102 for Code 128B). */
  checkDigit: number;
}

export interface BarcodeSvgOptions {
  /** Width of a single module (narrowest bar/space) in SVG user units. Default: 2. */
  moduleWidth?: number;
  /** Height of the barcode bars in SVG user units. Default: 64. */
  barHeight?: number;
  /** Quiet zone width on each horizontal side, measured in modules. Default: 10. */
  quietZone?: number;
  /** Whether to render the human-readable text label below the bars. Default: true. */
  showLabel?: boolean;
  /** Font size of the human-readable label in SVG user units. Default: 12. */
  fontSize?: number;
  /** Foreground (bars & label) color. Default: '#000000'. */
  foreground?: string;
  /** Background fill color. Default: '#ffffff'. */
  background?: string;
}

const EAN_L_PATTERNS: readonly string[] = [
  '0001101', // 0
  '0011001', // 1
  '0010011', // 2
  '0111101', // 3
  '0100011', // 4
  '0110001', // 5
  '0101111', // 6
  '0111011', // 7
  '0110111', // 8
  '0001011', // 9
];

function invertBits(bits: string): string {
  let out = '';
  for (let i = 0; i < bits.length; i++) {
    out += bits[i] === '1' ? '0' : '1';
  }
  return out;
}

function reverseString(str: string): string {
  let out = '';
  for (let i = str.length - 1; i >= 0; i--) {
    out += str[i] ?? '';
  }
  return out;
}

const EAN_R_PATTERNS: readonly string[] = EAN_L_PATTERNS.map(invertBits);
const EAN_G_PATTERNS: readonly string[] = EAN_R_PATTERNS.map(reverseString);

const EAN13_PARITY: readonly string[] = [
  'LLLLLL', // 0
  'LLGLGG', // 1
  'LLGGLG', // 2
  'LLGGGL', // 3
  'LGLLGG', // 4
  'LGGLLG', // 5
  'LGGGLL', // 6
  'LGLGLG', // 7
  'LGLGGL', // 8
  'LGGLGL', // 9
];

/**
 * ISO/IEC 15417 Code 128 bar/space width patterns for values 0..106.
 * Values 0..105 have 6 alternating elements (bar, space, bar, space, bar, space) summing to 11.
 * Value 106 (Stop) has 7 alternating elements summing to 13.
 */
const CODE128_WIDTHS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', // 0..7
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', // 8..15
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', // 16..23
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', // 24..31
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', // 32..39
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', // 40..47
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', // 48..55
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', // 56..63
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', // 64..71
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', // 72..79
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', // 80..87
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', // 88..95
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', // 96..103
  '211214', '211232', '2331112', // 104 (Start B), 105 (Start C), 106 (Stop)
];

const CODE128_START_B = 104;
const CODE128_STOP = 106;

function widthsToPattern(widths: string): string {
  let out = '';
  for (let i = 0; i < widths.length; i++) {
    const ch = widths[i];
    const count = ch === undefined ? 0 : Number(ch);
    out += (i % 2 === 0 ? '1' : '0').repeat(count);
  }
  return out;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getDigit(str: string, index: number): number {
  const ch = str[index];
  if (ch === undefined) {
    throw new Error(`Missing digit at index ${index}.`);
  }
  return ch.charCodeAt(0) - 48;
}

function getPatternEntry(table: readonly string[], index: number, label: string): string {
  const entry = table[index];
  if (entry === undefined) {
    throw new Error(`Invalid ${label} index: ${index}.`);
  }
  return entry;
}

/**
 * Computes the GS1 modulo-10 check digit for a 12-digit EAN-13 payload.
 */
export function computeEan13CheckDigit(digits12: string): number {
  const cleaned = digits12.trim();
  if (!/^\d{12}$/.test(cleaned)) {
    throw new Error('EAN-13 check digit input must be exactly 12 ASCII digits.');
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const weight = i % 2 === 0 ? 1 : 3;
    sum += getDigit(cleaned, i) * weight;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Encodes a 12-digit (computes check digit) or 13-digit (verifies check digit) EAN-13 barcode.
 * Produces a 95-module binary pattern.
 */
export function encodeEan13(input12or13: string): EncodedBarcode {
  const cleaned = input12or13.trim();
  if (!/^\d{12,13}$/.test(cleaned)) {
    throw new Error('EAN-13 input must be exactly 12 or 13 ASCII digits.');
  }
  const body = cleaned.slice(0, 12);
  const checkDigit = computeEan13CheckDigit(body);
  if (cleaned.length === 13) {
    const supplied = getDigit(cleaned, 12);
    if (supplied !== checkDigit) {
      throw new Error(
        `Invalid EAN-13 check digit: expected ${checkDigit}, received ${supplied}.`
      );
    }
  }
  const value = `${body}${checkDigit}`;
  const firstDigit = getDigit(value, 0);
  const parity = getPatternEntry(EAN13_PARITY, firstDigit, 'EAN-13 parity');

  let pattern = '101'; // Start guard (3 modules)
  for (let i = 1; i <= 6; i++) {
    const digit = getDigit(value, i);
    const mode = parity[i - 1];
    const table = mode === 'G' ? EAN_G_PATTERNS : EAN_L_PATTERNS;
    pattern += getPatternEntry(table, digit, 'EAN-13 left digit');
  }
  pattern += '01010'; // Center guard (5 modules)
  for (let i = 7; i <= 12; i++) {
    const digit = getDigit(value, i);
    pattern += getPatternEntry(EAN_R_PATTERNS, digit, 'EAN-13 right digit');
  }
  pattern += '101'; // End guard (3 modules)

  return {
    symbology: 'ean13',
    value,
    pattern,
    modules: pattern.length,
    checkDigit,
  };
}

/**
 * Computes the GS1 modulo-10 check digit for an 11-digit UPC-A payload.
 */
export function computeUpcaCheckDigit(digits11: string): number {
  const cleaned = digits11.trim();
  if (!/^\d{11}$/.test(cleaned)) {
    throw new Error('UPC-A check digit input must be exactly 11 ASCII digits.');
  }
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    const weight = i % 2 === 0 ? 3 : 1;
    sum += getDigit(cleaned, i) * weight;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Encodes an 11-digit (computes check digit) or 12-digit (verifies check digit) UPC-A barcode.
 * Produces a 95-module binary pattern.
 */
export function encodeUpca(input11or12: string): EncodedBarcode {
  const cleaned = input11or12.trim();
  if (!/^\d{11,12}$/.test(cleaned)) {
    throw new Error('UPC-A input must be exactly 11 or 12 ASCII digits.');
  }
  const body = cleaned.slice(0, 11);
  const checkDigit = computeUpcaCheckDigit(body);
  if (cleaned.length === 12) {
    const supplied = getDigit(cleaned, 11);
    if (supplied !== checkDigit) {
      throw new Error(
        `Invalid UPC-A check digit: expected ${checkDigit}, received ${supplied}.`
      );
    }
  }
  const value = `${body}${checkDigit}`;

  let pattern = '101'; // Start guard (3 modules)
  for (let i = 0; i < 6; i++) {
    const digit = getDigit(value, i);
    pattern += getPatternEntry(EAN_L_PATTERNS, digit, 'UPC-A left digit');
  }
  pattern += '01010'; // Center guard (5 modules)
  for (let i = 6; i < 12; i++) {
    const digit = getDigit(value, i);
    pattern += getPatternEntry(EAN_R_PATTERNS, digit, 'UPC-A right digit');
  }
  pattern += '101'; // End guard (3 modules)

  return {
    symbology: 'upca',
    value,
    pattern,
    modules: pattern.length,
    checkDigit,
  };
}

/**
 * Encodes printable ASCII text (char codes 32..126) using Code 128 Subset B.
 * Uses Start Code B (104), weighted modulo-103 checksum, and Stop symbol (106).
 * Total module length is `11 * text.length + 35`.
 */
export function encodeCode128B(text: string): EncodedBarcode {
  if (text.length === 0) {
    throw new Error('Code 128B input must not be empty.');
  }

  const symbolValues: number[] = [];
  let weightedSum = CODE128_START_B;

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 32 || code > 126) {
      throw new Error(
        `Code 128B only supports printable ASCII (32..126); received code ${code} at index ${i}.`
      );
    }
    const sym = code - 32;
    symbolValues.push(sym);
    weightedSum += sym * (i + 1);
  }

  const checkDigit = weightedSum % 103;
  let pattern = widthsToPattern(getPatternEntry(CODE128_WIDTHS, CODE128_START_B, 'Code 128'));
  for (const sym of symbolValues) {
    pattern += widthsToPattern(getPatternEntry(CODE128_WIDTHS, sym, 'Code 128'));
  }
  pattern += widthsToPattern(getPatternEntry(CODE128_WIDTHS, checkDigit, 'Code 128'));
  pattern += widthsToPattern(getPatternEntry(CODE128_WIDTHS, CODE128_STOP, 'Code 128'));

  return {
    symbology: 'code128b',
    value: text,
    pattern,
    modules: pattern.length,
    checkDigit,
  };
}

/**
 * Renders a binary barcode pattern as a standalone, XML-escaped SVG string.
 * Contiguous '1' modules are merged into single <rect> elements for crisp rendering.
 */
export function renderBarcodeSvg(
  pattern: string | readonly boolean[],
  label: string,
  options: BarcodeSvgOptions = {}
): string {
  const binary =
    typeof pattern === 'string'
      ? pattern
      : pattern.map((bit) => (bit ? '1' : '0')).join('');

  if (binary.length === 0) {
    throw new Error('Barcode pattern must not be empty.');
  }
  if (!/^[01]+$/.test(binary)) {
    throw new Error("Barcode pattern must contain only '0' and '1' characters.");
  }

  const moduleWidth = options.moduleWidth ?? 2;
  const barHeight = options.barHeight ?? 64;
  const quietZone = options.quietZone ?? 10;
  const showLabel = options.showLabel ?? true;
  const fontSize = options.fontSize ?? 12;
  const foreground = escapeXml(options.foreground ?? '#000000');
  const background = escapeXml(options.background ?? '#ffffff');

  if (!Number.isFinite(moduleWidth) || moduleWidth <= 0) {
    throw new Error('moduleWidth must be a positive finite number.');
  }
  if (!Number.isFinite(barHeight) || barHeight <= 0) {
    throw new Error('barHeight must be a positive finite number.');
  }
  if (!Number.isFinite(quietZone) || quietZone < 0) {
    throw new Error('quietZone must be a non-negative finite number.');
  }
  if (!Number.isFinite(fontSize) || fontSize <= 0) {
    throw new Error('fontSize must be a positive finite number.');
  }

  const safeLabel = escapeXml(label);
  const ariaLabel = escapeXml(label.length > 0 ? label : 'Barcode');
  const hasVisibleLabel = showLabel && label.length > 0;
  const textPadding = hasVisibleLabel ? fontSize + 8 : 0;
  const totalWidth = (binary.length + quietZone * 2) * moduleWidth;
  const totalHeight = barHeight + textPadding;

  const rects: string[] = [];
  let i = 0;
  while (i < binary.length) {
    if (binary[i] === '1') {
      const start = i;
      while (i < binary.length && binary[i] === '1') {
        i++;
      }
      const x = (quietZone + start) * moduleWidth;
      const w = (i - start) * moduleWidth;
      rects.push(`<rect x="${x}" y="0" width="${w}" height="${barHeight}" fill="${foreground}"/>`);
    } else {
      i++;
    }
  }

  const textNode = hasVisibleLabel
    ? `<text x="${totalWidth / 2}" y="${barHeight + fontSize + 2}" text-anchor="middle" font-family="monospace" font-size="${fontSize}" fill="${foreground}">${safeLabel}</text>`
    : '';

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${ariaLabel}" ` +
    `width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}" ` +
    `shape-rendering="crispEdges">` +
    `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="${background}"/>` +
    rects.join('') +
    textNode +
    `</svg>`
  );
}
