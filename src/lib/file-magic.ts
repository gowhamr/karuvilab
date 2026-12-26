/**
 * Unified Magic-Byte File Signature Registry (Single Source of Truth)
 * Shared by FileValidatorClient, src/security/fileValidation.ts, and file tooling.
 */

export interface MagicSignatureEntry {
  hex: string;
  mime: string;
  ext: string[];
  label: string;
}

export const MAGIC_SIGNATURES: readonly MagicSignatureEntry[] = [
  { hex: '4B56454E4301', mime: 'application/vnd.karuvilab.kvenc', ext: ['kvenc'], label: 'KaruviLab Encrypted Envelope (.kvenc v1)' },
  { hex: 'FFD8FF', mime: 'image/jpeg', ext: ['jpg', 'jpeg'], label: 'JPEG image' },
  { hex: '89504E47', mime: 'image/png', ext: ['png'], label: 'PNG image' },
  { hex: '47494638', mime: 'image/gif', ext: ['gif'], label: 'GIF image' },
  { hex: '25504446', mime: 'application/pdf', ext: ['pdf'], label: 'PDF document' },
  { hex: '504B0304', mime: 'application/zip', ext: ['zip', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'apk', 'jar'], label: 'ZIP / Office archive' },
  { hex: '1F8B08', mime: 'application/gzip', ext: ['gz', 'tgz'], label: 'GZIP archive' },
  { hex: 'D0CF11E0', mime: 'application/msoffice', ext: ['doc', 'xls', 'ppt', 'msi'], label: 'OLE Compound Document' },
  { hex: '424D', mime: 'image/bmp', ext: ['bmp'], label: 'BMP image' },
  { hex: '49492A00', mime: 'image/tiff', ext: ['tiff', 'tif'], label: 'TIFF image (LE)' },
  { hex: '4D4D002A', mime: 'image/tiff', ext: ['tiff', 'tif'], label: 'TIFF image (BE)' },
  { hex: '494433', mime: 'audio/mpeg', ext: ['mp3'], label: 'MP3 audio (ID3)' },
  { hex: 'FFF3', mime: 'audio/mpeg', ext: ['mp3'], label: 'MP3 audio frame' },
  { hex: 'FFFB', mime: 'audio/mpeg', ext: ['mp3'], label: 'MP3 audio frame' },
  { hex: '664C6143', mime: 'audio/flac', ext: ['flac'], label: 'FLAC audio' },
  { hex: '0000001866747970', mime: 'video/mp4', ext: ['mp4', 'm4v', 'm4a'], label: 'ISO BMFF / MP4' },
  { hex: '0000002066747970', mime: 'video/mp4', ext: ['mp4', 'm4v', 'm4a'], label: 'ISO BMFF / MP4' },
  { hex: '3C3F786D6C', mime: 'image/svg+xml', ext: ['svg', 'xml'], label: 'XML / SVG document' },
  { hex: '3C737667', mime: 'image/svg+xml', ext: ['svg'], label: 'SVG document' },
  { hex: '7B22', mime: 'application/json', ext: ['json'], label: 'JSON object' },
  { hex: '5B22', mime: 'application/json', ext: ['json'], label: 'JSON array' },
  { hex: '1A45DFA3', mime: 'video/webm', ext: ['webm', 'mkv'], label: 'WebM / Matroska media' },
  { hex: '4F676753', mime: 'audio/ogg', ext: ['ogg', 'oga', 'ogv'], label: 'OGG container' },
  { hex: '4D5A', mime: 'application/x-msdownload', ext: ['exe', 'dll'], label: 'Windows PE executable' },
  { hex: '7F454C46', mime: 'application/x-executable', ext: ['elf', 'bin'], label: 'Linux ELF binary' },
  { hex: '2321', mime: 'text/x-shellscript', ext: ['sh', 'bash'], label: 'Shell script (shebang)' },
] as const;

export const MAGIC_HEADER_READ_BYTES = 12;

export function bytesToHexUpper(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, '0').toUpperCase();
  }
  return out;
}

export function detectMagicSignature(
  bytes: Uint8Array
): { mime: string; ext: string[]; label: string } | null {
  if (bytes.length === 0) return null;
  const hex = bytesToHexUpper(bytes.subarray(0, 8));

  // Disambiguate RIFF containers by FourCC at bytes 8..11
  if (hex.startsWith('52494646') && bytes.length >= 12) {
    const fourCc = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!);
    if (fourCc === 'WEBP') return { mime: 'image/webp', ext: ['webp'], label: 'WebP image' };
    if (fourCc === 'WAVE') return { mime: 'audio/wav', ext: ['wav'], label: 'WAV audio' };
    if (fourCc === 'AVI ') return { mime: 'video/x-msvideo', ext: ['avi'], label: 'AVI video' };
  }

  for (const entry of MAGIC_SIGNATURES) {
    if (hex.startsWith(entry.hex)) {
      return { mime: entry.mime, ext: [...entry.ext], label: entry.label };
    }
  }
  return null;
}

/**
 * Returns uppercase magic-byte hex prefixes for strict extension spoofing checks.
 * Covers formats with unambiguous leading bytes (empty array = no strict rule).
 */
const STRICT_EXTENSION_PREFIXES: Record<string, string[]> = {
  png: ['89504E47'],
  jpg: ['FFD8FF'],
  jpeg: ['FFD8FF'],
  gif: ['47494638'],
  pdf: ['25504446'],
  zip: ['504B0304'],
  docx: ['504B0304'],
  xlsx: ['504B0304'],
  pptx: ['504B0304'],
  kvenc: ['4B56454E4301'],
};

export function getStrictMagicPrefixesForExtension(ext: string): string[] {
  const normalized = ext.toLowerCase().replace(/^\./, '');
  return Object.prototype.hasOwnProperty.call(STRICT_EXTENSION_PREFIXES, normalized)
    ? [...STRICT_EXTENSION_PREFIXES[normalized]!]
    : [];
}
