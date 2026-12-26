/**
 * Hex File Encoder & Windowed Binary Viewer Engine (#28 / #38)
 * Reads bounded Blob.slice() windows so arbitrarily large files never render into DOM.
 */

export const HEX_MAX_WINDOW_BYTES = 64 * 1024; // 64 KiB max per view page
export const HEX_DEFAULT_BYTES_PER_ROW = 16;

export interface HexViewerRow {
  offset: number;
  offsetHex: string;
  hexBytes: string[];
  ascii: string;
}

export interface HexViewerWindow {
  offset: number;
  length: number;
  totalSize: number;
  bytesPerRow: number;
  rows: HexViewerRow[];
  hasPrev: boolean;
  hasNext: boolean;
}

export function formatHexRows(
  bytes: Uint8Array,
  startOffset: number = 0,
  bytesPerRow: number = HEX_DEFAULT_BYTES_PER_ROW
): HexViewerRow[] {
  const safeWidth = Math.max(4, Math.min(32, Math.floor(bytesPerRow)));
  const rows: HexViewerRow[] = [];

  for (let i = 0; i < bytes.byteLength; i += safeWidth) {
    const slice = bytes.subarray(i, Math.min(i + safeWidth, bytes.byteLength));
    const hexBytes: string[] = [];
    let ascii = '';
    for (let j = 0; j < slice.byteLength; j++) {
      const b = slice[j]!;
      hexBytes.push(b.toString(16).padStart(2, '0').toUpperCase());
      ascii += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.';
    }
    const rowOffset = startOffset + i;
    rows.push({
      offset: rowOffset,
      offsetHex: rowOffset.toString(16).padStart(8, '0').toUpperCase(),
      hexBytes,
      ascii,
    });
  }

  return rows;
}

export async function readBinaryWindow(
  input: Blob,
  offset: number = 0,
  length: number = 4096,
  bytesPerRow: number = HEX_DEFAULT_BYTES_PER_ROW
): Promise<HexViewerWindow> {
  const safeOffset = Math.max(0, Math.min(Math.floor(offset), input.size));
  const safeLen = Math.max(0, Math.min(Math.floor(length), HEX_MAX_WINDOW_BYTES));
  const end = Math.min(safeOffset + safeLen, input.size);
  const bytes = end > safeOffset
    ? new Uint8Array(await input.slice(safeOffset, end).arrayBuffer())
    : new Uint8Array(0);

  return {
    offset: safeOffset,
    length: bytes.byteLength,
    totalSize: input.size,
    bytesPerRow: Math.max(4, Math.min(32, Math.floor(bytesPerRow))),
    rows: formatHexRows(bytes, safeOffset, bytesPerRow),
    hasPrev: safeOffset > 0,
    hasNext: end < input.size,
  };
}

export function encodeBytesToHex(
  bytes: Uint8Array,
  options: { uppercase?: boolean; separator?: string; bytesPerLine?: number } = {}
): string {
  const sep = options.separator ?? '';
  const perLine = options.bytesPerLine ?? 0;
  const upper = options.uppercase ?? false;
  const out: string[] = [];

  for (let i = 0; i < bytes.byteLength; i++) {
    const h = bytes[i]!.toString(16).padStart(2, '0');
    out.push(upper ? h.toUpperCase() : h);
  }

  if (perLine > 0) {
    const lines: string[] = [];
    for (let i = 0; i < out.length; i += perLine) {
      lines.push(out.slice(i, i + perLine).join(sep));
    }
    return lines.join('\n');
  }
  return out.join(sep);
}

export function decodeHexToBytes(rawHex: string): Uint8Array {
  const stripped = rawHex
    .replace(/0x/gi, '')
    .replace(/[\s:,\-_]/g, '');
  if (!stripped) return new Uint8Array(0);
  if (stripped.length % 2 !== 0) {
    throw new Error('Hex input must contain an even number of hexadecimal digits.');
  }
  if (!/^[0-9a-f]+$/i.test(stripped)) {
    throw new Error('Hex input contains invalid non-hexadecimal characters.');
  }
  const out = new Uint8Array(stripped.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(stripped.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}
