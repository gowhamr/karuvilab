/**
 * KaruviLab (KV) Local AI Engine - IndexedDB Model Cache
 * Download models once, cache locally in IDB, offline forever (Rule P-09, Rule P-18)
 */
import { openDB } from 'idb';
import { logger } from '../lib/logger';
const DB_NAME = 'kv-ai-models-v1';
const DB_VERSION = 1;
const STORE_NAME = 'models';
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;
let dbPromise = null;
function getDb() {
    if (typeof window === 'undefined') {
        return Promise.reject(new Error('IndexedDB is not available on server side'));
    }
    if (!dbPromise) {
        dbPromise = openDB(DB_NAME, DB_VERSION, {
            upgrade(db) {
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: 'modelId' });
                }
            }
        });
    }
    return dbPromise;
}
function getDefaultMaxCacheSize() {
    if (typeof navigator === 'undefined')
        return 500 * 1024 * 1024; // SSR fallback
    // Use deviceMemory if available (Chrome/Edge only)
    const memory = navigator.deviceMemory;
    if (typeof memory === 'number') {
        return memory >= 8 ? 1.5 * 1024 * 1024 * 1024 : 500 * 1024 * 1024;
    }
    // Fallback to userAgent mobile check
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    return isMobile ? 500 * 1024 * 1024 : 1.5 * 1024 * 1024 * 1024;
}
/**
 * Automatically evict least-recently-used models if cache size exceeds limit
 */
export async function evictLruModelCache(maxStorageBytes) {
    const limit = maxStorageBytes || getDefaultMaxCacheSize();
    try {
        const db = await getDb();
        const records = (await db.getAll(STORE_NAME));
        if (!records || records.length === 0)
            return 0;
        let totalBytes = records.reduce((acc, r) => acc + (r.buffer?.byteLength || 0), 0);
        if (totalBytes <= limit)
            return 0;
        // Sort by lastAccessedAt or cachedAt ascending (oldest first)
        const sorted = records.sort((a, b) => {
            const timeA = a.lastAccessedAt || a.cachedAt || 0;
            const timeB = b.lastAccessedAt || b.cachedAt || 0;
            return timeA - timeB;
        });
        let evictedCount = 0;
        for (const record of sorted) {
            if (totalBytes <= limit)
                break;
            await db.delete(STORE_NAME, record.modelId);
            totalBytes -= (record.buffer?.byteLength || 0);
            evictedCount++;
        }
        return evictedCount;
    }
    catch (err) {
        logger.warn('[AI ModelCache] Failed to evict LRU model cache', { error: err });
        return 0;
    }
}
/**
 * Metadata-only cache lookup for UI status badges.
 * Does NOT return buffer bytes and MUST NOT be treated as proof of cached buffer integrity.
 */
export async function getCachedModelMetadata(modelId, version) {
    try {
        const db = await getDb();
        const record = (await db.get(STORE_NAME, modelId));
        if (record && record.version === version && record.buffer) {
            return {
                modelId: record.modelId,
                version: record.version,
                byteLength: record.buffer.byteLength,
                cachedAt: record.cachedAt,
                ...(record.lastAccessedAt !== undefined ? { lastAccessedAt: record.lastAccessedAt } : {}),
                ...(record.sha256 !== undefined ? { sha256: record.sha256 } : {}),
            };
        }
        return null;
    }
    catch (err) {
        logger.warn(`[AI ModelCache] Failed to read metadata for model ${modelId}`, { error: err });
        return null;
    }
}
/**
 * Convenience metadata check for UI status display.
 * When expectedSha256 is supplied, requires a valid 64-hex match on stored metadata,
 * without treating metadata alone as cryptographic proof of the stored ArrayBuffer.
 */
export async function hasCachedModelMetadata(modelId, version, expectedSha256) {
    const meta = await getCachedModelMetadata(modelId, version);
    if (!meta)
        return false;
    if (expectedSha256 !== undefined) {
        if (!SHA256_HEX_REGEX.test(expectedSha256) || !meta.sha256) {
            return false;
        }
        return meta.sha256.toLowerCase() === expectedSha256.toLowerCase();
    }
    return true;
}
export async function getCachedModel(modelId, version) {
    try {
        const db = await getDb();
        const record = (await db.get(STORE_NAME, modelId));
        if (record && record.version === version && record.buffer) {
            return record.buffer;
        }
        return null;
    }
    catch (err) {
        logger.warn(`[AI ModelCache] Failed to read model ${modelId} from IndexedDB`, { error: err });
        return null;
    }
}
export async function saveCachedModel(modelId, version, buffer, maxStorageBytes, sha256) {
    try {
        const limit = maxStorageBytes || getDefaultMaxCacheSize();
        await evictLruModelCache(limit);
        const db = await getDb();
        const record = {
            modelId,
            version,
            buffer,
            cachedAt: Date.now(),
            lastAccessedAt: Date.now(),
            ...(sha256 ? { sha256 } : {}),
        };
        await db.put(STORE_NAME, record);
    }
    catch (err) {
        logger.warn(`[AI ModelCache] Failed to cache model ${modelId} in IndexedDB`, { error: err });
    }
}
export async function clearModelCache(modelId) {
    try {
        const db = await getDb();
        if (modelId) {
            await db.delete(STORE_NAME, modelId);
        }
        else {
            await db.clear(STORE_NAME);
        }
    }
    catch (err) {
        logger.warn('[AI ModelCache] Failed to clear model cache', { error: err });
    }
}
export async function getAllCachedModelIds() {
    try {
        const db = await getDb();
        const keys = await db.getAllKeys(STORE_NAME);
        return keys.map(k => String(k));
    }
    catch {
        return [];
    }
}
