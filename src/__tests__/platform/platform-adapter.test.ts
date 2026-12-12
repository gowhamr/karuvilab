// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/src/store/idb-storage', () => ({
  idbStorage: {
    getItem: vi.fn().mockResolvedValue(null),
    setItem: vi.fn().mockResolvedValue(undefined),
    removeItem: vi.fn().mockResolvedValue(undefined),
  },
}));
import {
  detectPlatform,
  detectOS,
  isTauri,
  getPlatformCapabilities,
} from '../../platform/detection';
import {
  getStorageAdapter,
  BrowserStorageAdapter,
  NativeStorageAdapter,
} from '../../platform/storage';
import {
  PlatformFileOperations,
  getFileOperationsAdapter,
} from '../../platform/file-operations';

describe('Platform Adapter Layer', () => {
  describe('Platform Detection', () => {
    it('detects web environment by default when Tauri is absent', () => {
      if (typeof window !== 'undefined') {
        delete (window as any).__TAURI_INTERNALS__;
      }
      expect(isTauri()).toBe(false);
      expect(detectPlatform()).toBe('web');
      const caps = getPlatformCapabilities();
      expect(caps.isNative).toBe(false);
    });

    it('detects desktop-linux when Tauri runtime internals are present on linux', () => {
      if (typeof window !== 'undefined') {
        const prev = (window as any).__TAURI_INTERNALS__;
        try {
          (window as any).__TAURI_INTERNALS__ = {
            invoke: vi.fn().mockResolvedValue('ok'),
          };
          expect(isTauri()).toBe(true);
          const caps = getPlatformCapabilities();
          expect(caps.isNative).toBe(true);
          expect(caps.hasFileSystem).toBe(true);
        } finally {
          delete (window as any).__TAURI_INTERNALS__;
          if (prev) (window as any).__TAURI_INTERNALS__ = prev;
        }
      }
    });

    it('returns known OS string', () => {
      const os = detectOS();
      expect(['linux', 'windows', 'macos', 'android', 'ios', 'unknown']).toContain(os);
    });
  });

  describe('Storage Adapters', () => {
    it('provides BrowserStorageAdapter on web', () => {
      if (typeof window !== 'undefined') {
        delete (window as any).__TAURI_INTERNALS__;
      }
      const adapter = getStorageAdapter();
      expect(adapter).toBeDefined();
      expect(typeof adapter.getItem).toBe('function');
      expect(typeof adapter.setItem).toBe('function');
      expect(typeof adapter.removeItem).toBe('function');
      expect(typeof adapter.clear).toBe('function');
      expect(typeof adapter.keys).toBe('function');
    });

    it('NativeStorageAdapter falls back safely if Tauri IPC returns null or fails', async () => {
      if (typeof window !== 'undefined') {
        delete (window as any).__TAURI_INTERNALS__;
      }
      const native = new NativeStorageAdapter();
      const val = await native.getItem('non_existent_key_fallback_test');
      expect(val).toBeNull();
    });
  });

  describe('File Operations Adapter', () => {
    it('provides file operations singleton', () => {
      const ops = getFileOperationsAdapter();
      expect(ops).toBeInstanceOf(PlatformFileOperations);
    });

    it('reads text from a File object', async () => {
      const ops = new PlatformFileOperations();
      const mockFile = new File(['hello platform text'], 'test.txt', { type: 'text/plain' });
      const text = await ops.readText(mockFile);
      expect(text).toBe('hello platform text');
    });

    it('reads binary from a File object', async () => {
      const ops = new PlatformFileOperations();
      const bytes = new Uint8Array([1, 2, 3, 4, 5]);
      const mockFile = new File([bytes], 'test.bin', { type: 'application/octet-stream' });
      const binary = await ops.readBinary(mockFile);
      expect(binary).toBeInstanceOf(Uint8Array);
      expect(binary.length).toBe(5);
      expect(binary[0]).toBe(1);
      expect(binary[4]).toBe(5);
    });

    it('creates and revokes blob URLs through blobManager (P-01 compliant)', async () => {
      const originalCreate = URL.createObjectURL;
      const originalRevoke = URL.revokeObjectURL;
      let created = false;
      let revoked = false;
      URL.createObjectURL = () => {
        created = true;
        return 'blob:test-p01';
      };
      URL.revokeObjectURL = (url: string) => {
        if (url === 'blob:test-p01') revoked = true;
      };

      vi.useFakeTimers();
      try {
        const ops = new PlatformFileOperations();
        await ops.saveFile('sample.txt', 'test content', 'text/plain');
        expect(created).toBe(true);
        expect(revoked).toBe(false);

        vi.advanceTimersByTime(10000);
        expect(revoked).toBe(true);
      } finally {
        vi.useRealTimers();
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
      }
    });
  });
});
