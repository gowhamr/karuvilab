export type QrEccLevel = "L" | "M" | "Q" | "H";

/**
 * Conservative byte capacities per QR frame (below QR v40 binary max:
 * L=2953, M=2331, Q=1663, H=1273) so phone cameras scan reliably.
 */
export const QR_SAFE_CHUNK_BYTES: Record<QrEccLevel, number> = {
  L: 2400,
  M: 1900,
  Q: 1350,
  H: 1000,
};

/** Reserved bytes for `{transferId}:{index}/{total}:` header overhead. */
const HEADER_RESERVE_BYTES = 24;

/** Practical warning threshold for animated screen-to-camera transfers. */
export const QR_LARGE_TRANSFER_FRAME_WARNING = 40;

const FRAME_HEADER_RE = /^([a-z0-9]{4,12}):([1-9]\d{0,4})\/([1-9]\d{0,4}):([\s\S]*)$/;

const encoder = new TextEncoder();

export interface QrChunkPlan {
  isChunked: boolean;
  transferId: string | null;
  total: number;
  totalBytes: number;
  maxSingleBytes: number;
  frames: string[];
}

export interface ParsedQrTransferFrame {
  transferId: string;
  index: number;
  total: number;
  payload: string;
}

export interface QrTransferSession {
  transferId: string;
  total: number;
  chunks: Record<number, string>;
  receivedCount: number;
  missingIndices: number[];
  isComplete: boolean;
  lastUpdated: number;
}

export type QrTransferMap = Record<string, QrTransferSession>;

export type AddFrameStatus = "added" | "duplicate" | "conflict";

export interface AddFrameResult {
  nextMap: QrTransferMap;
  session: QrTransferSession;
  status: AddFrameStatus;
}

export function utf8ByteLength(text: string): number {
  return encoder.encode(text).byteLength;
}

export function generateTransferId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint8Array(4);
    crypto.getRandomValues(buf);
    const hex = Array.from(buf, (b) => b.toString(36).padStart(2, "0")).join("");
    return hex.slice(0, 6);
  }
  return Math.random().toString(36).slice(2, 8).padEnd(6, "0");
}

export function shouldChunkPayload(payload: string, ecc: QrEccLevel): boolean {
  return utf8ByteLength(payload) > QR_SAFE_CHUNK_BYTES[ecc];
}

export function estimateQrFrames(
  payload: string,
  ecc: QrEccLevel
): { bytes: number; maxSingleBytes: number; frameCount: number; isChunked: boolean } {
  const bytes = utf8ByteLength(payload);
  const maxSingleBytes = QR_SAFE_CHUNK_BYTES[ecc];
  if (bytes <= maxSingleBytes) {
    return { bytes, maxSingleBytes, frameCount: bytes > 0 ? 1 : 0, isChunked: false };
  }
  const usable = Math.max(64, maxSingleBytes - HEADER_RESERVE_BYTES);
  const frameCount = Math.ceil(bytes / usable);
  return { bytes, maxSingleBytes, frameCount, isChunked: true };
}

/**
 * Splits a string into UTF-8-byte-bounded chunks without breaking Unicode code points.
 */
function splitByUtf8Bytes(input: string, maxBytes: number): string[] {
  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;

  for (const ch of input) {
    const chBytes = encoder.encode(ch).byteLength;
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

/**
 * Returns a single raw frame when payload fits in one QR code (zero header overhead),
 * or N prefixed frames `{transferId}:{index}/{total}:{chunk}` when oversized.
 */
export function chunkPayloadForQr(
  payload: string,
  ecc: QrEccLevel,
  transferId?: string
): QrChunkPlan {
  const totalBytes = utf8ByteLength(payload);
  const maxSingleBytes = QR_SAFE_CHUNK_BYTES[ecc];

  if (totalBytes <= maxSingleBytes) {
    return {
      isChunked: false,
      transferId: null,
      total: payload.length > 0 ? 1 : 0,
      totalBytes,
      maxSingleBytes,
      frames: payload.length > 0 ? [payload] : [],
    };
  }

  const id = (transferId && /^[a-z0-9]{4,12}$/.test(transferId)
    ? transferId
    : generateTransferId());
  const usable = Math.max(64, maxSingleBytes - HEADER_RESERVE_BYTES);
  const rawChunks = splitByUtf8Bytes(payload, usable);
  const total = rawChunks.length;
  const frames = rawChunks.map((chunk, i) => `${id}:${i + 1}/${total}:${chunk}`);

  return {
    isChunked: true,
    transferId: id,
    total,
    totalBytes,
    maxSingleBytes,
    frames,
  };
}

/**
 * Parses a chunked QR transfer header `{transferId}:{index}/{total}:{payload}`.
 * Rejects malformed headers, `index > total`, and `total < 2` so normal text/URLs
 * never false-match.
 */
export function parseQrTransferFrame(raw: string): ParsedQrTransferFrame | null {
  if (!raw || raw.length < 10) return null;
  const match = FRAME_HEADER_RE.exec(raw);
  if (!match) return null;
  const transferId = match[1]!;
  const index = Number(match[2]);
  const total = Number(match[3]);
  const payload = match[4] ?? "";
  if (!Number.isInteger(index) || !Number.isInteger(total)) return null;
  if (total < 2 || index < 1 || index > total) return null;
  return { transferId, index, total, payload };
}

export function getMissingFrameIndices(total: number, chunks: Record<number, string>): number[] {
  const missing: number[] = [];
  for (let i = 1; i <= total; i++) {
    if (!Object.prototype.hasOwnProperty.call(chunks, i)) {
      missing.push(i);
    }
  }
  return missing;
}

export function addTransferFrame(
  map: QrTransferMap,
  frame: ParsedQrTransferFrame,
  now: number = Date.now()
): AddFrameResult {
  const existing = map[frame.transferId];

  if (existing && existing.total !== frame.total) {
    return { nextMap: map, session: existing, status: "conflict" };
  }

  if (existing && Object.prototype.hasOwnProperty.call(existing.chunks, frame.index)) {
    return { nextMap: map, session: existing, status: "duplicate" };
  }

  const nextChunks: Record<number, string> = existing
    ? { ...existing.chunks, [frame.index]: frame.payload }
    : { [frame.index]: frame.payload };

  const missingIndices = getMissingFrameIndices(frame.total, nextChunks);
  const receivedCount = frame.total - missingIndices.length;
  const session: QrTransferSession = {
    transferId: frame.transferId,
    total: frame.total,
    chunks: nextChunks,
    receivedCount,
    missingIndices,
    isComplete: missingIndices.length === 0,
    lastUpdated: now,
  };

  return {
    nextMap: { ...map, [frame.transferId]: session },
    session,
    status: "added",
  };
}

export function reassembleTransfer(session: QrTransferSession): string | null {
  if (!session.isComplete) return null;
  const parts: string[] = [];
  for (let i = 1; i <= session.total; i++) {
    const part = session.chunks[i];
    if (part === undefined) return null;
    parts.push(part);
  }
  return parts.join("");
}

/**
 * Strips whitespace, converts URL-safe alphabet (`-`/`_`) to standard Base64,
 * validates alphabet/length, and restores `=` padding.
 */
export function normalizeBase64(raw: string): string {
  const stripped = raw.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!stripped) return "";
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(stripped)) {
    throw new Error("Input contains invalid Base64 characters.");
  }
  const rem = stripped.length % 4;
  if (rem === 1) {
    throw new Error("Invalid Base64 length.");
  }
  return rem === 0 ? stripped : stripped + "=".repeat(4 - rem);
}

/**
 * Decodes standard or URL-safe Base64 (ignoring whitespace) into raw bytes.
 */
export function decodeBase64ToBytes(raw: string): Uint8Array {
  const normalized = normalizeBase64(raw);
  if (!normalized) return new Uint8Array(0);
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes raw bytes to Base64 in 32 KiB chunks to avoid call-stack limits.
 */
export function encodeBytesToBase64(bytes: Uint8Array, urlSafe = false): string {
  const CHUNK_SIZE = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.byteLength; i += CHUNK_SIZE) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK_SIZE)));
  }
  const b64 = btoa(parts.join(""));
  return urlSafe ? b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "") : b64;
}

/**
 * Lightweight check to determine if a string is likely a raw Base64 payload
 * (e.g., when a single-frame QR file transfer lands in the scanner).
 */
export function isLikelyBase64(raw: string): boolean {
  const stripped = raw.replace(/\s+/g, "");
  if (stripped.length < 16) return false;
  if (/^(https?:|mailto:|tel:|WIFI:|BEGIN:VCARD|upi:\/\/)/i.test(stripped)) return false;
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(stripped)) return false;
  return stripped.length % 4 !== 1;
}
