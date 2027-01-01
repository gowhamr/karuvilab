/**
 * KaruviLab WebRTC DataChannel Binary Framing & Integrity Protocol (KVP2)
 *
 * Binary chunk frame layout (big-endian):
 *   [0..3]   ASCII magic "KVP2" (4 bytes)
 *   [4..7]   uint32 BE seq (0-based chunk index)
 *   [8..11]  uint32 BE totalChunks
 *   [12..]   Raw chunk payload bytes
 *
 * Never trusts peer-provided filenames, MIME types, sizes, or chunk counts.
 */

import { createSHA256 } from 'hash-wasm';
import { sanitizeEnvelopeFileName } from '../crypto-envelope';
import {
  P2P_DEFAULT_MAX_FILE_BYTES,
  P2P_MAX_CHUNK_SIZE,
  P2P_MIN_CHUNK_SIZE,
  type P2PControlMessage,
  type P2PManifest,
} from './types';

export const P2P_FRAME_MAGIC = new Uint8Array([0x4b, 0x56, 0x50, 0x32]); // "KVP2"
export const P2P_FRAME_HEADER_BYTES = 12;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

export interface DecodedP2PChunkFrame {
  seq: number;
  totalChunks: number;
  payload: Uint8Array;
}

export function encodeChunkFrame(
  seq: number,
  totalChunks: number,
  payload: Uint8Array
): ArrayBuffer {
  if (!Number.isInteger(seq) || seq < 0 || !Number.isInteger(totalChunks) || totalChunks < 0) {
    throw new Error('Chunk sequence and totalChunks must be non-negative integers.');
  }
  if (totalChunks > 0 && seq >= totalChunks) {
    throw new Error(`Chunk sequence ${seq} out of bounds for totalChunks=${totalChunks}.`);
  }
  if (payload.byteLength > P2P_MAX_CHUNK_SIZE) {
    throw new Error(`Chunk payload (${payload.byteLength}) exceeds max ${P2P_MAX_CHUNK_SIZE} bytes.`);
  }

  const out = new ArrayBuffer(P2P_FRAME_HEADER_BYTES + payload.byteLength);
  const view = new Uint8Array(out);
  const dv = new DataView(out);
  view.set(P2P_FRAME_MAGIC, 0);
  dv.setUint32(4, seq, false);
  dv.setUint32(8, totalChunks, false);
  view.set(payload, P2P_FRAME_HEADER_BYTES);
  return out;
}

export function decodeChunkFrame(buffer: ArrayBuffer | Uint8Array): DecodedP2PChunkFrame {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength < P2P_FRAME_HEADER_BYTES) {
    throw new Error('Truncated KVP2 chunk frame.');
  }
  for (let i = 0; i < P2P_FRAME_MAGIC.byteLength; i++) {
    if (bytes[i] !== P2P_FRAME_MAGIC[i]) {
      throw new Error('Invalid KVP2 chunk frame magic.');
    }
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const seq = dv.getUint32(4, false);
  const totalChunks = dv.getUint32(8, false);
  const payload = bytes.slice(P2P_FRAME_HEADER_BYTES);

  if (totalChunks === 0 || seq >= totalChunks) {
    throw new Error(`Invalid KVP2 chunk bounds: seq=${seq}, total=${totalChunks}.`);
  }
  if (payload.byteLength > P2P_MAX_CHUNK_SIZE) {
    throw new Error(`Chunk payload exceeds max ${P2P_MAX_CHUNK_SIZE} bytes.`);
  }
  return { seq, totalChunks, payload };
}

export function sanitizeP2PMimeType(mime?: string): string {
  if (!mime || typeof mime !== 'string') return 'application/octet-stream';
  const cleaned = mime.split(';')[0]!.trim().toLowerCase();
  if (!/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(cleaned)) {
    return 'application/octet-stream';
  }
  return cleaned;
}

export function validateP2PManifest(
  raw: unknown,
  maxFileBytes: number = P2P_DEFAULT_MAX_FILE_BYTES
): P2PManifest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid P2P manifest object.');
  }
  const rec = raw as Record<string, unknown>;
  if (rec.v !== 1) {
    throw new Error(`Unsupported P2P manifest version: "${String(rec.v)}".`);
  }
  if (typeof rec.sessionId !== 'string' || !/^[a-f0-9]{12,32}$/i.test(rec.sessionId)) {
    throw new Error('Invalid P2P manifest sessionId.');
  }
  if (typeof rec.size !== 'number' || !Number.isInteger(rec.size) || rec.size < 0 || rec.size > maxFileBytes) {
    throw new Error(`Invalid or oversized P2P file size (max ${maxFileBytes} bytes).`);
  }
  if (
    typeof rec.chunkSize !== 'number' ||
    !Number.isInteger(rec.chunkSize) ||
    rec.chunkSize < P2P_MIN_CHUNK_SIZE ||
    rec.chunkSize > P2P_MAX_CHUNK_SIZE
  ) {
    throw new Error(`Invalid P2P chunkSize (${P2P_MIN_CHUNK_SIZE}..${P2P_MAX_CHUNK_SIZE}).`);
  }
  const expectedChunks = rec.size === 0 ? 0 : Math.ceil(rec.size / rec.chunkSize);
  if (rec.totalChunks !== expectedChunks) {
    throw new Error(`P2P manifest totalChunks mismatch (expected ${expectedChunks}, got ${String(rec.totalChunks)}).`);
  }
  if (typeof rec.sha256 !== 'string' || !SHA256_HEX_RE.test(rec.sha256)) {
    throw new Error('P2P manifest is missing a valid 64-char hex SHA-256 digest.');
  }
  const safeName = sanitizeEnvelopeFileName(typeof rec.fileName === 'string' ? rec.fileName : 'download.bin');
  const safeMime = sanitizeP2PMimeType(typeof rec.mimeType === 'string' ? rec.mimeType : undefined);

  return {
    v: 1,
    sessionId: rec.sessionId.toLowerCase(),
    fileName: safeName,
    mimeType: safeMime,
    size: rec.size,
    chunkSize: rec.chunkSize,
    totalChunks: expectedChunks,
    sha256: rec.sha256.toLowerCase(),
  };
}

export function parseControlMessage(rawJson: string): P2PControlMessage {
  if (rawJson.length > 64 * 1024) {
    throw new Error('Control message exceeds 64 KiB limit.');
  }
  const parsed: unknown = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Control message must be a JSON object.');
  }
  const rec = parsed as Record<string, unknown>;
  switch (rec.type) {
    case 'manifest':
      return { type: 'manifest', manifest: validateP2PManifest(rec.manifest) };
    case 'pause':
      return { type: 'pause' };
    case 'resume':
      return { type: 'resume' };
    case 'cancel':
      return typeof rec.reason === 'string'
        ? { type: 'cancel', reason: rec.reason.slice(0, 200) }
        : { type: 'cancel' };
    case 'ack':
      if (typeof rec.seq !== 'number' || !Number.isInteger(rec.seq) || rec.seq < 0) {
        throw new Error('Invalid ack sequence number.');
      }
      return { type: 'ack', seq: rec.seq };
    case 'complete':
      if (typeof rec.sha256 !== 'string' || !SHA256_HEX_RE.test(rec.sha256) || typeof rec.verified !== 'boolean') {
        throw new Error('Invalid complete control message.');
      }
      return { type: 'complete', sha256: rec.sha256.toLowerCase(), verified: rec.verified };
    default:
      throw new Error(`Unsupported P2P control message type: "${String(rec.type)}".`);
  }
}

/**
 * Computes streaming SHA-256 over a Blob without loading the whole file into RAM.
 */
export async function hashBlobSha256(
  blob: Blob,
  chunkSize: number = 1024 * 1024,
  signal?: AbortSignal
): Promise<string> {
  const hasher = await createSHA256();
  hasher.init();
  for (let offset = 0; offset < blob.size; offset += chunkSize) {
    if (signal?.aborted) {
      throw new DOMException('Hashing cancelled.', 'AbortError');
    }
    const slice = new Uint8Array(await blob.slice(offset, Math.min(offset + chunkSize, blob.size)).arrayBuffer());
    hasher.update(slice);
  }
  return hasher.digest('hex').toLowerCase();
}
