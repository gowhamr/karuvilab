/**
 * Common Transfer Framing & Text Air-Gap Engine (KVA1 — Phase 1 #25)
 * Reusable frame encoding, CRC-32 error detection, out-of-order reassembly,
 * duplicate/missing detection, and SHA-256 verification.
 * Designed as the shared transport framing core for Text Air-Gap and future
 * multi-frame QR / PNG / Color Code Share engines.
 *
 * Frame syntax (single line):
 *   KVA1|<sessionId>|<seq>/<total>|<M|D>|<B64|HEX>|<payloadLen>|<crc32Hex>|<payload>
 *   - seq = 0 is the manifest frame (kind "M") carrying JSON metadata + SHA-256
 *   - seq = 1..total are ordered data frames (kind "D")
 */

import { createSHA256 } from 'hash-wasm';

export const AIRGAP_PREFIX = 'KVA1';
export const AIRGAP_WARN_BYTES = 64 * 1024; // 64 KiB
export const AIRGAP_DEFAULT_MAX_BYTES = 1024 * 1024; // 1 MiB
export const AIRGAP_DEFAULT_FRAME_BYTES = 900;
export const AIRGAP_MIN_FRAME_BYTES = 32;
export const AIRGAP_MAX_FRAME_BYTES = 65_536;
export const AIRGAP_MAX_TOTAL_FRAMES = 4096;

export type AirGapEncoding = 'B64' | 'HEX';

export interface AirGapManifest {
  v: 1;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  encoding: AirGapEncoding;
  totalFrames: number;
}

export interface AirGapEncodeOptions {
  fileName?: string;
  mimeType?: string;
  encoding?: AirGapEncoding;
  framePayloadBytes?: number;
  sessionId?: string;
  maxInputBytes?: number;
}

export interface AirGapEncodeResult {
  sessionId: string;
  manifest: AirGapManifest;
  frames: string[];
  textBlock: string;
  warnings: string[];
}

export type AirGapFrameStatus =
  | 'accepted'
  | 'duplicate'
  | 'invalid'
  | 'session_mismatch'
  | 'crc_mismatch'
  | 'length_mismatch';

export interface AirGapAddFrameResult {
  status: AirGapFrameStatus;
  seq?: number;
  message: string;
}

export interface AirGapReassemblyStatus {
  sessionId: string | null;
  hasManifest: boolean;
  totalFrames: number;
  receivedDataFrames: number;
  missingSeqs: number[];
  complete: boolean;
  progressPercent: number;
}

export interface AirGapFinalResult {
  bytes: Uint8Array;
  blob: Blob;
  fileName: string;
  mimeType: string;
  size: number;
  sha256: string;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

// IEEE 802.3 CRC-32 lookup table
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32Hex(input: string): string {
  const bytes = textEncoder.encode(input);
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.byteLength; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

function encodeBytes(bytes: Uint8Array, encoding: AirGapEncoding): string {
  if (encoding === 'HEX') {
    let out = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      out += bytes[i]!.toString(16).padStart(2, '0');
    }
    return out;
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.byteLength; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function decodeBytes(encoded: string, encoding: AirGapEncoding): Uint8Array {
  if (encoding === 'HEX') {
    if (encoded.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(encoded)) {
      throw new Error('Invalid hexadecimal payload.');
    }
    const out = new Uint8Array(encoded.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(encoded.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
    throw new Error('Invalid Base64 payload.');
  }
  const binary = atob(encoded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function sanitizeName(name: string): string {
  const base = name
    .replace(/[\u0000-\u001f\u007f|]/g, '')
    .replace(/\\/g, '/')
    .split('/')
    .pop() ?? '';
  return base.replace(/^\.+$/, '').trim().slice(0, 200) || 'airgap-file.bin';
}

function generateSessionId(): string {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('CSPRNG (crypto.getRandomValues) is unavailable.');
  }
  const buf = new Uint8Array(4);
  cryptoObj.getRandomValues(buf);
  return Array.from(buf).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const hasher = await createSHA256();
  hasher.init();
  hasher.update(bytes);
  return hasher.digest('hex');
}

function formatFrame(
  sessionId: string,
  seq: number,
  total: number,
  kind: 'M' | 'D',
  encoding: AirGapEncoding,
  payloadBytes: Uint8Array
): string {
  const encoded = encodeBytes(payloadBytes, encoding);
  const body = `${sessionId}|${seq}/${total}|${kind}|${encoding}|${payloadBytes.byteLength}|${encoded}`;
  const crc = computeCrc32Hex(body);
  return `${AIRGAP_PREFIX}|${sessionId}|${seq}/${total}|${kind}|${encoding}|${payloadBytes.byteLength}|${crc}|${encoded}`;
}

export async function encodeAirGapFrames(
  bytes: Uint8Array,
  options: AirGapEncodeOptions = {}
): Promise<AirGapEncodeResult> {
  const maxInputBytes = options.maxInputBytes ?? AIRGAP_DEFAULT_MAX_BYTES;
  if (bytes.byteLength > maxInputBytes) {
    throw new Error(
      `Payload (${bytes.byteLength} bytes) exceeds air-gap limit (${maxInputBytes} bytes). Use split/join or .kvenc for large files.`
    );
  }

  const encoding: AirGapEncoding = options.encoding ?? 'B64';
  const framePayloadBytes = options.framePayloadBytes ?? AIRGAP_DEFAULT_FRAME_BYTES;
  if (
    !Number.isInteger(framePayloadBytes) ||
    framePayloadBytes < AIRGAP_MIN_FRAME_BYTES ||
    framePayloadBytes > AIRGAP_MAX_FRAME_BYTES
  ) {
    throw new Error(
      `Frame payload size must be between ${AIRGAP_MIN_FRAME_BYTES} and ${AIRGAP_MAX_FRAME_BYTES} bytes.`
    );
  }

  const totalFrames = Math.max(1, Math.ceil(bytes.byteLength / framePayloadBytes));
  if (totalFrames > AIRGAP_MAX_TOTAL_FRAMES) {
    throw new Error(`Too many frames (${totalFrames}; max ${AIRGAP_MAX_TOTAL_FRAMES}). Increase frame size.`);
  }

  const sessionId = (options.sessionId ?? generateSessionId()).toLowerCase();
  if (!/^[a-f0-9]{4,16}$/.test(sessionId)) {
    throw new Error('Session ID must be 4–16 hexadecimal characters.');
  }

  const sha256 = await computeSha256Hex(bytes);
  const manifest: AirGapManifest = {
    v: 1,
    name: sanitizeName(options.fileName ?? 'data.bin'),
    mime: (options.mimeType ?? 'application/octet-stream').slice(0, 128),
    size: bytes.byteLength,
    sha256,
    encoding,
    totalFrames,
  };

  const manifestBytes = textEncoder.encode(JSON.stringify(manifest));
  const frames: string[] = [formatFrame(sessionId, 0, totalFrames, 'M', encoding, manifestBytes)];

  for (let i = 0; i < totalFrames; i++) {
    const start = i * framePayloadBytes;
    const end = bytes.byteLength === 0 ? 0 : Math.min(start + framePayloadBytes, bytes.byteLength);
    frames.push(formatFrame(sessionId, i + 1, totalFrames, 'D', encoding, bytes.subarray(start, end)));
  }

  const warnings: string[] = [];
  if (bytes.byteLength > AIRGAP_WARN_BYTES) {
    warnings.push(
      `Data is ${(bytes.byteLength / 1024).toFixed(1)} KiB (${totalFrames} data frames). Text/optical air-gap transfer is intended for small payloads; consider Split & Join or encrypted P2P/file export.`
    );
  }

  return {
    sessionId,
    manifest,
    frames,
    textBlock: frames.join('\n'),
    warnings,
  };
}

export class AirGapReassembler {
  private sessionId: string | null = null;
  private totalFrames = 0;
  private manifest: AirGapManifest | null = null;
  private dataFrames = new Map<number, Uint8Array>();

  public addFrame(rawLine: string): AirGapAddFrameResult {
    const line = rawLine.trim();
    if (!line) {
      return { status: 'invalid', message: 'Empty line.' };
    }
    const parts = line.split('|');
    if (parts.length !== 8 || parts[0] !== AIRGAP_PREFIX) {
      return { status: 'invalid', message: 'Frame does not match KVA1 8-field format.' };
    }

    const [, sessionIdRaw, seqTotalRaw, kindRaw, encRaw, lenRaw, crcRaw, payload] = parts;
    const sessionId = sessionIdRaw!.toLowerCase();
    if (!/^[a-f0-9]{4,16}$/.test(sessionId)) {
      return { status: 'invalid', message: 'Invalid session ID.' };
    }

    const seqMatch = /^(\d+)\/(\d+)$/.exec(seqTotalRaw!);
    if (!seqMatch) {
      return { status: 'invalid', message: 'Invalid sequence/total header.' };
    }
    const seq = Number(seqMatch[1]);
    const total = Number(seqMatch[2]);
    if (!Number.isInteger(total) || total < 1 || total > AIRGAP_MAX_TOTAL_FRAMES) {
      return { status: 'invalid', message: `Total frame count out of bounds (1–${AIRGAP_MAX_TOTAL_FRAMES}).` };
    }

    if (kindRaw !== 'M' && kindRaw !== 'D') {
      return { status: 'invalid', message: 'Unknown frame kind (expected M or D).' };
    }
    if ((kindRaw === 'M' && seq !== 0) || (kindRaw === 'D' && (seq < 1 || seq > total))) {
      return { status: 'invalid', seq, message: 'Frame sequence number out of range for kind.' };
    }
    if (encRaw !== 'B64' && encRaw !== 'HEX') {
      return { status: 'invalid', seq, message: 'Unsupported frame encoding (expected B64 or HEX).' };
    }
    if (!/^\d+$/.test(lenRaw!)) {
      return { status: 'invalid', seq, message: 'Invalid payload length field.' };
    }
    const declaredLen = Number(lenRaw);
    if (!Number.isInteger(declaredLen) || declaredLen < 0 || declaredLen > AIRGAP_MAX_FRAME_BYTES) {
      return { status: 'length_mismatch', seq, message: 'Declared frame payload length exceeds limits.' };
    }

    const body = `${sessionIdRaw}|${seqTotalRaw}|${kindRaw}|${encRaw}|${lenRaw}|${payload}`;
    const expectedCrc = computeCrc32Hex(body);
    if ((crcRaw ?? '').toLowerCase() !== expectedCrc) {
      return { status: 'crc_mismatch', seq, message: `CRC-32 mismatch on frame ${seq}/${total}.` };
    }

    if (this.sessionId === null) {
      this.sessionId = sessionId;
      this.totalFrames = total;
    } else if (this.sessionId !== sessionId || this.totalFrames !== total) {
      return {
        status: 'session_mismatch',
        seq,
        message: `Frame belongs to session ${sessionId} (${total} frames), expected ${this.sessionId} (${this.totalFrames}).`,
      };
    }

    let bytes: Uint8Array;
    try {
      bytes = decodeBytes(payload!, encRaw);
    } catch (err) {
      return {
        status: 'invalid',
        seq,
        message: err instanceof Error ? err.message : 'Failed to decode frame payload.',
      };
    }

    if (bytes.byteLength !== declaredLen) {
      return {
        status: 'length_mismatch',
        seq,
        message: `Decoded length (${bytes.byteLength}) does not match header (${declaredLen}).`,
      };
    }

    if (kindRaw === 'M') {
      if (this.manifest) {
        return { status: 'duplicate', seq: 0, message: 'Duplicate manifest frame ignored.' };
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(textDecoder.decode(bytes));
      } catch {
        return { status: 'invalid', seq: 0, message: 'Manifest frame is not valid UTF-8 JSON.' };
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { status: 'invalid', seq: 0, message: 'Manifest frame must be an object.' };
      }
      const m = parsed as Record<string, unknown>;
      if (
        m.v !== 1 ||
        typeof m.size !== 'number' ||
        !Number.isInteger(m.size) ||
        m.size < 0 ||
        typeof m.sha256 !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(m.sha256) ||
        m.totalFrames !== total
      ) {
        return { status: 'invalid', seq: 0, message: 'Manifest metadata failed validation.' };
      }
      this.manifest = {
        v: 1,
        name: sanitizeName(typeof m.name === 'string' ? m.name : 'airgap-file.bin'),
        mime: typeof m.mime === 'string' && m.mime.trim() ? m.mime.slice(0, 128) : 'application/octet-stream',
        size: m.size,
        sha256: m.sha256.toLowerCase(),
        encoding: encRaw,
        totalFrames: total,
      };
      return { status: 'accepted', seq: 0, message: 'Manifest frame accepted.' };
    }

    if (this.dataFrames.has(seq)) {
      return { status: 'duplicate', seq, message: `Duplicate data frame ${seq}/${total} ignored.` };
    }
    this.dataFrames.set(seq, bytes);
    return { status: 'accepted', seq, message: `Data frame ${seq}/${total} accepted.` };
  }

  public addTextBlock(text: string): {
    accepted: number;
    duplicates: number;
    rejected: number;
    results: AirGapAddFrameResult[];
  } {
    const lines = text.split(/\r?\n/);
    let accepted = 0;
    let duplicates = 0;
    let rejected = 0;
    const results: AirGapAddFrameResult[] = [];

    for (const raw of lines) {
      const trimmed = raw.trim();
      if (!trimmed.startsWith(`${AIRGAP_PREFIX}|`)) continue;
      const res = this.addFrame(trimmed);
      results.push(res);
      if (res.status === 'accepted') accepted++;
      else if (res.status === 'duplicate') duplicates++;
      else rejected++;
    }

    return { accepted, duplicates, rejected, results };
  }

  public getStatus(): AirGapReassemblyStatus {
    const missingSeqs: number[] = [];
    for (let i = 1; i <= this.totalFrames; i++) {
      if (!this.dataFrames.has(i)) missingSeqs.push(i);
    }
    const receivedDataFrames = this.dataFrames.size;
    const hasManifest = this.manifest !== null;
    const complete = hasManifest && this.totalFrames > 0 && missingSeqs.length === 0;
    const totalNeeded = this.totalFrames > 0 ? this.totalFrames + 1 : 1;
    const receivedTotal = receivedDataFrames + (hasManifest ? 1 : 0);
    const progressPercent = Math.min(100, Math.round((receivedTotal / totalNeeded) * 100));

    return {
      sessionId: this.sessionId,
      hasManifest,
      totalFrames: this.totalFrames,
      receivedDataFrames,
      missingSeqs,
      complete,
      progressPercent,
    };
  }

  public async finalize(): Promise<AirGapFinalResult> {
    const status = this.getStatus();
    if (!this.manifest) {
      throw new Error('Cannot reconstruct payload: manifest frame (0/N) is missing.');
    }
    if (!status.complete) {
      throw new Error(`Cannot reconstruct payload: missing frame(s) ${status.missingSeqs.join(', ')}.`);
    }

    let totalLen = 0;
    for (let i = 1; i <= this.totalFrames; i++) {
      totalLen += this.dataFrames.get(i)!.byteLength;
    }
    if (totalLen !== this.manifest.size) {
      throw new Error(
        `Reassembled byte size (${totalLen}) does not match manifest size (${this.manifest.size}).`
      );
    }

    const assembled = new Uint8Array(totalLen);
    let offset = 0;
    for (let i = 1; i <= this.totalFrames; i++) {
      const part = this.dataFrames.get(i)!;
      assembled.set(part, offset);
      offset += part.byteLength;
    }

    const actualSha256 = await computeSha256Hex(assembled);
    if (actualSha256.toLowerCase() !== this.manifest.sha256.toLowerCase()) {
      throw new Error('Reassembled payload SHA-256 verification failed.');
    }

    const copy = new ArrayBuffer(assembled.byteLength);
    new Uint8Array(copy).set(assembled);
    return {
      bytes: assembled,
      blob: new Blob([copy], { type: this.manifest.mime }),
      fileName: this.manifest.name,
      mimeType: this.manifest.mime,
      size: assembled.byteLength,
      sha256: actualSha256,
    };
  }
}
