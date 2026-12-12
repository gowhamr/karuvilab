/**
 * KaruviLab (KV) Local AI Engine - IndexedDB Model Cache
 * Download models once, cache locally in IDB, offline forever (Rule P-09, Rule P-18)
 */

import { openDB, IDBPDatabase } from 'idb';
import { logger } from '../lib/logger';
import type { ModelPrecision } from './types';

const DB_NAME = 'kv-ai-models-v1';
const DB_VERSION = 2;
const LEGACY_STORE_NAME = 'models';
const VARIANT_STORE_NAME = 'model-variants';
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

/**
 * Automatically evict least-recently-used models if cache size exceeds limit
 */
export async function evictLruModelCache(maxStorageBytes?: number): Promise<number> {
  const limit = maxStorageBytes || getDefaultMaxCacheSize();
  try {
    const db = await getDb();
    const entries: Array<{ storeName: string; key: string; record: CachedModelRecord }> = [];

    if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
      const variantRecords = (await db.getAll(VARIANT_STORE_NAME)) as CachedModelRecord[];
      for (const record of variantRecords || []) {
        const key = record.cacheKey || buildModelCacheKey(record.modelId, record.precision ?? DEFAULT_PRECISION, record.version);
        entries.push({ storeName: VARIANT_STORE_NAME, key, record });
      }
    }

    if (db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
      const legacyRecords = (await db.getAll(LEGACY_STORE_NAME)) as CachedModelRecord[];
      for (const record of legacyRecords || []) {
        entries.push({ storeName: LEGACY_STORE_NAME, key: record.modelId, record });
      }
    }

    if (entries.length === 0) return 0;

    let totalBytes = entries.reduce((acc, entry) => acc + (entry.record.buffer?.byteLength || 0), 0);
    if (totalBytes <= limit) return 0;

    // Sort by lastAccessedAt or cachedAt ascending (oldest first)
    entries.sort((a, b) => {
      const timeA = a.record.lastAccessedAt || a.record.cachedAt || 0;
      const timeB = b.record.lastAccessedAt || b.record.cachedAt || 0;
      return timeA - timeB;
    });

    let evictedCount = 0;
    for (const entry of entries) {
      if (totalBytes <= limit) break;
      await db.delete(entry.storeName, entry.key);
      totalBytes -= (entry.record.buffer?.byteLength || 0);
      evictedCount++;
    }
    return evictedCount;
  } catch (err) {
    logger.warn('[AI ModelCache] Failed to evict LRU model cache', { error: err });
    return 0;
  }
}

/**
 * Metadata-only cache lookup for UI status badges.
 * Does NOT return buffer bytes and MUST NOT be treated as proof of cached buffer integrity.
 */
export async function getCachedModelMetadata(
  modelId: string,
  version: string,
  precision: ModelPrecision = DEFAULT_PRECISION
): Promise<CachedModelMetadata | null> {
  try {
    const db = await getDb();
    const record = await readRecordForPrecision(db, modelId, version, precision);
    if (record) {
      return {
        modelId: record.modelId,
        version: record.version,
        precision: record.precision ?? precision,
        byteLength: record.buffer.byteLength,
        cachedAt: record.cachedAt,
        ...(record.lastAccessedAt !== undefined ? { lastAccessedAt: record.lastAccessedAt } : {}),
        ...(record.sha256 !== undefined ? { sha256: record.sha256 } : {}),
      };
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
    return record ? record.buffer : null;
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
    await evictLruModelCache(limit);
    const db = await getDb();
    const now = Date.now();
    const cacheKey = buildModelCacheKey(modelId, precision, version);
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
    } else if (db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
      await db.put(LEGACY_STORE_NAME, record);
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
      if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
        await db.clear(VARIANT_STORE_NAME);
      }
      if (db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        await db.clear(LEGACY_STORE_NAME);
      }
      return;
    }

    if (precision && version) {
      if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
        await db.delete(VARIANT_STORE_NAME, buildModelCacheKey(modelId, precision, version));
      }
      if (precision === DEFAULT_PRECISION && db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        const legacyRecord = (await db.get(LEGACY_STORE_NAME, modelId)) as CachedModelRecord | undefined;
        if (legacyRecord && legacyRecord.version === version) {
          await db.delete(LEGACY_STORE_NAME, modelId);
        }
      }
      return;
    }

    if (db.objectStoreNames.contains(VARIANT_STORE_NAME)) {
      const keys = await db.getAllKeys(VARIANT_STORE_NAME);
      for (const rawKey of keys) {
        const keyStr = String(rawKey);
        const match = CACHE_KEY_REGEX.exec(keyStr);
        const matchesModel = match ? match[1] === modelId : keyStr === modelId;
        const matchesPrecision = !precision || (match ? match[2] === precision : precision === DEFAULT_PRECISION);
        if (matchesModel && matchesPrecision) {
          await db.delete(VARIANT_STORE_NAME, keyStr);
        }
      }
    }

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
