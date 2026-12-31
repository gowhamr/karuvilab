import { describe, expect, it } from 'vitest';
import { stripImageMetadata, type StripMetadataResult } from '@/src/lib/image-metadata-strip';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function ascii(text: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    out.push(text.charCodeAt(i) & 0xff);
  }
  return out;
}

function uint16BE(value: number): number[] {
  return [(value >>> 8) & 0xff, value & 0xff];
}

function uint32BE(value: number): number[] {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ];
}

function uint32LE(value: number): number[] {
  return [
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff,
  ];
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] ?? 0) |
      ((bytes[offset + 1] ?? 0) << 8) |
      ((bytes[offset + 2] ?? 0) << 16) |
      ((bytes[offset + 3] ?? 0) << 24)) >>>
    0
  );
}

function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i] ?? 0;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function assertByteAccounting(result: StripMetadataResult, inputLength: number): void {
  expect(result.originalBytes).toBe(inputLength);
  expect(result.strippedBytes).toBe(result.bytes.length);
  expect(result.removedBytes).toBe(inputLength - result.bytes.length);
  const removedSum = result.removed.reduce((sum, item) => sum + item.bytes, 0);
  expect(removedSum).toBe(result.removedBytes);
}

function containsSequence(haystack: Uint8Array, needle: Uint8Array): boolean {
  if (needle.length === 0) return true;
  if (needle.length > haystack.length) return false;
  for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    let match = true;
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

function jpegSegment(marker: number, payload: readonly number[]): Uint8Array {
  return new Uint8Array([0xff, marker, ...uint16BE(payload.length + 2), ...payload]);
}

function jpegBuild(segments: readonly Uint8Array[], sosTail?: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [new Uint8Array([0xff, 0xd8]), ...segments];
  if (sosTail !== undefined) {
    parts.push(sosTail);
  }
  return concatBytes(parts);
}

function jpegCollectMarkers(bytes: Uint8Array): number[] {
  const markers: number[] = [];
  let offset = 2;
  while (offset < bytes.length) {
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }
    const marker = bytes[offset];
    if (marker === undefined) break;
    offset += 1;
    markers.push(marker);
    if (marker === 0xda || marker === 0xd9) break;
    if ((marker >= 0xd0 && marker <= 0xd8) || marker === 0x01) continue;
    const len = ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
    offset += len;
  }
  return markers;
}

function pngChunk(type: string, data: readonly number[]): Uint8Array {
  const body = new Uint8Array([...ascii(type), ...data]);
  const checksum = crc32(body);
  return new Uint8Array([...uint32BE(data.length), ...body, ...uint32BE(checksum)]);
}

function pngBuild(chunks: readonly Uint8Array[]): Uint8Array {
  return concatBytes([new Uint8Array(PNG_SIGNATURE), ...chunks]);
}

function pngCollectChunkTypes(bytes: Uint8Array): string[] {
  const types: string[] = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const len =
      (((bytes[offset] ?? 0) << 24) |
        ((bytes[offset + 1] ?? 0) << 16) |
        ((bytes[offset + 2] ?? 0) << 8) |
        (bytes[offset + 3] ?? 0)) >>>
      0;
    const type = String.fromCharCode(
      bytes[offset + 4] ?? 0,
      bytes[offset + 5] ?? 0,
      bytes[offset + 6] ?? 0,
      bytes[offset + 7] ?? 0
    );
    types.push(type);
    offset += 12 + len;
    if (type === 'IEND') break;
  }
  return types;
}

function webpChunk(fourCC: string, payload: readonly number[]): Uint8Array {
  const padded = payload.length % 2 === 1 ? [...payload, 0x00] : [...payload];
  return new Uint8Array([...ascii(fourCC), ...uint32LE(payload.length), ...padded]);
}

function webpBuild(chunks: readonly Uint8Array[]): Uint8Array {
  const body = concatBytes(chunks);
  const riffHeader = new Uint8Array([
    ...ascii('RIFF'),
    ...uint32LE(4 + body.length),
    ...ascii('WEBP'),
  ]);
  return concatBytes([riffHeader, body]);
}

function webpCollectChunks(bytes: Uint8Array): Array<{ fourCC: string; payload: Uint8Array }> {
  const out: Array<{ fourCC: string; payload: Uint8Array }> = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const fourCC = String.fromCharCode(
      bytes[offset] ?? 0,
      bytes[offset + 1] ?? 0,
      bytes[offset + 2] ?? 0,
      bytes[offset + 3] ?? 0
    );
    const size = readUint32LE(bytes, offset + 4);
    const payload = bytes.slice(offset + 8, offset + 8 + size);
    out.push({ fourCC, payload });
    offset += 8 + size + (size & 1);
  }
  return out;
}

describe('stripImageMetadata', () => {
  describe('input validation', () => {
    it('throws on empty input', () => {
      expect(() => stripImageMetadata(new Uint8Array(0))).toThrow(/empty/i);
    });

    it('throws on unsupported formats', () => {
      expect(() => stripImageMetadata(new Uint8Array([0xff]))).toThrow(/unsupported/i);
      expect(() => stripImageMetadata(new Uint8Array(ascii('GIF89a\0\0\0\0')))).toThrow(
        /unsupported/i
      );
      expect(() =>
        stripImageMetadata(
          new Uint8Array([...ascii('RIFF'), ...uint32LE(4), ...ascii('WAVE')])
        )
      ).toThrow(/unsupported/i);
      expect(() => stripImageMetadata(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow(
        /unsupported/i
      );
    });
  });

  describe('JPEG', () => {
    const app0 = jpegSegment(0xe0, [...ascii('JFIF\0'), 1, 2, 0, 0, 1, 0, 1, 0, 0]);
    const app1Exif = jpegSegment(0xe1, [...ascii('Exif\0\0'), 0x49, 0x49, 0x2a, 0x00, 1, 2, 3]);
    const app1Xmp = jpegSegment(0xe1, [
      ...ascii('http://ns.adobe.com/xap/1.0/\0'),
      ...ascii('<xmp/>'),
    ]);
    const app2Icc = jpegSegment(0xe2, [...ascii('ICC_PROFILE\0'), 1, 1, 0xaa, 0xbb, 0xcc]);
    const app2Other = jpegSegment(0xe2, [...ascii('FPXR\0'), 0x10, 0x20]);
    const app3 = jpegSegment(0xe3, [0xde, 0xad]);
    const app13Iptc = jpegSegment(0xed, [...ascii('Photoshop 3.0\0'), 0x38, 0x42, 0x49, 0x4d]);
    const app14Adobe = jpegSegment(0xee, [...ascii('Adobe'), 0, 100, 0, 0, 0, 0, 2]);
    const app15 = jpegSegment(0xef, [0x01, 0x02]);
    const com = jpegSegment(0xfe, ascii('Secret Camera Comment'));
    const dqt = jpegSegment(0xdb, [0, 16, 11, 10, 16]);
    const sof0 = jpegSegment(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
    const dht = jpegSegment(0xc4, [0, 0, 1, 0, 0]);
    const dri = jpegSegment(0xdd, [0, 4]);
    // Include 0xFF 0x00 byte stuffing and an embedded 0xFF 0xE1 sequence inside entropy data.
    const sosTail = new Uint8Array([
      0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xab, 0xff, 0x00, 0xcd, 0xff,
      0xe1, 0x00, 0x05, 0x12, 0x34, 0xff, 0xd9,
    ]);

    it('strips EXIF/XMP/IPTC/APP3-13/APP15/COM/non-ICC APP2 and keeps structural + ICC APP2 by default', () => {
      const input = jpegBuild(
        [
          app0,
          app1Exif,
          app1Xmp,
          app2Icc,
          app2Other,
          app3,
          app13Iptc,
          app14Adobe,
          app15,
          com,
          dqt,
          sof0,
          dht,
          dri,
        ],
        sosTail
      );
      const snapshot = input.slice();
      const result = stripImageMetadata(input);

      expect(result.format).toBe('jpeg');
      expect(result.preservedColorProfile).toBe(true);
      assertByteAccounting(result, input.length);
      expect(input).toEqual(snapshot);

      expect(jpegCollectMarkers(result.bytes)).toEqual([
        0xe0, 0xe2, 0xee, 0xdb, 0xc0, 0xc4, 0xdd, 0xda,
      ]);
      expect(result.removed).toEqual([
        { kind: 'APP1 (EXIF)', bytes: app1Exif.length },
        { kind: 'APP1 (XMP)', bytes: app1Xmp.length },
        { kind: 'APP2', bytes: app2Other.length },
        { kind: 'APP3', bytes: app3.length },
        { kind: 'APP13 (IPTC)', bytes: app13Iptc.length },
        { kind: 'APP15', bytes: app15.length },
        { kind: 'COM', bytes: com.length },
      ]);
      // Entropy scan bytes + EOI preserved verbatim.
      expect(result.bytes.subarray(result.bytes.length - sosTail.length)).toEqual(sosTail);
    });

    it('strips ICC APP2 when preserveColorProfile is false', () => {
      const input = jpegBuild([app0, app2Icc, app14Adobe, sof0], sosTail);
      const result = stripImageMetadata(input, { preserveColorProfile: false });

      expect(result.preservedColorProfile).toBe(false);
      assertByteAccounting(result, input.length);
      expect(jpegCollectMarkers(result.bytes)).toEqual([0xe0, 0xee, 0xc0, 0xda]);
      expect(result.removed).toEqual([{ kind: 'APP2 (ICC_PROFILE)', bytes: app2Icc.length }]);
      expect(result.bytes.subarray(result.bytes.length - sosTail.length)).toEqual(sosTail);
    });

    it('handles repeated 0xFF fill bytes and standalone markers safely', () => {
      const filledApp1 = concatBytes([new Uint8Array([0xff, 0xff]), app1Exif]);
      const rst0 = new Uint8Array([0xff, 0xd0]);
      const tem = new Uint8Array([0xff, 0x01]);
      const input = jpegBuild([app0, filledApp1, rst0, tem, sof0], sosTail);
      const result = stripImageMetadata(input);

      assertByteAccounting(result, input.length);
      expect(jpegCollectMarkers(result.bytes)).toEqual([0xe0, 0xd0, 0x01, 0xc0, 0xda]);
      expect(result.removed).toEqual([{ kind: 'APP1 (EXIF)', bytes: filledApp1.length }]);
    });

    it('reports preservedColorProfile false when no ICC APP2 segment exists', () => {
      const input = jpegBuild([app0, app1Exif, sof0], sosTail);
      const result = stripImageMetadata(input, { preserveColorProfile: true });
      expect(result.preservedColorProfile).toBe(false);
      assertByteAccounting(result, input.length);
    });

    it('handles headers-only JPEG ending in EOI and strips trailing bytes after EOI', () => {
      const input = jpegBuild([app0, app1Exif, new Uint8Array([0xff, 0xd9, 0xde, 0xad])]);
      const result = stripImageMetadata(input);
      assertByteAccounting(result, input.length);
      expect(jpegCollectMarkers(result.bytes)).toEqual([0xe0, 0xd9]);
      expect(result.removed).toEqual([
        { kind: 'APP1 (EXIF)', bytes: app1Exif.length },
        { kind: 'JPEG trailing data after EOI', bytes: 2 },
      ]);
    });

    it('throws on truncated or malformed JPEG segments', () => {
      // Truncated length field
      expect(() => stripImageMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00]))).toThrow(
        /truncated/i
      );
      // Length < 2
      expect(() =>
        stripImageMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x01]))
      ).toThrow(/invalid jpeg segment length/i);
      // Truncated payload
      expect(() =>
        stripImageMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x01, 0x02]))
      ).toThrow(/truncated/i);
      // Trailing 0xFF
      expect(() => stripImageMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xff]))).toThrow(
        /truncated/i
      );
      // Invalid stuffed byte before SOS
      expect(() => stripImageMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0x00]))).toThrow(
        /0xFF00/i
      );
      // Missing 0xFF marker prefix
      expect(() => stripImageMetadata(new Uint8Array([0xff, 0xd8, 0x12, 0x34]))).toThrow(
        /0xFF/i
      );
    });
  });

  describe('PNG', () => {
    const ihdr = pngChunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
    const plte = pngChunk('PLTE', [0, 0, 0, 255, 255, 255]);
    const trns = pngChunk('tRNS', [255]);
    const phys = pngChunk('pHYs', [0, 0, 0x0b, 0x13, 0, 0, 0x0b, 0x13, 1]);
    const actl = pngChunk('acTL', [0, 0, 0, 1, 0, 0, 0, 0]);
    const fctl = pngChunk('fcTL', [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1]);
    const fdat = pngChunk('fdAT', [0, 0, 0, 1, 0x78, 0x9c]);
    const iccp = pngChunk('iCCP', [...ascii('sRGB'), 0, 0, 0x78, 0x9c]);
    const srgb = pngChunk('sRGB', [0]);
    const gama = pngChunk('gAMA', uint32BE(45455));
    const chrm = pngChunk('cHRM', [0, 0, 0, 1]);
    const text = pngChunk('tEXt', [...ascii('Author'), 0, ...ascii('Alice')]);
    const itxt = pngChunk('iTXt', [...ascii('Description'), 0, 0, 0, 0, 0, ...ascii('GPS')]);
    const ztxt = pngChunk('zTXt', [...ascii('Software'), 0, 0, 0x78, 0x9c]);
    const exif = pngChunk('eXIf', [0x49, 0x49, 0x2a, 0x00]);
    const time = pngChunk('tIME', [0x07, 0xea, 12, 26, 12, 0, 0]);
    const cabx = pngChunk('caBX', [1, 2, 3, 4]);
    const idat = pngChunk('IDAT', [0x78, 0x9c, 0x63, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01]);
    const iend = pngChunk('IEND', []);

    it('strips metadata chunks and preserves structural + color chunks by default', () => {
      const input = pngBuild([
        ihdr,
        plte,
        trns,
        phys,
        actl,
        fctl,
        iccp,
        srgb,
        gama,
        chrm,
        text,
        itxt,
        ztxt,
        exif,
        time,
        cabx,
        idat,
        fdat,
        iend,
      ]);
      const snapshot = input.slice();
      const result = stripImageMetadata(input);

      expect(result.format).toBe('png');
      expect(result.preservedColorProfile).toBe(true);
      assertByteAccounting(result, input.length);
      expect(input).toEqual(snapshot);

      expect(pngCollectChunkTypes(result.bytes)).toEqual([
        'IHDR',
        'PLTE',
        'tRNS',
        'pHYs',
        'acTL',
        'fcTL',
        'iCCP',
        'sRGB',
        'gAMA',
        'cHRM',
        'IDAT',
        'fdAT',
        'IEND',
      ]);
      expect(result.removed).toEqual([
        { kind: 'tEXt', bytes: text.length },
        { kind: 'iTXt', bytes: itxt.length },
        { kind: 'zTXt', bytes: ztxt.length },
        { kind: 'eXIf', bytes: exif.length },
        { kind: 'tIME', bytes: time.length },
        { kind: 'caBX', bytes: cabx.length },
      ]);
      expect(containsSequence(result.bytes, idat)).toBe(true);
      expect(containsSequence(result.bytes, iccp)).toBe(true);
      expect(containsSequence(result.bytes, srgb)).toBe(true);
    });

    it('strips color profile chunks when preserveColorProfile is false', () => {
      const input = pngBuild([ihdr, iccp, srgb, gama, chrm, text, idat, iend]);
      const result = stripImageMetadata(input, { preserveColorProfile: false });

      expect(result.preservedColorProfile).toBe(false);
      assertByteAccounting(result, input.length);
      expect(pngCollectChunkTypes(result.bytes)).toEqual(['IHDR', 'IDAT', 'IEND']);
      expect(result.removed).toEqual([
        { kind: 'iCCP', bytes: iccp.length },
        { kind: 'sRGB', bytes: srgb.length },
        { kind: 'gAMA', bytes: gama.length },
        { kind: 'cHRM', bytes: chrm.length },
        { kind: 'tEXt', bytes: text.length },
      ]);
    });

    it('handles trailing bytes after IEND and reports preservedColorProfile false when absent', () => {
      const input = concatBytes([pngBuild([ihdr, idat, iend]), new Uint8Array([0xca, 0xfe])]);
      const result = stripImageMetadata(input);
      expect(result.preservedColorProfile).toBe(false);
      assertByteAccounting(result, input.length);
      expect(result.removed).toEqual([{ kind: 'PNG trailing data after IEND', bytes: 2 }]);
    });

    it('throws on truncated PNG chunks', () => {
      const shortHeader = concatBytes([new Uint8Array(PNG_SIGNATURE), new Uint8Array(8)]);
      expect(() => stripImageMetadata(shortHeader)).toThrow(/truncated/i);

      const truncatedData = new Uint8Array([
        ...PNG_SIGNATURE,
        ...uint32BE(20),
        ...ascii('tEXt'),
        1,
        2,
        3,
        0,
        0,
        0,
        0,
      ]);
      expect(() => stripImageMetadata(truncatedData)).toThrow(/truncated/i);
    });
  });

  describe('WebP', () => {
    // Byte 0 flags: 0x20 (ICC) | 0x10 (alpha) | 0x08 (EXIF) | 0x04 (XMP) | 0x02 (animation) = 0x3E
    const vp8xPayload = [0x3e, 0, 0, 0, 9, 0, 0, 9, 0, 0];
    const vp8x = webpChunk('VP8X', vp8xPayload);
    const iccp = webpChunk('ICCP', [0x11, 0x22, 0x33]); // odd length (3) -> padded to 4
    const vp8 = webpChunk('VP8 ', [0x9d, 0x01, 0x2a, 0x01, 0x00, 0x01, 0x00]); // odd length (7)
    const exif = webpChunk('EXIF', [0x45, 0x78, 0x69, 0x66, 0x99]); // odd length (5) -> 6 bytes payload+pad
    const xmp = webpChunk('XMP ', ascii('<x/>!')); // odd length (5) -> 6 bytes payload+pad

    it('strips odd-padded EXIF/XMP, clears VP8X EXIF/XMP flags, preserves ICCP and updates RIFF size', () => {
      const input = webpBuild([vp8x, iccp, vp8, exif, xmp]);
      const snapshot = input.slice();
      const result = stripImageMetadata(input);

      expect(result.format).toBe('webp');
      expect(result.preservedColorProfile).toBe(true);
      assertByteAccounting(result, input.length);
      expect(input).toEqual(snapshot);
      expect(readUint32LE(result.bytes, 4)).toBe(result.bytes.length - 8);

      const chunks = webpCollectChunks(result.bytes);
      expect(chunks.map((c) => c.fourCC)).toEqual(['VP8X', 'ICCP', 'VP8 ']);
      // Keeps ICC (0x20), alpha (0x10), animation (0x02); clears EXIF (0x08) and XMP (0x04).
      expect(chunks[0]?.payload[0]).toBe(0x32);
      expect(chunks[1]?.payload).toEqual(new Uint8Array([0x11, 0x22, 0x33]));
      expect(result.removed).toEqual([
        { kind: 'EXIF', bytes: exif.length },
        { kind: 'XMP ', bytes: xmp.length },
      ]);
    });

    it('strips ICCP and clears VP8X ICC bit (0x20) when preserveColorProfile is false', () => {
      const input = webpBuild([vp8x, iccp, vp8, exif, xmp]);
      const result = stripImageMetadata(input, { preserveColorProfile: false });

      expect(result.preservedColorProfile).toBe(false);
      assertByteAccounting(result, input.length);
      expect(readUint32LE(result.bytes, 4)).toBe(result.bytes.length - 8);

      const chunks = webpCollectChunks(result.bytes);
      expect(chunks.map((c) => c.fourCC)).toEqual(['VP8X', 'VP8 ']);
      // Keeps alpha (0x10) and animation (0x02); clears ICC (0x20), EXIF (0x08), XMP (0x04).
      expect(chunks[0]?.payload[0]).toBe(0x12);
      expect(result.removed).toEqual([
        { kind: 'ICCP', bytes: iccp.length },
        { kind: 'EXIF', bytes: exif.length },
        { kind: 'XMP ', bytes: xmp.length },
      ]);
    });

    it('handles simple WebP without VP8X and reports preservedColorProfile false', () => {
      const input = webpBuild([vp8, exif]);
      const result = stripImageMetadata(input);

      expect(result.preservedColorProfile).toBe(false);
      assertByteAccounting(result, input.length);
      expect(readUint32LE(result.bytes, 4)).toBe(result.bytes.length - 8);
      expect(webpCollectChunks(result.bytes).map((c) => c.fourCC)).toEqual(['VP8 ']);
    });

    it('throws on truncated WebP chunks and missing odd-length pad byte', () => {
      const header = [...ascii('RIFF'), ...uint32LE(20), ...ascii('WEBP')];
      // Truncated chunk header
      expect(() => stripImageMetadata(new Uint8Array([...header, ...ascii('EXI')]))).toThrow(
        /truncated/i
      );
      // Truncated payload
      expect(() =>
        stripImageMetadata(
          new Uint8Array([...header, ...ascii('EXIF'), ...uint32LE(10), 1, 2, 3])
        )
      ).toThrow(/truncated/i);
      // Odd payload length missing required padding byte
      expect(() =>
        stripImageMetadata(
          new Uint8Array([...header, ...ascii('EXIF'), ...uint32LE(3), 1, 2, 3])
        )
      ).toThrow(/padding/i);
    });
  });
});
