/**
 * KaruviLab Versioned Binary File Encryption Envelope (.kvenc v1)
 *
 * Format layout:
 *   [0..4]   ASCII magic "KVENC" (5 bytes)
 *   [5]      Format version 0x01 (1 byte)
 *   [6..9]   uint32 BE outer header JSON length (1..16384 bytes)
 *   [10..]   UTF-8 JSON KvencHeaderV1 (cryptographic parameters only; NO filename/MIME leakage)
 *   Body:    chunkCount framed records:
 *              uint32 BE ciphertextLength (plaintextSliceLength + 16-byte GCM tag)
 *              AES-256-GCM ciphertext + tag
 *
 * Plaintext stream inside encrypted chunks:
 *   [0..3]   uint32 BE metadata JSON length (1..4096 bytes)
 *   [4..]    UTF-8 JSON { name, mime, size }  <-- encrypted & confidential!
 *   [...]    Raw file bytes
 *
 * Per-chunk AEAD security invariants:
 *   - Nonce: baseNonce (12 bytes) with big-endian uint32 chunkIndex XORed into bytes 8..11
 *   - AAD:   prefixAndHeaderBytes || uint32BE(chunkIndex) || uint8(isLast ? 1 : 0)
 *            (binds magic, version, KDF params, chunk order, and stream termination)
 *   - Bounds enforced before key derivation to prevent header/memory/CPU DoS.
 */

export const KVENC_MAGIC = new Uint8Array([0x4b, 0x56, 0x45, 0x4e, 0x43]); // "KVENC"
export const KVENC_VERSION = 1;
export const KVENC_HEADER_PREFIX_BYTES = 10; // 5 magic + 1 version + 4 length
export const KVENC_GCM_TAG_BYTES = 16;
export const KVENC_DEFAULT_ITERATIONS = 600_000;
export const KVENC_MIN_ITERATIONS = 100_000;
export const KVENC_MAX_ITERATIONS = 2_000_000;
export const KVENC_DEFAULT_CHUNK_SIZE = 1024 * 1024; // 1 MiB
export const KVENC_MIN_CHUNK_SIZE = 16 * 1024; // 16 KiB
export const KVENC_MAX_CHUNK_SIZE = 8 * 1024 * 1024; // 8 MiB
export const KVENC_MAX_HEADER_BYTES = 16 * 1024;
export const KVENC_MAX_META_BYTES = 4 * 1024;
export const KVENC_DEFAULT_MAX_FILE_BYTES = 250 * 1024 * 1024; // 250 MiB

export interface KvencHeaderV1 {
  v: 1;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iter: number;
  saltB64: string;
  baseNonceB64: string;
  chunkSize: number;
  chunkCount: number;
  totalPlainBytes: number;
}

export interface KvencProgress {
  percent: number;
  completedBytes: number;
  totalBytes: number;
  message: string;
}

export interface KvencEncryptOptions {
  fileName?: string;
  mimeType?: string;
  iterations?: number;
  chunkSize?: number;
  maxFileBytes?: number;
  signal?: AbortSignal;
  onProgress?: (progress: KvencProgress) => void;
}

export interface KvencDecryptOptions {
  maxFileBytes?: number;
  signal?: AbortSignal;
  onProgress?: (progress: KvencProgress) => void;
}

export interface KvencEncryptResult {
  blob: Blob;
  outputFileName: string;
  header: KvencHeaderV1;
  encryptedSize: number;
}

export interface KvencDecryptResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  size: number;
  header: KvencHeaderV1;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

function getSubtleCrypto(): SubtleCrypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is not available in this environment.');
  }
  return cryptoObj.subtle;
}

function getRandomBytes(length: number): Uint8Array {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('CSPRNG (crypto.getRandomValues) is not available in this environment.');
  }
  const out = new Uint8Array(length);
  cryptoObj.getRandomValues(out);
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof b64 !== 'string' || !b64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 !== 0) {
    throw new Error('Invalid Base64 value in envelope header.');
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Operation aborted', 'AbortError');
  }
}

export function sanitizeEnvelopeFileName(name: string): string {
  const stripped = name
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\\/g, '/')
    .split('/')
    .pop() ?? '';
  const safe = stripped.replace(/^\.+$/, '').trim().slice(0, 255);
  return safe || 'decrypted-file.bin';
}

function sanitizeMimeType(mime: string): string {
  const clean = mime.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 128);
  return /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(clean)
    ? clean
    : 'application/octet-stream';
}

function deriveChunkNonce(baseNonce: Uint8Array, chunkIndex: number): ArrayBuffer {
  const nonce = new Uint8Array(12);
  nonce.set(baseNonce, 0);
  const view = new DataView(nonce.buffer, nonce.byteOffset, nonce.byteLength);
  const lastWord = view.getUint32(8, false);
  view.setUint32(8, (lastWord ^ chunkIndex) >>> 0, false);
  return toArrayBuffer(nonce);
}

function buildChunkAad(prefixAndHeader: Uint8Array, chunkIndex: number, isLast: boolean): ArrayBuffer {
  const aad = new Uint8Array(prefixAndHeader.byteLength + 5);
  aad.set(prefixAndHeader, 0);
  const dv = new DataView(aad.buffer, aad.byteOffset, aad.byteLength);
  dv.setUint32(prefixAndHeader.byteLength, chunkIndex >>> 0, false);
  dv.setUint8(prefixAndHeader.byteLength + 4, isLast ? 1 : 0);
  return toArrayBuffer(aad);
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const keyMaterial = await subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(password)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

function validateHeader(parsed: unknown, maxFileBytes: number): {
  header: KvencHeaderV1;
  salt: Uint8Array;
  baseNonce: Uint8Array;
} {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Envelope header must be a JSON object.');
  }
  const h = parsed as Record<string, unknown>;
  if (h.v !== KVENC_VERSION) {
    throw new Error(`Unsupported .kvenc format version: ${String(h.v)}`);
  }
  if (h.alg !== 'AES-256-GCM') {
    throw new Error(`Unsupported envelope algorithm: ${String(h.alg)}`);
  }
  if (h.kdf !== 'PBKDF2-SHA256') {
    throw new Error(`Unsupported envelope KDF: ${String(h.kdf)}`);
  }
  if (
    typeof h.iter !== 'number' ||
    !Number.isInteger(h.iter) ||
    h.iter < KVENC_MIN_ITERATIONS ||
    h.iter > KVENC_MAX_ITERATIONS
  ) {
    throw new Error(
      `Invalid PBKDF2 iteration count (expected ${KVENC_MIN_ITERATIONS}–${KVENC_MAX_ITERATIONS}).`
    );
  }
  if (
    typeof h.chunkSize !== 'number' ||
    !Number.isInteger(h.chunkSize) ||
    h.chunkSize < KVENC_MIN_CHUNK_SIZE ||
    h.chunkSize > KVENC_MAX_CHUNK_SIZE
  ) {
    throw new Error('Invalid chunk size in envelope header.');
  }
  if (
    typeof h.totalPlainBytes !== 'number' ||
    !Number.isInteger(h.totalPlainBytes) ||
    h.totalPlainBytes < 4 ||
    h.totalPlainBytes > maxFileBytes + KVENC_MAX_META_BYTES + 4
  ) {
    throw new Error('Invalid or oversized total plaintext length in envelope header.');
  }

  const expectedChunkCount = Math.max(1, Math.ceil(h.totalPlainBytes / h.chunkSize));
  if (
    typeof h.chunkCount !== 'number' ||
    !Number.isInteger(h.chunkCount) ||
    h.chunkCount !== expectedChunkCount
  ) {
    throw new Error('Invalid chunk count in envelope header.');
  }

  const salt = base64ToBytes(String(h.saltB64 ?? ''));
  if (salt.byteLength !== 16) {
    throw new Error('Invalid salt length in envelope header (expected 16 bytes).');
  }

  const baseNonce = base64ToBytes(String(h.baseNonceB64 ?? ''));
  if (baseNonce.byteLength !== 12) {
    throw new Error('Invalid base nonce length in envelope header (expected 12 bytes).');
  }

  return {
    header: {
      v: 1,
      alg: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iter: h.iter,
      saltB64: String(h.saltB64),
      baseNonceB64: String(h.baseNonceB64),
      chunkSize: h.chunkSize,
      chunkCount: h.chunkCount,
      totalPlainBytes: h.totalPlainBytes,
    },
    salt,
    baseNonce,
  };
}

async function readHeaderFromBlob(
  input: Blob,
  maxFileBytes: number
): Promise<{
  header: KvencHeaderV1;
  salt: Uint8Array;
  baseNonce: Uint8Array;
  prefixAndHeader: Uint8Array;
  bodyOffset: number;
}> {
  if (input.size < KVENC_HEADER_PREFIX_BYTES) {
    throw new Error('Invalid .kvenc file: truncated header prefix.');
  }

  const prefixBytes = new Uint8Array(await input.slice(0, KVENC_HEADER_PREFIX_BYTES).arrayBuffer());
  for (let i = 0; i < KVENC_MAGIC.byteLength; i++) {
    if (prefixBytes[i] !== KVENC_MAGIC[i]) {
      throw new Error('Invalid .kvenc file: magic header mismatch.');
    }
  }
  const version = prefixBytes[5];
  if (version !== KVENC_VERSION) {
    throw new Error(`Unsupported .kvenc format version: ${version}.`);
  }

  const prefixView = new DataView(prefixBytes.buffer, prefixBytes.byteOffset, prefixBytes.byteLength);
  const headerLen = prefixView.getUint32(6, false);
  if (headerLen < 2 || headerLen > KVENC_MAX_HEADER_BYTES) {
    throw new Error('Invalid .kvenc file: header length out of allowed bounds.');
  }

  const bodyOffset = KVENC_HEADER_PREFIX_BYTES + headerLen;
  if (input.size < bodyOffset) {
    throw new Error('Invalid .kvenc file: truncated header payload.');
  }

  const headerBytes = new Uint8Array(await input.slice(KVENC_HEADER_PREFIX_BYTES, bodyOffset).arrayBuffer());
  let parsed: unknown;
  try {
    parsed = JSON.parse(textDecoder.decode(headerBytes));
  } catch {
    throw new Error('Invalid .kvenc file: malformed JSON header.');
  }

  const validated = validateHeader(parsed, maxFileBytes);
  const prefixAndHeader = new Uint8Array(bodyOffset);
  prefixAndHeader.set(prefixBytes, 0);
  prefixAndHeader.set(headerBytes, KVENC_HEADER_PREFIX_BYTES);

  return {
    ...validated,
    prefixAndHeader,
    bodyOffset,
  };
}

/**
 * Inspects and validates a .kvenc header without requiring the password.
 */
export async function inspectKvencHeader(
  input: Blob,
  maxFileBytes: number = KVENC_DEFAULT_MAX_FILE_BYTES
): Promise<KvencHeaderV1> {
  const { header } = await readHeaderFromBlob(input, maxFileBytes);
  return header;
}

/**
 * Encrypts an arbitrary binary File/Blob into a versioned chunked AES-256-GCM .kvenc envelope.
 * Original filename and MIME type are encrypted inside the payload stream (no outer header leak).
 */
export async function encryptFileEnvelope(
  input: Blob,
  password: string,
  options: KvencEncryptOptions = {}
): Promise<KvencEncryptResult> {
  const signal = options.signal;
  checkAborted(signal);

  if (!password) {
    throw new Error('Passphrase is required for file encryption.');
  }

  const maxFileBytes = options.maxFileBytes ?? KVENC_DEFAULT_MAX_FILE_BYTES;
  if (input.size > maxFileBytes) {
    throw new Error(`File exceeds maximum allowed size (${Math.round(maxFileBytes / (1024 * 1024))} MB).`);
  }

  const iterations = options.iterations ?? KVENC_DEFAULT_ITERATIONS;
  if (!Number.isInteger(iterations) || iterations < KVENC_MIN_ITERATIONS || iterations > KVENC_MAX_ITERATIONS) {
    throw new Error(`Invalid PBKDF2 iteration count (expected ${KVENC_MIN_ITERATIONS}–${KVENC_MAX_ITERATIONS}).`);
  }

  const chunkSize = options.chunkSize ?? KVENC_DEFAULT_CHUNK_SIZE;
  if (!Number.isInteger(chunkSize) || chunkSize < KVENC_MIN_CHUNK_SIZE || chunkSize > KVENC_MAX_CHUNK_SIZE) {
    throw new Error(`Invalid chunk size (expected ${KVENC_MIN_CHUNK_SIZE}–${KVENC_MAX_CHUNK_SIZE} bytes).`);
  }

  const rawName = options.fileName ?? (input instanceof File ? input.name : 'file.bin');
  const fileName = sanitizeEnvelopeFileName(rawName);
  const mimeType = sanitizeMimeType(options.mimeType ?? (input.type || 'application/octet-stream'));

  const metaBytes = textEncoder.encode(JSON.stringify({ name: fileName, mime: mimeType, size: input.size }));
  if (metaBytes.byteLength > KVENC_MAX_META_BYTES) {
    throw new Error('File metadata exceeds maximum allowed size.');
  }

  const metaLenPrefix = new Uint8Array(4);
  new DataView(metaLenPrefix.buffer).setUint32(0, metaBytes.byteLength, false);
  const metaBlob = new Blob([metaLenPrefix, metaBytes]);
  const plainStreamBlob = new Blob([metaBlob, input]);
  const totalPlainBytes = plainStreamBlob.size;
  const chunkCount = Math.max(1, Math.ceil(totalPlainBytes / chunkSize));

  const salt = getRandomBytes(16);
  const baseNonce = getRandomBytes(12);

  const header: KvencHeaderV1 = {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: iterations,
    saltB64: bytesToBase64(salt),
    baseNonceB64: bytesToBase64(baseNonce),
    chunkSize,
    chunkCount,
    totalPlainBytes,
  };

  const headerBytes = textEncoder.encode(JSON.stringify(header));
  if (headerBytes.byteLength > KVENC_MAX_HEADER_BYTES) {
    throw new Error('Envelope header exceeded maximum allowed size.');
  }

  const prefixAndHeader = new Uint8Array(KVENC_HEADER_PREFIX_BYTES + headerBytes.byteLength);
  prefixAndHeader.set(KVENC_MAGIC, 0);
  prefixAndHeader[5] = KVENC_VERSION;
  new DataView(prefixAndHeader.buffer).setUint32(6, headerBytes.byteLength, false);
  prefixAndHeader.set(headerBytes, KVENC_HEADER_PREFIX_BYTES);

  options.onProgress?.({
    percent: 5,
    completedBytes: 0,
    totalBytes: totalPlainBytes,
    message: 'Deriving AES-256 key via PBKDF2…',
  });

  const key = await deriveAesKey(password, salt, iterations, 'encrypt');
  checkAborted(signal);

  const subtle = getSubtleCrypto();
  const outParts: BlobPart[] = [toArrayBuffer(prefixAndHeader)];
  let encryptedSize = prefixAndHeader.byteLength;
  let offset = 0;

  for (let i = 0; i < chunkCount; i++) {
    checkAborted(signal);
    const end = Math.min(offset + chunkSize, totalPlainBytes);
    const plainChunk = new Uint8Array(await plainStreamBlob.slice(offset, end).arrayBuffer());
    const isLast = i === chunkCount - 1;
    const iv = deriveChunkNonce(baseNonce, i);
    const aad = buildChunkAad(prefixAndHeader, i, isLast);

    const cipherBuf = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, toArrayBuffer(plainChunk));
    const lenBuf = new Uint8Array(4);
    new DataView(lenBuf.buffer).setUint32(0, cipherBuf.byteLength, false);

    outParts.push(toArrayBuffer(lenBuf), cipherBuf);
    encryptedSize += 4 + cipherBuf.byteLength;
    offset = end;

    const percent = Math.min(100, Math.round(10 + (offset / totalPlainBytes) * 90));
    options.onProgress?.({
      percent,
      completedBytes: offset,
      totalBytes: totalPlainBytes,
      message: `Encrypting chunk ${i + 1} of ${chunkCount}…`,
    });
  }

  return {
    blob: new Blob(outParts, { type: 'application/octet-stream' }),
    outputFileName: `${fileName}.kvenc`,
    header,
    encryptedSize,
  };
}

/**
 * Decrypts and authenticates a .kvenc v1 envelope back to its original Blob, filename, and MIME type.
 * Fails closed on wrong passphrase, corrupted ciphertext, modified header, reordered chunks,
 * truncated files, trailing garbage, or unsupported format versions.
 */
export async function decryptFileEnvelope(
  input: Blob,
  password: string,
  options: KvencDecryptOptions = {}
): Promise<KvencDecryptResult> {
  const signal = options.signal;
  checkAborted(signal);

  if (!password) {
    throw new Error('Passphrase is required for file decryption.');
  }

  const maxFileBytes = options.maxFileBytes ?? KVENC_DEFAULT_MAX_FILE_BYTES;
  const { header, salt, baseNonce, prefixAndHeader, bodyOffset } = await readHeaderFromBlob(input, maxFileBytes);

  options.onProgress?.({
    percent: 5,
    completedBytes: 0,
    totalBytes: header.totalPlainBytes,
    message: 'Deriving AES-256 key via PBKDF2…',
  });

  const key = await deriveAesKey(password, salt, header.iter, 'decrypt');
  checkAborted(signal);

  const subtle = getSubtleCrypto();
  let cursor = bodyOffset;
  let remainingPlain = header.totalPlainBytes;
  let completedPlain = 0;

  // Encrypted metadata sits at the very start of the plaintext stream
  let metaNeeded = -1;
  let metaHeaderPrefix = new Uint8Array(0);
  let metaBytes = new Uint8Array(0);
  let metaResolved = false;
  let metaFileName = 'decrypted-file.bin';
  let metaMimeType = 'application/octet-stream';
  let metaDeclaredSize = 0;

  const plainFileParts: BlobPart[] = [];
  let plainFileBytes = 0;

  for (let i = 0; i < header.chunkCount; i++) {
    checkAborted(signal);
    if (cursor + 4 > input.size) {
      throw new Error('Invalid .kvenc file: truncated chunk length frame.');
    }

    const lenBytes = new Uint8Array(await input.slice(cursor, cursor + 4).arrayBuffer());
    const cipherLen = new DataView(lenBytes.buffer, lenBytes.byteOffset, lenBytes.byteLength).getUint32(0, false);
    cursor += 4;

    const expectedPlainLen = Math.min(header.chunkSize, remainingPlain);
    const expectedCipherLen = expectedPlainLen + KVENC_GCM_TAG_BYTES;
    if (cipherLen !== expectedCipherLen || cursor + cipherLen > input.size) {
      throw new Error('Invalid .kvenc file: truncated or corrupted chunk framing.');
    }

    const cipherBuf = await input.slice(cursor, cursor + cipherLen).arrayBuffer();
    cursor += cipherLen;
    remainingPlain -= expectedPlainLen;

    const isLast = i === header.chunkCount - 1;
    const iv = deriveChunkNonce(baseNonce, i);
    const aad = buildChunkAad(prefixAndHeader, i, isLast);

    let plainBuf: ArrayBuffer;
    try {
      plainBuf = await subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, cipherBuf);
    } catch {
      throw new Error('Decryption failed: wrong passphrase or tampered/corrupted envelope.');
    }

    let chunkView = new Uint8Array(plainBuf);
    if (!metaResolved) {
      if (metaHeaderPrefix.byteLength < 4) {
        const take = Math.min(4 - metaHeaderPrefix.byteLength, chunkView.byteLength);
        const merged = new Uint8Array(metaHeaderPrefix.byteLength + take);
        merged.set(metaHeaderPrefix, 0);
        merged.set(chunkView.subarray(0, take), metaHeaderPrefix.byteLength);
        metaHeaderPrefix = merged;
        chunkView = chunkView.subarray(take);
      }
      if (metaHeaderPrefix.byteLength === 4 && metaNeeded < 0) {
        const metaLen = new DataView(metaHeaderPrefix.buffer).getUint32(0, false);
        if (metaLen < 2 || metaLen > KVENC_MAX_META_BYTES || 4 + metaLen > header.totalPlainBytes) {
          throw new Error('Invalid .kvenc file: malformed encrypted metadata header.');
        }
        metaNeeded = metaLen;
      }
      if (metaNeeded >= 0 && metaBytes.byteLength < metaNeeded) {
        const take = Math.min(metaNeeded - metaBytes.byteLength, chunkView.byteLength);
        const merged = new Uint8Array(metaBytes.byteLength + take);
        merged.set(metaBytes, 0);
        merged.set(chunkView.subarray(0, take), metaBytes.byteLength);
        metaBytes = merged;
        chunkView = chunkView.subarray(take);
      }
      if (metaNeeded >= 0 && metaBytes.byteLength === metaNeeded) {
        let metaParsed: unknown;
        try {
          metaParsed = JSON.parse(textDecoder.decode(metaBytes));
        } catch {
          throw new Error('Invalid .kvenc file: unreadable encrypted file metadata.');
        }
        if (!metaParsed || typeof metaParsed !== 'object' || Array.isArray(metaParsed)) {
          throw new Error('Invalid .kvenc file: invalid encrypted file metadata structure.');
        }
        const m = metaParsed as Record<string, unknown>;
        if (typeof m.size !== 'number' || !Number.isInteger(m.size) || m.size < 0) {
          throw new Error('Invalid .kvenc file: invalid original file size metadata.');
        }
        if (4 + metaNeeded + m.size !== header.totalPlainBytes) {
          throw new Error('Invalid .kvenc file: metadata size does not match envelope length.');
        }
        metaFileName = sanitizeEnvelopeFileName(typeof m.name === 'string' ? m.name : 'decrypted-file.bin');
        metaMimeType = sanitizeMimeType(typeof m.mime === 'string' ? m.mime : 'application/octet-stream');
        metaDeclaredSize = m.size;
        metaResolved = true;
      }
    }

    if (metaResolved && chunkView.byteLength > 0) {
      plainFileParts.push(toArrayBuffer(chunkView));
      plainFileBytes += chunkView.byteLength;
    }

    completedPlain += expectedPlainLen;
    const percent = Math.min(100, Math.round(10 + (completedPlain / header.totalPlainBytes) * 90));
    options.onProgress?.({
      percent,
      completedBytes: completedPlain,
      totalBytes: header.totalPlainBytes,
      message: `Decrypting chunk ${i + 1} of ${header.chunkCount}…`,
    });
  }

  if (cursor !== input.size) {
    throw new Error('Invalid .kvenc file: unexpected trailing bytes after final chunk.');
  }
  if (!metaResolved || plainFileBytes !== metaDeclaredSize) {
    throw new Error('Invalid .kvenc file: incomplete decrypted payload.');
  }

  return {
    blob: new Blob(plainFileParts, { type: metaMimeType }),
    fileName: metaFileName,
    mimeType: metaMimeType,
    size: metaDeclaredSize,
    header,
  };
}
