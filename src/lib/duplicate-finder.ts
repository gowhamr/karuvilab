/**
 * Streaming Duplicate File Finder Engine (#36)
 * Two-stage algorithm to stay memory-safe on large folders:
 *   1. Group files by exact byte size (unique sizes are never read or hashed).
 *   2. Stream-hash only same-size candidates sequentially in bounded chunks
 *      using hash-wasm createSHA256() so RAM stays O(chunkSize).
 */

import { createSHA256 } from 'hash-wasm';

export const DUPLICATE_HASH_CHUNK_BYTES = 5 * 1024 * 1024; // 5 MiB

export interface DuplicateCandidateFile {
  id: string;
  path: string;
  size: number;
  blob: Blob;
}

export interface DuplicateGroup {
  sha256: string;
  size: number;
  files: DuplicateCandidateFile[];
  wastedBytes: number;
}

export interface DuplicateScanProgress {
  percent: number;
  phase: 'grouping' | 'hashing' | 'done';
  currentPath?: string;
  hashedCount: number;
  totalToHash: number;
}

export interface DuplicateScanResult {
  groups: DuplicateGroup[];
  totalFiles: number;
  uniqueSizeSkipped: number;
  hashedFiles: number;
  duplicateFileCount: number;
  totalWastedBytes: number;
}

export interface DuplicateScanOptions {
  chunkBytes?: number;
  signal?: AbortSignal;
  onProgress?: (progress: DuplicateScanProgress) => void;
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Operation aborted', 'AbortError');
  }
}

async function streamSha256(blob: Blob, chunkBytes: number, signal?: AbortSignal): Promise<string> {
  const hasher = await createSHA256();
  hasher.init();

  if (blob.size === 0) {
    return hasher.digest('hex');
  }

  for (let offset = 0; offset < blob.size; offset += chunkBytes) {
    checkAborted(signal);
    const end = Math.min(offset + chunkBytes, blob.size);
    const bytes = new Uint8Array(await blob.slice(offset, end).arrayBuffer());
    hasher.update(bytes);
  }
  return hasher.digest('hex');
}

export async function findDuplicateFiles(
  files: DuplicateCandidateFile[],
  options: DuplicateScanOptions = {}
): Promise<DuplicateScanResult> {
  const signal = options.signal;
  checkAborted(signal);

  const chunkBytes = Math.max(64 * 1024, options.chunkBytes ?? DUPLICATE_HASH_CHUNK_BYTES);

  // Stage 1: Group by exact byte size
  const bySize = new Map<number, DuplicateCandidateFile[]>();
  for (const file of files) {
    const bucket = bySize.get(file.size);
    if (bucket) bucket.push(file);
    else bySize.set(file.size, [file]);
  }

  const candidateBuckets: DuplicateCandidateFile[][] = [];
  let uniqueSizeSkipped = 0;
  let totalToHash = 0;

  for (const bucket of bySize.values()) {
    if (bucket.length < 2) {
      uniqueSizeSkipped += bucket.length;
    } else {
      candidateBuckets.push(bucket);
      totalToHash += bucket.length;
    }
  }

  options.onProgress?.({
    percent: totalToHash === 0 ? 100 : 5,
    phase: totalToHash === 0 ? 'done' : 'grouping',
    hashedCount: 0,
    totalToHash,
  });

  // Stage 2: Stream-hash candidate groups sequentially (never hold multiple files in RAM)
  const groups: DuplicateGroup[] = [];
  let hashedFiles = 0;

  for (const bucket of candidateBuckets) {
    const byHash = new Map<string, DuplicateCandidateFile[]>();

    for (const file of bucket) {
      checkAborted(signal);
      options.onProgress?.({
        percent: totalToHash === 0 ? 100 : Math.min(99, Math.round(5 + (hashedFiles / totalToHash) * 90)),
        phase: 'hashing',
        currentPath: file.path,
        hashedCount: hashedFiles,
        totalToHash,
      });

      const digest = await streamSha256(file.blob, chunkBytes, signal);
      hashedFiles++;

      const list = byHash.get(digest);
      if (list) list.push(file);
      else byHash.set(digest, [file]);
    }

    for (const [sha256, matched] of byHash.entries()) {
      if (matched.length >= 2) {
        const size = matched[0]!.size;
        groups.push({
          sha256,
          size,
          files: matched,
          wastedBytes: size * (matched.length - 1),
        });
      }
    }
  }

  groups.sort((a, b) => b.wastedBytes - a.wastedBytes || b.files.length - a.files.length);

  const duplicateFileCount = groups.reduce((sum, g) => sum + (g.files.length - 1), 0);
  const totalWastedBytes = groups.reduce((sum, g) => sum + g.wastedBytes, 0);

  options.onProgress?.({
    percent: 100,
    phase: 'done',
    hashedCount: hashedFiles,
    totalToHash,
  });

  return {
    groups,
    totalFiles: files.length,
    uniqueSizeSkipped,
    hashedFiles,
    duplicateFileCount,
    totalWastedBytes,
  };
}
