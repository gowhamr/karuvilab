import { openDB, type IDBPDatabase } from 'idb';
import { logger } from '../lib/logger';

const DB_NAME = 'karuvilab-storage';
const STORE_NAME = 'keyval';

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> | null {
  if (typeof window === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        db.createObjectStore(STORE_NAME);
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

const writeTimeouts = new Map<string, ReturnType<typeof setTimeout>>();
const pendingResolves = new Map<string, Array<() => void>>();

export const idbStorage = {
  getItem: async (key: string): Promise<string | null> => {
    const promise = getDb();
    if (!promise) return null;
    const db = await promise;
    let val = (await db.get(STORE_NAME, key)) || null;

    if (!val && typeof window !== 'undefined') {
      const legacyVal = localStorage.getItem(key);
      if (legacyVal) {
        val = legacyVal;
        await db.put(STORE_NAME, val, key);
        localStorage.removeItem(key);
        logger.info(`[idbStorage] Transparently migrated legacy key "${key}" from localStorage to IndexedDB.`);
      }
    }
    return val;
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (typeof window === 'undefined') return;
    
    if (writeTimeouts.has(key)) {
      clearTimeout(writeTimeouts.get(key)!);
    }
    
    return new Promise<void>((resolve) => {
      if (!pendingResolves.has(key)) {
        pendingResolves.set(key, []);
      }
      pendingResolves.get(key)!.push(resolve);
      
      writeTimeouts.set(key, setTimeout(async () => {
        try {
          const promise = getDb();
          if (promise) {
            const db = await promise;
            await db.put(STORE_NAME, value, key);
          }
        } catch (e) {
          logger.error('[idbStorage] Write error:', { error: e });
        } finally {
          writeTimeouts.delete(key);
          const resolves = pendingResolves.get(key) || [];
          pendingResolves.delete(key);
          resolves.forEach(res => res());
        }
      }, 500));
    });
  },
  removeItem: async (key: string): Promise<void> => {
    if (writeTimeouts.has(key)) {
      clearTimeout(writeTimeouts.get(key)!);
      writeTimeouts.delete(key);
    }
    const resolves = pendingResolves.get(key);
    if (resolves) {
      pendingResolves.delete(key);
      resolves.forEach((res) => res());
    }
    const promise = getDb();
    if (!promise) return;
    const db = await promise;
    await db.delete(STORE_NAME, key);
  },
};
