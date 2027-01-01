import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface KaruviDB extends DBSchema {
  'tool-states': {
    key: string;
    value: {
      toolId: string;
      state: Record<string, unknown>;
      updatedAt: number;
    };
  };
  'history': {
    key: number;
    value: {
      id?: number;
      toolId: string;
      label: string;
      data: Record<string, unknown>;
      timestamp: number;
    };
    indexes: { 'by-tool': string; 'by-date': number };
  };
  'preferences': {
    key: string;
    value: unknown;
  };
  'cached-files': {
    key: string;
    value: {
      id: string;
      name: string;
      type: string;
      data: Blob;
      timestamp: number;
    };
  };
  'emiScenarios': {
    key: string;
    value: {
      id: string;
      name: string;
      config: any;
      timestamp: number;
    };
  };
  'currency-rates': {
    key: string;
    value: {
      base: string;
      rates: Record<string, number>;
      timestamp: number;
      source: string;
      expiresAt: number;
    };
  };
  'calendar-events': {
    key: string;
    value: {
      id: string;
      title: string;
      description?: string;
      startDate: string;
      endDate: string;
      allDay: boolean;
      location?: string;
      color: string;
      recurrence?: any;
      reminderMinutes?: number;
      createdAt: number;
      updatedAt: number;
    };
    indexes: { 'by-start': string };
  };
  'notes': {
    key: string;
    value: {
      id: string;
      title: string;
      content: string;
      tags: string[];
      pinned: boolean;
      isArchived: boolean;
      isDeleted: boolean;
      isChecklist: boolean;
      checklistItems: { id: string; text: string; checked: boolean }[];
      createdAt: number;
      updatedAt: number;
      isEncrypted?: boolean;
      encryptedData?: string;
      folderId?: string | null;
    };
    indexes: { 'by-updated': number };
  };
  'notes-folders': {
    key: string;
    value: {
      id: string;
      name: string;
      parentId: string | null;
      color?: string;
      createdAt: number;
      updatedAt: number;
    };
  };
}

const DB_NAME = 'karuvilab-db';
const DB_VERSION = 6; // Incremented version

let dbPromise: Promise<IDBPDatabase<KaruviDB>> | null = null;

export const getDB = () => {
  if (typeof window === 'undefined') return null;
  
  if (!dbPromise) {
    dbPromise = openDB<KaruviDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          // Tool states (current inputs)
          db.createObjectStore('tool-states', { keyPath: 'toolId' });
          
          // History of calculations
          const historyStore = db.createObjectStore('history', { 
            keyPath: 'id', 
            autoIncrement: true 
          });
          historyStore.createIndex('by-tool', 'toolId');
          historyStore.createIndex('by-date', 'timestamp');
          
          // App preferences
          db.createObjectStore('preferences');
          
          // File storage for offline access to generated files
          db.createObjectStore('cached-files', { keyPath: 'id' });
        }

        if (oldVersion < 2) {
          db.createObjectStore('emiScenarios', { keyPath: 'id' });
        }

        if (oldVersion < 3) {
          db.createObjectStore('currency-rates', { keyPath: 'base' });
        }

        if (oldVersion < 4) {
          const calendarStore = db.createObjectStore('calendar-events', { keyPath: 'id' });
          calendarStore.createIndex('by-start', 'startDate');
        }

        if (oldVersion < 5) {
          const notesStore = db.createObjectStore('notes', { keyPath: 'id' });
          notesStore.createIndex('by-updated', 'updatedAt');
        }

        if (oldVersion < 6) {
          db.createObjectStore('notes-folders', { keyPath: 'id' });
        }
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
};

export async function saveNote(note: {
  id: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  isArchived: boolean;
  isDeleted: boolean;
  isChecklist: boolean;
  checklistItems: { id: string; text: string; checked: boolean }[];
  createdAt: number;
  updatedAt: number;
  isEncrypted?: boolean;
  encryptedData?: string;
  folderId?: string | null;
}) {
  const db = await getDB();
  if (!db) return;
  await db.put('notes', note);
}

export async function getNotes() {
  const db = await getDB();
  if (!db) return [];
  return db.getAll('notes');
}

export async function deleteNote(id: string) {
  const db = await getDB();
  if (!db) return;
  await db.delete('notes', id);
}

export async function saveFolder(folder: {
  id: string;
  name: string;
  parentId: string | null;
  color?: string;
  createdAt: number;
  updatedAt: number;
}) {
  const db = await getDB();
  if (!db) return;
  await db.put('notes-folders', folder);
}

export async function getFolders() {
  const db = await getDB();
  if (!db) return [];
  return db.getAll('notes-folders');
}

export async function deleteFolder(id: string) {
  const db = await getDB();
  if (!db) return;
  await db.delete('notes-folders', id);
}

export async function saveCalendarEvent(event: {
  id: string;
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  allDay: boolean;
  location?: string;
  color: string;
  recurrence?: any;
  reminderMinutes?: number;
  createdAt: number;
  updatedAt: number;
}) {
  const db = await getDB();
  if (!db) return;
  await db.put('calendar-events', event);
}

export async function getCalendarEvents() {
  const db = await getDB();
  if (!db) return [];
  return db.getAll('calendar-events');
}

export async function deleteCalendarEvent(id: string) {
  const db = await getDB();
  if (!db) return;
  await db.delete('calendar-events', id);
}

export async function saveCurrencyRates(data: {
  base: string;
  rates: Record<string, number>;
  timestamp: number;
  source: string;
  expiresAt: number;
}) {
  const db = await getDB();
  if (!db) return;
  await db.put('currency-rates', data);
}

export async function getCurrencyRates(base: string) {
  const db = await getDB();
  if (!db) return null;
  return db.get('currency-rates', base);
}

export async function clearExpiredCurrencyRates() {
  const db = await getDB();
  if (!db) return;
  const now = Date.now();
  const tx = db.transaction('currency-rates', 'readwrite');
  const store = tx.objectStore('currency-rates');
  let cursor = await store.openCursor();
  while (cursor) {
    // Prune if older than 72 hours (max stale duration)
    if (now - cursor.value.timestamp > 72 * 60 * 60 * 1000) {
      await cursor.delete();
    }
    cursor = await cursor.continue();
  }
  await tx.done;
}


export async function saveToolState(toolId: string, state: Record<string, unknown>) {
  const db = await getDB();
  if (!db) return;
  await db.put('tool-states', {
    toolId,
    state,
    updatedAt: Date.now(),
  });
}

export async function getToolState(toolId: string) {
  const db = await getDB();
  if (!db) return null;
  return db.get('tool-states', toolId);
}

export async function addToHistory(toolId: string, label: string, data: Record<string, unknown>) {
  const db = await getDB();
  if (!db) return;
  await db.add('history', {
    toolId,
    label,
    data,
    timestamp: Date.now(),
  });
}

export async function getHistory(toolId?: string, limit?: number) {
  const db = await getDB();
  if (!db) return [];
  if (toolId) {
    const items = await db.getAllFromIndex('history', 'by-tool', toolId);
    if (typeof limit === 'number' && limit > 0) {
      return items.sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
    }
    return items;
  }
  if (typeof limit === 'number' && limit > 0) {
    const tx = db.transaction('history', 'readonly');
    const index = tx.store.index('by-date');
    const results = [];
    let cursor = await index.openCursor(null, 'prev');
    while (cursor && results.length < limit) {
      results.push(cursor.value);
      cursor = await cursor.continue();
    }
    await tx.done;
    return results;
  }
  return db.getAll('history');
}

export async function setPreference(key: string, value: unknown) {
  const db = await getDB();
  if (!db) return;
  await db.put('preferences', value, key);
}

export async function getPreference(key: string) {
  const db = await getDB();
  if (!db) return null;
  return db.get('preferences', key);
}

/**
 * Storage Quota and Governance
 */
export async function getStorageStats() {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return { quota: 0, usage: 0, percent: 0 };
  }
  const estimate = await navigator.storage.estimate();
  const quota = estimate.quota || 0;
  const usage = estimate.usage || 0;
  return {
    quota,
    usage,
    percent: quota > 0 ? (usage / quota) * 100 : 0
  };
}

export async function clearOldCache(maxAgeMs: number = 7 * 24 * 60 * 60 * 1000) {
  const db = await getDB();
  if (!db) return;
  const cutoff = Date.now() - maxAgeMs;
  const tx = db.transaction(['cached-files', 'history'], 'readwrite');
  
  // Clear old cached files via cursor so Blobs are not all materialized in memory at once
  const fileStore = tx.objectStore('cached-files');
  let fileCursor = await fileStore.openCursor();
  while (fileCursor) {
    if (fileCursor.value.timestamp < cutoff) {
      await fileCursor.delete();
    }
    fileCursor = await fileCursor.continue();
  }

  // Clear old history via existing 'by-date' index key range instead of full getAll() scan
  const historyStore = tx.objectStore('history');
  const historyIndex = historyStore.index('by-date');
  const range = IDBKeyRange.upperBound(cutoff, maxAgeMs > 0);
  let historyCursor = await historyIndex.openCursor(range);
  while (historyCursor) {
    await historyCursor.delete();
    historyCursor = await historyCursor.continue();
  }

  await tx.done;
}

export async function clearAllHistory() {
  const db = await getDB();
  if (!db) return;
  await db.clear('history');
}

/**
 * Safe IndexedDB operations that handle quota exceeded, version mismatch, etc.
 */
export async function safePut(storeName: any, value: any, key?: any) {
  try {
    const db = await getDB();
    if (!db) return false;
    await db.put(storeName, value, key);
    return true;
  } catch (error: any) {
    console.error(`[DB Error] safePut failed on ${storeName}:`, error);
    if (error.name === 'QuotaExceededError') {
      import('@/src/store/useRecoveryStore').then(({ useRecoveryStore }) => {
        useRecoveryStore.getState().showBanner('idb_quota', 'Storage full. Please clear space or some data may not be saved.', {
          label: 'Clear Data',
          onClick: () => clearOldCache(0)
        });
        useRecoveryStore.getState().setReducedPersistence(true);
      });
    } else {
      import('@/src/store/useRecoveryStore').then(({ useRecoveryStore }) => {
        useRecoveryStore.getState().showBanner('idb_error', 'Database error occurred. In-memory work is preserved.');
      });
    }
    return false;
  }
}

export async function safeGet(storeName: any, key: any) {
  try {
    const db = await getDB();
    if (!db) return null;
    return await db.get(storeName, key);
  } catch (error) {
    console.error(`[DB Error] safeGet failed on ${storeName}:`, error);
    return null;
  }
}

export async function safeDelete(storeName: any, key: any) {
  try {
    const db = await getDB();
    if (!db) return false;
    await db.delete(storeName, key);
    return true;
  } catch (error) {
    console.error(`[DB Error] safeDelete failed on ${storeName}:`, error);
    return false;
  }
}

