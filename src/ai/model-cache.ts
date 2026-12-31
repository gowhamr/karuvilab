/**
 * KaruviLab (KV) Local AI Engine - IndexedDB Model Cache
 * Download models once, cache locally in IDB, offline forever (Rule P-09, Rule P-18)
 */

import { openDB, IDBPDatabase } from 'idb';
import { logger } from '../lib/logger';
import type { ModelPrecision } from './types';

const DB_NAME = 'kv-ai-models-v1';
const DB_VERSION = 3;
const LEGACY_STORE_NAME = 'models';
const VARIANT_STORE_NAME = 'model-variants';
const META_STORE_NAME = 'model-meta';
const MODEL_ID_INDEX = 'byModelId';
const DEFAULT_PRECISION: ModelPrecision = 'fp32';
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;
const CACHE_KEY_REGEX = /^(.+):(fp32|fp16|int8):([^:]+)$/;

export interface CachedModelRecord {
  cacheKey?: string;
  modelId: string;
  version: string;
  precision?: ModelPrecision;
  buffer: ArrayBuffer;
  cachedAt: number;
  lastAccessedAt?: number;
  sha256?: string;
}

interface CachedModelMetaRecord {
  cacheKey: string;
  modelId: string;
  version: string;
  precision: ModelPrecision;
  byteLength: number;
  cachedAt: number;
  lastAccessedAt: number;
  sha256?: string;
  sourceStore?: typeof VARIANT_STORE_NAME | typeof LEGACY_STORE_NAME;
}

export interface CachedModelMetadata {
  modelId: string;
  version: string;
  precision?: ModelPrecision;
  byteLength: number;
  cachedAt: number;
  lastAccessedAt?: number;
  sha256?: string;
}

export function buildModelCacheKey(
  modelId: string,
  precision: ModelPrecision = DEFAULT_PRECISION,
  version = '1.0'
): string {
  return `${modelId}:${precision}:${version}`;
}

function parseModelIdFromCacheKey(key: string): string {
  const match = CACHE_KEY_REGEX.exec(key);
  return match?.[1] ?? key;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

export function resetModelCacheForTests(): void {
  dbPromise = null;
}

function getDb(): Promise<IDBPDatabase> {
  if (typeof globalThis.indexedDB === 'undefined' || globalThis.indexedDB === null) {
    return Promise.reject(new Error('IndexedDB is not available in current runtime'));
  }
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 2 && !db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
          const variantStore = db.createObjectStore(VARIANT_STORE_NAME, { keyPath: 'cacheKey' });
          variantStore.createIndex(MODEL_ID_INDEX, 'modelId', { unique: false });
        }
        if (oldVersion < 3 && !db.objectStoreNames.contains(META_STORE_NAME)) {
          const metaStore = db.createObjectStore(META_STORE_NAME, { keyPath: 'cacheKey' });
          metaStore.createIndex(MODEL_ID_INDEX, 'modelId', { unique: false });
        }
      }
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

function getDefaultMaxCacheSize(): number {
  const nav = typeof globalThis !== 'undefined' ? (globalThis as { navigator?: Navigator & { deviceMemory?: number } }).navigator : undefined;
  if (!nav) return 500 * 1024 * 1024; // Fallback when navigator is unavailable

  // Use deviceMemory if available (Chrome/Edge only)
  const memory = nav.deviceMemory;
  if (typeof memory === 'number') {
    return memory >= 8 ? 1.5 * 1024 * 1024 * 1024 : 500 * 1024 * 1024;
  }

  // Fallback to userAgent mobile check
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(nav.userAgent || '');
  return isMobile ? 500 * 1024 * 1024 : 1.5 * 1024 * 1024 * 1024;
}

async function readRecordForPrecision(
  db: IDBPDatabase,
  modelId: string,
  version: string,
  precision: ModelPrecision = DEFAULT_PRECISION
): Promise<CachedModelRecord | null> {
  if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
    const cacheKey = buildModelCacheKey(modelId, precision, version);
    const variantRecord = (await db.get(VARIANT_STORE_NAME, cacheKey)) as CachedModelRecord | undefined;
    if (variantRecord && variantRecord.version === version && variantRecord.buffer) {
      return {
        ...variantRecord,
        precision: variantRecord.precision ?? precision,
      };
    }
  }

  // Backward compatibility: v1 records stored in LEGACY_STORE_NAME ('models') are FP32
  if (precision === DEFAULT_PRECISION && db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
    const legacyRecord = (await db.get(LEGACY_STORE_NAME, modelId)) as CachedModelRecord | undefined;
    if (
      legacyRecord &&
      legacyRecord.version === version &&
      legacyRecord.buffer &&
      (!legacyRecord.precision || legacyRecord.precision === DEFAULT_PRECISION)
    ) {
      return {
        ...legacyRecord,
        precision: DEFAULT_PRECISION,
      };
    }
  }

  return null;
}

async function writeMetaRecord(
  db: IDBPDatabase,
  meta: CachedModelMetaRecord
): Promise<void> {
  if (!db.objectStoreNames.contains(META_STORE_NAME)) return;
  await db.put(META_STORE_NAME, meta);
}

function toPublicMetadata(meta: CachedModelMetaRecord): CachedModelMetadata {
  return {
    modelId: meta.modelId,
    version: meta.version,
    precision: meta.precision,
    byteLength: meta.byteLength,
    cachedAt: meta.cachedAt,
    lastAccessedAt: meta.lastAccessedAt,
    ...(meta.sha256 !== undefined ? { sha256: meta.sha256 } : {}),
  };
}

function buildMetaFromRecord(
  record: CachedModelRecord,
  sourceStore: typeof VARIANT_STORE_NAME | typeof LEGACY_STORE_NAME,
  fallbackPrecision: ModelPrecision = DEFAULT_PRECISION
): CachedModelMetaRecord {
  const precision = record.precision ?? fallbackPrecision;
  const cacheKey =
    sourceStore === VARIANT_STORE_NAME
      ? record.cacheKey || buildModelCacheKey(record.modelId, precision, record.version)
      : buildModelCacheKey(record.modelId, precision, record.version);
  const lastAccessedAt = record.lastAccessedAt ?? record.cachedAt ?? 0;
  return {
    cacheKey,
    modelId: record.modelId,
    version: record.version,
    precision,
    byteLength: record.buffer?.byteLength || 0,
    cachedAt: record.cachedAt || 0,
    lastAccessedAt,
    ...(record.sha256 !== undefined ? { sha256: record.sha256 } : {}),
    sourceStore,
  };
}

/**
 * Ensures pre-v3 records in `model-variants` / `models` have lightweight entries in `model-meta`.
 * Fetches keys first and inspects only unindexed records one at a time so multiple full
 * ArrayBuffers are never materialized in JS heap concurrently (PERF-05).
 */
async function ensureMetaBackfilled(db: IDBPDatabase): Promise<CachedModelMetaRecord[]> {
  if (!db.objectStoreNames.contains(META_STORE_NAME)) return [];

  const existingMeta = ((await db.getAll(META_STORE_NAME)) as CachedModelMetaRecord[]) || [];
  const indexedVariantKeys = new Set<string>();
  const indexedLegacyKeys = new Set<string>();
  for (const meta of existingMeta) {
    if (meta.sourceStore === LEGACY_STORE_NAME) {
      indexedLegacyKeys.add(meta.modelId);
    } else {
      indexedVariantKeys.add(meta.cacheKey);
    }
  }

  const allMeta = [...existingMeta];

  if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
    const variantKeys = await db.getAllKeys(VARIANT_STORE_NAME);
    for (const rawKey of variantKeys) {
      const keyStr = String(rawKey);
      if (indexedVariantKeys.has(keyStr)) continue;
      const record = (await db.get(VARIANT_STORE_NAME, keyStr)) as CachedModelRecord | undefined;
      if (!record) continue;
      const meta = buildMetaFromRecord(record, VARIANT_STORE_NAME);
      meta.cacheKey = keyStr;
      await writeMetaRecord(db, meta);
      allMeta.push(meta);
      indexedVariantKeys.add(keyStr);
    }
  }

  if (db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
    const legacyKeys = await db.getAllKeys(LEGACY_STORE_NAME);
    for (const rawKey of legacyKeys) {
      const modelId = String(rawKey);
      if (indexedLegacyKeys.has(modelId)) continue;
      const record = (await db.get(LEGACY_STORE_NAME, modelId)) as CachedModelRecord | undefined;
      if (!record) continue;
      const meta = buildMetaFromRecord(record, LEGACY_STORE_NAME, DEFAULT_PRECISION);
      const alreadyIndexedInVariants = allMeta.some(
        (m) => m.sourceStore === VARIANT_STORE_NAME && m.cacheKey === meta.cacheKey
      );
      if (alreadyIndexedInVariants) continue;
      await writeMetaRecord(db, meta);
      allMeta.push(meta);
      indexedLegacyKeys.add(modelId);
    }
  }

  return allMeta;
}

/**
 * Automatically evict least-recently-used models if cache size (plus optional incomingBytes) exceeds limit.
 * Reads only lightweight metadata from `model-meta` instead of loading all model ArrayBuffers into heap.
 */
export async function evictLruModelCache(
  maxStorageBytes?: number,
  incomingBytes: number = 0
): Promise<number> {
  const limit = maxStorageBytes || getDefaultMaxCacheSize();
  const safeIncoming = Math.max(0, incomingBytes);
  try {
    const db = await getDb();
    const entries = await ensureMetaBackfilled(db);

    if (entries.length === 0) return 0;

    let totalBytes = entries.reduce((acc, entry) => acc + (entry.byteLength || 0), 0);
    if (totalBytes + safeIncoming <= limit) return 0;

    // Sort by lastAccessedAt or cachedAt ascending (oldest first)
    entries.sort((a, b) => {
      const timeA = a.lastAccessedAt || a.cachedAt || 0;
      const timeB = b.lastAccessedAt || b.cachedAt || 0;
      return timeA - timeB;
    });

    let evictedCount = 0;
    for (const entry of entries) {
      if (totalBytes + safeIncoming <= limit) break;
      if (entry.sourceStore === LEGACY_STORE_NAME) {
        if (db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
          await db.delete(LEGACY_STORE_NAME, entry.modelId);
        }
      } else if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
        await db.delete(VARIANT_STORE_NAME, entry.cacheKey);
      }
      if (db.objectStoreNames.contains(META_STORE_NAME)) {
        await db.delete(META_STORE_NAME, entry.cacheKey);
      }
      totalBytes -= entry.byteLength || 0;
      evictedCount++;
    }
    return evictedCount;
  } catch (err) {
    logger.warn('[AI ModelCache] Failed to evict LRU model cache', { error: err });
    return 0;
  }
}

/**
 * Returns lightweight metadata for all cached model entries without loading ArrayBuffers.
 */
export async function getAllCachedModelMetadata(): Promise<CachedModelMetadata[]> {
  try {
    const db = await getDb();
    const entries = await ensureMetaBackfilled(db);
    return entries.map(toPublicMetadata);
  } catch (err) {
    logger.warn('[AI ModelCache] Failed to list cached model metadata', { error: err });
    return [];
  }
}

/**
 * Metadata-only cache lookup for UI status badges.
 * Reads `model-meta` first so callers never materialize full model ArrayBuffers on the main thread.
 * Does NOT return buffer bytes and MUST NOT be treated as proof of cached buffer integrity.
 */
export async function getCachedModelMetadata(
  modelId: string,
  version: string,
  precision: ModelPrecision = DEFAULT_PRECISION
): Promise<CachedModelMetadata | null> {
  try {
    const db = await getDb();
    const cacheKey = buildModelCacheKey(modelId, precision, version);

    if (db.objectStoreNames.contains(META_STORE_NAME)) {
      const meta = (await db.get(META_STORE_NAME, cacheKey)) as CachedModelMetaRecord | undefined;
      if (meta && meta.version === version && meta.precision === precision) {
        return toPublicMetadata(meta);
      }
    }

    // Fallback for pre-v3 records not yet mirrored into `model-meta`
    const record = await readRecordForPrecision(db, modelId, version, precision);
    if (record) {
      const sourceStore =
        db.objectStoreNames.contains(VARIANT_STORE_NAME) &&
        (await db.get(VARIANT_STORE_NAME, cacheKey)) !== undefined
          ? VARIANT_STORE_NAME
          : LEGACY_STORE_NAME;
      const meta = buildMetaFromRecord(record, sourceStore, precision);
      await writeMetaRecord(db, meta);
      return toPublicMetadata(meta);
    }
    return null;
  } catch (err) {
    logger.warn(`[AI ModelCache] Failed to read metadata for model ${modelId}`, { error: err });
    return null;
  }
}

/**
 * Convenience metadata check for UI status display.
 * When expectedSha256 is supplied, requires a valid 64-hex match on stored metadata,
 * without treating metadata alone as cryptographic proof of the stored ArrayBuffer.
 */
export async function hasCachedModelMetadata(
  modelId: string,
  version: string,
  expectedSha256?: string,
  precision: ModelPrecision = DEFAULT_PRECISION
): Promise<boolean> {
  const meta = await getCachedModelMetadata(modelId, version, precision);
  if (!meta) return false;
  if (expectedSha256 !== undefined) {
    if (!SHA256_HEX_REGEX.test(expectedSha256) || !meta.sha256) {
      return false;
    }
    return meta.sha256.toLowerCase() === expectedSha256.toLowerCase();
  }
  return true;
}

export async function getCachedModel(
  modelId: string,
  version: string,
  precision: ModelPrecision = DEFAULT_PRECISION
): Promise<ArrayBuffer | null> {
  try {
    const db = await getDb();
    const record = await readRecordForPrecision(db, modelId, version, precision);
    if (!record) return null;

    // Update LRU timestamp in metadata-only store without rewriting the large ArrayBuffer
    if (db.objectStoreNames.contains(META_STORE_NAME)) {
      const cacheKey = buildModelCacheKey(modelId, precision, version);
      const existingMeta = (await db.get(META_STORE_NAME, cacheKey)) as CachedModelMetaRecord | undefined;
      const now = Date.now();
      if (existingMeta) {
        await writeMetaRecord(db, { ...existingMeta, lastAccessedAt: now });
      } else {
        const sourceStore =
          db.objectStoreNames.contains(VARIANT_STORE_NAME) &&
          (await db.get(VARIANT_STORE_NAME, cacheKey)) !== undefined
            ? VARIANT_STORE_NAME
            : LEGACY_STORE_NAME;
        await writeMetaRecord(db, {
          ...buildMetaFromRecord(record, sourceStore, precision),
          lastAccessedAt: now,
        });
      }
    }

    return record.buffer;
  } catch (err) {
    logger.warn(`[AI ModelCache] Failed to read model ${modelId} from IndexedDB`, { error: err });
    return null;
  }
}

export async function saveCachedModel(
  modelId: string,
  version: string,
  buffer: ArrayBuffer,
  maxStorageBytes?: number,
  sha256?: string,
  precision: ModelPrecision = DEFAULT_PRECISION
): Promise<void> {
  try {
    const limit = maxStorageBytes || getDefaultMaxCacheSize();
    const db = await getDb();
    const cacheKey = buildModelCacheKey(modelId, precision, version);
    let replacingBytes = 0;
    if (db.objectStoreNames.contains(META_STORE_NAME)) {
      const existingMeta = (await db.get(META_STORE_NAME, cacheKey)) as CachedModelMetaRecord | undefined;
      if (existingMeta) replacingBytes = existingMeta.byteLength || 0;
    }

    await evictLruModelCache(limit, Math.max(0, buffer.byteLength - replacingBytes));
    const now = Date.now();
    const record: CachedModelRecord = {
      cacheKey,
      modelId,
      version,
      precision,
      buffer,
      cachedAt: now,
      lastAccessedAt: now,
      ...(sha256 ? { sha256 } : {}),
    };

    if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
      await db.put(VARIANT_STORE_NAME, record);
      if (precision === DEFAULT_PRECISION && db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        await db.delete(LEGACY_STORE_NAME, modelId);
      }
      await writeMetaRecord(db, buildMetaFromRecord(record, VARIANT_STORE_NAME, precision));
    } else if (db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
      await db.put(LEGACY_STORE_NAME, record);
      await writeMetaRecord(db, buildMetaFromRecord(record, LEGACY_STORE_NAME, precision));
    }
  } catch (err) {
    logger.warn(`[AI ModelCache] Failed to cache model ${modelId} in IndexedDB`, { error: err });
  }
}

export async function clearModelCache(
  modelId?: string,
  precision?: ModelPrecision,
  version?: string
): Promise<void> {
  try {
    const db = await getDb();
    if (!modelId) {
      if (db.objectStoreNames.contains(META_STORE_NAME)) {
        await db.clear(META_STORE_NAME);
      }
      if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
        await db.clear(VARIANT_STORE_NAME);
      }
      if (db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        await db.clear(LEGACY_STORE_NAME);
      }
      return;
    }

    if (precision && version) {
      const targetKey = buildModelCacheKey(modelId, precision, version);
      if (db.objectStoreNames.contains(META_STORE_NAME)) {
        await db.delete(META_STORE_NAME, targetKey);
      }
      if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
        await db.delete(VARIANT_STORE_NAME, targetKey);
      }
      if (precision === DEFAULT_PRECISION && db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        const legacyRecord = (await db.get(LEGACY_STORE_NAME, modelId)) as CachedModelRecord | undefined;
        if (legacyRecord && legacyRecord.version === version) {
          await db.delete(LEGACY_STORE_NAME, modelId);
        }
      }
      return;
    }

    const deleteMatchingKeys = async (storeName: string) => {
      if (!db.objectStoreNames.contains(storeName)) return;
      const keys = await db.getAllKeys(storeName);
      for (const rawKey of keys) {
        const keyStr = String(rawKey);
        const match = CACHE_KEY_REGEX.exec(keyStr);
        const matchesModel = match ? match[1] === modelId : keyStr === modelId;
        const matchesPrecision = !precision || (match ? match[2] === precision : precision === DEFAULT_PRECISION);
        if (matchesModel && matchesPrecision) {
          await db.delete(storeName, keyStr);
        }
      }
    };

    await deleteMatchingKeys(META_STORE_NAME);
    await deleteMatchingKeys(VARIANT_STORE_NAME);

    if ((!precision || precision === DEFAULT_PRECISION) && db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
      await db.delete(LEGACY_STORE_NAME, modelId);
    }
  } catch (err) {
    logger.warn('[AI ModelCache] Failed to clear model cache', { error: err });
  }
}

export async function getAllCachedModelIds(): Promise<string[]> {
  try {
    const db = await getDb();
    const ids = new Set<string>();

    if (db.objectStoreNames.contains(META_STORE_NAME)) {
      const metaKeys = await db.getAllKeys(META_STORE_NAME);
      for (const key of metaKeys) {
        ids.add(parseModelIdFromCacheKey(String(key)));
      }
    }

    if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
      const variantKeys = await db.getAllKeys(VARIANT_STORE_NAME);
      for (const key of variantKeys) {
        ids.add(parseModelIdFromCacheKey(String(key)));
      }
    }

    if (db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
      const legacyKeys = await db.getAllKeys(LEGACY_STORE_NAME);
      for (const key of legacyKeys) {
        ids.add(parseModelIdFromCacheKey(String(key)));
      }
    }

    return Array.from(ids);
  } catch {
    return [];
  }
}
