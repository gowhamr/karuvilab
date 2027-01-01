import { describe, it, expect } from 'vitest';
import { KVENC_MIN_ITERATIONS } from '@/src/lib/crypto-envelope';
import {
  LocalSecureVault,
  VAULT_DB_NAME,
  VAULT_DB_VERSION,
  type VaultEntryRecord,
  type VaultStorageAdapter,
} from '@/src/lib/vault-store';

function createMemoryAdapter(): VaultStorageAdapter {
  const store = new Map<string, VaultEntryRecord>();
  return {
    async put(rec) {
      store.set(rec.id, rec);
    },
    async get(id) {
      return store.get(id);
    },
    async list() {
      return Array.from(store.values());
    },
    async delete(id) {
      store.delete(id);
    },
    async clear() {
      store.clear();
    },
  };
}

describe('LocalSecureVault (dedicated IDB schema + .kvenc v1)', () => {
  it('uses an isolated versioned database name distinct from karuvilab-db cache cleanup', () => {
    expect(VAULT_DB_NAME).toBe('karuvilab-vault');
    expect(VAULT_DB_NAME).not.toBe('karuvilab-db');
    expect(VAULT_DB_VERSION).toBeGreaterThanOrEqual(1);
  });

  it('stores only encrypted envelopes, hides original filename in listing, unlocks with password, exports .kvenc, and deletes', async () => {
    const adapter = createMemoryAdapter();
    const vault = new LocalSecureVault(adapter);
    const plaintext = new TextEncoder().encode('confidential tax return bytes');

    const summary = await vault.storeEncryptedFile(new Blob([plaintext], { type: 'application/pdf' }), 'vault-pass', {
      fileName: 'tax-return-2026.pdf',
      mimeType: 'application/pdf',
      label: 'Personal Docs',
      iterations: KVENC_MIN_ITERATIONS,
    });

    const list = await vault.listEntries();
    expect(list).toHaveLength(1);
    expect(JSON.stringify(list[0])).not.toContain('tax-return');
    expect(list[0]!.label).toBe('Personal Docs');

    await expect(vault.unlockEntry(summary.id, 'wrong-pass')).rejects.toThrow(/Decryption failed/);

    const unlocked = await vault.unlockEntry(summary.id, 'vault-pass');
    expect(unlocked.fileName).toBe('tax-return-2026.pdf');
    expect(unlocked.mimeType).toBe('application/pdf');
    expect(new Uint8Array(await unlocked.blob.arrayBuffer())).toEqual(plaintext);

    const exported = await vault.exportEncryptedEntry(summary.id);
    expect(exported.fileName).toBe(`vault-${summary.id}.kvenc`);
    expect(exported.blob.size).toBe(summary.encryptedSize);

    await vault.deleteEntry(summary.id);
    expect(await vault.listEntries()).toHaveLength(0);
    await expect(vault.unlockEntry(summary.id, 'vault-pass')).rejects.toThrow(/not found/i);
  });

  it('prefers adapter.listSummaries() cursor projection over adapter.list() when available', async () => {
    let listCalls = 0;
    let summaryCalls = 0;
    const summaryItem = {
      id: 'sum-1',
      label: 'Cursor Summary',
      createdAt: 1000,
      encryptedSize: 64,
    };
    const adapter: VaultStorageAdapter = {
      async put() {},
      async get() {
        return undefined;
      },
      async list() {
        listCalls++;
        return [];
      },
      async listSummaries() {
        summaryCalls++;
        return [summaryItem];
      },
      async delete() {},
      async clear() {},
    };
    const vault = new LocalSecureVault(adapter);
    const entries = await vault.listEntries();
    expect(entries).toEqual([summaryItem]);
    expect(summaryCalls).toBe(1);
    expect(listCalls).toBe(0);
  });
});
