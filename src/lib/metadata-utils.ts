/**
 * Pure metadata parsing & privacy classification utilities.
 * Shared between src/workers/karuvi.worker.ts and Node/Vitest unit tests (TD-048).
 * Zero Worker/DOM globals.
 */

import type { PrivacyFinding } from '../features/metadata-viewer/types';

export const MAGIC_MAP: Record<string, { format: string; mime: string; ext: string[] }> = {
  'FFD8FFE0': { format: 'JPEG', mime: 'image/jpeg', ext: ['jpg', 'jpeg'] },
  'FFD8FFE1': { format: 'JPEG', mime: 'image/jpeg', ext: ['jpg', 'jpeg'] },
  'FFD8FFE2': { format: 'JPEG', mime: 'image/jpeg', ext: ['jpg', 'jpeg'] },
  '89504E47': { format: 'PNG', mime: 'image/png', ext: ['png'] },
  '47494638': { format: 'GIF', mime: 'image/gif', ext: ['gif'] },
  '25504446': { format: 'PDF', mime: 'application/pdf', ext: ['pdf'] },
  '504B0304': { format: 'ZIP', mime: 'application/zip', ext: ['zip', 'docx', 'xlsx', 'pptx', 'epub'] },
  '52494646': { format: 'RIFF', mime: 'image/webp', ext: ['webp', 'wav', 'avi'] },
  '4D4D002A': { format: 'TIFF (Big Endian)', mime: 'image/tiff', ext: ['tif', 'tiff'] },
  '49492A00': { format: 'TIFF (Little Endian)', mime: 'image/tiff', ext: ['tif', 'tiff'] },
  '424D': { format: 'BMP', mime: 'image/bmp', ext: ['bmp'] },
  '4D5A': { format: 'Windows Executable', mime: 'application/x-msdownload', ext: ['exe', 'dll'] },
  '7F454C46': { format: 'ELF Executable', mime: 'application/x-executable', ext: ['elf', 'so'] },
};

export function toHex(buffer: Uint8Array): string {
  return Array.from(buffer).map(b => b.toString(16).padStart(2, '0').toUpperCase()).join('');
}

export function identifyMagic(hex: string): { format: string; mime: string; ext: string[] } | null {
  for (const [magic, info] of Object.entries(MAGIC_MAP)) {
    if (hex.startsWith(magic)) {
      if (magic === '52494646' && hex.length >= 24) {
        const webpTag = hex.substring(16, 24);
        if (webpTag === '57454250') return { format: 'WebP', mime: 'image/webp', ext: ['webp'] };
      }
      return info;
    }
  }
  return null;
}

// ─── EXIF Tag Dictionary ──────────────────────────────────────────────────────
export const EXIF_TAGS: Record<number, string> = {
  0x010F: 'Make', 0x0110: 'Model', 0x0112: 'Orientation',
  0x011A: 'XResolution', 0x011B: 'YResolution', 0x0128: 'ResolutionUnit',
  0x0131: 'Software', 0x0132: 'DateTime', 0x013B: 'Artist',
  0x013E: 'WhitePoint', 0x013F: 'PrimaryChromaticities',
  0x0213: 'YCbCrPositioning', 0x8298: 'Copyright',
  0x8769: 'ExifIFD', 0x8825: 'GPSIFD',
  // ExifIFD tags
  0x829A: 'ExposureTime', 0x829D: 'FNumber', 0x8822: 'ExposureProgram',
  0x8827: 'ISOSpeedRatings', 0x9000: 'ExifVersion', 0x9003: 'DateTimeOriginal',
  0x9004: 'DateTimeDigitized', 0x9201: 'ShutterSpeedValue', 0x9202: 'ApertureValue',
  0x9203: 'BrightnessValue', 0x9204: 'ExposureBiasValue', 0x9205: 'MaxApertureValue',
  0x9206: 'SubjectDistance', 0x9207: 'MeteringMode', 0x9208: 'LightSource',
  0x9209: 'Flash', 0x920A: 'FocalLength', 0x9214: 'SubjectArea',
  0x927C: 'MakerNote', 0x9286: 'UserComment', 0x9290: 'SubSecTime',
  0xA000: 'FlashPixVersion', 0xA001: 'ColorSpace', 0xA002: 'PixelXDimension',
  0xA003: 'PixelYDimension', 0xA004: 'RelatedSoundFile', 0xA005: 'InteroperabilityIFD',
  0xA20B: 'FlashEnergy', 0xA20E: 'FocalPlaneXResolution', 0xA20F: 'FocalPlaneYResolution',
  0xA210: 'FocalPlaneResolutionUnit', 0xA214: 'SubjectLocation',
  0xA215: 'ExposureIndex', 0xA217: 'SensingMethod', 0xA300: 'FileSource',
  0xA301: 'SceneType', 0xA302: 'CFAPattern', 0xA401: 'CustomRendered',
  0xA402: 'ExposureMode', 0xA403: 'WhiteBalance', 0xA404: 'DigitalZoomRatio',
  0xA405: 'FocalLengthIn35mmFilm', 0xA406: 'SceneCaptureType',
  0xA407: 'GainControl', 0xA408: 'Contrast', 0xA409: 'Saturation',
  0xA40A: 'Sharpness', 0xA40B: 'DeviceSettingDescription',
  0xA40C: 'SubjectDistanceRange', 0xA420: 'ImageUniqueID',
  0xA430: 'CameraOwnerName', 0xA431: 'BodySerialNumber', 0xA432: 'LensSpecification',
  0xA433: 'LensMake', 0xA434: 'LensModel', 0xA435: 'LensSerialNumber',
};

export const GPS_TAGS: Record<number, string> = {
  0x0000: 'GPSVersionID', 0x0001: 'GPSLatitudeRef', 0x0002: 'GPSLatitude',
  0x0003: 'GPSLongitudeRef', 0x0004: 'GPSLongitude', 0x0005: 'GPSAltitudeRef',
  0x0006: 'GPSAltitude', 0x0007: 'GPSTimeStamp', 0x0008: 'GPSSatellites',
  0x0009: 'GPSStatus', 0x000A: 'GPSMeasureMode', 0x000B: 'GPSDOP',
  0x000C: 'GPSSpeedRef', 0x000D: 'GPSSpeed', 0x000E: 'GPSTrackRef',
  0x000F: 'GPSTrack', 0x0010: 'GPSImgDirectionRef', 0x0011: 'GPSImgDirection',
  0x0012: 'GPSMapDatum', 0x0013: 'GPSDestLatitudeRef', 0x0014: 'GPSDestLatitude',
  0x0015: 'GPSDestLongitudeRef', 0x0016: 'GPSDestLongitude', 0x0017: 'GPSDestBearingRef',
  0x0018: 'GPSDestBearing', 0x0019: 'GPSDestDistanceRef', 0x001A: 'GPSDestDistance',
  0x001B: 'GPSProcessingMethod', 0x001C: 'GPSAreaInformation', 0x001D: 'GPSDateStamp',
  0x001E: 'GPSDifferential', 0x001F: 'GPSHPositioningError',
};

// ─── EXIF Parser ──────────────────────────────────────────────────────────────
export interface ExifResult {
  tags: Record<string, string | number>;
  gps: Record<string, string | number>;
  warnings: string[];
}

export function safeStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
}

export function parseExifJpeg(data: Uint8Array): ExifResult {
  const result: ExifResult = { tags: {}, gps: {}, warnings: [] };
  if (data.length < 12) return result;

  try {
    // Scan for APP1 marker (FF E1)
    let offset = 2; // Skip SOI (FF D8)
    const MAX_SCAN = Math.min(data.length, 65536);

    while (offset + 4 < MAX_SCAN) {
      const marker = (data[offset]! << 8) | data[offset + 1]!;
      const segLen = (data[offset + 2]! << 8) | data[offset + 3]!;

      if (marker === 0xFFE1) {
        // APP1 — check for "Exif\0\0"
        if (
          data[offset + 4] === 0x45 && data[offset + 5] === 0x78 &&
          data[offset + 6] === 0x69 && data[offset + 7] === 0x66 &&
          data[offset + 8] === 0x00 && data[offset + 9] === 0x00
        ) {
          parseExifData(data, offset + 10, result);
        }
        offset += 2 + segLen;
      } else if ((marker & 0xFF00) === 0xFF00 && marker !== 0xFF00) {
        offset += 2 + segLen;
      } else {
        break;
      }
    }
  } catch (e) {
    result.warnings.push('EXIF parse error: ' + safeStr(String(e)));
  }
  return result;
}

export function parseExifData(data: Uint8Array, tiffStart: number, result: ExifResult): void {
  if (tiffStart + 8 > data.length) return;

  // Determine byte order
  const byteOrderMark = (data[tiffStart]! << 8) | data[tiffStart + 1]!;
  const littleEndian = byteOrderMark === 0x4949; // 'II'
  if (byteOrderMark !== 0x4949 && byteOrderMark !== 0x4D4D) {
    result.warnings.push('Invalid TIFF byte order mark');
    return;
  }

  const read16 = (off: number): number => {
    if (off + 2 > data.length) return 0;
    return littleEndian
      ? (data[off]! | (data[off + 1]! << 8))
      : ((data[off]! << 8) | data[off + 1]!);
  };

  const read32 = (off: number): number => {
    if (off + 4 > data.length) return 0;
    return littleEndian
      ? (data[off]! | (data[off + 1]! << 8) | (data[off + 2]! << 16) | (data[off + 3]! << 24)) >>> 0
      : (((data[off]! << 24) | (data[off + 1]! << 16) | (data[off + 2]! << 8) | data[off + 3]!) >>> 0);
  };

  const readString = (off: number, len: number): string => {
    const end = Math.min(off + len, data.length);
    const bytes = data.slice(off, end);
    let s = '';
    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i]!;
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return safeStr(s);
  };

  const readRational = (off: number): string => {
    if (off + 8 > data.length) return '0/0';
    const num = read32(off);
    const den = read32(off + 4);
    if (den === 0) return String(num);
    if (num % den === 0) return String(num / den);
    return `${num}/${den}`;
  };

  const readIFD = (ifdOffset: number, tagDict: Record<number, string>, out: Record<string, string | number>) => {
    if (ifdOffset + 2 > data.length) return;
    const count = read16(tiffStart + ifdOffset);
    if (count > 500) { result.warnings.push('Suspicious IFD entry count: ' + count); return; }

    for (let i = 0; i < count; i++) {
      const entryOff = tiffStart + ifdOffset + 2 + i * 12;
      if (entryOff + 12 > data.length) break;

      const tag = read16(entryOff);
      const type = read16(entryOff + 2);
      const valueCount = read32(entryOff + 4);
      const valueOffset = entryOff + 8;

      if (valueCount > 100000) continue; // Sanity limit

      const tagName = tagDict[tag];
      if (!tagName) continue;

      try {
        let value: string | number = '';

        // Type 2 = ASCII string
        if (type === 2) {
          const byteLen = valueCount;
          const dataOff = byteLen > 4 ? tiffStart + read32(valueOffset) : valueOffset;
          if (dataOff + byteLen <= data.length) {
            value = readString(dataOff, byteLen);
          }
        }
        // Type 3 = SHORT (uint16)
        else if (type === 3) {
          value = read16(valueOffset);
        }
        // Type 4 = LONG (uint32)
        else if (type === 4) {
          value = read32(valueOffset);
        }
        // Type 5 = RATIONAL (two uint32)
        else if (type === 5) {
          const dataOff = tiffStart + read32(valueOffset);
          if (dataOff + 8 <= data.length) {
            if (valueCount === 3) {
              // DMS (degrees/minutes/seconds) for GPS
              const deg = readRational(dataOff);
              const min = readRational(dataOff + 8);
              const sec = readRational(dataOff + 16);
              value = `${deg}° ${min}' ${sec}"`;
            } else {
              value = readRational(dataOff);
            }
          }
        }
        // Type 7 = UNDEFINED (raw bytes)
        else if (type === 7) {
          if (valueCount <= 4) {
            // Small: value is in the offset field
            value = `[${Array.from(data.slice(valueOffset, valueOffset + valueCount)).join(',')}]`;
          } else {
            value = `[binary: ${valueCount} bytes]`;
          }
        }
        // Type 9 = SLONG (int32)
        else if (type === 9) {
          const raw = read32(valueOffset);
          value = raw | 0; // signed
        }
        // Type 10 = SRATIONAL
        else if (type === 10) {
          const dataOff = tiffStart + read32(valueOffset);
          if (dataOff + 8 <= data.length) {
            value = readRational(dataOff);
          }
        }

        if (value !== '' && value !== undefined) {
          out[tagName] = value;
        }

        // Sub-IFDs
        if (tag === 0x8769 && type === 4) {
          readIFD(read32(valueOffset), EXIF_TAGS, out);
        }
        if (tag === 0x8825 && type === 4) {
          readIFD(read32(valueOffset), GPS_TAGS, result.gps);
        }
      } catch {
        // Silently skip malformed tag
      }
    }
  };

  const ifd0Offset = read32(tiffStart + 4);
  if (ifd0Offset < 8 || tiffStart + ifd0Offset > data.length) {
    result.warnings.push('Invalid IFD0 offset');
    return;
  }
  readIFD(ifd0Offset, EXIF_TAGS, result.tags);
}

// ─── PNG Metadata Parser ──────────────────────────────────────────────────────
export interface PngMeta {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  text: Record<string, string>;
}

export function parsePngMeta(data: Uint8Array): PngMeta {
  const meta: PngMeta = { width: 0, height: 0, bitDepth: 0, colorType: 0, text: {} };
  if (data.length < 24) return meta;

  // IHDR chunk at byte 8
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  meta.width = dv.getUint32(16, false);
  meta.height = dv.getUint32(20, false);
  meta.bitDepth = data[24] ?? 0;
  meta.colorType = data[25] ?? 0;

  // Scan tEXt/iTXt chunks
  let off = 8;
  while (off + 12 < data.length) {
    const chunkLen = dv.getUint32(off, false);
    const chunkType = String.fromCharCode(data[off + 4]!, data[off + 5]!, data[off + 6]!, data[off + 7]!);
    if (chunkType === 'tEXt' && chunkLen < 10000) {
      const chunk = data.slice(off + 8, off + 8 + chunkLen);
      const nullIdx = chunk.indexOf(0);
      if (nullIdx > 0) {
        const key = safeStr(String.fromCharCode(...chunk.slice(0, nullIdx)));
        const val = safeStr(String.fromCharCode(...chunk.slice(nullIdx + 1)));
        if (key) meta.text[key] = val;
      }
    }
    off += 12 + chunkLen;
    if (chunkLen === 0 && chunkType === 'IEND') break;
  }
  return meta;
}

// ─── Privacy Classifier ──────────────────────────────────────────────────────
export function classifyPrivacy(
  exifTags: Record<string, string | number>,
  gps: Record<string, string | number>
): PrivacyFinding[] {
  const findings: PrivacyFinding[] = [];

  const GPS_FIELDS = ['GPSLatitude', 'GPSLongitude', 'GPSLatitudeRef', 'GPSLongitudeRef', 'GPSAltitude'];
  const hasGps = GPS_FIELDS.some(f => gps[f] !== undefined);
  if (hasGps) {
    findings.push({
      level: 'high',
      field: 'GPS Location',
      value: `${gps['GPSLatitude'] ?? ''} ${gps['GPSLatitudeRef'] ?? ''}, ${gps['GPSLongitude'] ?? ''} ${gps['GPSLongitudeRef'] ?? ''}`.trim(),
      description: 'This file contains GPS coordinates that reveal where it was captured.',
    });
  }

  if (exifTags['BodySerialNumber'] || exifTags['LensSerialNumber']) {
    findings.push({
      level: 'high',
      field: 'Camera/Lens Serial Number',
      value: safeStr(exifTags['BodySerialNumber'] ?? exifTags['LensSerialNumber']),
      description: 'Camera or lens serial number can uniquely identify the device used.',
    });
  }

  if (exifTags['CameraOwnerName']) {
    findings.push({
      level: 'high',
      field: 'Camera Owner',
      value: safeStr(exifTags['CameraOwnerName']),
      description: 'Owner name recorded by the camera.',
    });
  }

  if (exifTags['Artist']) {
    findings.push({
      level: 'medium',
      field: 'Artist / Author',
      value: safeStr(exifTags['Artist']),
      description: 'Author or artist name embedded in the image.',
    });
  }

  if (exifTags['Copyright']) {
    findings.push({
      level: 'low',
      field: 'Copyright',
      value: safeStr(exifTags['Copyright']),
      description: 'Copyright notice embedded in the file.',
    });
  }

  if (exifTags['Software']) {
    findings.push({
      level: 'low',
      field: 'Software',
      value: safeStr(exifTags['Software']),
      description: 'Software or OS used to create/edit this file.',
    });
  }

  if (exifTags['MakerNote']) {
    findings.push({
      level: 'low',
      field: 'MakerNote',
      value: safeStr(exifTags['MakerNote']),
      description: 'Manufacturer-specific binary data that may contain device identifiers.',
    });
  }

  return findings;
}
