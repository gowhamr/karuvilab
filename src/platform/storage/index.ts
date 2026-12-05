import { IStorageAdapter } from '../types';
import { isTauri } from '../detection';
import { invokeCommand } from '../ipc';
import { idbStorage } from '@/src/store/idb-storage';
import { logger } from '@/src/lib/logger';

/**
 * Browser storage adapter backed by IndexedDB.
 */
export class BrowserStorageAdapter implements IStorageAdapter {
  async getItem(key: string): Promise<string | null> {
    return idbStorage.getItem(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    return idbStorage.setItem(key, value);
  }

  async removeItem(key: string): Promise<void> {
    return idbStorage.removeItem(key);
  }

  async clear(): Promise<void> {
    // Clear legacy localStorage backup as well
    if (typeof window !== 'undefined') {
      try {
        localStorage.clear();
      } catch {
        // Ignored
      }
    }
  }

  async keys(): Promise<string[]> {
    if (typeof window === 'undefined') return [];
    try {
      return Object.keys(localStorage);
    } catch {
      return [];
    }
  }
}

/**
 * Native storage adapter backed by Tauri's Rust storage manager.
 * Persists to <app_data_dir>/storage.json on desktop/mobile.
 */
export class NativeStorageAdapter implements IStorageAdapter {
  async getItem(key: string): Promise<string | null> {
    try {
      const res = await invokeCommand<string | null>('storage_get', { key });
      if (res !== null) return res;
      // Fallback to idbStorage if key was saved earlier
      return await idbStorage.getItem(key);
    } catch (err) {
      logger.warn('[NativeStorage] get failed, falling back to IDB:', { action: `get:${key}`, error: err });
      return idbStorage.getItem(key);
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    try {
      await invokeCommand<void>('storage_set', { key, value });
    } catch (err) {
      logger.warn('[NativeStorage] set failed, falling back to IDB:', { action: `set:${key}`, error: err });
      await idbStorage.setItem(key, value);
    }
  }

  async removeItem(key: string): Promise<void> {
    try {
      await invokeCommand<void>('storage_remove', { key });
    } catch (err) {
      logger.warn('[NativeStorage] remove failed, falling back to IDB:', { action: `remove:${key}`, error: err });
      await idbStorage.removeItem(key);
    }
  }

  async clear(): Promise<void> {
    try {
      await invokeCommand<void>('storage_clear', {});
    } catch (err) {
      logger.warn('[NativeStorage] clear failed:', { error: err });
    }
  }

  async keys(): Promise<string[]> {
    try {
      const res = await invokeCommand<string[]>('storage_keys', {});
      return res || [];
    } catch (err) {
      logger.warn('[NativeStorage] keys failed, falling back to empty list:', { error: err });
      return [];
    }
  }
}

// Singletons
const browserAdapter = new BrowserStorageAdapter();
const nativeAdapter = new NativeStorageAdapter();

/**
 * Returns the appropriate storage adapter based on runtime environment.
 */
export function getStorageAdapter(): IStorageAdapter {
  return isTauri() ? nativeAdapter : browserAdapter;
}
