/**
 * Local Secure File Vault Engine (#15)
 * Uses a DEDICATED IndexedDB database ("karuvilab-vault", version 1) so
 * karuvilab-db's 7-day clearOldCache() cleanup NEVER deletes vault entries.
 *
 * Security invariants:
 *   - Only .kvenc v1 AES-256-GCM encrypted Blobs are stored — NEVER plaintext files or passwords.
 *   - Outer metadata record contains zero original filename or MIME type (only opaque id,
 *     encrypted blob size, timestamp, and optional user-chosen label if supplied).
 *   - Losing the encryption passphrase makes stored entries unrecoverable.
 */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  KVENC_DEFAULT_ITERATIONS,
  decryptFileEnvelope,
  encryptFileEnvelope,
  type KvencProgress,
} from './crypto-envelope';

export const VAULT_DB_NAME = 'karuvilab-vault';
export const VAULT_DB_VERSION = 1;
export const VAULT_STORE_NAME = 'vault-entries';

export interface VaultEntryRecord {
  id: string;
  label?: string;
  encryptedSize: number;
  createdAt: number;
  envelope: Blob;
}

export type VaultEntrySummary = Omit<VaultEntryRecord, 'envelope'>;

export interface VaultStorageAdapter {
  put(record: VaultEntryRecord): Promise<void>;
  get(id: string): Promise<VaultEntryRecord | undefined>;
  list(): Promise<VaultEntryRecord[]>;
  listSummaries?(): Promise<VaultEntrySummary[]>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
}

interface KaruviVaultDB extends DBSchema {
  'vault-entries': {
    key: string;
    value: VaultEntryRecord;
  };
}

let vaultDbPromise: Promise<IDBPDatabase<KaruviVaultDB>> | null = null;

function getVaultDB(): Promise<IDBPDatabase<KaruviVaultDB>> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is unavailable in this environment.');
  }
  if (!vaultDbPromise) {
    vaultDbPromise = openDB<KaruviVaultDB>(VAULT_DB_NAME, VAULT_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(VAULT_STORE_NAME)) {
          db.createObjectStore(VAULT_STORE_NAME, { keyPath: 'id' });
        }
      },
    }).catch((err) => {
      vaultDbPromise = null;
      throw err;
    });
  }
  return vaultDbPromise;
}

export const idbVaultStorage: VaultStorageAdapter = {
  async put(record) {
    const db = await getVaultDB();
    await db.put(VAULT_STORE_NAME, record);
  },
  async get(id) {
    const db = await getVaultDB();
    return db.get(VAULT_STORE_NAME, id);
  },
  async list() {
    const db = await getVaultDB();
    return db.getAll(VAULT_STORE_NAME);
  },
  async listSummaries() {
    const db = await getVaultDB();
    const tx = db.transaction(VAULT_STORE_NAME, 'readonly');
    const summaries: VaultEntrySummary[] = [];
    let cursor = await tx.store.openCursor();
    while (cursor) {
      const rec = cursor.value;
      summaries.push({
        id: rec.id,
        ...(rec.label !== undefined ? { label: rec.label } : {}),
        encryptedSize: rec.encryptedSize,
        createdAt: rec.createdAt,
      });
      cursor = await cursor.continue();
    }
    await tx.done;
    return summaries;
  },
  async delete(id) {
    const db = await getVaultDB();
    await db.delete(VAULT_STORE_NAME, id);
  },
  async clear() {
    const db = await getVaultDB();
    await db.clear(VAULT_STORE_NAME);
  },
};

function generateVaultId(): string {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('CSPRNG (crypto.getRandomValues) is unavailable.');
  }
  const bytes = new Uint8Array(12);
  cryptoObj.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class LocalSecureVault {
  constructor(private readonly storage: VaultStorageAdapter = idbVaultStorage) {}

  public async storeEncryptedFile(
    file: Blob,
    password: string,
    options: {
      fileName?: string;
      mimeType?: string;
      label?: string;
      iterations?: number;
      signal?: AbortSignal;
      onProgress?: (progress: KvencProgress) => void;
    } = {}
  ): Promise<VaultEntrySummary> {
    const enc = await encryptFileEnvelope(file, password, {
      ...(options.fileName !== undefined ? { fileName: options.fileName } : {}),
      ...(options.mimeType !== undefined ? { mimeType: options.mimeType } : {}),
      iterations: options.iterations ?? KVENC_DEFAULT_ITERATIONS,
      ...(options.signal ? { signal: options.signal } : {}),
      ...(options.onProgress ? { onProgress: options.onProgress } : {}),
    });

    const record: VaultEntryRecord = {
      id: generateVaultId(),
      ...(options.label?.trim() ? { label: options.label.trim().slice(0, 80) } : {}),
      encryptedSize: enc.encryptedSize,
      createdAt: Date.now(),
      envelope: enc.blob,
    };

    await this.storage.put(record);
    const summary: VaultEntrySummary = {
      id: record.id,
      ...(record.label !== undefined ? { label: record.label } : {}),
      encryptedSize: record.encryptedSize,
      createdAt: record.createdAt,
    };
    return summary;
  }

  public async listEntries(): Promise<VaultEntrySummary[]> {
    const summaries = this.storage.listSummaries
      ? await this.storage.listSummaries()
      : (await this.storage.list()).map((rec) => ({
          id: rec.id,
          ...(rec.label !== undefined ? { label: rec.label } : {}),
          encryptedSize: rec.encryptedSize,
          createdAt: rec.createdAt,
        }));
    return summaries.sort((a, b) => b.createdAt - a.createdAt);
  }

  public async unlockEntry(
    id: string,
    password: string,
    options: {
      signal?: AbortSignal;
      onProgress?: (progress: KvencProgress) => void;
    } = {}
  ) {
    const record = await this.storage.get(id);
    if (!record) {
      throw new Error('Vault entry not found.');
    }
    return decryptFileEnvelope(record.envelope, password, {
      ...(options.signal ? { signal: options.signal } : {}),
      ...(options.onProgress ? { onProgress: options.onProgress } : {}),
    });
  }

  public async exportEncryptedEntry(id: string): Promise<{ blob: Blob; fileName: string }> {
    const record = await this.storage.get(id);
    if (!record) {
      throw new Error('Vault entry not found.');
    }
    return {
      blob: record.envelope,
      fileName: `vault-${record.id}.kvenc`,
    };
  }

  public async deleteEntry(id: string): Promise<void> {
    await this.storage.delete(id);
  }

  public async clearAll(): Promise<void> {
    await this.storage.clear();
  }
}

export const localSecureVault = new LocalSecureVault();
