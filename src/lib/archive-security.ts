import { Unzip, UnzipInflate, UnzipPassThrough } from "fflate";

export interface ArchiveLimits {
  maxEntries: number;
  maxSingleFileBytes: number;
  maxTotalBytes: number;
  maxExpansionRatio: number;
  minBytesForRatioCheck: number;
}

export const DEFAULT_ARCHIVE_LIMITS: ArchiveLimits = {
  maxEntries: 1000,
  maxSingleFileBytes: 100 * 1024 * 1024, // 100 MB per entry
  maxTotalBytes: 250 * 1024 * 1024, // 250 MB total extracted
  maxExpansionRatio: 100, // Reject >100:1 expansion once entry exceeds minBytesForRatioCheck
  minBytesForRatioCheck: 1024 * 1024, // 1 MB threshold to avoid false positives on tiny repetitive text
};

export interface SafePathResult {
  safe: boolean;
  path: string;
  isDirectory: boolean;
  reason?: string;
}

export interface ZipEntryInfo {
  rawName: string;
  path: string;
  isDirectory: boolean;
  isEncrypted: boolean;
  isSymlink: boolean;
  isSafe: boolean;
  unsafeReason?: string;
  isDuplicate: boolean;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  crc32: number;
}

export interface ZipInspectResult {
  entries: ZipEntryInfo[];
  entryCount: number;
  totalCompressedBytes: number;
  totalDeclaredUncompressedBytes: number;
  hasEncryptedEntries: boolean;
  hasUnsafeEntries: boolean;
  hasSymlinks: boolean;
  isZip64: boolean;
  warnings: string[];
}

export interface ZipExtractOptions {
  selectedPaths?: string[];
  limits?: Partial<ArchiveLimits>;
}

export interface ZipExtractedFile {
  path: string;
  data: Uint8Array;
  size: number;
  crc32?: number;
}

export interface ZipSkippedEntry {
  path: string;
  reason: string;
}

export interface ZipExtractResult {
  files: ZipExtractedFile[];
  skipped: ZipSkippedEntry[];
  totalExtractedBytes: number;
  warnings: string[];
}

const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const MAX_EOCD_SEARCH = 65557; // 22-byte EOCD + 65535-byte max comment
const MAX_PATH_LENGTH = 512;
const MAX_PATH_SEGMENTS = 32;
const PUSH_CHUNK_SIZE = 256 * 1024; // 256 KB chunks for cooperative limit checking

/**
 * Validates and normalizes an archive entry path against zip-slip traversal,
 * absolute paths, Windows drive letters, null bytes, and control characters.
 */
export function sanitizeArchivePath(rawPath: string): SafePathResult {
  if (!rawPath || typeof rawPath !== "string") {
    return { safe: false, path: "", isDirectory: false, reason: "Empty archive path" };
  }

  if (/[\x00-\x1f\x7f]/.test(rawPath)) {
    return { safe: false, path: "", isDirectory: false, reason: "Path contains control characters or null bytes" };
  }

  if (rawPath.length > MAX_PATH_LENGTH) {
    return { safe: false, path: "", isDirectory: false, reason: `Path exceeds ${MAX_PATH_LENGTH} characters` };
  }

  const normalizedSlashes = rawPath.replace(/\\/g, "/");
  const isDirectory = normalizedSlashes.endsWith("/");

  if (normalizedSlashes.startsWith("/")) {
    return { safe: false, path: "", isDirectory, reason: "Absolute path is not allowed" };
  }

  if (/^[a-zA-Z]:/.test(normalizedSlashes)) {
    return { safe: false, path: "", isDirectory, reason: "Drive-prefixed path is not allowed" };
  }

  const rawSegments = normalizedSlashes.split("/");
  const cleanSegments: string[] = [];

  for (const segment of rawSegments) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      return { safe: false, path: "", isDirectory, reason: "Path traversal ('..') is not allowed" };
    }
    cleanSegments.push(segment);
  }

  if (cleanSegments.length === 0) {
    return { safe: false, path: "", isDirectory, reason: "Path resolves to empty location" };
  }

  if (cleanSegments.length > MAX_PATH_SEGMENTS) {
    return { safe: false, path: "", isDirectory, reason: `Path depth exceeds ${MAX_PATH_SEGMENTS} segments` };
  }

  return {
    safe: true,
    path: cleanSegments.join("/"),
    isDirectory,
  };
}

function mergeLimits(partial?: Partial<ArchiveLimits>): ArchiveLimits {
  return {
    maxEntries: partial?.maxEntries ?? DEFAULT_ARCHIVE_LIMITS.maxEntries,
    maxSingleFileBytes: partial?.maxSingleFileBytes ?? DEFAULT_ARCHIVE_LIMITS.maxSingleFileBytes,
    maxTotalBytes: partial?.maxTotalBytes ?? DEFAULT_ARCHIVE_LIMITS.maxTotalBytes,
    maxExpansionRatio: partial?.maxExpansionRatio ?? DEFAULT_ARCHIVE_LIMITS.maxExpansionRatio,
    minBytesForRatioCheck: partial?.minBytesForRatioCheck ?? DEFAULT_ARCHIVE_LIMITS.minBytesForRatioCheck,
  };
}

function decodeEntryName(nameBytes: Uint8Array, isUtf8Flag: boolean): string {
  // Prefer UTF-8; fall back to latin1 if invalid UTF-8 bytes exist without UTF-8 flag.
  try {
    return new TextDecoder("utf-8", { fatal: !isUtf8Flag ? true : false }).decode(nameBytes);
  } catch {
    return new TextDecoder("iso-8859-1").decode(nameBytes);
  }
}

function findEocdOffset(view: DataView, byteLength: number): number {
  if (byteLength < 22) return -1;
  const minOffset = Math.max(0, byteLength - MAX_EOCD_SEARCH);
  for (let offset = byteLength - 22; offset >= minOffset; offset--) {
    if (view.getUint32(offset, true) === EOCD_SIGNATURE) {
      const commentLen = view.getUint16(offset + 20, true);
      if (offset + 22 + commentLen === byteLength) {
        return offset;
      }
    }
  }
  return -1;
}

/**
 * Parses ZIP Central Directory metadata directly without decompressing any payload.
 * Defends against malformed headers, excessive entry counts, zip-slip paths, and symlinks.
 */
export function inspectZipEntries(
  zipBytes: Uint8Array,
  partialLimits?: Partial<ArchiveLimits>
): ZipInspectResult {
  const limits = mergeLimits(partialLimits);
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const eocdOffset = findEocdOffset(view, zipBytes.byteLength);

  if (eocdOffset === -1) {
    throw new Error("Invalid or truncated ZIP archive (End of Central Directory record not found).");
  }

  const diskNumber = view.getUint16(eocdOffset + 4, true);
  const cdDisk = view.getUint16(eocdOffset + 6, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  const warnings: string[] = [];
  const isZip64 =
    totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff;

  if (diskNumber !== 0 || cdDisk !== 0) {
    throw new Error("Multi-disk ZIP archives are not supported.");
  }

  if (isZip64) {
    throw new Error("ZIP64 archives are not supported by the current browser inspector.");
  }

  if (totalEntries > limits.maxEntries) {
    throw new Error(
      `Archive contains ${totalEntries} entries, exceeding the safety limit of ${limits.maxEntries}.`
    );
  }

  if (cdOffset + cdSize > eocdOffset) {
    throw new Error("Corrupted ZIP archive: Central Directory extends beyond End of Central Directory.");
  }

  const entries: ZipEntryInfo[] = [];
  const seenPaths = new Set<string>();
  let totalCompressedBytes = 0;
  let totalDeclaredUncompressedBytes = 0;
  let hasEncryptedEntries = false;
  let hasUnsafeEntries = false;
  let hasSymlinks = false;

  let cursor = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > eocdOffset) {
      throw new Error("Corrupted ZIP archive: truncated Central Directory header.");
    }

    const sig = view.getUint32(cursor, true);
    if (sig !== CD_SIGNATURE) {
      throw new Error(`Corrupted ZIP archive: invalid Central Directory signature at entry ${i}.`);
    }

    const versionMadeBy = view.getUint16(cursor + 4, true);
    const flags = view.getUint16(cursor + 8, true);
    const compressionMethod = view.getUint16(cursor + 10, true);
    const crc32 = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const externalAttrs = view.getUint32(cursor + 38, true);

    const recordEnd = cursor + 46 + nameLen + extraLen + commentLen;
    if (recordEnd > eocdOffset) {
      throw new Error(`Corrupted ZIP archive: entry ${i} metadata exceeds Central Directory bounds.`);
    }

    const nameBytes = zipBytes.subarray(cursor + 46, cursor + 46 + nameLen);
    const isUtf8 = (flags & 0x0800) !== 0;
    const rawName = decodeEntryName(nameBytes, isUtf8);
    const isEncrypted = (flags & 0x0001) !== 0;

    // Unix creator OS (3) stores POSIX mode bits in upper 16 bits of external file attributes.
    const creatorOs = versionMadeBy >>> 8;
    const posixMode = externalAttrs >>> 16;
    const isSymlink = creatorOs === 3 && (posixMode & 0o170000) === 0o120000;

    const pathCheck = sanitizeArchivePath(rawName);
    const isDuplicate = pathCheck.safe && !pathCheck.isDirectory && seenPaths.has(pathCheck.path);
    if (pathCheck.safe && !pathCheck.isDirectory) {
      seenPaths.add(pathCheck.path);
    }

    if (isEncrypted) hasEncryptedEntries = true;
    if (!pathCheck.safe) hasUnsafeEntries = true;
    if (isSymlink) hasSymlinks = true;

    totalCompressedBytes += compressedSize;
    totalDeclaredUncompressedBytes += uncompressedSize;

    const entryInfo: ZipEntryInfo = {
      rawName,
      path: pathCheck.safe ? pathCheck.path : rawName,
      isDirectory: pathCheck.isDirectory,
      isEncrypted,
      isSymlink,
      isSafe: pathCheck.safe,
      ...(pathCheck.reason ? { unsafeReason: pathCheck.reason } : {}),
      isDuplicate,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      crc32,
    };

    entries.push(entryInfo);
    cursor = recordEnd;
  }

  if (hasEncryptedEntries) {
    warnings.push("Archive contains encrypted entries. Password decryption is not supported by fflate.");
  }
  if (hasUnsafeEntries) {
    warnings.push("Archive contains unsafe paths (traversal, absolute, or control characters) that will be blocked.");
  }
  if (hasSymlinks) {
    warnings.push("Archive contains POSIX symlink entries that will be skipped for security.");
  }

  return {
    entries,
    entryCount: entries.length,
    totalCompressedBytes,
    totalDeclaredUncompressedBytes,
    hasEncryptedEntries,
    hasUnsafeEntries,
    hasSymlinks,
    isZip64,
    warnings,
  };
}

/**
 * Streams ZIP extraction with active zip-slip, duplicate-path, encryption, symlink,
 * entry-count, size, and real-time expansion-ratio bomb protections.
 */
export function extractZipWithLimits(
  zipBytes: Uint8Array,
  options?: ZipExtractOptions,
  onProgress?: (progress: { percent: number; message: string }) => void
): ZipExtractResult {
  const limits = mergeLimits(options?.limits);
  const inspected = inspectZipEntries(zipBytes, limits);

  const selectedSet = options?.selectedPaths
    ? new Set(
        options.selectedPaths
          .map((p) => sanitizeArchivePath(p))
          .filter((r) => r.safe)
          .map((r) => r.path)
      )
    : null;

  const entryMetaByRaw = new Map<string, ZipEntryInfo>();
  for (const entry of inspected.entries) {
    entryMetaByRaw.set(entry.rawName, entry);
  }

  const files: ZipExtractedFile[] = [];
  const skipped: ZipSkippedEntry[] = [];
  const extractedPaths = new Set<string>();
  const warnings = [...inspected.warnings];

  let totalExtractedBytes = 0;
  let fatalError: Error | null = null;
  let processedEntries = 0;
  const totalTargetEntries = inspected.entries.filter((e) => !e.isDirectory).length;

  const unzipper = new Unzip((file) => {
    if (fatalError) {
      file.terminate();
      return;
    }

    const meta = entryMetaByRaw.get(file.name);
    const pathCheck = sanitizeArchivePath(file.name);

    if (pathCheck.isDirectory) {
      file.terminate();
      return;
    }

    if (!pathCheck.safe) {
      skipped.push({ path: file.name, reason: pathCheck.reason || "Unsafe archive path" });
      file.terminate();
      return;
    }

    if (selectedSet && !selectedSet.has(pathCheck.path)) {
      file.terminate();
      return;
    }

    if (extractedPaths.has(pathCheck.path)) {
      skipped.push({ path: pathCheck.path, reason: "Duplicate entry path skipped" });
      file.terminate();
      return;
    }

    if (meta?.isEncrypted) {
      skipped.push({ path: pathCheck.path, reason: "Encrypted entry is not supported" });
      file.terminate();
      return;
    }

    if (meta?.isSymlink) {
      skipped.push({ path: pathCheck.path, reason: "Symbolic link skipped for security" });
      file.terminate();
      return;
    }

    if (file.compression !== 0 && file.compression !== 8) {
      skipped.push({
        path: pathCheck.path,
        reason: `Unsupported compression method (${file.compression})`,
      });
      file.terminate();
      return;
    }

    const compressedBasis = meta?.compressedSize ?? file.size ?? 0;
    const chunks: Uint8Array[] = [];
    let entryBytes = 0;

    file.ondata = (err, data, final) => {
      if (fatalError) {
        file.terminate();
        return;
      }

      if (err) {
        skipped.push({ path: pathCheck.path, reason: `Decompression failed: ${err.message}` });
        file.terminate();
        return;
      }

      if (data && data.byteLength > 0) {
        entryBytes += data.byteLength;
        totalExtractedBytes += data.byteLength;

        if (entryBytes > limits.maxSingleFileBytes) {
          fatalError = new Error(
            `Archive entry "${pathCheck.path}" exceeded max single file limit (${limits.maxSingleFileBytes} bytes).`
          );
          file.terminate();
          return;
        }

        if (totalExtractedBytes > limits.maxTotalBytes) {
          fatalError = new Error(
            `Archive exceeded max total extracted size limit (${limits.maxTotalBytes} bytes).`
          );
          file.terminate();
          return;
        }

        if (entryBytes >= limits.minBytesForRatioCheck) {
          const ratio = compressedBasis > 0 ? entryBytes / compressedBasis : Infinity;
          if (ratio > limits.maxExpansionRatio) {
            fatalError = new Error(
              `Potential zip bomb detected in "${pathCheck.path}" (expansion ratio exceeded ${limits.maxExpansionRatio}:1).`
            );
            file.terminate();
            return;
          }
        }

        chunks.push(data.slice());
      }

      if (final) {
        const merged = new Uint8Array(entryBytes);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        extractedPaths.add(pathCheck.path);
        const extracted: ZipExtractedFile = {
          path: pathCheck.path,
          data: merged,
          size: merged.byteLength,
          ...(meta ? { crc32: meta.crc32 } : {}),
        };
        files.push(extracted);
        processedEntries++;
        if (onProgress && totalTargetEntries > 0) {
          onProgress({
            percent: Math.min(100, Math.round((processedEntries / totalTargetEntries) * 100)),
            message: `Extracted ${pathCheck.path}`,
          });
        }
      }
    };

    file.start();
  });

  unzipper.register(UnzipPassThrough);
  unzipper.register(UnzipInflate);

  for (let offset = 0; offset < zipBytes.byteLength; offset += PUSH_CHUNK_SIZE) {
    if (fatalError) break;
    const end = Math.min(offset + PUSH_CHUNK_SIZE, zipBytes.byteLength);
    const isFinal = end === zipBytes.byteLength;
    unzipper.push(zipBytes.subarray(offset, end), isFinal);
  }

  if (fatalError) {
    throw fatalError;
  }

  return {
    files,
    skipped,
    totalExtractedBytes,
    warnings,
  };
}
