import * as Comlink from "comlink";
import { MetadataDocument, PrivacyFinding } from '../features/metadata-viewer/types';
import {
  PAGE_DIMENSIONS_PT,
  computePdfPagePlacement,
  detectImageFormatFromBytes,
  getJpegExifOrientation,
  normalizeRotationDegrees,
  rasterizeImageForPdf,
  type ImageToPdfOptions,
  type PdfImageInput,
  type PdfPageSize,
} from '../lib/pdf-image-utils';
import { stripImageMetadata } from '../lib/image-metadata-strip';
import {
  detectDocumentQuadFromRgba,
  processScanRgbaPipeline,
  type QuadCorners,
  type ScanProcessOptions,
} from '../lib/document-scanner-utils';

const MAGIC_MAP: Record<string, { format: string; mime: string; ext: string[] }> = {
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

function toHex(buffer: Uint8Array): string {
  return Array.from(buffer).map(b => b.toString(16).padStart(2, '0').toUpperCase()).join('');
}

function identifyMagic(hex: string): { format: string; mime: string; ext: string[] } | null {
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
const EXIF_TAGS: Record<number, string> = {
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

const GPS_TAGS: Record<number, string> = {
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
interface ExifResult {
  tags: Record<string, string | number>;
  gps: Record<string, string | number>;
  warnings: string[];
}

function safeStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
}

function parseExifJpeg(data: Uint8Array): ExifResult {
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

function parseExifData(data: Uint8Array, tiffStart: number, result: ExifResult): void {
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
interface PngMeta { width: number; height: number; bitDepth: number; colorType: number; text: Record<string, string> }

function parsePngMeta(data: Uint8Array): PngMeta {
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
function classifyPrivacy(exifTags: Record<string, string | number>, gps: Record<string, string | number>): PrivacyFinding[] {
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

// ─── Main inspectMetadata ─────────────────────────────────────────────────────
async function inspectMetadata(
  fileData: ArrayBuffer,
  fileName: string,
  mimeClaimed: string,
  lastModified: number,
): Promise<MetadataDocument> {
  const MAX_FILE_SIZE = 200 * 1024 * 1024; // 200 MB absolute cap
  if (fileData.byteLength > MAX_FILE_SIZE) {
    throw new Error(`File too large for metadata inspection (max 200 MB, got ${(fileData.byteLength / 1024 / 1024).toFixed(1)} MB)`);
  }

  const data = new Uint8Array(fileData);
  const headerHex = toHex(data.slice(0, 16)).toUpperCase();
  const magicResult = identifyMagic(headerHex);

  // Claimed extension
  const nameParts = fileName.split('.');
  const extensionClaimed = nameParts.length > 1 ? (nameParts.pop() ?? '').toLowerCase() : '';

  // Extension consistency check
  let isExtensionConsistent = false;
  if (magicResult) {
    isExtensionConsistent = magicResult.ext.includes(extensionClaimed);
  } else {
    isExtensionConsistent = true; // Unknown format — don't raise false alarms
  }

  const detectedFormat = magicResult?.format ?? 'Unknown';
  const detectedMime = magicResult?.mime ?? 'application/octet-stream';
  const magicBytes = headerHex.slice(0, 16);

  // Technical metadata
  const technical: Record<string, string | number | boolean> = {};
  const namespaces: { exif?: Record<string, unknown>; xmp?: Record<string, unknown>; iptc?: Record<string, unknown> } = {};
  let privacy: PrivacyFinding[] = [];

  // ── JPEG EXIF ──
  if (magicResult?.format === 'JPEG') {
    try {
      const exifResult = parseExifJpeg(data);
      if (Object.keys(exifResult.tags).length > 0 || Object.keys(exifResult.gps).length > 0) {
        namespaces.exif = { ...exifResult.tags, ...exifResult.gps };

        // Populate technical from EXIF
        if (exifResult.tags['PixelXDimension']) technical['Width'] = exifResult.tags['PixelXDimension'] as number;
        if (exifResult.tags['PixelYDimension']) technical['Height'] = exifResult.tags['PixelYDimension'] as number;
        if (exifResult.tags['ColorSpace']) technical['ColorSpace'] = exifResult.tags['ColorSpace'] === 1 ? 'sRGB' : 'Uncalibrated';
        if (exifResult.tags['Orientation']) technical['Orientation'] = exifResult.tags['Orientation'] as number;
        if (exifResult.tags['Software']) technical['Software'] = safeStr(exifResult.tags['Software']);
        if (exifResult.tags['Make']) technical['CameraMake'] = safeStr(exifResult.tags['Make']);
        if (exifResult.tags['Model']) technical['CameraModel'] = safeStr(exifResult.tags['Model']);
        if (exifResult.tags['DateTime']) technical['DateTime'] = safeStr(exifResult.tags['DateTime']);
        if (exifResult.tags['FNumber']) technical['Aperture'] = `f/${exifResult.tags['FNumber']}`;
        if (exifResult.tags['ExposureTime']) technical['ExposureTime'] = safeStr(exifResult.tags['ExposureTime']);
        if (exifResult.tags['ISOSpeedRatings']) technical['ISO'] = exifResult.tags['ISOSpeedRatings'] as number;
        if (exifResult.tags['FocalLength']) technical['FocalLength'] = `${exifResult.tags['FocalLength']}mm`;
        if (exifResult.tags['Flash']) technical['Flash'] = exifResult.tags['Flash'] as number;

        privacy = classifyPrivacy(exifResult.tags, exifResult.gps);
      }
    } catch {
      // EXIF parse failed — continue without EXIF data
    }
  }

  // ── PNG ──
  if (magicResult?.format === 'PNG' && data.length >= 26) {
    try {
      const pngMeta = parsePngMeta(data);
      technical['Width'] = pngMeta.width;
      technical['Height'] = pngMeta.height;
      technical['BitDepth'] = pngMeta.bitDepth;
      const colorTypes: Record<number, string> = { 0: 'Grayscale', 2: 'RGB', 3: 'Indexed', 4: 'Grayscale+Alpha', 6: 'RGBA' };
      technical['ColorType'] = colorTypes[pngMeta.colorType] ?? `Unknown (${pngMeta.colorType})`;
      technical['HasAlpha'] = pngMeta.colorType === 4 || pngMeta.colorType === 6;
      if (Object.keys(pngMeta.text).length > 0) {
        namespaces.xmp = pngMeta.text;
        if (pngMeta.text['Author']) {
          privacy.push({ level: 'medium', field: 'Author (PNG tEXt)', value: pngMeta.text['Author'], description: 'Author embedded in PNG tEXt chunk.' });
        }
      }
    } catch {
      // PNG parsing failed
    }
  }

  // ── GIF ──
  if (magicResult?.format === 'GIF' && data.length >= 10) {
    try {
      const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
      technical['Width'] = dv.getUint16(6, true);
      technical['Height'] = dv.getUint16(8, true);
      const packed = data[10] ?? 0;
      technical['ColorTableSize'] = 2 ** ((packed & 0x07) + 1);
      // Detect animation: look for NETSCAPE extension or multiple image descriptors
      const content = String.fromCharCode(...data.slice(0, Math.min(data.length, 4096)));
      technical['IsAnimated'] = content.includes('NETSCAPE');
    } catch {
      // GIF parsing failed
    }
  }

  // ── BMP ──
  if (magicResult?.format === 'BMP' && data.length >= 30) {
    try {
      const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
      technical['Width'] = dv.getInt32(18, true);
      technical['Height'] = Math.abs(dv.getInt32(22, true));
      technical['BitDepth'] = dv.getUint16(28, true);
    } catch {
      // BMP parsing failed
    }
  }

  // ── WebP ──
  if (magicResult?.format === 'WebP' && data.length >= 30) {
    try {
      // VP8 lossy: bytes 20-23 = 'VP8 ', width/height in frame header at offset 26
      const chunk = String.fromCharCode(data[12]!, data[13]!, data[14]!, data[15]!);
      if (chunk === 'VP8 ' && data.length > 30) {
        const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
        const w = dv.getUint16(26, true) & 0x3FFF;
        const h = dv.getUint16(28, true) & 0x3FFF;
        if (w > 0 && h > 0) {
          technical['Width'] = w;
          technical['Height'] = h;
        }
      }
    } catch {
      // WebP parsing failed
    }
  }

  // ── TIFF ──
  if ((magicResult?.format === 'TIFF (Big Endian)' || magicResult?.format === 'TIFF (Little Endian)') && data.length > 8) {
    try {
      const exifResult: ExifResult = { tags: {}, gps: {}, warnings: [] };
      parseExifData(data, 0, exifResult); // TIFF starts EXIF from byte 0
      if (Object.keys(exifResult.tags).length > 0) {
        namespaces.exif = exifResult.tags;
        privacy = classifyPrivacy(exifResult.tags, exifResult.gps);
        if (exifResult.tags['PixelXDimension']) technical['Width'] = exifResult.tags['PixelXDimension'] as number;
        if (exifResult.tags['PixelYDimension']) technical['Height'] = exifResult.tags['PixelYDimension'] as number;
      }
    } catch {
      // TIFF parsing failed
    }
  }

  // ── MIME mismatch check ──
  const mimeConsistent = !mimeClaimed || mimeClaimed === 'application/octet-stream' || detectedMime === mimeClaimed;

  return {
    file: {
      name: safeStr(fileName),
      sizeBytes: fileData.byteLength,
      lastModified,
      extensionClaimed,
      mimeClaimed: safeStr(mimeClaimed),
    },
    forensics: {
      magicBytes,
      detectedFormat,
      detectedMime,
      isExtensionConsistent,
      isMimeConsistent: mimeConsistent,
    },
    technical,
    namespaces,
    privacy,
  };
}

import { WorkerAPI, CompressionSettings, EmiInputs, EmiResult, DiffLine, ProgressCallback } from "./types";

// MD5 implementation (from core.worker.ts)
function md5(input: string | Uint8Array): string {
  function cmn(q: number, a: number, b: number, x: number, s: number, t: number) {
    a = (((a + q) & 0xFFFFFFFF) + ((x + t) & 0xFFFFFFFF)) & 0xFFFFFFFF;
    return (((a << s) | (a >>> (32 - s))) + b) & 0xFFFFFFFF;
  }
  function ff(a: number, b: number, c: number, d: number, x: number, s: number, t: number) { return cmn((b & c) | (~b & d), a, b, x, s, t); }
  function gg(a: number, b: number, c: number, d: number, x: number, s: number, t: number) { return cmn((b & d) | (c & ~d), a, b, x, s, t); }
  function hh(a: number, b: number, c: number, d: number, x: number, s: number, t: number) { return cmn(b ^ c ^ d, a, b, x, s, t); }
  function ii(a: number, b: number, c: number, d: number, x: number, s: number, t: number) { return cmn(c ^ (b | ~d), a, b, x, s, t); }

  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const len8 = bytes.length;
  const len64 = (((len8 + 8) >>> 6) + 1) << 4;
  const s = new Uint32Array(len64);
  for (let i = 0; i < len8; i++) (s as any)[i >> 2] |= (bytes as any)[i] << ((i & 3) * 8);
  (s as any)[len8 >> 2] |= 0x80 << ((len8 & 3) * 8);
  (s as any)[len64 - 2] = len8 * 8;

  let a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
  for (let i = 0; i < len64; i += 16) {
    const [A, B, C, D] = [a, b, c, d];
    a=ff(a,b,c,d,s[i] ?? 0,7,-680876936); d=ff(d,a,b,c,s[i+1] ?? 0,12,-389564586); c=ff(c,d,a,b,s[i+2] ?? 0,17,606105819); b=ff(b,c,d,a,s[i+3] ?? 0,22,-1044525330);
    a=ff(a,b,c,d,s[i+4] ?? 0,7,-176418897); d=ff(d,a,b,c,s[i+5] ?? 0,12,1200080426); c=ff(c,d,a,b,s[i+6] ?? 0,17,-1473231341); b=ff(b,c,d,a,s[i+7] ?? 0,22,-45705983);
    a=ff(a,b,c,d,s[i+8] ?? 0,7,1770035416); d=ff(d,a,b,c,s[i+9] ?? 0,12,-1958414417); c=ff(c,d,a,b,s[i+10] ?? 0,17,-42063); b=ff(b,c,d,a,s[i+11] ?? 0,22,-1990404162);
    a=ff(a,b,c,d,s[i+12] ?? 0,7,1804603682); d=ff(d,a,b,c,s[i+13] ?? 0,12,-40341101); c=ff(c,d,a,b,s[i+14] ?? 0,17,-1502002290); b=ff(b,c,d,a,s[i+15] ?? 0,22,1236535329);
    a=gg(a,b,c,d,s[i+1] ?? 0,5,-165796510); d=gg(d,a,b,c,s[i+6] ?? 0,9,-1069501632); c=gg(c,d,a,b,s[i+11] ?? 0,14,643717713); b=gg(b,c,d,a,s[i] ?? 0,20,-373897302);
    a=gg(a,b,c,d,s[i+5] ?? 0,5,-701558691); d=gg(d,a,b,c,s[i+10] ?? 0,9,38016083); c=gg(c,d,a,b,s[i+15] ?? 0,14,-660478335); b=gg(b,c,d,a,s[i+4] ?? 0,20,-405537848);
    a=gg(a,b,c,d,s[i+9] ?? 0,5,568446438); d=gg(d,a,b,c,s[i+14] ?? 0,9,-1019803690); c=gg(c,d,a,b,s[i+3] ?? 0,14,-187363961); b=gg(b,c,d,a,s[i+8] ?? 0,20,1163531501);
    a=gg(a,b,c,d,s[i+13] ?? 0,5,-1444681467); d=gg(d,a,b,c,s[i+2] ?? 0,9,-51403784); c=gg(c,d,a,b,s[i+7] ?? 0,14,1735328473); b=gg(b,c,d,a,s[i+12] ?? 0,20,-1926607734);
    a=hh(a,b,c,d,s[i+5] ?? 0,4,-378558); d=hh(d,a,b,c,s[i+8] ?? 0,11,-2022574463); c=hh(c,d,a,b,s[i+11] ?? 0,16,1839030562); b=hh(b,c,d,a,s[i+14] ?? 0,23,-35309556);
    a=hh(a,b,c,d,s[i+1] ?? 0,4,-1530992060); d=hh(d,a,b,c,s[i+4] ?? 0,11,1272893353); c=hh(c,d,a,b,s[i+7] ?? 0,16,-155497632); b=hh(b,c,d,a,s[i+10] ?? 0,23,-1094730640);
    a=hh(a,b,c,d,s[i+13] ?? 0,4,681279174); d=hh(d,a,b,c,s[i] ?? 0,11,-358537222); c=hh(c,d,a,b,s[i+3] ?? 0,16,-722521979); b=hh(b,c,d,a,s[i+6] ?? 0,23,76029189);
    a=hh(a,b,c,d,s[i+9] ?? 0,4,-640364487); d=hh(d,a,b,c,s[i+12] ?? 0,11,-421815835); c=hh(c,d,a,b,s[i+15] ?? 0,16,530742520); b=hh(b,c,d,a,s[i+2] ?? 0,23,-995338651);
    a=ii(a,b,c,d,s[i] ?? 0,6,-198630844); d=ii(d,a,b,c,s[i+7] ?? 0,10,1126891415); c=ii(c,d,a,b,s[i+14] ?? 0,15,-1416354905); b=ii(b,c,d,a,s[i+5] ?? 0,21,-57434055);
    a=ii(a,b,c,d,s[i+12] ?? 0,6,1700485571); d=ii(d,a,b,c,s[i+3] ?? 0,10,-1894986606); c=ii(c,d,a,b,s[i+10] ?? 0,15,-1051523); b=ii(b,c,d,a,s[i+1] ?? 0,21,-2054922799);
    a=ii(a,b,c,d,s[i+8] ?? 0,6,1873313359); d=ii(d,a,b,c,s[i+15] ?? 0,10,-30611744); c=ii(c,d,a,b,s[i+6] ?? 0,15,-1560198380); b=ii(b,c,d,a,s[i+13] ?? 0,21,1309151649);
    a=ii(a,b,c,d,s[i+4] ?? 0,6,-145523070); d=ii(d,a,b,c,s[i+11] ?? 0,10,-1120210379); c=ii(c,d,a,b,s[i+2] ?? 0,15,718787259); b=ii(b,c,d,a,s[i+9] ?? 0,21,-343485551);
    a=(a+A)&0xFFFFFFFF; b=(b+B)&0xFFFFFFFF; c=(c+C)&0xFFFFFFFF; d=(d+D)&0xFFFFFFFF;
  }
  return [a, b, c, d]
    .map(v => Array.from({ length: 4 }, (_, i) => ((v >>> (i * 8)) & 0xFF).toString(16).padStart(2, "0")).join(""))
    .join("");
}

function bufToHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

function bufToBase64(buf: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

async function sha(algo: string, input: string | Uint8Array): Promise<ArrayBuffer> {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const cryptoProvider = self.crypto || (globalThis as any).crypto;
  if (!cryptoProvider?.subtle) {
    throw new Error("Web Crypto API (subtle) is not available in this environment.");
  }
  const digestInput =
    bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
      ? (bytes.buffer as ArrayBuffer)
      : bytes.slice().buffer;
  return await cryptoProvider.subtle.digest(algo.replace("SHA-", "SHA-"), digestInput);
}

async function hmac(algo: string, key: string, input: string | Uint8Array): Promise<ArrayBuffer> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(key);
  const data = typeof input === "string" ? encoder.encode(input) : input;
  
  const cryptoProvider = self.crypto || (globalThis as any).crypto;
  if (!cryptoProvider?.subtle) {
    throw new Error("Web Crypto API (subtle) is not available.");
  }

  const cryptoKey = await cryptoProvider.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: { name: algo.replace("SHA-", "SHA") } },
    false,
    ["sign"]
  );
  
  return await cryptoProvider.subtle.sign("HMAC", cryptoKey, data as any);
}

const api: Partial<WorkerAPI> = {
  // ── Metadata Inspection (core feature of the Metadata Viewer tool) ──
  async inspectMetadata(fileData: ArrayBuffer, fileName: string, mimeClaimed: string, lastModified: number) {
    return inspectMetadata(fileData, fileName, mimeClaimed, lastModified);
  },

  // Security Worker Methods Stubs (handled by crypto.worker.ts)
  aesEncrypt: async () => ({ ciphertextBase64: '', ivHex: '' }),
  aesDecrypt: async () => '',
  generateRsaKeyPair: async () => ({ publicKeyPem: '', privateKeyPem: '' }),
  rsaEncrypt: async () => '',
  rsaDecrypt: async () => '',
  rsaSign: async () => '',
  rsaVerify: async () => true,
  ecdsaGenerateKeyPair: async () => ({ publicKeyPem: '', privateKeyPem: '' }),
  ecdhGenerateKeyPair: async () => ({ publicKeyPem: '', privateKeyPem: '' }),
  ecdsaSign: async () => '',
  ecdsaVerify: async () => true,
  ecdhDeriveSecret: async () => '',
  pbkdf2Derive: async () => ({ hex: '', base64: '' }),
  hkdfDerive: async () => ({ hex: '', base64: '' }),

  // Hash Tasks
  async parseMarkdown(text: string, onProgress?: any) {
    if (onProgress) onProgress({ percent: 10, message: "Loading parser..." });
    const { marked } = await import("marked");
    
    const MERMAID_LANGS = new Set([
      'mermaid', 'flowchart', 'flowcharttd', 'flowchartlr', 'flowcharttb', 'flowchartbt', 'flowchartrl',
      'sequencediagram', 'sequence', 'classdiagram', 'class', 'erdiagram', 'er',
      'gantt', 'pie', 'gitgraph', 'git', 'mindmap', 'timeline', 'xychart', 'sankey',
      'state', 'statediagram', 'statediagram-v2', 'c4', 'c4context', 'c4container', 'c4component',
      'kanban', 'journey', 'quadrantchart', 'requirementdiagram', 'block', 'architecture'
    ]);
    
    const renderer = new marked.Renderer();
    renderer.code = ({ text: codeText, lang }: { text: string; lang?: string }) => {
      const safeCode = String(codeText || '');
      const rawLang = String(lang || '').trim();
      const safeLang = rawLang.toLowerCase().replace(/\s+/g, '');
      if (MERMAID_LANGS.has(safeLang) || safeLang.startsWith('mermaid')) {
        return `<div class="mermaid-placeholder" data-src="${encodeURIComponent(safeCode)}" data-lang="${rawLang || 'mermaid'}"></div>`;
      }
      const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
      return `<pre data-lang="${safeLang}"><code class="hljs${safeLang ? ' language-' + safeLang : ''}">${escapeHtml(safeCode)}</code></pre>`;
    };
    
    marked.use({ renderer, gfm: true, breaks: true });

    if (onProgress) onProgress({ percent: 50, message: "Parsing markdown..." });
    const html = await Promise.resolve(marked.parse(text, { async: false }));
    if (onProgress) onProgress({ percent: 100, message: "Done" });
    return html as string;
  },

  async parseMarkdownToTipTap(text: string) {
    const { markdownToTipTap } = await import("../features/markdown/transformer/markdown-tiptap");
    return markdownToTipTap(text);
  },

  async generateHashes(text: string, algos: string[], encoding: 'hex' | 'base64' = 'hex', onProgress?: ProgressCallback) {
    if (typeof text !== "string" || text.length > 10 * 1024 * 1024) {
      throw new Error("Input text too large or invalid (max 10MB)");
    }
    const results: Record<string, string> = {};
    const total = algos.length;
    let current = 0;
    
    if (algos.includes("MD5")) {
      const hexString = md5(text);
      results["MD5"] = encoding === "base64"
        ? Buffer.from(hexString, "hex").toString("base64")
        : hexString;
      current++;
      if (onProgress) onProgress({ percent: (current / total) * 100, message: "Computed MD5" });
    }
    
    for (const algo of algos.filter(a => a !== "MD5")) {
      const buf = await sha(algo, text);
      results[algo] = encoding === 'base64' ? bufToBase64(buf) : bufToHex(buf);
      current++;
      if (onProgress) onProgress({ percent: (current / total) * 100, message: `Computed ${algo}` });
    }
    
    return results;
  },

  async generateFileHash(file: File | ArrayBuffer, algo: string, encoding: 'hex' | 'base64' = 'hex', onProgress?: any) {
    if (onProgress) onProgress({ percent: 10, message: "Starting hash computation..." });
    let result = "";
    const buf = file instanceof ArrayBuffer ? file : await (file as any).arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (algo === "MD5") {
      result = md5(bytes);
    } else {
      const shaBuf = await sha(algo, bytes);
      result = encoding === 'base64' ? bufToBase64(shaBuf) : bufToHex(shaBuf);
    }
    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    return result;
  },

  async generateHmac(text: string, key: string, algo: string, encoding: 'hex' | 'base64' = 'hex', onProgress?: any) {
    if (onProgress) onProgress({ percent: 10, message: "Importing key..." });
    const buf = await hmac(algo, key, text);
    const result = encoding === 'base64' ? bufToBase64(buf) : bufToHex(buf);
    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    return result;
  },

  async generateFileHmac(file: File | ArrayBuffer, key: string, algo: string, encoding: 'hex' | 'base64' = 'hex', onProgress?: any) {
    if (onProgress) onProgress({ percent: 10, message: "Importing key..." });
    const fileBuf = file instanceof ArrayBuffer ? file : await (file as any).arrayBuffer();
    const buf = await hmac(algo, key, new Uint8Array(fileBuf));
    const result = encoding === 'base64' ? bufToBase64(buf) : bufToHex(buf);
    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    return result;
  },

  async exportPdfEditor(file: ArrayBuffer, pagesState: any[], annotations: any[], onProgress?: any) {
    const { PDFDocument, rgb, degrees, StandardFonts, PDFName, PDFRef, PDFArray, PDFRawStream, decodePDFRawStream, BlendMode } = await import("pdf-lib");
    if (onProgress) onProgress({ percent: 10, message: "Loading original PDF..." });
    const srcDoc = await PDFDocument.load(file);
    const newDoc = await PDFDocument.create();

    if (onProgress) onProgress({ percent: 30, message: "Structuring pages..." });
    const originalIndices = pagesState.map(p => p.originalIndex - 1);
    const copiedPages = await newDoc.copyPages(srcDoc, originalIndices);
    
    copiedPages.forEach((page, i) => {
      const state = pagesState[i];
      if (state.rotation) {
        page.setRotation(degrees((page.getRotation().angle + state.rotation) % 360));
      }
      newDoc.addPage(page);
    });

    if (onProgress) onProgress({ percent: 60, message: "Applying annotations..." });
    const hexToRgb = (hex: string) => {
      const r = parseInt(hex.slice(1, 3), 16) / 255;
      const g = parseInt(hex.slice(3, 5), 16) / 255;
      const b = parseInt(hex.slice(5, 7), 16) / 255;
      return { r, g, b };
    };

    const embeddedImages: Record<string, any> = {};

    for (const ann of annotations) {
      const newPageIndex = pagesState.findIndex(p => p.originalIndex === ann.pageIndex);
      if (newPageIndex === -1) continue;

      const page = newDoc.getPage(newPageIndex);
      const { width: origW, height: origH } = page.getSize();
      const pageRotation = page.getRotation().angle % 360;

      const VW = (pageRotation === 90 || pageRotation === 270) ? origH : origW;
      const VH = (pageRotation === 90 || pageRotation === 270) ? origW : origH;

      const px = (ann.x / 100) * VW;
      const py = (ann.y / 100) * VH;
      
      const getOriginalCoords = (vx: number, vy: number) => {
        if (pageRotation === 0) return { x: vx, y: origH - vy };
        if (pageRotation === 90) return { x: origW - vy, y: vx };
        if (pageRotation === 180) return { x: origW - vx, y: vy };
        if (pageRotation === 270) return { x: vy, y: origH - vx };
        return { x: vx, y: origH - vy };
      };

      if (ann.type === 'blackout') {
        const pw = (ann.width / 100) * VW;
        const ph = (ann.height / 100) * VH;
        const pt = getOriginalCoords(px, py + ph);
        
        // Redact underlying text from the PDF stream
        const contentsRef = page.node.get(PDFName.of('Contents'));
        if (contentsRef) {
          const streams: any[] = [];
          const refs: any[] = [];
          if (contentsRef instanceof PDFRef) {
             const contents = newDoc.context.lookup(contentsRef);
             if (contents instanceof PDFArray) {
               for (let i = 0; i < contents.size(); i++) {
                 refs.push(contents.get(i));
                 streams.push(newDoc.context.lookup(contents.get(i)));
               }
             } else {
               refs.push(contentsRef);
               streams.push(contents);
             }
          } else if (contentsRef instanceof PDFArray) {
             for (let i = 0; i < contentsRef.size(); i++) {
                 refs.push(contentsRef.get(i));
                 streams.push(newDoc.context.lookup(contentsRef.get(i)));
             }
          }
          
          for (let i = 0; i < streams.length; i++) {
            const stream = streams[i];
            const ref = refs[i];
            if (stream instanceof PDFRawStream && ref instanceof PDFRef) {
              try {
                const decoded = decodePDFRawStream(stream as any).decode();
                let textStr = Array.from(decoded).map(b => String.fromCharCode(b)).join('');
                
                let currentX = 0;
                let currentY = 0;
                let inTextObj = false;

                const regex = /(BT|ET|([\-\d\.]+)\s+([\-\d\.]+)\s+([\-\d\.]+)\s+([\-\d\.]+)\s+([\-\d\.]+)\s+([\-\d\.]+)\s+Tm|([\-\d\.]+)\s+([\-\d\.]+)\s+T[dD]|\((?:[^()\\]|\\.)*\)\s*Tj|<[0-9A-Fa-f]*>\s*Tj|\[(?:[^\[\]\\]|\\.)*\]\s*TJ)/g;
                
                textStr = textStr.replace(regex, (match) => {
                  if (match === 'BT') {
                    inTextObj = true; currentX = 0; currentY = 0; return match;
                  }
                  if (match === 'ET') {
                    inTextObj = false; return match;
                  }
                  if (!inTextObj) return match;

                  if (match.endsWith('Tm')) {
                    const parts = match.trim().split(/\s+/);
                    currentX = parseFloat(parts[4]!);
                    currentY = parseFloat(parts[5]!);
                    return match;
                  }
                  if (match.endsWith('Td') || match.endsWith('TD')) {
                    const parts = match.trim().split(/\s+/);
                    currentX += parseFloat(parts[0]!);
                    currentY += parseFloat(parts[1]!);
                    return match;
                  }
                  if (match.endsWith('Tj') || match.endsWith('TJ')) {
                    const blX = pt.x;
                    const blY = pt.y;
                    const trX = pt.x + pw;
                    const trY = pt.y + ph;
                    
                    if (currentX >= blX - 20 && currentX <= trX + 20 &&
                        currentY >= blY - 20 && currentY <= trY + 20) {
                      if (match.endsWith('Tj')) return match.trim().startsWith('<') ? '<> Tj' : '() Tj';
                      if (match.endsWith('TJ')) return '[] TJ';
                    }
                  }
                  return match;
                });
                
                const encoded = new Uint8Array(textStr.length);
                for (let j = 0; j < textStr.length; j++) encoded[j] = textStr.charCodeAt(j);
                
                stream.dict.delete(PDFName.of('Filter'));
                stream.dict.set(PDFName.of('Length'), newDoc.context.obj(encoded.length));
                const newStream = PDFRawStream.of(stream.dict, encoded);
                newDoc.context.assign(ref, newStream);
              } catch (err) {
                console.warn('Failed to parse and redact stream:', err);
              }
            }
          }
        }

        page.drawRectangle({
          x: pt.x, y: pt.y,
          width: pw, height: ph,
          color: rgb(0, 0, 0),
          rotate: degrees(360 - pageRotation)
        });
      } else if (ann.type === 'highlight') {
        const { r, g, b } = hexToRgb(ann.color || '#FEF08A');
        for (const rect of ann.rects) {
          const rx = (rect.x / 100) * VW;
          const ry = (rect.y / 100) * VH;
          const rw = (rect.width / 100) * VW;
          const rh = (rect.height / 100) * VH;
          const pt = getOriginalCoords(rx, ry + rh);
          
          const opts: any = {
            x: pt.x, y: pt.y,
            width: rw, height: rh,
            color: rgb(r, g, b),
            opacity: 0.5,
            rotate: degrees(360 - pageRotation)
          };
          if (BlendMode) opts.blendMode = BlendMode.Multiply;
          page.drawRectangle(opts);
        }
      } else if (ann.type === 'image') {
        const pw = (ann.width / 100) * VW;
        const ph = (ann.height / 100) * VH;
        const pt = getOriginalCoords(px, py + ph);
        
        let img = embeddedImages[ann.dataUrl];
        if (!img) {
          const res = await fetch(ann.dataUrl);
          const buf = await res.arrayBuffer();
          if (ann.dataUrl.includes('image/png')) img = await newDoc.embedPng(buf);
          else img = await newDoc.embedJpg(buf);
          embeddedImages[ann.dataUrl] = img;
        }

        page.drawImage(img, {
          x: pt.x, y: pt.y,
          width: pw, height: ph,
          rotate: degrees(360 - pageRotation)
        });
      } else if (ann.type === 'shape') {
        const pw = (ann.width / 100) * VW;
        const ph = (ann.height / 100) * VH;
        const pt = getOriginalCoords(px, py + ph);
        const { r, g, b } = hexToRgb(ann.color || '#000000');
        
        const opts: any = {
          x: pt.x, y: pt.y, width: pw, height: ph, rotate: degrees(360 - pageRotation),
          borderWidth: ann.strokeWidth || 0,
          borderColor: rgb(r, g, b)
        };
        if (ann.fill && ann.fill !== 'transparent') {
          const fillCol = hexToRgb(ann.fill);
          opts.color = rgb(fillCol.r, fillCol.g, fillCol.b);
        }
        page.drawRectangle(opts);
      } else if (ann.type === 'text') {
        const font = await newDoc.embedFont(StandardFonts.Helvetica);
        const fontSize = 16;
        const pt = getOriginalCoords(px, py + fontSize);
        const { r, g, b } = hexToRgb(ann.color || '#000000');
        page.drawText(ann.content || '', {
          x: pt.x, y: pt.y,
          font, size: fontSize, color: rgb(r, g, b),
          rotate: degrees(360 - pageRotation)
        });
      } else if (ann.type === 'draw') {
        const { r, g, b } = hexToRgb(ann.color || '#EF4444');
        if (ann.points && ann.points.length > 1) {
          for (let i = 1; i < ann.points.length; i++) {
            const p1 = ann.points[i-1];
            const p2 = ann.points[i];
            const px1 = (p1.x / 100) * VW, py1 = (p1.y / 100) * VH;
            const px2 = (p2.x / 100) * VW, py2 = (p2.y / 100) * VH;
            const pt1 = getOriginalCoords(px1, py1);
            const pt2 = getOriginalCoords(px2, py2);
            page.drawLine({
              start: pt1, end: pt2,
              thickness: ann.strokeWidth || 3,
              color: rgb(r, g, b)
            });
          }
        }
      } else if (ann.type === 'arrow') {
        const { r, g, b } = hexToRgb(ann.color || '#4F46E5');
        const px1 = (ann.x / 100) * VW, py1 = (ann.y / 100) * VH;
        const px2 = (ann.endX / 100) * VW, py2 = (ann.endY / 100) * VH;
        const pt1 = getOriginalCoords(px1, py1);
        const pt2 = getOriginalCoords(px2, py2);
        
        page.drawLine({
          start: pt1, end: pt2,
          thickness: ann.strokeWidth || 3,
          color: rgb(r, g, b)
        });

        // Calculate arrowhead
        const angle = Math.atan2(pt2.y - pt1.y, pt2.x - pt1.x);
        const headlen = 10 + (ann.strokeWidth || 3);
        
        const pt3 = {
          x: pt2.x - headlen * Math.cos(angle - Math.PI / 8),
          y: pt2.y - headlen * Math.sin(angle - Math.PI / 8)
        };
        const pt4 = {
          x: pt2.x - headlen * Math.cos(angle + Math.PI / 8),
          y: pt2.y - headlen * Math.sin(angle + Math.PI / 8)
        };
        
        const path = `M ${pt2.x},${pt2.y} L ${pt3.x},${pt3.y} L ${pt4.x},${pt4.y} Z`;
        page.drawSvgPath(path, {
          color: rgb(r, g, b),
          borderColor: rgb(r, g, b),
          borderWidth: 1,
        });
      }
    }

    if (onProgress) onProgress({ percent: 90, message: "Saving flattened PDF..." });
    const outBytes = await newDoc.save();
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async getPdfPageCount(file: any) {
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(file, { ignoreEncryption: true });
    return doc.getPageCount();
  },

  async rotatePdf(
    file: any,
    rotateAll: boolean,
    allAngle: number,
    pageAngles: number[],
    onProgress: any
  ) {
    const { PDFDocument, degrees } = await import("pdf-lib");
    const doc = await PDFDocument.load(file);
    const pages = doc.getPages();
    pages.forEach((page: any, i: number) => {
      const angle = rotateAll ? allAngle : (pageAngles[i] ?? 90);
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + angle) % 360));
    });
    const outBytes = await doc.save();
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async watermarkPdf(
    file: any,
    options: {
      type: "text" | "image";
      text?: string;
      imageBytes?: ArrayBuffer;
      imageType?: string;
      opacity: number;
      fontSize: number;
      colorHex: string;
      angle: number;
      scale: number;
    },
    onProgress: any
  ) {
    const { PDFDocument, rgb, degrees } = await import("pdf-lib");
    const doc = await PDFDocument.load(file);
    const pages = doc.getPages();

    let embeddedImage: any = null;
    let imgWidth = 0;
    let imgHeight = 0;

    if (options.type === "image" && options.imageBytes) {
      if (options.imageType === "image/png") {
        embeddedImage = await doc.embedPng(options.imageBytes);
      } else if (options.imageType === "image/jpeg" || options.imageType === "image/jpg") {
        embeddedImage = await doc.embedJpg(options.imageBytes);
      } else {
        throw new Error("Only PNG and JPG images are supported for watermarking.");
      }
      
      const imgDims = embeddedImage.scale(options.scale);
      imgWidth = imgDims.width;
      imgHeight = imgDims.height;
    }

    const hexToRgb = (hex: string) => {
      const r = parseInt(hex.slice(1, 3), 16) / 255;
      const g = parseInt(hex.slice(3, 5), 16) / 255;
      const b = parseInt(hex.slice(5, 7), 16) / 255;
      return { r, g, b };
    };

    const { r, g, b } = hexToRgb(options.colorHex || "#000000");

    for (const page of pages) {
      const { width, height } = page.getSize();
      
      if (options.type === "text" && options.text) {
        page.drawText(options.text, {
          x: width / 2 - (options.text.length * options.fontSize * 0.3),
          y: height / 2,
          size: options.fontSize,
          color: rgb(r, g, b),
          opacity: options.opacity,
          rotate: degrees(options.angle),
        });
      } else if (embeddedImage) {
        page.drawImage(embeddedImage, {
          x: width / 2 - (imgWidth / 2),
          y: height / 2 - (imgHeight / 2),
          width: imgWidth,
          height: imgHeight,
          opacity: options.opacity,
          rotate: degrees(options.angle),
        });
      }
    }

    const outBytes = await doc.save();
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async convertImagesToPdf(
    images: PdfImageInput[],
    pageSize: PdfPageSize,
    optionsOrProgress?: ImageToPdfOptions | ((p: any) => void),
    maybeProgress?: (p: any) => void
  ) {
    const options: ImageToPdfOptions =
      typeof optionsOrProgress === "function" || optionsOrProgress === undefined
        ? {}
        : optionsOrProgress;
    const onProgress =
      typeof optionsOrProgress === "function" ? optionsOrProgress : maybeProgress;

    if (!images || images.length === 0) {
      throw new Error("Please add at least one image.");
    }

    const { PDFDocument } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    const orientation = options.orientation ?? "auto";
    const margin = options.margin ?? "none";
    const quality = options.quality ?? 0.92;

    for (let i = 0; i < images.length; i++) {
      if (onProgress) {
        onProgress({
          percent: Math.round((i / images.length) * 90),
          message: `Processing image ${i + 1} of ${images.length}...`,
        });
      }
      const item = images[i];
      if (!item) continue;

      const bytes = new Uint8Array(item.buffer);
      const format = detectImageFormatFromBytes(bytes, item.mime);
      const userRotation = normalizeRotationDegrees(item.rotation);

      let embedBuffer = item.buffer;
      let embedType: "png" | "jpeg";

      if (format === "png" && userRotation === 0) {
        embedType = "png";
      } else if (
        format === "jpeg" &&
        userRotation === 0 &&
        getJpegExifOrientation(bytes) === 1
      ) {
        embedType = "jpeg";
      } else {
        try {
          const normalized = await rasterizeImageForPdf(
            item.buffer,
            item.mime,
            userRotation,
            quality
          );
          embedBuffer = normalized.buffer;
          embedType = normalized.mime === "image/png" ? "png" : "jpeg";
        } catch (err: any) {
          throw new Error(
            `Could not decode image ${i + 1}${format !== "unknown" ? ` (${format.toUpperCase()})` : ""}: ${err?.message || "unsupported or corrupted image."}`
          );
        }
      }

      const img =
        embedType === "png"
          ? await pdf.embedPng(embedBuffer)
          : await pdf.embedJpg(embedBuffer);

      const placement = computePdfPagePlacement(
        img.width,
        img.height,
        pageSize,
        orientation,
        margin
      );

      const page = pdf.addPage([placement.pageWidth, placement.pageHeight]);
      page.drawImage(img, {
        x: placement.x,
        y: placement.y,
        width: placement.width,
        height: placement.height,
      });
    }

    if (onProgress) onProgress({ percent: 95, message: "Saving PDF..." });
    const bytes = await pdf.save();
    if (onProgress) onProgress({ percent: 100, message: "Done" });
    return Comlink.transfer(bytes, [bytes.buffer]);
  },

  async detectScanCorners(
    buffer: ArrayBuffer,
    mime: string,
    onProgress?: any
  ): Promise<QuadCorners> {
    if (onProgress) onProgress({ percent: 25, message: "Detecting document edges..." });
    let bitmap: ImageBitmap | null = null;
    try {
      const blob = new Blob([buffer], { type: mime || "image/jpeg" });
      try {
        bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
      } catch {
        bitmap = await createImageBitmap(blob);
      }
      if (typeof OffscreenCanvas === "undefined") {
        throw new Error("OffscreenCanvas not supported in this browser.");
      }
      const scale = Math.min(1, 320 / Math.max(1, bitmap.width, bitmap.height));
      const w = Math.max(16, Math.round(bitmap.width * scale));
      const h = Math.max(16, Math.round(bitmap.height * scale));
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not acquire OffscreenCanvas 2D context.");
      ctx.drawImage(bitmap, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const quad = detectDocumentQuadFromRgba(imageData.data, w, h);
      if (onProgress) onProgress({ percent: 100, message: "Edges detected" });
      return quad;
    } finally {
      if (bitmap) bitmap.close();
    }
  },

  async processScannedDocument(
    buffer: ArrayBuffer,
    mime: string,
    options: ScanProcessOptions,
    onProgress?: any
  ) {
    if (onProgress) onProgress({ percent: 15, message: "Decoding captured page..." });
    let bitmap: ImageBitmap | null = null;
    try {
      const blob = new Blob([buffer], { type: mime || "image/jpeg" });
      try {
        bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
      } catch {
        bitmap = await createImageBitmap(blob);
      }
      if (typeof OffscreenCanvas === "undefined") {
        throw new Error("OffscreenCanvas not supported in this browser.");
      }

      const maxDim = options.maxDimension ?? 2200;
      const scale = Math.min(1, maxDim / Math.max(1, bitmap.width, bitmap.height));
      const srcW = Math.max(16, Math.round(bitmap.width * scale));
      const srcH = Math.max(16, Math.round(bitmap.height * scale));

      const srcCanvas = new OffscreenCanvas(srcW, srcH);
      const srcCtx = srcCanvas.getContext("2d");
      if (!srcCtx) throw new Error("Could not acquire OffscreenCanvas 2D context.");
      srcCtx.drawImage(bitmap, 0, 0, srcW, srcH);
      const srcImageData = srcCtx.getImageData(0, 0, srcW, srcH);

      if (onProgress) onProgress({ percent: 50, message: "Applying perspective warp & scan filter..." });
      const { pages: rgbaPages, appliedDeskewDeg } = processScanRgbaPipeline(
        srcImageData.data,
        srcW,
        srcH,
        options
      );

      const encodedPages: Array<{ buffer: ArrayBuffer; mime: string; width: number; height: number }> = [];
      for (let i = 0; i < rgbaPages.length; i++) {
        const p = rgbaPages[i]!;
        if (onProgress) {
          onProgress({
            percent: 70 + Math.round(((i + 1) / rgbaPages.length) * 25),
            message: `Encoding page ${i + 1} of ${rgbaPages.length}...`,
          });
        }
        const outCanvas = new OffscreenCanvas(p.width, p.height);
        const outCtx = outCanvas.getContext("2d");
        if (!outCtx) throw new Error("Could not acquire output OffscreenCanvas context.");
        const outImgData = new ImageData(
          new Uint8ClampedArray(p.data),
          p.width,
          p.height
        );
        outCtx.putImageData(outImgData, 0, 0);
        const outBlob = await outCanvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
        encodedPages.push({
          buffer: await outBlob.arrayBuffer(),
          mime: "image/jpeg",
          width: p.width,
          height: p.height,
        });
      }

      if (onProgress) onProgress({ percent: 100, message: "Scan processed" });
      const transferables = encodedPages.map((p) => p.buffer);
      return Comlink.transfer(
        { pages: encodedPages, appliedDeskewDeg },
        transferables
      );
    } finally {
      if (bitmap) bitmap.close();
    }
  },

  async lockPdf(file: ArrayBuffer, userPassword: string, ownerPassword?: string, onProgress?: any) {
    const { PDFDocument } = await import("pdf-lib");
    if (onProgress) onProgress({ percent: 50, message: "Loading PDF..." });
    const doc = await PDFDocument.load(file);
    if (onProgress) onProgress({ percent: 90, message: "Locking and saving PDF..." });
    const outBytes = await doc.save({
      userPassword,
      ownerPassword: ownerPassword || userPassword,
      permissions: {
        printing: "highResolution",
        modifying: false,
        copying: false,
        annotating: false,
      },
    } as any);
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },
  
  async unlockPdf(file: ArrayBuffer, password: string, onProgress?: any) {
    const { PDFDocument } = await import("pdf-lib");
    if (onProgress) onProgress({ percent: 50, message: "Unlocking PDF..." });
    const doc = await PDFDocument.load(file, { password } as any);
    if (onProgress) onProgress({ percent: 90, message: "Saving PDF..." });
    const outBytes = await doc.save();
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async addPageNumbersToPdf(
    file: ArrayBuffer,
    options: {
      startNum: number;
      prefix: string;
      suffix: string;
      position: "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left";
      fontSize: number;
      colorHex: string;
    },
    onProgress?: any
  ) {
    const { PDFDocument, rgb } = await import("pdf-lib");
    if (onProgress) onProgress({ percent: 10, message: "Loading PDF..." });
    const doc = await PDFDocument.load(file);
    const pages = doc.getPages();
    
    const hexToRgb = (hex: string) => ({
      r: parseInt(hex.slice(1, 3), 16) / 255,
      g: parseInt(hex.slice(3, 5), 16) / 255,
      b: parseInt(hex.slice(5, 7), 16) / 255,
    });
    const { r, g, b } = hexToRgb(options.colorHex);
    const margin = 20;

    for (let i = 0; i < pages.length; i++) {
      if (onProgress && i % 10 === 0) onProgress({ percent: 10 + (i / pages.length) * 80, message: `Adding page number ${i + 1}/${pages.length}...` });
      const page = pages[i];
      if (!page) continue;
      const { width, height } = page.getSize();
      const numStr = `${options.prefix}${options.startNum + i}${options.suffix}`;
      const textWidth = numStr.length * options.fontSize * 0.5;
      const isBottom = options.position.startsWith("bottom");
      const y = isBottom ? margin : height - margin - options.fontSize;
      let x: number;
      if (options.position.includes("center")) x = (width - textWidth) / 2;
      else if (options.position.includes("right")) x = width - textWidth - margin;
      else x = margin;
      page.drawText(numStr, { x, y, size: options.fontSize, color: rgb(r, g, b) });
    }

    if (onProgress) onProgress({ percent: 90, message: "Saving PDF..." });
    const outBytes = await doc.save();
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async adjustPdfLayout(
    file: ArrayBuffer,
    options: {
      action: 'crop' | 'resize' | 'margin';
      pages: number[] | 'all';
      cropBox?: { x: number; y: number; width: number; height: number };
      targetSize?: [number, number];
      scaleToFit?: boolean;
      orientation?: 'portrait' | 'landscape' | 'auto';
      margins?: { top: number; right: number; bottom: number; left: number };
    },
    onProgress?: any
  ) {
    const { PDFDocument } = await import("pdf-lib");
    if (onProgress) onProgress({ percent: 10, message: "Loading PDF..." });
    const doc = await PDFDocument.load(file);
    const pages = doc.getPages();
    const pageCount = pages.length;

    const targetPages = options.pages === 'all' 
      ? Array.from({ length: pageCount }, (_, i) => i)
      : options.pages;

    if (options.action === 'crop' && options.cropBox) {
      for (let i = 0; i < targetPages.length; i++) {
        const pIdx = targetPages[i]!;
        if (onProgress && i % 5 === 0) onProgress({ percent: 10 + (i / targetPages.length) * 80, message: `Cropping page ${i + 1}/${targetPages.length}...` });
        const page = pages[pIdx];
        if (!page) continue;
        
        // cropBox expected in points
        page.setCropBox(options.cropBox.x, options.cropBox.y, options.cropBox.width, options.cropBox.height);
      }
    } else if ((options.action === 'resize' && options.targetSize) || (options.action === 'margin' && options.margins)) {
      if (onProgress) onProgress({ percent: 20, message: "Rebuilding pages..." });
      
      const newDoc = await PDFDocument.create();
      
      for (let i = 0; i < pageCount; i++) {
        if (onProgress && i % 5 === 0) onProgress({ percent: 20 + (i / pageCount) * 70, message: `Processing page ${i + 1}/${pageCount}...` });
        
        if (!targetPages.includes(i)) {
          // Copy page as is if not in targetPages
          const [copiedPage] = await newDoc.copyPages(doc, [i]);
          newDoc.addPage(copiedPage!);
          continue;
        }

        const oldPage = pages[i]!;
        const { width: oldW, height: oldH } = oldPage.getSize();
        
        // Embed the page
        const [embeddedPage] = await newDoc.embedPdf(file, [i]);
        
        if (options.action === 'resize' && options.targetSize) {
          let [newW, newH] = options.targetSize;
          
          if (options.orientation === 'landscape') {
            if (newW < newH) [newW, newH] = [newH, newW];
          } else if (options.orientation === 'portrait') {
            if (newW > newH) [newW, newH] = [newH, newW];
          } else if (options.orientation === 'auto' || !options.orientation) {
            const isOldLandscape = oldW > oldH;
            const isNewLandscape = newW > newH;
            if (isOldLandscape !== isNewLandscape) {
              [newW, newH] = [newH, newW];
            }
          }

          const newPage = newDoc.addPage([newW, newH]);
          
          if (options.scaleToFit) {
            const scale = Math.min(newW / oldW, newH / oldH);
            const scaledW = oldW * scale;
            const scaledH = oldH * scale;
            newPage.drawPage(embeddedPage!, {
              x: (newW - scaledW) / 2,
              y: (newH - scaledH) / 2,
              width: scaledW,
              height: scaledH,
            });
          } else {
            // Center without scaling
            newPage.drawPage(embeddedPage!, {
              x: (newW - oldW) / 2,
              y: (newH - oldH) / 2,
              width: oldW,
              height: oldH,
            });
          }
        } else if (options.action === 'margin' && options.margins) {
          const { top, right, bottom, left } = options.margins;
          const newW = oldW + left + right;
          const newH = oldH + top + bottom;
          const newPage = newDoc.addPage([newW, newH]);
          
          newPage.drawPage(embeddedPage!, {
            x: left,
            y: bottom,
            width: oldW,
            height: oldH,
          });
        }
      }
      
      if (onProgress) onProgress({ percent: 90, message: "Saving PDF..." });
      const outBytes = await newDoc.save();
      return Comlink.transfer(outBytes, [outBytes.buffer]);
    }

    if (onProgress) onProgress({ percent: 90, message: "Saving PDF..." });
    const outBytes = await doc.save();
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async getPdfMetadata(file: ArrayBuffer) {
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(file);
    return {
      title: doc.getTitle(),
      author: doc.getAuthor(),
      subject: doc.getSubject(),
      keywords: doc.getKeywords(),
      producer: doc.getProducer(),
      creator: doc.getCreator(),
      creationDate: doc.getCreationDate(),
      modificationDate: doc.getModificationDate(),
    };
  },

  async setPdfMetadata(
    file: ArrayBuffer,
    metadata: {
      title?: string | null;
      author?: string | null;
      subject?: string | null;
      keywords?: string[] | null;
      producer?: string | null;
      creator?: string | null;
      clearAll?: boolean;
    },
    onProgress?: any
  ) {
    const { PDFDocument, PDFDict, PDFName } = await import("pdf-lib");
    if (onProgress) onProgress({ percent: 10, message: "Loading PDF..." });
    const doc = await PDFDocument.load(file);
    
    if (onProgress) onProgress({ percent: 50, message: "Updating metadata..." });
    if (metadata.clearAll) {
      const infoRef = doc.context.trailerInfo.Info;
      if (infoRef) {
        const infoObj = doc.context.lookup(infoRef);
        if (infoObj instanceof PDFDict) {
          for (const key of ['Title', 'Author', 'Subject', 'Keywords', 'Producer', 'Creator', 'CreationDate', 'ModDate']) {
            infoObj.delete(PDFName.of(key));
          }
        }
      }
      // Remove XMP metadata stream if present
      doc.catalog.delete(PDFName.of('Metadata'));
    } else {
      if (metadata.title !== undefined) doc.setTitle(metadata.title || '');
      if (metadata.author !== undefined) doc.setAuthor(metadata.author || '');
      if (metadata.subject !== undefined) doc.setSubject(metadata.subject || '');
      if (metadata.keywords !== undefined) doc.setKeywords(metadata.keywords || []);
      if (metadata.producer !== undefined) doc.setProducer(metadata.producer || '');
      if (metadata.creator !== undefined) doc.setCreator(metadata.creator || '');
      doc.setModificationDate(new Date());
    }

    if (onProgress) onProgress({ percent: 90, message: "Saving PDF..." });
    const outBytes = await doc.save();
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async getPdfBookmarks(file: ArrayBuffer, onProgress?: any) {
    if (onProgress) onProgress({ percent: 20, message: "Loading PDF..." });
    const pdfjsLib = await import("pdfjs-dist");
    const version = pdfjsLib.version || '6.2.108';
    const workerUrl = typeof location !== 'undefined'
      ? `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ''}/pdf.worker.min.mjs?v=${version}`
      : `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
    }
    if ((pdfjsLib as any).default?.GlobalWorkerOptions) {
      (pdfjsLib as any).default.GlobalWorkerOptions.workerSrc = workerUrl;
    }

    const pdf = await pdfjsLib.getDocument({ data: file }).promise;
    
    if (onProgress) onProgress({ percent: 70, message: "Extracting bookmarks..." });
    const outline = await pdf.getOutline();
    
    // Convert outline into a simple array of nodes
    const serializeOutline = (nodes: any[] | null): any[] => {
      if (!nodes) return [];
      return nodes.map(node => ({
        title: node.title,
        bold: node.bold,
        italic: node.italic,
        color: node.color,
        items: serializeOutline(node.items)
      }));
    };

    const result = serializeOutline(outline);
    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    return result;
  },

  async extractPdfAttachments(file: ArrayBuffer, onProgress?: any) {
    if (onProgress) onProgress({ percent: 20, message: "Loading PDF..." });
    const pdfjsLib = await import("pdfjs-dist");
    const version = pdfjsLib.version || '6.2.108';
    const workerUrl = typeof location !== 'undefined'
      ? `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ''}/pdf.worker.min.mjs?v=${version}`
      : `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
    }
    if ((pdfjsLib as any).default?.GlobalWorkerOptions) {
      (pdfjsLib as any).default.GlobalWorkerOptions.workerSrc = workerUrl;
    }

    const pdf = await pdfjsLib.getDocument({ data: file }).promise;
    
    if (onProgress) onProgress({ percent: 70, message: "Extracting attachments..." });
    const attachmentsDict = await pdf.getAttachments();
    
    const results: Array<{ filename: string; content: Uint8Array }> = [];
    if (attachmentsDict) {
      if (attachmentsDict instanceof Map) {
        for (const [key, attachment] of attachmentsDict.entries()) {
          if (attachment && attachment.content) {
            results.push({
              filename: attachment.filename || key,
              content: attachment.content
            });
          }
        }
      } else {
        for (const key of Object.keys(attachmentsDict)) {
          const attachment = (attachmentsDict as any)[key];
          if (attachment && attachment.content) {
            results.push({
              filename: attachment.filename || key,
              content: attachment.content
            });
          }
        }
      }
    }
    
    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    return results;
  },

  // PDF Tasks (with memory optimization)
  async mergePdfs(files: (Blob | ArrayBuffer)[], onProgress) {
    const totalSize = files.reduce((acc, f) => acc + (f instanceof ArrayBuffer ? f.byteLength : f.size), 0);
    if (totalSize > 250 * 1024 * 1024) { 
      throw new Error("Total PDF size too large (max 250MB)");
    }
    const { PDFDocument } = await import("pdf-lib");
    const merged = await PDFDocument.create();
    const total = files.length;
    
    for (let i = 0; i < total; i++) {
      const file = files[i]!;
      if (onProgress) onProgress({ percent: (i / total) * 80, message: `Merging PDF ${i + 1}/${total}` });
      
      const bytes = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
      let doc = await PDFDocument.load(bytes);
      const pages = await merged.copyPages(doc, doc.getPageIndices());
      pages.forEach(p => merged.addPage(p));
      
      // The instruction mentions sequential loading and release.
      // pdf-lib doesn't have an explicit 'release', but nullifying helps.
      (doc as any) = null;
    }
    
    if (onProgress) onProgress({ percent: 90, message: "Saving merged PDF..." });
    const result = await merged.save();
    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    const _arr = new Uint8Array(result); return Comlink.transfer(_arr, [_arr.buffer]);
  },

  async compressPdf(
    file: ArrayBuffer,
    level: 'low' | 'medium' | 'high' = 'medium',
    downsampleOptions?: {
      enabled: boolean;
      maxDimensionPx?: number;
      jpegQuality?: number;
      rasterizePages?: boolean;
    },
    onProgress?: ProgressCallback
  ): Promise<Uint8Array> {
    if (onProgress) onProgress({ percent: 5, message: "Loading PDF..." });
    const { PDFDocument, PDFName, PDFNumber, PDFRawStream } = await import("pdf-lib");

    // Optional scanned-PDF full-page rasterization via pdfjs-dist + OffscreenCanvas + pdf-lib
    if (downsampleOptions?.enabled && downsampleOptions.rasterizePages) {
      if (typeof OffscreenCanvas === "undefined") {
        throw new Error("OffscreenCanvas is unavailable in this browser worker for page rasterization.");
      }
      const maxDim = Math.max(400, Math.min(4000, downsampleOptions.maxDimensionPx ?? (level === 'high' ? 1200 : level === 'medium' ? 1600 : 2000)));
      const quality = Math.max(0.25, Math.min(0.95, downsampleOptions.jpegQuality ?? (level === 'high' ? 0.55 : level === 'medium' ? 0.72 : 0.85)));

      const pdfjsLib = await import("pdfjs-dist");
      const version = pdfjsLib.version || '6.2.108';
      const workerUrl = typeof location !== 'undefined'
        ? `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ''}/pdf.worker.min.mjs?v=${version}`
        : `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
      if (pdfjsLib.GlobalWorkerOptions) pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
      if ((pdfjsLib as any).default?.GlobalWorkerOptions) {
        (pdfjsLib as any).default.GlobalWorkerOptions.workerSrc = workerUrl;
      }

      const loadingTask = pdfjsLib.getDocument({ data: file.slice(0) });
      const pdf = await loadingTask.promise;
      const outDoc = await PDFDocument.create();
      outDoc.setTitle('');
      outDoc.setAuthor('');
      outDoc.setSubject('');
      outDoc.setKeywords([]);
      outDoc.setCreator('');
      outDoc.setProducer('');

      try {
        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          if (onProgress) {
            onProgress({
              percent: 10 + Math.round(((pageNum - 1) / pdf.numPages) * 75),
              message: `Downsampling page ${pageNum}/${pdf.numPages}...`,
            });
          }
          const page = await pdf.getPage(pageNum);
          const baseViewport = page.getViewport({ scale: 1 });
          const maxSide = Math.max(baseViewport.width, baseViewport.height, 1);
          const scale = Math.min(2, maxDim / maxSide);
          const viewport = page.getViewport({ scale });
          const canvas = new OffscreenCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error("OffscreenCanvas 2D context unavailable.");
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await (page.render({ canvasContext: ctx as any, viewport } as any).promise);
          const jpgBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
          const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
          const embedded = await outDoc.embedJpg(jpgBytes);
          const newPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
          newPage.drawImage(embedded, { x: 0, y: 0, width: baseViewport.width, height: baseViewport.height });
          page.cleanup();
        }
      } finally {
        await pdf.cleanup();
        await loadingTask.destroy();
      }
      if (onProgress) onProgress({ percent: 92, message: "Saving compressed PDF..." });
      const outBytes = await outDoc.save({ useObjectStreams: true });
      if (onProgress) onProgress({ percent: 100, message: "Done!" });
      return Comlink.transfer(outBytes, [outBytes.buffer]);
    }

    const loadOptions: any = {};
    if (level === 'high') {
      loadOptions.updateMetadata = false;
    }

    const doc = await PDFDocument.load(file, loadOptions);
    if (onProgress) onProgress({ percent: 25, message: "Analyzing structure..." });

    // In-place embedded JPEG (/DCTDecode) downsampling (TD-001) — preserves selectable vector text & links
    if (downsampleOptions?.enabled) {
      if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap !== "function") {
        throw new Error("OffscreenCanvas or createImageBitmap is unavailable in this browser worker for JPEG downsampling.");
      }
      const maxDim = Math.max(400, Math.min(4000, downsampleOptions.maxDimensionPx ?? (level === 'high' ? 1200 : level === 'medium' ? 1600 : 2000)));
      const quality = Math.max(0.25, Math.min(0.95, downsampleOptions.jpegQuality ?? (level === 'high' ? 0.6 : level === 'medium' ? 0.75 : 0.85)));
      const indirect = doc.context.enumerateIndirectObjects();
      const imageCandidates: Array<[any, any]> = [];
      for (const [ref, obj] of indirect) {
        if (!(obj instanceof PDFRawStream)) continue;
        const subtype = obj.dict.lookup(PDFName.of('Subtype'));
        const filter = obj.dict.lookup(PDFName.of('Filter'));
        const hasMask = obj.dict.lookup(PDFName.of('SMask')) || obj.dict.lookup(PDFName.of('Mask'));
        if (subtype === PDFName.of('Image') && filter === PDFName.of('DCTDecode') && !hasMask) {
          imageCandidates.push([ref, obj]);
        }
      }
      for (let i = 0; i < imageCandidates.length; i++) {
        const [ref, stream] = imageCandidates[i]!;
        if (onProgress) {
          onProgress({
            percent: 25 + Math.round((i / Math.max(1, imageCandidates.length)) * 40),
            message: `Downsampling embedded JPEG ${i + 1}/${imageCandidates.length}...`,
          });
        }
        try {
          const origBytes = stream.getContents();
          if (origBytes.byteLength < 8 * 1024) continue;
          const copy = new Uint8Array(origBytes.byteLength);
          copy.set(origBytes);
          const bitmap = await createImageBitmap(new Blob([copy], { type: 'image/jpeg' }));
          try {
            const maxSide = Math.max(bitmap.width, bitmap.height);
            const scale = maxSide > maxDim ? maxDim / maxSide : 1;
            const targetW = Math.max(1, Math.round(bitmap.width * scale));
            const targetH = Math.max(1, Math.round(bitmap.height * scale));
            const canvas = new OffscreenCanvas(targetW, targetH);
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;
            ctx.drawImage(bitmap, 0, 0, targetW, targetH);
            const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
            const newBytes = new Uint8Array(await blob.arrayBuffer());
            if (newBytes.byteLength > 0 && newBytes.byteLength < origBytes.byteLength) {
              stream.dict.set(PDFName.of('Width'), PDFNumber.of(targetW));
              stream.dict.set(PDFName.of('Height'), PDFNumber.of(targetH));
              stream.dict.set(PDFName.of('Length'), PDFNumber.of(newBytes.byteLength));
              doc.context.assign(ref, PDFRawStream.of(stream.dict, newBytes));
            }
          } finally {
            bitmap.close();
          }
        } catch {
          // Safely skip CMYK / exotic JPEG streams without failing the whole PDF
        }
      }
    }

    // For medium and high: strip metadata fields
    if (level === 'medium' || level === 'high') {
      doc.setTitle('');
      doc.setAuthor('');
      doc.setSubject('');
      doc.setKeywords([]);
      doc.setCreator('');
      doc.setProducer('');
    }

    if (onProgress) onProgress({ percent: 70, message: `Optimizing (${level} compression)...` });

    const saveOptions: any = {};
    if (level === 'medium' || level === 'high') {
      saveOptions.useObjectStreams = true;
    }

    if (level === 'high') {
      if (onProgress) onProgress({ percent: 78, message: "Deep optimization — removing orphaned objects..." });
      const intermediateBytes = await doc.save(saveOptions);
      const doc2 = await PDFDocument.load(intermediateBytes, { updateMetadata: false });
      doc2.setTitle('');
      doc2.setAuthor('');
      doc2.setSubject('');
      doc2.setKeywords([]);
      doc2.setCreator('');
      doc2.setProducer('');
      if (onProgress) onProgress({ percent: 90, message: "Saving optimized PDF..." });
      const outBytes = await doc2.save({ useObjectStreams: true });
      if (onProgress) onProgress({ percent: 100, message: "Done!" });
      return Comlink.transfer(outBytes, [outBytes.buffer]);
    }

    if (onProgress) onProgress({ percent: 88, message: "Saving optimized PDF..." });
    const outBytes = await doc.save(saveOptions);
    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async flattenPdf(
    file: ArrayBuffer,
    options: { mode: 'acroform' | 'raster'; scale?: number; jpegQuality?: number },
    onProgress?: ProgressCallback
  ): Promise<Uint8Array> {
    const { PDFDocument, PDFName } = await import("pdf-lib");
    if (options.mode === 'acroform') {
      if (onProgress) onProgress({ percent: 20, message: "Loading PDF form fields..." });
      const doc = await PDFDocument.load(file);
      try {
        doc.getForm().flatten();
      } catch {
        // Document has no AcroForm — save cleanly anyway
      }
      if (onProgress) onProgress({ percent: 80, message: "Saving flattened PDF..." });
      const outBytes = await doc.save({ useObjectStreams: true });
      if (onProgress) onProgress({ percent: 100, message: "Done!" });
      return Comlink.transfer(outBytes, [outBytes.buffer]);
    }

    if (typeof OffscreenCanvas === "undefined") {
      throw new Error("OffscreenCanvas is unavailable in this browser worker for raster flattening.");
    }
    const scale = Math.max(0.75, Math.min(3, options.scale ?? 1.5));
    const quality = Math.max(0.4, Math.min(0.95, options.jpegQuality ?? 0.85));
    const pdfjsLib = await import("pdfjs-dist");
    const version = pdfjsLib.version || '6.2.108';
    const workerUrl = typeof location !== 'undefined'
      ? `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ''}/pdf.worker.min.mjs?v=${version}`
      : `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
    if (pdfjsLib.GlobalWorkerOptions) pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
    if ((pdfjsLib as any).default?.GlobalWorkerOptions) {
      (pdfjsLib as any).default.GlobalWorkerOptions.workerSrc = workerUrl;
    }

    const loadingTask = pdfjsLib.getDocument({ data: file.slice(0) });
    const pdf = await loadingTask.promise;
    const outDoc = await PDFDocument.create();
    outDoc.setTitle('');
    outDoc.setAuthor('');
    outDoc.setSubject('');
    outDoc.setKeywords([]);
    outDoc.setCreator('');
    outDoc.setProducer('');
    for (const key of ['Metadata', 'Outlines', 'Names', 'OpenAction', 'AcroForm']) {
      outDoc.catalog.delete(PDFName.of(key));
    }

    try {
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        if (onProgress) {
          onProgress({
            percent: 10 + Math.round(((pageNum - 1) / pdf.numPages) * 80),
            message: `Flattening page ${pageNum}/${pdf.numPages}...`,
          });
        }
        const page = await pdf.getPage(pageNum);
        const baseVp = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale });
        const canvas = new OffscreenCanvas(Math.max(1, Math.round(vp.width)), Math.max(1, Math.round(vp.height)));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error("OffscreenCanvas 2D context unavailable.");
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await (page.render({ canvasContext: ctx as any, viewport: vp } as any).promise);
        const jpgBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
        const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
        const embedded = await outDoc.embedJpg(jpgBytes);
        const newPage = outDoc.addPage([baseVp.width, baseVp.height]);
        newPage.drawImage(embedded, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
        page.cleanup();
      }
    } finally {
      await pdf.cleanup();
      await loadingTask.destroy();
    }
    if (onProgress) onProgress({ percent: 94, message: "Saving flattened PDF..." });
    const outBytes = await outDoc.save({ useObjectStreams: true });
    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async nUpPdf(
    file: ArrayBuffer,
    options: {
      perSheet: 2 | 4 | 6 | 9 | 16;
      pageSize: 'a4' | 'letter' | 'legal';
      orientation: 'portrait' | 'landscape';
      marginPt?: number;
      drawBorders?: boolean;
    },
    onProgress?: ProgressCallback
  ): Promise<Uint8Array> {
    const { PDFDocument, rgb } = await import("pdf-lib");
    if (onProgress) onProgress({ percent: 10, message: "Loading source PDF..." });
    const srcDoc = await PDFDocument.load(file);
    const pageCount = srcDoc.getPageCount();
    const outDoc = await PDFDocument.create();

    const baseSize: [number, number] =
      options.pageSize === 'legal' ? [612, 1008] : PAGE_DIMENSIONS_PT[options.pageSize];
    const sheetW = options.orientation === 'landscape' ? Math.max(baseSize[0], baseSize[1]) : Math.min(baseSize[0], baseSize[1]);
    const sheetH = options.orientation === 'landscape' ? Math.min(baseSize[0], baseSize[1]) : Math.max(baseSize[0], baseSize[1]);

    const gridMap: Record<number, [number, number]> = {
      2: options.orientation === 'landscape' ? [2, 1] : [1, 2],
      4: [2, 2],
      6: options.orientation === 'landscape' ? [3, 2] : [2, 3],
      9: [3, 3],
      16: [4, 4],
    };
    const [cols, rows] = gridMap[options.perSheet] ?? [2, 2];
    const margin = Math.max(0, Math.min(72, options.marginPt ?? 18));
    const gutter = Math.min(12, margin / 2);
    const cellW = (sheetW - margin * 2 - gutter * (cols - 1)) / cols;
    const cellH = (sheetH - margin * 2 - gutter * (rows - 1)) / rows;

    const allIndices = Array.from({ length: pageCount }, (_, i) => i);
    const embeddedPages = await outDoc.embedPdf(file, allIndices);

    for (let i = 0; i < pageCount; i += options.perSheet) {
      if (onProgress) {
        onProgress({
          percent: 20 + Math.round((i / Math.max(1, pageCount)) * 70),
          message: `Laying out sheet ${Math.floor(i / options.perSheet) + 1}...`,
        });
      }
      const sheet = outDoc.addPage([sheetW, sheetH]);
      for (let slot = 0; slot < options.perSheet; slot++) {
        const srcIdx = i + slot;
        if (srcIdx >= pageCount) break;
        const embedded = embeddedPages[srcIdx];
        if (!embedded) continue;
        const col = slot % cols;
        const row = Math.floor(slot / cols);
        const cellX = margin + col * (cellW + gutter);
        const cellY = sheetH - margin - (row + 1) * cellH - row * gutter;

        const scale = Math.min(cellW / embedded.width, cellH / embedded.height);
        const drawW = embedded.width * scale;
        const drawH = embedded.height * scale;
        const drawX = cellX + (cellW - drawW) / 2;
        const drawY = cellY + (cellH - drawH) / 2;

        if (options.drawBorders) {
          sheet.drawRectangle({
            x: cellX,
            y: cellY,
            width: cellW,
            height: cellH,
            borderColor: rgb(0.75, 0.78, 0.82),
            borderWidth: 0.5,
          });
        }
        sheet.drawPage(embedded, { x: drawX, y: drawY, width: drawW, height: drawH });
      }
    }

    if (onProgress) onProgress({ percent: 94, message: "Saving N-up PDF..." });
    const outBytes = await outDoc.save({ useObjectStreams: true });
    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async interleavePdfs(
    fileA: ArrayBuffer,
    fileB: ArrayBuffer,
    options: { reverseB?: boolean } = {},
    onProgress?: ProgressCallback
  ): Promise<Uint8Array> {
    const { PDFDocument } = await import("pdf-lib");
    if (onProgress) onProgress({ percent: 15, message: "Loading both PDFs..." });
    const docA = await PDFDocument.load(fileA);
    const docB = await PDFDocument.load(fileB);
    const outDoc = await PDFDocument.create();

    const indicesA = docA.getPageIndices();
    const rawIndicesB = docB.getPageIndices();
    const indicesB = options.reverseB ? [...rawIndicesB].reverse() : rawIndicesB;

    const copiedA = await outDoc.copyPages(docA, indicesA);
    const copiedB = await outDoc.copyPages(docB, indicesB);
    const maxLen = Math.max(copiedA.length, copiedB.length);

    for (let i = 0; i < maxLen; i++) {
      if (onProgress && i % 5 === 0) {
        onProgress({
          percent: 30 + Math.round((i / Math.max(1, maxLen)) * 60),
          message: `Interleaving page pair ${i + 1}/${maxLen}...`,
        });
      }
      if (copiedA[i]) outDoc.addPage(copiedA[i]!);
      if (copiedB[i]) outDoc.addPage(copiedB[i]!);
    }

    if (onProgress) onProgress({ percent: 94, message: "Saving interleaved PDF..." });
    const outBytes = await outDoc.save({ useObjectStreams: true });
    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async splitPdf(file: ArrayBuffer, splitAll: boolean, rangesStr: string, onProgress?: ProgressCallback): Promise<{ data: Uint8Array; ext: string; count: number }> {
    if (onProgress) onProgress({ percent: 10, message: "Loading PDF..." });
    const { PDFDocument } = await import("pdf-lib");
    const srcDoc = await PDFDocument.load(file);
    const total = srcDoc.getPageCount();

    function parseRanges(input: string, maxPage: number): number[][] {
      const parts = input.split(",").map(s => s.trim()).filter(Boolean);
      const out: number[][] = [];
      for (const p of parts) {
        if (p.includes("-")) {
          const [a, b] = p.split("-").map(n => parseInt(n.trim()));
          if (a === undefined || b === undefined) continue;
          if (!isNaN(a) && !isNaN(b) && a >= 1 && b <= maxPage && a <= b) {
            const pages: number[] = [];
            for (let i = a; i <= b; i++) pages.push(i - 1);
            out.push(pages);
          }
        } else {
          const n = parseInt(p);
          if (!isNaN(n) && n >= 1 && n <= maxPage) out.push([n - 1]);
        }
      }
      return out;
    }

    const groups = splitAll
      ? Array.from({ length: total }, (_, i) => [i])
      : parseRanges(rangesStr, total);

    if (groups.length === 0) {
      throw new Error("No valid page ranges found.");
    }

    if (groups.length === 1) {
      if (onProgress) onProgress({ percent: 50, message: "Extracting pages..." });
      const newDoc = await PDFDocument.create();
      const pages = await newDoc.copyPages(srcDoc, groups[0]!);
      pages.forEach((p: any) => newDoc.addPage(p));
      if (onProgress) onProgress({ percent: 90, message: "Saving PDF..." });
      const outBytes = await newDoc.save();
      if (onProgress) onProgress({ percent: 100, message: "Done!" });
      return { data: Comlink.transfer(outBytes, [outBytes.buffer]), ext: "pdf", count: 1 };
    }

    // Multiple groups -> zip them up
    const fflate = await import("fflate");
    const zipFiles: Record<string, Uint8Array> = {};

    for (let g = 0; g < groups.length; g++) {
      if (onProgress) onProgress({ percent: 10 + (g / groups.length) * 80, message: `Processing part ${g + 1}/${groups.length}...` });
      
      // Yield to event loop to allow abort signals and progress updates to process
      await new Promise(r => setTimeout(r, 0));
      
      const newDoc = await PDFDocument.create();
      const pages = await newDoc.copyPages(srcDoc, groups[g]!);
      pages.forEach((p: any) => newDoc.addPage(p));
      const outBytes = await newDoc.save();
      const label = splitAll ? `page-${groups[g]![0]! + 1}` : `part-${g + 1}`;
      zipFiles[`${label}.pdf`] = outBytes;
    }

    if (onProgress) onProgress({ percent: 95, message: "Zipping parts..." });
    const zipData = await new Promise<Uint8Array>((resolve, reject) => {
      fflate.zip(zipFiles, (err, data) => {
        if (err) reject(err);
        else resolve(data);
      });
    });

    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    return { data: Comlink.transfer(zipData, [zipData.buffer]), ext: "zip", count: groups.length };
  },

  // Image Tasks (Standard)
  async compressImage(file: ArrayBuffer, mimeType: string, format, quality, onProgress) {
    let imgBitmap: ImageBitmap | null = null;
    try {
      const blob = new Blob([file], { type: mimeType });
      imgBitmap = await createImageBitmap(blob);
      
      const width = Math.max(1, imgBitmap.width);
      const height = Math.max(1, imgBitmap.height);

      if (typeof OffscreenCanvas === 'undefined') {
        throw new Error("OffscreenCanvas not supported in this browser. Please use a modern browser.");
      }

      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not get 2D context from OffscreenCanvas");

      ctx.drawImage(imgBitmap, 0, 0);
      const compressedBlob = await canvas.convertToBlob({ type: format, quality: quality / 100 });
      if (!compressedBlob) throw new Error("Canvas export failed: Blob is null");

      const result = await compressedBlob.arrayBuffer();
      const bytes = new Uint8Array(result);
      return Comlink.transfer(bytes, [bytes.buffer]);
    } catch (err: any) {
      throw new Error(`Compression failed: ${err.message || 'Unknown error'}`);
    } finally {
      if (imgBitmap) imgBitmap.close();
    }
  },

  async resizeImage(
    file: ArrayBuffer,
    width: number,
    height: number,
    modeOrFormat: "fit" | "fill" | "stretch" | string = "fit",
    formatOrQuality?: string | number,
    qualityOrProgress?: number | ((p: { percent: number; message: string }) => void),
    onProgress?: (p: { percent: number; message: string }) => void
  ) {
    let imgBitmap: ImageBitmap | null = null;
    try {
      const isLegacyArgs = typeof modeOrFormat === "string" && modeOrFormat.startsWith("image/");
      const mode = isLegacyArgs ? "stretch" : (modeOrFormat as "fit" | "fill" | "stretch");
      const format = isLegacyArgs ? modeOrFormat : ((formatOrQuality as string) || "image/jpeg");
      const quality = isLegacyArgs
        ? (typeof formatOrQuality === "number" ? formatOrQuality : 92)
        : (typeof qualityOrProgress === "number" ? qualityOrProgress : 92);

      const blob = new Blob([file]);
      imgBitmap = await createImageBitmap(blob);

      let targetW = Math.max(1, Math.floor(width));
      let targetH = Math.max(1, Math.floor(height));
      const origW = imgBitmap.width;
      const origH = imgBitmap.height;
      let drawX = 0;
      let drawY = 0;
      let drawW = targetW;
      let drawH = targetH;

      if (mode === "fit") {
        const ratio = Math.min(targetW / origW, targetH / origH);
        drawW = Math.max(1, Math.round(origW * ratio));
        drawH = Math.max(1, Math.round(origH * ratio));
        targetW = drawW;
        targetH = drawH;
      } else if (mode === "fill") {
        const ratio = Math.max(targetW / origW, targetH / origH);
        drawW = origW * ratio;
        drawH = origH * ratio;
        drawX = (targetW - drawW) / 2;
        drawY = (targetH - drawH) / 2;
      }

      if (typeof OffscreenCanvas === 'undefined') {
        throw new Error("OffscreenCanvas not supported in this browser.");
      }

      const canvas = new OffscreenCanvas(targetW, targetH);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not get 2D context");

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      if (format === "image/jpeg") {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, targetW, targetH);
      }
      ctx.drawImage(imgBitmap, drawX, drawY, drawW, drawH);

      const compressedBlob = await canvas.convertToBlob({ type: format, quality: quality / 100 });
      if (!compressedBlob) throw new Error("Canvas export failed");

      const progressCb = isLegacyArgs
        ? (typeof qualityOrProgress === "function" ? qualityOrProgress : onProgress)
        : onProgress;
      progressCb?.({ percent: 100, message: "Complete" });

      const result = await compressedBlob.arrayBuffer();
      const bytes = new Uint8Array(result);
      return Comlink.transfer(bytes, [bytes.buffer]);
    } catch (err: any) {
      throw new Error(`Resize failed: ${err.message || 'Unknown error'}`);
    } finally {
      if (imgBitmap) imgBitmap.close();
    }
  },

  async removeBackground(file, bgColor, tolerance, onProgress) {
    let imgBitmap: ImageBitmap | null = null;
    try {
      const blob = new Blob([file]);
      imgBitmap = await createImageBitmap(blob);
      const width = imgBitmap.width;
      const height = imgBitmap.height;

      if (typeof OffscreenCanvas === 'undefined') {
        throw new Error("OffscreenCanvas not supported");
      }

      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Could not get 2D context");

      ctx.drawImage(imgBitmap, 0, 0);
      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;

      // Color matching logic (squared distance avoids Math.sqrt on non-feathered pixels)
      const r_target = parseInt(bgColor.slice(1, 3), 16);
      const g_target = parseInt(bgColor.slice(3, 5), 16);
      const b_target = parseInt(bgColor.slice(5, 7), 16);
      const safeTolerance = Math.max(0, tolerance);
      const tolSq = safeTolerance * safeTolerance;
      const featherMax = safeTolerance * 1.5;
      const featherMaxSq = featherMax * featherMax;
      const featherSpan = safeTolerance * 0.5;

      for (let i = 0; i < data.length; i += 4) {
        const dr = data[i]! - r_target;
        const dg = data[i + 1]! - g_target;
        const db = data[i + 2]! - b_target;
        const distSq = dr * dr + dg * dg + db * db;
        
        if (distSq <= tolSq) {
          data[i + 3] = 0;
        } else if (featherSpan > 0 && distSq <= featherMaxSq) {
          const diff = Math.sqrt(distSq);
          const alpha = Math.round(((diff - safeTolerance) / featherSpan) * 255);
          data[i + 3] = Math.min(data[i + 3]!, alpha);
        }
      }

      ctx.putImageData(imageData, 0, 0);
      const resultBlob = await canvas.convertToBlob({ type: 'image/png' });
      if (!resultBlob) throw new Error("Canvas export failed");

      const result = await resultBlob.arrayBuffer();
      const bytes = new Uint8Array(result);
      return Comlink.transfer(bytes, [bytes.buffer]);
    } catch (err: any) {
      throw new Error(`Background removal failed: ${err.message || 'Unknown error'}`);
    } finally {
      if (imgBitmap) imgBitmap.close();
    }
  },

  // Image Tasks (Batch specialized)
  async compressImageBatch(file: ArrayBuffer, mimeType: string, settings: CompressionSettings, onProgress) {
    let imgBitmap: ImageBitmap | null = null;
    try {
      if (onProgress) onProgress({ percent: 10, message: "Decoding image..." });
      const blob = new Blob([file], { type: mimeType });
      
      // Wrap createImageBitmap in try/catch (IMG-RUNTIME-005)
      try {
        imgBitmap = await createImageBitmap(blob);
      } catch (e) {
        throw new Error("Failed to decode image. The file might be corrupted or in an unsupported format.");
      }
      
      let { width, height } = imgBitmap;
      
      if (settings.resizeWidth || settings.resizeHeight) {
        if (settings.resizeWidth && settings.resizeHeight) {
          width = settings.resizeWidth; height = settings.resizeHeight;
        } else if (settings.resizeWidth) {
          if (settings.maintainAspectRatio) height = (settings.resizeWidth / imgBitmap.width) * imgBitmap.height;
          width = settings.resizeWidth;
        } else if (settings.resizeHeight) {
          if (settings.maintainAspectRatio) width = (settings.resizeHeight / imgBitmap.height) * imgBitmap.width;
          height = settings.resizeHeight;
        }
      }

      // Ensure dimensions are valid positive integers (IMG-RUNTIME-005)
      width = Math.max(1, Math.floor(width));
      height = Math.max(1, Math.floor(height));

      if (typeof OffscreenCanvas === 'undefined') {
        throw new Error("OffscreenCanvas not supported");
      }

      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not get 2D context");

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      
      if (settings.format === 'image/jpeg') {
        ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, width, height);
      }
      
      ctx.drawImage(imgBitmap, 0, 0, width, height);
      
      const options: ImageEncodeOptions = {
        type: settings.format,
        quality: settings.quality / 100
      };
      
      if (settings.lossless && settings.format === 'image/png') options.quality = 1.0;

      const compressedBlob = await canvas.convertToBlob(options);
      if (!compressedBlob) throw new Error("Canvas export failed: Resulting blob is null");

      const result = await compressedBlob.arrayBuffer();
      const bytes = new Uint8Array(result);
      
      if (onProgress) onProgress({ percent: 100, message: "Done!" });
      return Comlink.transfer(bytes, [bytes.buffer]);
    } catch (err: any) {
      console.error("[Worker] Compression task failed:", err);
      throw new Error(`Compression failed: ${err.message || 'Unknown error'}`);
    } finally {
      if (imgBitmap) imgBitmap.close();
    }
  },

  async extractColorPalette(file, k = 5, onProgress) {
    let imgBitmap: ImageBitmap | null = null;
    try {
      if (onProgress) onProgress({ percent: 10, message: "Decoding image..." });
      const blob = new Blob([file]);
      imgBitmap = await createImageBitmap(blob);

      const MAX_WIDTH = 100;
      const scale = Math.min(MAX_WIDTH / imgBitmap.width, 1);
      const width = Math.round(imgBitmap.width * scale);
      const height = Math.round(imgBitmap.height * scale);

      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Could not get 2D context");
      
      ctx.drawImage(imgBitmap, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height).data;

      if (onProgress) onProgress({ percent: 30, message: "Sampling pixels..." });
      let opaqueCount = 0;
      for (let i = 3; i < imageData.length; i += 4) {
        if (imageData[i]! > 128) opaqueCount++;
      }
      if (opaqueCount === 0) return [];

      // Flat typed array avoids allocating one [r, g, b] JS tuple per opaque pixel
      const pixels = new Uint8Array(opaqueCount * 3);
      let pOffset = 0;
      for (let i = 0; i < imageData.length; i += 4) {
        if (imageData[i + 3]! > 128) {
          pixels[pOffset++] = imageData[i]!;
          pixels[pOffset++] = imageData[i + 1]!;
          pixels[pOffset++] = imageData[i + 2]!;
        }
      }

      if (onProgress) onProgress({ percent: 50, message: "Clustering colors (k-means)..." });
      
      // Select unique initial centroids using packed 24-bit RGB integer keys (no string join allocations)
      const sampleSize = Math.min(opaqueCount, 1000);
      const sampledSeen = new Set<number>();
      const uniqueCandidates: number[] = [];
      for (let i = 0; i < sampleSize; i++) {
        const idx = Math.floor(Math.random() * opaqueCount) * 3;
        const r = pixels[idx]!;
        const g = pixels[idx + 1]!;
        const b = pixels[idx + 2]!;
        const key = (r << 16) | (g << 8) | b;
        if (!sampledSeen.has(key)) {
          sampledSeen.add(key);
          uniqueCandidates.push(key);
          if (uniqueCandidates.length >= k * 5) break;
        }
      }
      const actualK = Math.min(k, uniqueCandidates.length);
      
      const centroids = new Float64Array(actualK * 3);
      for (let i = 0; i < actualK; i++) {
        const pick = Math.floor(Math.random() * uniqueCandidates.length);
        const packed = uniqueCandidates[pick]!;
        uniqueCandidates.splice(pick, 1);
        const cOff = i * 3;
        centroids[cOff] = (packed >>> 16) & 0xff;
        centroids[cOff + 1] = (packed >>> 8) & 0xff;
        centroids[cOff + 2] = packed & 0xff;
      }
      k = actualK;

      const assignments = new Int32Array(opaqueCount);
      const newCentroids = new Float64Array(k * 3);
      const counts = new Int32Array(k);
      const MAX_ITERATIONS = 10;

      for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
        // Assign pixels to closest centroid using squared Euclidean distance (no Math.sqrt in hot loop)
        for (let i = 0; i < opaqueCount; i++) {
          const pxOff = i * 3;
          const pr = pixels[pxOff]!;
          const pg = pixels[pxOff + 1]!;
          const pb = pixels[pxOff + 2]!;
          let minDistSq = Infinity;
          let bestCentroid = 0;
          for (let j = 0; j < k; j++) {
            const cOff = j * 3;
            const dr = pr - centroids[cOff]!;
            const dg = pg - centroids[cOff + 1]!;
            const db = pb - centroids[cOff + 2]!;
            const distSq = dr * dr + dg * dg + db * db;
            if (distSq < minDistSq) {
              minDistSq = distSq;
              bestCentroid = j;
            }
          }
          assignments[i] = bestCentroid;
        }

        // Update centroids
        newCentroids.fill(0);
        counts.fill(0);
        for (let i = 0; i < opaqueCount; i++) {
          const ci = assignments[i]!;
          const cOff = ci * 3;
          const pxOff = i * 3;
          newCentroids[cOff] = newCentroids[cOff]! + pixels[pxOff]!;
          newCentroids[cOff + 1] = newCentroids[cOff + 1]! + pixels[pxOff + 1]!;
          newCentroids[cOff + 2] = newCentroids[cOff + 2]! + pixels[pxOff + 2]!;
          counts[ci] = counts[ci]! + 1;
        }

        for (let i = 0; i < k; i++) {
          const cOff = i * 3;
          const count = counts[i]!;
          if (count > 0) {
            centroids[cOff] = newCentroids[cOff]! / count;
            centroids[cOff + 1] = newCentroids[cOff + 1]! / count;
            centroids[cOff + 2] = newCentroids[cOff + 2]! / count;
          } else {
            const randOff = Math.floor(Math.random() * opaqueCount) * 3;
            centroids[cOff] = pixels[randOff]!;
            centroids[cOff + 1] = pixels[randOff + 1]!;
            centroids[cOff + 2] = pixels[randOff + 2]!;
          }
        }
      }
      
      if (onProgress) onProgress({ percent: 90, message: "Finalizing palette..." });
      
      const hexSet = new Set<string>();
      for (let i = 0; i < k; i++) {
        const cOff = i * 3;
        const r = Math.round(centroids[cOff]!).toString(16).padStart(2, '0');
        const g = Math.round(centroids[cOff + 1]!).toString(16).padStart(2, '0');
        const b = Math.round(centroids[cOff + 2]!).toString(16).padStart(2, '0');
        hexSet.add(`#${r}${g}${b}`);
      }
      return Array.from(hexSet);

    } catch (err: any) {
      throw new Error(`Color extraction failed: ${err.message || 'Unknown error'}`);
    } finally {
      if (imgBitmap) imgBitmap.close();
    }
  },

  // Developer Tasks
  async minifyCode(code, lang, onProgress) {
    if (lang === 'js') {
      try {
        const { minify } = await import("terser");
        const result = await minify(code, { compress: true, mangle: true, module: true });
        return { code: result.code || code, error: null };
      } catch (err: any) {
        return { 
          code, 
          error: { 
            type: 'premium_engine_unavailable', 
            message: 'Premium JS minification engine (Terser) is currently unavailable.' 
          } 
        };
      }
    }
    // Basic fallback minifiers for CSS/HTML (no heavy dependencies)
    let minified = code;
    if (lang === "css") minified = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s*([{}:;,>~+])\s*/g, "$1").replace(/;\s*}/g, "}").replace(/\s+/g, " ").trim();
    if (lang === "html") minified = code.replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " ").replace(/>\s+</g, "><").trim();
    
    return { code: minified, error: null };
  },

  async computeDiff(textA: string, textB: string, ignoreWs: boolean = false, onProgress?: any) {
    const linesA = textA.split(/\r?\n/);
    const linesB = textB.split(/\r?\n/);
    const normA = ignoreWs ? linesA.map((l) => l.trim()) : linesA;
    const normB = ignoreWs ? linesB.map((l) => l.trim()) : linesB;

    // Trim common prefix & suffix so largely unchanged files run in near-linear time and memory
    let prefix = 0;
    const minLen = Math.min(linesA.length, linesB.length);
    while (prefix < minLen && normA[prefix] === normB[prefix]) {
      prefix++;
    }

    let suffix = 0;
    while (
      suffix < minLen - prefix &&
      normA[linesA.length - 1 - suffix] === normB[linesB.length - 1 - suffix]
    ) {
      suffix++;
    }

    const m = linesA.length - prefix - suffix;
    const n = linesB.length - prefix - suffix;
    const result: DiffLine[] = [];

    for (let p = 0; p < prefix; p++) {
      result.push({ type: "equal", text: linesA[p]!, lineA: p + 1, lineB: p + 1 });
    }

    if (m * n > 10000000) {
      for (let i = 0; i < m; i++) {
        result.push({ type: 'removed', text: linesA[prefix + i]!, lineA: prefix + i + 1 });
      }
      for (let j = 0; j < n; j++) {
        result.push({ type: 'added', text: linesB[prefix + j]!, lineB: prefix + j + 1 });
      }
    } else if (m > 0 || n > 0) {
      const stride = n + 1;
      // Flat Int32Array avoids boxed JS nested arrays (PERF-05)
      const dp = new Int32Array((m + 1) * stride);
      for (let i = m - 1; i >= 0; i--) {
        const aLine = normA[prefix + i]!;
        const rowOff = i * stride;
        const nextRowOff = (i + 1) * stride;
        for (let j = n - 1; j >= 0; j--) {
          if (aLine === normB[prefix + j]!) {
            dp[rowOff + j] = dp[nextRowOff + j + 1]! + 1;
          } else {
            const down = dp[nextRowOff + j]!;
            const right = dp[rowOff + j + 1]!;
            dp[rowOff + j] = down >= right ? down : right;
          }
        }
      }

      let i = 0;
      let j = 0;
      while (i < m && j < n) {
        if (normA[prefix + i] === normB[prefix + j]) {
          result.push({ type: "equal", text: linesA[prefix + i]!, lineA: prefix + i + 1, lineB: prefix + j + 1 });
          i++; j++;
        } else if (dp[(i + 1) * stride + j]! >= dp[i * stride + j + 1]!) {
          result.push({ type: "removed", text: linesA[prefix + i]!, lineA: prefix + i + 1 });
          i++;
        } else {
          result.push({ type: "added", text: linesB[prefix + j]!, lineB: prefix + j + 1 });
          j++;
        }
      }
      while (i < m) { result.push({ type: "removed", text: linesA[prefix + i]!, lineA: prefix + i + 1 }); i++; }
      while (j < n) { result.push({ type: "added", text: linesB[prefix + j]!, lineB: prefix + j + 1 }); j++; }
    }

    for (let s = 0; s < suffix; s++) {
      const aIdx = linesA.length - suffix + s;
      const bIdx = linesB.length - suffix + s;
      result.push({ type: "equal", text: linesA[aIdx]!, lineA: aIdx + 1, lineB: bIdx + 1 });
    }

    return result;
  },

  async processYaml(input, action) {
    const YAML = await import("yaml");
    try {
      if (action === 'validate') {
        YAML.parse(input);
        return { result: 'Valid YAML' };
      }
      if (action === 'yaml_to_json') {
        const doc = YAML.parse(input);
        return { result: JSON.stringify(doc, null, 2) };
      }
      if (action === 'json_to_yaml') {
        const doc = JSON.parse(input);
        return { result: YAML.stringify(doc) };
      }
      return { error: 'Invalid action' };
    } catch (e: any) {
      return { error: e.message || 'An unknown error occurred' };
    }
  },

  async processJson(input, mode, indent) {
    try {
      const obj = JSON.parse(input);
      let out = "";
      if (mode === "minify") {
        out = JSON.stringify(obj);
      } else {
        const spaces = indent === "tab" ? "\t" : indent;
        out = JSON.stringify(obj, null, spaces);
      }
      return { output: out, parsed: obj, error: null };
    } catch (e: any) {
      return { output: "", parsed: null, error: { message: e.message } };
    }
  },

  async createZip(files, onProgressOrOptions, maybeProgress) {
    const fflate = await import("fflate");
    const onProgress =
      typeof onProgressOrOptions === "function"
        ? onProgressOrOptions
        : typeof maybeProgress === "function"
          ? maybeProgress
          : undefined;
    const options =
      typeof onProgressOrOptions === "object" && onProgressOrOptions !== null
        ? onProgressOrOptions
        : undefined;
    const level = options?.level ?? 6;
    if (onProgress) onProgress({ percent: 10, message: "Compressing archive..." });
    const zipped = await new Promise<Uint8Array>((resolve, reject) => {
      fflate.zip(files, { level }, (err, data) => {
        if (err) reject(err);
        else resolve(data);
      });
    });
    if (onProgress) onProgress({ percent: 100, message: "Archive ready" });
    return Comlink.transfer(zipped, [zipped.buffer]);
  },

  async inspectZip(archive: ArrayBuffer, limits) {
    const { inspectZipEntries } = await import("../lib/archive-security");
    return inspectZipEntries(new Uint8Array(archive), limits);
  },

  async extractZip(archive: ArrayBuffer, options, onProgress) {
    const { extractZipWithLimits } = await import("../lib/archive-security");
    const result = extractZipWithLimits(new Uint8Array(archive), options, onProgress);
    const transferables = result.files.map((f) => f.data.buffer as ArrayBuffer);
    return Comlink.transfer(result, transferables);
  },

  // Math Tasks
  async evaluateMath(expr: string): Promise<number> {
    const { evaluateMathExpression } = await import("../lib/safe-math");
    return evaluateMathExpression(expr);
  },

  // EMI Tasks
  async calculateEmiSchedule(inputs) {
    const { generateSchedule } = await import("../lib/emi-calculations");
    return generateSchedule(inputs);
  },

  async calculateMonteCarloSimulation(inputs, trials = 1000, stdDevMultiplier = 1.0) {
    const { runMonteCarloSimulation } = await import("../features/calculators/financial-freedom/engine/monte-carlo-engine");
    return runMonteCarloSimulation(inputs, trials, stdDevMultiplier);
  },

  // Media Tasks
  async encodeMp3(left, right, sampleRate, onProgress) {
    const lamejs = (await import("lamejs")) as any;
    const mp3encoder = new lamejs.Mp3Encoder(right ? 2 : 1, sampleRate, 128);
    const mp3Data: any[] = [];
    const sampleBlockSize = 1152;
    
    const convertBuffer = (buffer: Float32Array) => {
      const int16 = new Int16Array(buffer.length);
      for (let i = 0; i < buffer.length; i++) {
        const s = Math.max(-1, Math.min(1, buffer[i]!));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }
      return int16;
    };
    
    const leftInt = convertBuffer(left);
    const rightInt = right ? convertBuffer(right) : null;

    for (let i = 0; i < leftInt.length; i += sampleBlockSize) {
      const leftChunk = leftInt.subarray(i, i + sampleBlockSize);
      const rightChunk = rightInt ? rightInt.subarray(i, i + sampleBlockSize) : leftChunk;
      const mp3buf = mp3encoder.encodeBuffer(leftChunk, rightChunk);
      if (mp3buf.length > 0) mp3Data.push(mp3buf);
      if (onProgress) onProgress({ percent: (i / left.length) * 100 });
    }
    
    const end = mp3encoder.flush();
    if (end.length > 0) mp3Data.push(end);
    
    // Concatenate chunks
    const totalLen = mp3Data.reduce((acc, buf) => acc + buf.length, 0);
    const result = new Uint8Array(totalLen);
    let offset = 0;
    for (const buf of mp3Data) {
      result.set(new Uint8Array(buf), offset);
      offset += buf.length;
    }
    const _arr = new Uint8Array(result); return Comlink.transfer(_arr, [_arr.buffer]);
  },

  async encodeWav(channels, sampleRate, onProgress) {
    if (onProgress) onProgress({ percent: 10, message: "Initializing WAV encoding..." });
    const numOfChan = channels.length;
    const length = channels[0]!.length * numOfChan * 2 + 44;
    const buffer = new ArrayBuffer(length);
    const view = new DataView(buffer);
    let offset = 0;
    let pos = 0;

    const setUint16 = (data: number) => { view.setUint16(pos, data, true); pos += 2; };
    const setUint32 = (data: number) => { view.setUint32(pos, data, true); pos += 4; };

    setUint32(0x46464952); // "RIFF"
    setUint32(length - 8); // file length - 8
    setUint32(0x45564157); // "WAVE"
    setUint32(0x20746d66); // "fmt " chunk
    setUint32(16); // length = 16
    setUint16(1); // PCM (uncompressed)
    setUint16(numOfChan);
    setUint32(sampleRate);
    setUint32(sampleRate * 2 * numOfChan); // avg. bytes/sec
    setUint16(numOfChan * 2); // block-align
    setUint16(16); // 16-bit
    setUint32(0x61746164); // "data" - chunk
    setUint32(length - pos - 4); // chunk length

    if (onProgress) onProgress({ percent: 30, message: "Encoding channels..." });
    const totalSamples = channels[0]!.length;

    while(pos < length) {
        if (onProgress && offset % 100000 === 0) onProgress({ percent: 30 + (offset / totalSamples) * 70, message: "Encoding..." });
        for(let i=0; i<numOfChan; i++) {
            let sample = Math.max(-1, Math.min(1, channels[i]![offset] || 0));
            sample = (sample < 0 ? sample * 0x8000 : sample * 0x7FFF);
            view.setInt16(pos, sample, true);
            pos += 2;
        }
        offset++;
    }

    if (onProgress) onProgress({ percent: 100, message: "Done!" });
    const outBytes = new Uint8Array(buffer);
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  async createGif(frames, width, height, delay, onProgress) {
    const { GIFEncoder, quantize, applyPalette } = (await import('gifenc')) as any;
    const gif = new GIFEncoder();
    
    for (let i = 0; i < frames.length; i++) {
      const frameBuffer = frames[i];
      if (!frameBuffer) continue;
      const data = new Uint8Array(frameBuffer);
      const palette = quantize(data, 256);
      const index = applyPalette(data, palette);
      gif.writeFrame(index, width, height, { palette, delay });
      if (onProgress) onProgress({ percent: (i / frames.length) * 100 });
    }
    
    gif.finish();
    const bytes: Uint8Array = gif.bytes();
    const transferable =
      bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
        ? bytes
        : bytes.slice();
    return Comlink.transfer(transferable, [transferable.buffer as ArrayBuffer]);
  },

  async extractRawTextFromDocx(file, onProgress) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ arrayBuffer: file });
    return result.value;
  },

  async convertDocxToPdf(file, onProgress) {
    const mammoth = await import("mammoth");
    const PDFLib = await import("pdf-lib");

    const { value: text } = await mammoth.extractRawText({ arrayBuffer: file });
    if (!text.trim()) {
      throw new Error("The document seems to be empty or unreadable.");
    }

    const pdfDoc = await PDFLib.PDFDocument.create();
    const timesRomanFont = await pdfDoc.embedFont(PDFLib.StandardFonts.TimesRoman);
    const pageSize = { width: 595.28, height: 841.89 }; // A4
    let page = pdfDoc.addPage([pageSize.width, pageSize.height]);
    const { width, height } = page.getSize();
    const fontSize = 12;
    const margin = 50;
    const maxWidth = width - margin * 2;
    let y = height - margin;
    const uniqueChars = [...new Set(text)].join('');
    const supportedChars = new Set<string>();
    for (const char of uniqueChars) {
      try {
        timesRomanFont.widthOfTextAtSize(char, 12);
        supportedChars.add(char);
      } catch (e) {
        // ignore
      }
    }
    
    const cleanChars: string[] = [];
    for (const char of text) {
      if (supportedChars.has(char) || char === '\n' || char === '\r') {
        cleanChars.push(char);
      }
    }
    const cleanText = cleanChars.join('');

    const lines = cleanText.split("\n");

    for (let k = 0; k < lines.length; k++) {
      const line = lines[k]!;
      if (onProgress) {
        onProgress({ percent: (k / lines.length) * 100, message: `Writing page...` });
      }

      if (!line.trim()) {
        y -= fontSize;
        continue;
      }

      const words = line.split(" ");
      let currentLine = "";
      for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        const textWidth = timesRomanFont.widthOfTextAtSize(testLine, fontSize);
        if (textWidth > maxWidth) {
          page.drawText(currentLine, { x: margin, y, size: fontSize, font: timesRomanFont });
          y -= fontSize * 1.2;
          currentLine = word;
          if (y < margin) {
            page = pdfDoc.addPage([pageSize.width, pageSize.height]);
            y = height - margin;
          }
        } else {
          currentLine = testLine;
        }
      }

      if (currentLine) {
        page.drawText(currentLine, { x: margin, y, size: fontSize, font: timesRomanFont });
        y -= fontSize * 1.2;
      }

      if (y < margin) {
        page = pdfDoc.addPage([pageSize.width, pageSize.height]);
        y = height - margin;
      }
    }

    const pdfBytes = await pdfDoc.save();
    return Comlink.transfer(pdfBytes, [pdfBytes.buffer]);
  },

  async extractImagesFromPdf(file, onProgress) {
    const pdfjsLib = await import("pdfjs-dist");
    const version = pdfjsLib.version || '6.2.108';
    const workerUrl = typeof location !== 'undefined'
      ? `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ''}/pdf.worker.min.mjs?v=${version}`
      : `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
    }
    if ((pdfjsLib as any).default?.GlobalWorkerOptions) {
      (pdfjsLib as any).default.GlobalWorkerOptions.workerSrc = workerUrl;
    }

    const loadingTask = pdfjsLib.getDocument({ data: file });
    const OPS = (pdfjsLib as any).OPS;
    const extracted: Array<{ arrayBuffer: ArrayBuffer; width: number; height: number; page: number; index: number }> = [];
    let imgIndex = 0;

    try {
      const pdf = await loadingTask.promise;
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        if (onProgress) {
          onProgress({ percent: (pageNum / pdf.numPages) * 100, message: `Scanning page ${pageNum} of ${pdf.numPages}…` });
        }
        const page = await pdf.getPage(pageNum);
        try {
          const ops = await page.getOperatorList();
          const fns = ops.fnArray;
          const args = ops.argsArray;

          for (let i = 0; i < fns.length; i++) {
            if (fns[i] === OPS.paintImageXObject || fns[i] === OPS.paintImageXObjectRepeat) {
              const imgName = args[i][0];
              try {
                const imgData = await new Promise<any>((res, rej) => {
                  page.objs.get(imgName, (img: any) => img ? res(img) : rej(new Error("not found")));
                });

                // Use OffscreenCanvas in Worker
                const canvas = new OffscreenCanvas(imgData.width, imgData.height);
                const ctx = canvas.getContext("2d")!;
                const imageData = ctx.createImageData(imgData.width, imgData.height);

                if (imgData.data && imgData.data.length) {
                  const src = imgData.data;
                  const dst = imageData.data;
                  if (src.length === imgData.width * imgData.height * 3) {
                    for (let p = 0; p < imgData.width * imgData.height; p++) {
                      dst[p * 4] = src[p * 3];
                      dst[p * 4 + 1] = src[p * 3 + 1];
                      dst[p * 4 + 2] = src[p * 3 + 2];
                      dst[p * 4 + 3] = 255;
                    }
                  } else {
                    dst.set(src.subarray(0, dst.length));
                  }
                }

                ctx.putImageData(imageData, 0, 0);
                const blob = await canvas.convertToBlob({ type: "image/png" });
                const arrayBuffer = await blob.arrayBuffer();
                extracted.push({
                  arrayBuffer,
                  width: imgData.width,
                  height: imgData.height,
                  page: pageNum,
                  index: imgIndex++
                });
              } catch (err) {
                console.error("Failed to extract image object:", err);
              }
            }
          }
        } finally {
          page.cleanup?.();
        }
      }
    } finally {
      await loadingTask.destroy().catch(() => {});
    }
    const transferList = extracted.map(item => item.arrayBuffer);
    return Comlink.transfer(extracted, transferList);
  },


  async extractTextFromPdf(file, onProgress) {
    const pdfjsLib = await import("pdfjs-dist");
    const version = pdfjsLib.version || '6.2.108';
    const workerUrl = typeof location !== 'undefined'
      ? `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ''}/pdf.worker.min.mjs?v=${version}`
      : `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
    }
    if ((pdfjsLib as any).default?.GlobalWorkerOptions) {
      (pdfjsLib as any).default.GlobalWorkerOptions.workerSrc = workerUrl;
    }

    const loadingTask = pdfjsLib.getDocument({ data: file });
    const allText: string[] = [];

    try {
      const pdf = await loadingTask.promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        if (onProgress) {
          onProgress({ percent: (i / pdf.numPages) * 100, message: `Extracting page ${i} of ${pdf.numPages}…` });
        }
        const page = await pdf.getPage(i);
        try {
          const content = await page.getTextContent();

          let lastY = -1;
          const pageLines: string[] = [];
          let currentLine: string[] = [];

          for (const item of (content.items as any[])) {
            if (lastY !== -1 && Math.abs(item.transform[5] - lastY) > 5) {
              pageLines.push(currentLine.join(" "));
              currentLine = [];
            }
            currentLine.push(item.str);
            lastY = item.transform[5];
          }
          if (currentLine.length > 0) pageLines.push(currentLine.join(" "));

          allText.push(pageLines.join("\n"));
        } finally {
          page.cleanup?.();
        }
      }
    } finally {
      await loadingTask.destroy().catch(() => {});
    }

    return allText.join("\n\n--- Page Break ---\n\n");
  },

  async generateDocxFromText(text: string, onProgress?: ProgressCallback) {
    if (onProgress) onProgress({ percent: 10, message: "Loading docx library..." });
    const { Document, Packer, Paragraph, TextRun } = await import("docx");
    
    if (onProgress) onProgress({ percent: 30, message: "Parsing text sections..." });
    const sections = text.split("\n\n--- Page Break ---\n\n").map(pageContent => ({
      properties: {},
      children: pageContent.split("\n").map(line => 
        new Paragraph({
          children: [new TextRun({ text: line, size: 24 })],
          spacing: { after: 200 }
        })
      ),
    }));

    if (onProgress) onProgress({ percent: 60, message: "Generating DOCX document..." });
    const doc = new Document({ sections });
    const blob = await Packer.toBlob(doc);
    
    if (onProgress) onProgress({ percent: 90, message: "Transferring binary..." });
    const buf = await blob.arrayBuffer();
    const outBytes = new Uint8Array(buf);
    return Comlink.transfer(outBytes, [outBytes.buffer]);
  },

  // Numeral Tasks
  async convertNumeral(input: string, inputFormat: string, targetFormat: string, extraOptions?: any) {
    const { decodeToBytes, encodeFromBytes, detectFormat } = await import("../features/numeral-converter/utils/conversion-helpers");
    try {
      const detected = inputFormat === 'auto' ? detectFormat(input).format : inputFormat;
      const bytes = decodeToBytes(input, detected);
      const value = encodeFromBytes(bytes, targetFormat, extraOptions);
      return { value, error: "" };
    } catch (e: any) {
      return { value: "", error: e.message || "Conversion failed" };
    }
  },

  async detectNumeralFormat(input: string) {
    const { detectFormat } = await import("../features/numeral-converter/utils/conversion-helpers");
    return detectFormat(input);
  },

  async checkGrammar(text: string, ignoredWords: string[], tone: string, onProgress?: any) {
    if (onProgress) onProgress({ percent: 10, message: "Loading dictionaries..." });
    const { runGrammarCheck } = await import("../features/grammar-checker/utils/engine");
    return runGrammarCheck(text, ignoredWords, tone, onProgress);
  },

  async parseLogs(logText: string, onProgress?: any) {
    if (onProgress) onProgress({ percent: 10, message: "Splitting lines..." });
    const lines = logText.split("\n").filter((l: string) => l.trim().length > 0);
    const parsedLogs = [];
    
    const chunkSize = 5000;
    for (let i = 0; i < lines.length; i += chunkSize) {
      if (onProgress) onProgress({ percent: 10 + Math.floor((i / lines.length) * 85), message: `Parsing logs ${i} / ${lines.length}...` });
      const chunk = lines.slice(i, i + chunkSize);
      
      for (const line of chunk) {
        let level = "UNKNOWN";
        if (/ERROR/i.test(line)) level = "ERROR";
        else if (/WARN/i.test(line)) level = "WARN";
        else if (/FATAL/i.test(line)) level = "FATAL";
        else if (/INFO/i.test(line)) level = "INFO";
        else if (/DEBUG/i.test(line)) level = "DEBUG";

        const ipMatch = line.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/);
        const timeMatch = line.match(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d{3})?(Z|[+-]\d{2}:\d{2})?/);
        const exceptionMatch = line.match(/(NullPointerException|OutOfMemoryError|ORA-\d{4,5}|No data found|Connection reset by peer|TimeoutException|SQLException|IOException)/gi);
        
        let isJson = false;
        let jsonData = null;
        let keyValues: Record<string, string> = {};

        const trimmed = line.trim();
        if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
          try {
            jsonData = JSON.parse(trimmed);
            isJson = true;
            if (jsonData.level) {
              const lvl = String(jsonData.level).toUpperCase();
              if (["INFO", "WARN", "ERROR", "DEBUG", "FATAL"].includes(lvl)) {
                level = lvl;
              }
            }
          } catch (e) {
          }
        }

        if (!isJson) {
          const kvRegex = /([a-zA-Z0-9_.-]+)=((?:"[^"]*")|(?:'[^']*')|(?:[^\s]+))/g;
          let kvMatch;
          while ((kvMatch = kvRegex.exec(line)) !== null) {
            let val: string = kvMatch[2] || "";
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
              val = val.substring(1, val.length - 1);
            }
            if (kvMatch[1]) {
              keyValues[kvMatch[1]] = val;
            }
          }
        }

        parsedLogs.push({
          id: parsedLogs.length + 1,
          raw: line,
          level,
          ip: ipMatch ? ipMatch[0] : undefined,
          timestamp: timeMatch ? timeMatch[0] : undefined,
          exceptions: exceptionMatch ? Array.from(new Set(exceptionMatch)) : undefined,
          message: line,
          isJson,
          jsonData,
          keyValues: Object.keys(keyValues).length > 0 ? keyValues : undefined
        });
      }
      
      await new Promise(r => setTimeout(r, 0));
    }
    
    if (onProgress) onProgress({ percent: 100, message: "Done" });
    return parsedLogs;
  },

  async computePerceptualHash(file: ArrayBuffer, mimeType: string, onProgress?: any) { return ""; },
  async cropImageCenter(file: ArrayBuffer, mimeType: string, width: number, height: number, onProgress?: any) { return file; },
  async rotateImageStandard(file: ArrayBuffer, mimeType: string, onProgress?: any) { return file; },
  async generateSpriteSheet(file: ArrayBuffer, mimeType: string, onProgress?: any) { return file; },
  async optimizeSvg(file: ArrayBuffer, _mimeType: string, onProgress?: any) {
    if (onProgress) onProgress({ percent: 15, message: "Optimizing SVG markup..." });
    const { optimizeSvgMarkup } = await import("../lib/svg-optimizer");
    const svgText = new TextDecoder("utf-8", { fatal: false }).decode(file);
    const result = optimizeSvgMarkup(svgText);
    if (onProgress) onProgress({ percent: 100, message: "SVG optimized" });
    return result.optimized;
  },
  async applyImageFilter(file: ArrayBuffer, mimeType: string, filter: string, intensity: number = 1, onProgress?: any) {
    const { applyImageFilter: runFilter } = await import("../lib/image-filters");
    type Preset = import("../lib/image-filters").FilterPreset;
    const allowedPresets = new Set<Preset>([
      "grayscale", "sepia", "invert", "duotone", "posterize", "threshold",
      "emboss", "sharpen", "edge-detect", "vignette", "gamma", "solarize",
      "hue-shift", "pixelate", "brightness-contrast",
    ]);
    if (!allowedPresets.has(filter as Preset)) {
      throw new Error(`Unsupported image filter preset: ${filter}`);
    }
    if (onProgress) onProgress({ percent: 15, message: "Decoding image..." });
    const srcBlob = new Blob([file], { type: mimeType || "image/png" });
    const bitmap = await createImageBitmap(srcBlob);
    try {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("OffscreenCanvas 2D context is unavailable.");
      ctx.drawImage(bitmap, 0, 0);
      const imgData = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      if (onProgress) onProgress({ percent: 55, message: `Applying ${filter}...` });
      const scale = Number.isFinite(intensity) ? Math.max(0, Math.min(1, intensity)) : 1;
      const params =
        filter === "vignette"
          ? { vignetteStrength: scale }
          : filter === "pixelate"
            ? { pixelateBlockSize: Math.max(2, Math.round(2 + scale * 30)) }
            : filter === "posterize"
              ? { posterizeLevels: Math.max(2, Math.round(2 + (1 - scale) * 14)) }
              : filter === "threshold" || filter === "solarize"
                ? { threshold: Math.round(scale * 255) }
                : filter === "gamma"
                  ? { gamma: Math.max(0.2, 0.5 + scale * 2.5) }
                  : filter === "hue-shift"
                    ? { hueShiftDeg: Math.round(scale * 360) }
                    : filter === "brightness-contrast"
                      ? { contrast: Math.round((scale - 0.5) * 200) }
                      : undefined;
      const filtered = runFilter(
        { data: imgData.data, width: imgData.width, height: imgData.height },
        filter as Preset,
        params
      );
      const outData = new Uint8ClampedArray(filtered.byteLength);
      outData.set(filtered);
      ctx.putImageData(new ImageData(outData, imgData.width, imgData.height), 0, 0);
      const outMime = mimeType === "image/jpeg" || mimeType === "image/webp" ? mimeType : "image/png";
      const outBlob = await canvas.convertToBlob({ type: outMime });
      const outBuf = await outBlob.arrayBuffer();
      if (onProgress) onProgress({ percent: 100, message: "Done" });
      return Comlink.transfer(outBuf, [outBuf]);
    } finally {
      bitmap.close();
    }
  },
  async generateHistogram(file: ArrayBuffer, mimeType: string, onProgress?: any) {
    if (onProgress) onProgress({ percent: 15, message: "Decoding image..." });
    const srcBlob = new Blob([file], { type: mimeType || "image/png" });
    const bitmap = await createImageBitmap(srcBlob);
    try {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("OffscreenCanvas 2D context is unavailable.");
      ctx.drawImage(bitmap, 0, 0);
      const imgData = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      const bins = new Array<number>(256).fill(0);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = Math.min(255, Math.max(0, Math.round(0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!)));
        bins[lum] = (bins[lum] ?? 0) + 1;
      }
      if (onProgress) onProgress({ percent: 100, message: "Done" });
      return bins;
    } finally {
      bitmap.close();
    }
  },
  async simulateColorBlindness(fileOrData: any, mimeTypeOrType: string, typeOrProgress?: any, onProgress?: any): Promise<any> {
    const { simulateColorBlindnessRgba } = await import("../lib/image-filters");
    const allowedTypes = new Set(["protanopia", "deuteranopia", "tritanopia", "achromatopsia"]);

    // Overload 1: (imageData, type, onProgress?)
    if (fileOrData && typeof fileOrData === "object" && "data" in fileOrData && "width" in fileOrData && "height" in fileOrData) {
      const cvdType = allowedTypes.has(mimeTypeOrType) ? (mimeTypeOrType as "protanopia" | "deuteranopia" | "tritanopia" | "achromatopsia") : null;
      if (!cvdType) {
        throw new Error(`Unsupported color-blindness simulation type: ${mimeTypeOrType}`);
      }
      const cb = typeof typeOrProgress === "function" ? typeOrProgress : onProgress;
      if (cb) cb({ percent: 20, message: `Simulating ${cvdType}...` });
      const simulated = simulateColorBlindnessRgba(
        { data: fileOrData.data, width: fileOrData.width, height: fileOrData.height },
        cvdType
      );
      if (cb) cb({ percent: 100, message: "Done" });
      const outData = new Uint8ClampedArray(simulated.byteLength);
      outData.set(simulated);
      if (typeof ImageData !== "undefined") {
        const imageDataOut = new ImageData(outData, fileOrData.width, fileOrData.height);
        return Comlink.transfer(imageDataOut, [imageDataOut.data.buffer]);
      }
      return Comlink.transfer({ data: outData, width: fileOrData.width, height: fileOrData.height }, [outData.buffer]);
    }

    // Overload 2: (fileBuffer, mimeType, type, onProgress?)
    const requestedType = typeof typeOrProgress === "string" ? typeOrProgress : "";
    const cvdType = allowedTypes.has(requestedType) ? (requestedType as "protanopia" | "deuteranopia" | "tritanopia" | "achromatopsia") : null;
    if (!cvdType) {
      throw new Error(`Unsupported color-blindness simulation type: ${requestedType}`);
    }
    if (onProgress) onProgress({ percent: 15, message: "Decoding image..." });
    const srcBlob = new Blob([fileOrData as ArrayBuffer], { type: mimeTypeOrType || "image/png" });
    const bitmap = await createImageBitmap(srcBlob);
    try {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("OffscreenCanvas 2D context is unavailable.");
      }
      ctx.drawImage(bitmap, 0, 0);
      const imgData = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      if (onProgress) onProgress({ percent: 55, message: `Simulating ${cvdType}...` });
      const simulated = simulateColorBlindnessRgba(
        { data: imgData.data, width: imgData.width, height: imgData.height },
        cvdType
      );
      const outData = new Uint8ClampedArray(simulated.byteLength);
      outData.set(simulated);
      ctx.putImageData(new ImageData(outData, imgData.width, imgData.height), 0, 0);
      const outMime = mimeTypeOrType === "image/jpeg" || mimeTypeOrType === "image/webp" ? mimeTypeOrType : "image/png";
      const outBlob = await canvas.convertToBlob({ type: outMime });
      const outBuf = await outBlob.arrayBuffer();
      if (onProgress) onProgress({ percent: 100, message: "Done" });
      return Comlink.transfer(outBuf, [outBuf]);
    } finally {
      bitmap.close();
    }
  },

  async removeImageMetadata(
    file: ArrayBuffer,
    _mimeType: string,
    preserveColorProfile?: boolean,
    onProgress?: ProgressCallback
  ): Promise<ArrayBuffer> {
    if (onProgress) onProgress({ percent: 25, message: "Parsing image segments..." });
    const res = stripImageMetadata(new Uint8Array(file), {
      preserveColorProfile: preserveColorProfile ?? true,
    });
    if (onProgress) onProgress({ percent: 100, message: `Removed ${res.removedBytes} bytes` });
    const out = new ArrayBuffer(res.bytes.byteLength);
    new Uint8Array(out).set(res.bytes);
    return Comlink.transfer(out, [out]);
  }
};

Comlink.expose(api as any);
export type UnifiedWorkerAPI = typeof api;
