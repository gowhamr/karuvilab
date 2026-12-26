/**
 * Binary File Split & Join Engine (Phase 1 — #9)
 * Streams via Blob.slice() with hash-wasm streaming SHA-256 verification
 * so large files never need to sit in a single contiguous memory buffer.
 */

import { createSHA256 } from 'hash-wasm';

export const SPLIT_MANIFEST_VERSION = 1;
export const DEFAULT_SPLIT_CHUNK_SIZE = 1024 * 1024; // 1 MiB
export const MIN_SPLIT_CHUNK_SIZE = 1024; // 1 KiB
export const MAX_SPLIT_CHUNKS = 2000;

export interface SplitChunkManifestEntry {
  index: number;
  name: string;
  size: number;
  sha256: string;
}

export interface SplitManifestV1 {
  v: 1;
  fileName: string;
  mimeType: string;
  totalSize: number;
  totalSha256: string;
  chunkSize: number;
  chunkCount: number;
  chunks: SplitChunkManifestEntry[];
}

export interface SplitFileChunk {
  index: number;
  name: string;
  blob: Blob;
  size: number;
  sha256: string;
}

export interface SplitFileProgress {
  percent: number;
  completedBytes: number;
  totalBytes: number;
  message: string;
}

export interface SplitFileOptions {
  fileName?: string;
  mimeType?: string;
  chunkSize?: number;
  maxChunks?: number;
  signal?: AbortSignal;
  onProgress?: (progress: SplitFileProgress) => void;
}

export interface SplitFileResult {
  manifest: SplitManifestV1;
  manifestBlob: Blob;
  manifestFileName: string;
  chunks: SplitFileChunk[];
}

export interface JoinChunkInput {
  name: string;
  blob: Blob;
}

export interface JoinFileOptions {
  signal?: AbortSignal;
  onProgress?: (progress: SplitFileProgress) => void;
}

export interface JoinFileResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  size: number;
  sha256: string;
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Operation aborted', 'AbortError');
  }
}

function sanitizeSafeName(name: string, fallback: string): string {
  const base = name
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\\/g, '/')
    .split('/')
    .pop() ?? '';
  const safe = base.replace(/^\.+$/, '').trim().slice(0, 200);
  return safe || fallback;
}

async function sha256OfBytes(bytes: Uint8Array): Promise<string> {
  const hasher = await createSHA256();
  hasher.init();
  hasher.update(bytes);
  return hasher.digest('hex');
}

export async function splitFileIntoChunks(
  input: Blob,
  options: SplitFileOptions = {}
): Promise<SplitFileResult> {
  const signal = options.signal;
  checkAborted(signal);

  const chunkSize = options.chunkSize ?? DEFAULT_SPLIT_CHUNK_SIZE;
  const maxChunks = options.maxChunks ?? MAX_SPLIT_CHUNKS;

  if (!Number.isInteger(chunkSize) || chunkSize < MIN_SPLIT_CHUNK_SIZE) {
    throw new Error(`Chunk size must be an integer >= ${MIN_SPLIT_CHUNK_SIZE} bytes.`);
  }

  const chunkCount = Math.max(1, Math.ceil(input.size / chunkSize));
  if (chunkCount > maxChunks) {
    throw new Error(
      `Split would produce ${chunkCount} chunks (limit ${maxChunks}). Choose a larger chunk size.`
    );
  }

  const rawName = options.fileName ?? (input instanceof File ? input.name : 'file.bin');
  const fileName = sanitizeSafeName(rawName, 'file.bin');
  const mimeType = (options.mimeType ?? (input.type || 'application/octet-stream')).slice(0, 128);
  const padWidth = Math.max(3, String(chunkCount).length);

  const totalHasher = await createSHA256();
  totalHasher.init();

  const chunks: SplitFileChunk[] = [];
  const manifestChunks: SplitChunkManifestEntry[] = [];
  let offset = 0;

  for (let i = 0; i < chunkCount; i++) {
    checkAborted(signal);
    const end = input.size === 0 ? 0 : Math.min(offset + chunkSize, input.size);
    const sliceBlob = input.slice(offset, end);
    const bytes = new Uint8Array(await sliceBlob.arrayBuffer());
    const chunkSha256 = await sha256OfBytes(bytes);
    totalHasher.update(bytes);

    const partName = `${fileName}.part${String(i + 1).padStart(padWidth, '0')}`;
    chunks.push({
      index: i,
      name: partName,
      blob: sliceBlob,
      size: bytes.byteLength,
      sha256: chunkSha256,
    });
    manifestChunks.push({
      index: i,
      name: partName,
      size: bytes.byteLength,
      sha256: chunkSha256,
    });

    offset = end;
    const percent = input.size === 0 ? 100 : Math.min(100, Math.round((offset / input.size) * 100));
    options.onProgress?.({
      percent,
      completedBytes: offset,
      totalBytes: input.size,
      message: `Hashed chunk ${i + 1} of ${chunkCount}…`,
    });
  }

  const totalSha256 = totalHasher.digest('hex');
  const manifest: SplitManifestV1 = {
    v: 1,
    fileName,
    mimeType,
    totalSize: input.size,
    totalSha256,
    chunkSize,
    chunkCount,
    chunks: manifestChunks,
  };

  const manifestFileName = `${fileName}.kvsplit.json`;
  const manifestBlob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });

  return { manifest, manifestBlob, manifestFileName, chunks };
}

const SHA256_RE = /^[a-f0-9]{64}$/i;

export function parseSplitManifest(rawJson: string): SplitManifestV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Split manifest is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Split manifest must be a JSON object.');
  }
  const m = parsed as Record<string, unknown>;
  if (m.v !== SPLIT_MANIFEST_VERSION) {
    throw new Error(`Unsupported split manifest version: ${String(m.v)}`);
  }
  if (typeof m.fileName !== 'string' || !m.fileName.trim()) {
    throw new Error('Split manifest is missing fileName.');
  }
  if (typeof m.totalSize !== 'number' || !Number.isInteger(m.totalSize) || m.totalSize < 0) {
    throw new Error('Split manifest has invalid totalSize.');
  }
  if (typeof m.totalSha256 !== 'string' || !SHA256_RE.test(m.totalSha256)) {
    throw new Error('Split manifest has invalid totalSha256.');
  }
  if (typeof m.chunkSize !== 'number' || !Number.isInteger(m.chunkSize) || m.chunkSize < MIN_SPLIT_CHUNK_SIZE) {
    throw new Error('Split manifest has invalid chunkSize.');
  }
  if (typeof m.chunkCount !== 'number' || !Number.isInteger(m.chunkCount) || m.chunkCount < 1 || m.chunkCount > MAX_SPLIT_CHUNKS) {
    throw new Error('Split manifest has invalid chunkCount.');
  }
  if (!Array.isArray(m.chunks) || m.chunks.length !== m.chunkCount) {
    throw new Error('Split manifest chunks array does not match chunkCount.');
  }

  let summedSize = 0;
  const chunks: SplitChunkManifestEntry[] = m.chunks.map((entry, expectedIdx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Invalid chunk entry at index ${expectedIdx}.`);
    }
    const c = entry as Record<string, unknown>;
    if (c.index !== expectedIdx) {
      throw new Error(`Chunk entry sequence mismatch at index ${expectedIdx}.`);
    }
    if (typeof c.name !== 'string' || !c.name.trim()) {
      throw new Error(`Chunk entry ${expectedIdx} missing name.`);
    }
    if (typeof c.size !== 'number' || !Number.isInteger(c.size) || c.size < 0) {
      throw new Error(`Chunk entry ${expectedIdx} has invalid size.`);
    }
    if (typeof c.sha256 !== 'string' || !SHA256_RE.test(c.sha256)) {
      throw new Error(`Chunk entry ${expectedIdx} has invalid sha256.`);
    }
    summedSize += c.size;
    return {
      index: expectedIdx,
      name: sanitizeSafeName(c.name, `part-${expectedIdx + 1}`),
      size: c.size,
      sha256: c.sha256.toLowerCase(),
    };
  });

  if (summedSize !== m.totalSize) {
    throw new Error('Split manifest chunk sizes do not sum to totalSize.');
  }

  return {
    v: 1,
    fileName: sanitizeSafeName(m.fileName, 'reconstructed-file.bin'),
    mimeType: typeof m.mimeType === 'string' && m.mimeType.trim() ? m.mimeType.slice(0, 128) : 'application/octet-stream',
    totalSize: m.totalSize,
    totalSha256: m.totalSha256.toLowerCase(),
    chunkSize: m.chunkSize,
    chunkCount: m.chunkCount,
    chunks,
  };
}

export async function joinFileChunks(
  manifest: SplitManifestV1,
  inputs: JoinChunkInput[],
  options: JoinFileOptions = {}
): Promise<JoinFileResult> {
  const signal = options.signal;
  checkAborted(signal);

  const byName = new Map<string, JoinChunkInput>();
  const duplicates: string[] = [];
  for (const item of inputs) {
    const safeName = sanitizeSafeName(item.name, '');
    if (!safeName) continue;
    if (byName.has(safeName)) {
      duplicates.push(safeName);
    } else {
      byName.set(safeName, item);
    }
  }
  if (duplicates.length > 0) {
    throw new Error(`Duplicate chunk files supplied: ${duplicates.join(', ')}`);
  }

  const expectedNames = new Set(manifest.chunks.map((c) => c.name));
  const missing = manifest.chunks.filter((c) => !byName.has(c.name)).map((c) => c.name);
  if (missing.length > 0) {
    throw new Error(`Missing chunk file(s): ${missing.join(', ')}`);
  }

  const extra = Array.from(byName.keys()).filter((n) => !expectedNames.has(n));
  if (extra.length > 0) {
    throw new Error(`Unexpected extra file(s) not in manifest: ${extra.join(', ')}`);
  }

  const totalHasher = await createSHA256();
  totalHasher.init();

  const outParts: BlobPart[] = [];
  let completedBytes = 0;

  for (const expected of manifest.chunks) {
    checkAborted(signal);
    const inputChunk = byName.get(expected.name)!;
    if (inputChunk.blob.size !== expected.size) {
      throw new Error(
        `Chunk size mismatch for ${expected.name}: expected ${expected.size} bytes, got ${inputChunk.blob.size}.`
      );
    }

    const bytes = new Uint8Array(await inputChunk.blob.arrayBuffer());
    const actualSha256 = await sha256OfBytes(bytes);
    if (actualSha256.toLowerCase() !== expected.sha256.toLowerCase()) {
      throw new Error(`Chunk checksum mismatch for ${expected.name} (file may be corrupted).`);
    }

    totalHasher.update(bytes);
    outParts.push(inputChunk.blob);
    completedBytes += bytes.byteLength;

    const percent = manifest.totalSize === 0 ? 100 : Math.min(100, Math.round((completedBytes / manifest.totalSize) * 100));
    options.onProgress?.({
      percent,
      completedBytes,
      totalBytes: manifest.totalSize,
      message: `Verified chunk ${expected.index + 1} of ${manifest.chunkCount}…`,
    });
  }

  const finalSha256 = totalHasher.digest('hex');
  if (finalSha256.toLowerCase() !== manifest.totalSha256.toLowerCase()) {
    throw new Error('Reconstructed file SHA-256 mismatch against manifest.');
  }

  return {
    blob: new Blob(outParts, { type: manifest.mimeType }),
    fileName: manifest.fileName,
    mimeType: manifest.mimeType,
    size: completedBytes,
    sha256: finalSha256,
  };
}
