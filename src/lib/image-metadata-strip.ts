export type ImageStripFormat = 'jpeg' | 'png' | 'webp';

export interface StripMetadataOptions {
  preserveColorProfile?: boolean;
}

export interface RemovedMetadataItem {
  kind: string;
  bytes: number;
}

export interface StripMetadataResult {
  bytes: Uint8Array;
  format: ImageStripFormat;
  originalBytes: number;
  strippedBytes: number;
  removedBytes: number;
  removed: RemovedMetadataItem[];
  preservedColorProfile: boolean;
}

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const RIFF_MAGIC = new Uint8Array([0x52, 0x49, 0x46, 0x46]); // "RIFF"
const WEBP_MAGIC = new Uint8Array([0x57, 0x45, 0x42, 0x50]); // "WEBP"

const JPEG_ICC_PREFIX = asciiBytes('ICC_PROFILE\0');
const JPEG_EXIF_PREFIX = asciiBytes('Exif\0\0');
const JPEG_XMP_PREFIX = asciiBytes('http://ns.adobe.com/xap/1.0/\0');

const PNG_PRESERVED_CHUNKS = new Set([
  'IHDR',
  'PLTE',
  'IDAT',
  'IEND',
  'tRNS',
  'pHYs',
  'acTL',
  'fcTL',
  'fdAT',
]);

const PNG_COLOR_CHUNKS = new Set(['iCCP', 'sRGB', 'gAMA', 'cHRM']);

const PNG_METADATA_CHUNKS = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME']);

const VP8X_FLAG_XMP = 0x04;
const VP8X_FLAG_EXIF = 0x08;
const VP8X_FLAG_ICC = 0x20;

const MAX_UINT32 = 0xffffffff;

function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    out[i] = text.charCodeAt(i) & 0xff;
  }
  return out;
}

function readByte(bytes: Uint8Array, offset: number, context: string): number {
  const value = bytes[offset];
  if (value === undefined) {
    throw new Error(`Truncated ${context} at offset ${offset}.`);
  }
  return value;
}

function readUint16BE(bytes: Uint8Array, offset: number, context: string): number {
  if (offset + 2 > bytes.length) {
    throw new Error(`Truncated ${context} at offset ${offset}.`);
  }
  const b0 = readByte(bytes, offset, context);
  const b1 = readByte(bytes, offset + 1, context);
  return (b0 << 8) | b1;
}

function readUint32BE(bytes: Uint8Array, offset: number, context: string): number {
  if (offset + 4 > bytes.length) {
    throw new Error(`Truncated ${context} at offset ${offset}.`);
  }
  const b0 = readByte(bytes, offset, context);
  const b1 = readByte(bytes, offset + 1, context);
  const b2 = readByte(bytes, offset + 2, context);
  const b3 = readByte(bytes, offset + 3, context);
  return ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
}

function readUint32LE(bytes: Uint8Array, offset: number, context: string): number {
  if (offset + 4 > bytes.length) {
    throw new Error(`Truncated ${context} at offset ${offset}.`);
  }
  const b0 = readByte(bytes, offset, context);
  const b1 = readByte(bytes, offset + 1, context);
  const b2 = readByte(bytes, offset + 2, context);
  const b3 = readByte(bytes, offset + 3, context);
  return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0;
}

function writeUint32LE(target: Uint8Array, offset: number, value: number): void {
  const u32 = value >>> 0;
  target[offset] = u32 & 0xff;
  target[offset + 1] = (u32 >>> 8) & 0xff;
  target[offset + 2] = (u32 >>> 16) & 0xff;
  target[offset + 3] = (u32 >>> 24) & 0xff;
}

function readAscii4(bytes: Uint8Array, offset: number, context: string): string {
  if (offset + 4 > bytes.length) {
    throw new Error(`Truncated ${context} at offset ${offset}.`);
  }
  const c0 = readByte(bytes, offset, context);
  const c1 = readByte(bytes, offset + 1, context);
  const c2 = readByte(bytes, offset + 2, context);
  const c3 = readByte(bytes, offset + 3, context);
  return String.fromCharCode(c0, c1, c2, c3);
}

function matchesBytes(bytes: Uint8Array, offset: number, pattern: Uint8Array): boolean {
  if (offset < 0 || offset + pattern.length > bytes.length) {
    return false;
  }
  for (let i = 0; i < pattern.length; i += 1) {
    if (bytes[offset + i] !== pattern[i]) {
      return false;
    }
  }
  return true;
}

function concatChunks(chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    if (chunk !== undefined) {
      total += chunk.length;
    }
  }
  const out = new Uint8Array(total);
  let cursor = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    if (chunk !== undefined) {
      out.set(chunk, cursor);
      cursor += chunk.length;
    }
  }
  return out;
}

function detectFormat(input: Uint8Array): ImageStripFormat {
  if (input.length === 0) {
    throw new Error('Cannot strip metadata from empty input.');
  }
  if (input.length >= 2 && input[0] === 0xff && input[1] === 0xd8) {
    return 'jpeg';
  }
  if (matchesBytes(input, 0, PNG_SIGNATURE)) {
    return 'png';
  }
  if (
    input.length >= 12 &&
    matchesBytes(input, 0, RIFF_MAGIC) &&
    matchesBytes(input, 8, WEBP_MAGIC)
  ) {
    return 'webp';
  }
  throw new Error('Unsupported image format. Expected JPEG, PNG, or WebP.');
}

function isStandaloneJpegMarker(marker: number): boolean {
  return (marker >= 0xd0 && marker <= 0xd9) || marker === 0x01;
}

function formatMarkerHex(marker: number): string {
  return `0x${marker.toString(16).toUpperCase().padStart(2, '0')}`;
}

function classifyStrippedJpegMarker(marker: number, payload: Uint8Array): string {
  if (marker === 0xe1) {
    if (matchesBytes(payload, 0, JPEG_EXIF_PREFIX)) {
      return 'APP1 (EXIF)';
    }
    if (matchesBytes(payload, 0, JPEG_XMP_PREFIX)) {
      return 'APP1 (XMP)';
    }
    return 'APP1';
  }
  if (marker === 0xe2) {
    return matchesBytes(payload, 0, JPEG_ICC_PREFIX) ? 'APP2 (ICC_PROFILE)' : 'APP2';
  }
  if (marker === 0xed) {
    return 'APP13 (IPTC)';
  }
  if (marker >= 0xe3 && marker <= 0xef) {
    return `APP${marker - 0xe0}`;
  }
  if (marker === 0xfe) {
    return 'COM';
  }
  return formatMarkerHex(marker);
}

function stripJpeg(input: Uint8Array, preserveColorProfile: boolean): StripMetadataResult {
  const kept: Uint8Array[] = [input.subarray(0, 2)];
  const removed: RemovedMetadataItem[] = [];
  let preservedColorProfile = false;
  let offset = 2;

  while (offset < input.length) {
    const markerPrefixStart = offset;
    const prefixByte = readByte(input, offset, 'JPEG marker prefix');
    if (prefixByte !== 0xff) {
      throw new Error(
        `Invalid JPEG stream: expected marker prefix 0xFF at offset ${offset}, found ${formatMarkerHex(prefixByte)}.`
      );
    }

    while (offset < input.length && input[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= input.length) {
      throw new Error('Truncated JPEG marker at end of stream.');
    }

    const marker = readByte(input, offset, 'JPEG marker');
    if (marker === 0x00) {
      throw new Error(
        `Invalid JPEG marker 0xFF00 (stuffed byte) before SOS at offset ${markerPrefixStart}.`
      );
    }
    offset += 1;

    if (marker === 0xda) {
      // SOS: preserve header, entropy-coded scan data, and trailing EOI verbatim.
      kept.push(input.subarray(markerPrefixStart));
      break;
    }

    if (isStandaloneJpegMarker(marker)) {
      kept.push(input.subarray(markerPrefixStart, offset));
      if (marker === 0xd9) {
        if (offset < input.length) {
          removed.push({
            kind: 'JPEG trailing data after EOI',
            bytes: input.length - offset,
          });
        }
        break;
      }
      continue;
    }

    const markerHex = formatMarkerHex(marker);
    if (offset + 2 > input.length) {
      throw new Error(
        `Truncated JPEG segment length for marker ${markerHex} at offset ${offset}.`
      );
    }
    const segLen = readUint16BE(input, offset, `JPEG segment length (${markerHex})`);
    if (segLen < 2) {
      throw new Error(
        `Invalid JPEG segment length ${segLen} for marker ${markerHex} at offset ${offset}.`
      );
    }
    const segmentEnd = offset + segLen;
    if (segmentEnd > input.length) {
      throw new Error(
        `Truncated JPEG segment ${markerHex} at offset ${offset}: length ${segLen} exceeds remaining ${input.length - offset} bytes.`
      );
    }

    const payload = input.subarray(offset + 2, segmentEnd);
    let keepSegment = true;

    if (marker === 0xe0 || marker === 0xee) {
      // Always preserve APP0 (JFIF) and APP14 (Adobe color transform).
      keepSegment = true;
    } else if (marker === 0xe2) {
      if (preserveColorProfile && matchesBytes(payload, 0, JPEG_ICC_PREFIX)) {
        keepSegment = true;
        preservedColorProfile = true;
      } else {
        keepSegment = false;
      }
    } else if (marker === 0xe1 || (marker >= 0xe3 && marker <= 0xed) || marker === 0xef || marker === 0xfe) {
      keepSegment = false;
    }

    if (keepSegment) {
      kept.push(input.subarray(markerPrefixStart, segmentEnd));
    } else {
      removed.push({
        kind: classifyStrippedJpegMarker(marker, payload),
        bytes: segmentEnd - markerPrefixStart,
      });
    }

    offset = segmentEnd;
  }

  const output = concatChunks(kept);
  return {
    bytes: output,
    format: 'jpeg',
    originalBytes: input.length,
    strippedBytes: output.length,
    removedBytes: input.length - output.length,
    removed,
    preservedColorProfile,
  };
}

function isCriticalPngChunk(chunkType: string): boolean {
  const first = chunkType.charCodeAt(0);
  return first >= 0x41 && first <= 0x5a;
}

function stripPng(input: Uint8Array, preserveColorProfile: boolean): StripMetadataResult {
  const kept: Uint8Array[] = [input.subarray(0, PNG_SIGNATURE.length)];
  const removed: RemovedMetadataItem[] = [];
  let preservedColorProfile = false;
  let offset = PNG_SIGNATURE.length;

  while (offset < input.length) {
    if (offset + 12 > input.length) {
      throw new Error(
        `Truncated PNG chunk header or CRC at offset ${offset}: need at least 12 bytes, found ${input.length - offset}.`
      );
    }

    const dataLength = readUint32BE(input, offset, 'PNG chunk length');
    const chunkType = readAscii4(input, offset + 4, 'PNG chunk type');
    const remainingDataSpace = input.length - offset - 12;
    if (dataLength > remainingDataSpace) {
      throw new Error(
        `Truncated PNG chunk "${chunkType}" at offset ${offset}: expected ${dataLength} data bytes, found ${remainingDataSpace}.`
      );
    }

    const chunkEnd = offset + 12 + dataLength;
    let keepChunk = false;

    if (PNG_PRESERVED_CHUNKS.has(chunkType)) {
      keepChunk = true;
    } else if (PNG_COLOR_CHUNKS.has(chunkType)) {
      if (preserveColorProfile) {
        keepChunk = true;
        preservedColorProfile = true;
      }
    } else if (PNG_METADATA_CHUNKS.has(chunkType)) {
      keepChunk = false;
    } else if (isCriticalPngChunk(chunkType)) {
      keepChunk = true;
    }

    if (keepChunk) {
      kept.push(input.subarray(offset, chunkEnd));
    } else {
      removed.push({
        kind: chunkType,
        bytes: chunkEnd - offset,
      });
    }

    offset = chunkEnd;
    if (chunkType === 'IEND') {
      if (offset < input.length) {
        removed.push({
          kind: 'PNG trailing data after IEND',
          bytes: input.length - offset,
        });
      }
      break;
    }
  }

  const output = concatChunks(kept);
  return {
    bytes: output,
    format: 'png',
    originalBytes: input.length,
    strippedBytes: output.length,
    removedBytes: input.length - output.length,
    removed,
    preservedColorProfile,
  };
}

function stripWebp(input: Uint8Array, preserveColorProfile: boolean): StripMetadataResult {
  const headerCopy = input.slice(0, 12);
  const kept: Uint8Array[] = [headerCopy];
  const removed: RemovedMetadataItem[] = [];
  let preservedColorProfile = false;
  let offset = 12;

  while (offset < input.length) {
    if (offset + 8 > input.length) {
      throw new Error(
        `Truncated WebP chunk header at offset ${offset}: need 8 bytes, found ${input.length - offset}.`
      );
    }

    const fourCC = readAscii4(input, offset, 'WebP chunk FourCC');
    const chunkSize = readUint32LE(input, offset + 4, `WebP chunk size (${fourCC})`);
    const paddedSize = chunkSize + (chunkSize & 1);
    const remainingPayloadSpace = input.length - offset - 8;

    if (chunkSize > remainingPayloadSpace) {
      throw new Error(
        `Truncated WebP chunk "${fourCC}" at offset ${offset}: expected ${chunkSize} payload bytes, found ${remainingPayloadSpace}.`
      );
    }
    if (paddedSize > remainingPayloadSpace) {
      throw new Error(
        `Truncated WebP chunk "${fourCC}" padding byte at offset ${offset + 8 + chunkSize}.`
      );
    }

    const chunkEnd = offset + 8 + paddedSize;

    if (fourCC === 'EXIF' || fourCC === 'XMP ') {
      removed.push({
        kind: fourCC,
        bytes: chunkEnd - offset,
      });
    } else if (fourCC === 'ICCP') {
      if (preserveColorProfile) {
        kept.push(input.subarray(offset, chunkEnd));
        preservedColorProfile = true;
      } else {
        removed.push({
          kind: fourCC,
          bytes: chunkEnd - offset,
        });
      }
    } else if (fourCC === 'VP8X') {
      const vp8xCopy = input.slice(offset, chunkEnd);
      if (chunkSize >= 10) {
        const flags = readByte(vp8xCopy, 8, 'VP8X flags');
        const clearMask =
          VP8X_FLAG_XMP | VP8X_FLAG_EXIF | (preserveColorProfile ? 0 : VP8X_FLAG_ICC);
        vp8xCopy[8] = flags & ~clearMask;
      }
      kept.push(vp8xCopy);
    } else {
      kept.push(input.subarray(offset, chunkEnd));
    }

    offset = chunkEnd;
  }

  const output = concatChunks(kept);
  const riffSize = output.length - 8;
  if (riffSize > MAX_UINT32) {
    throw new Error('Stripped WebP exceeds maximum RIFF size (4 GiB).');
  }
  writeUint32LE(output, 4, riffSize);

  return {
    bytes: output,
    format: 'webp',
    originalBytes: input.length,
    strippedBytes: output.length,
    removedBytes: input.length - output.length,
    removed,
    preservedColorProfile,
  };
}

export function stripImageMetadata(
  input: Uint8Array,
  options?: StripMetadataOptions
): StripMetadataResult {
  const preserveColorProfile = options?.preserveColorProfile ?? true;
  const format = detectFormat(input);

  switch (format) {
    case 'jpeg':
      return stripJpeg(input, preserveColorProfile);
    case 'png':
      return stripPng(input, preserveColorProfile);
    case 'webp':
      return stripWebp(input, preserveColorProfile);
  }
}
