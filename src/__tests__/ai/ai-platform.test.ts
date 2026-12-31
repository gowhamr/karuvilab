/**
 * KaruviLab (KV) AI Platform v1.0 - End-to-End Governance Tests
 */

import { describe, it, expect, vi } from 'vitest';
import { AI_MODEL_REGISTRY, getModelManifest } from '@/src/ai/registry';
import { ai } from '@/src/ai/sdk';
import { modelManager, ModelManagerService, resolveModelOrigin, type ModelCacheAdapter } from '@/src/ai/model-manager';
import {
  getCachedModel,
  saveCachedModel,
  clearModelCache,
  getAllCachedModelIds,
  getCachedModelMetadata,
  hasCachedModelMetadata,
  resetModelCacheForTests,
} from '@/src/ai/model-cache';
import type { ModelManifest } from '@/src/ai/types';

// Stateful in-memory IDB simulator for exercising actual model-cache.ts v1->v2 upgrade & worker behavior
const fakeIdbState = {
  dbVersion: 0,
  stores: new Map<string, { keyPath: string; records: Map<string, any> }>(),
  reset(initialVersion = 0, seedStores?: Array<{ name: string; keyPath: string; records: any[] }>) {
    this.dbVersion = initialVersion;
    this.stores.clear();
    if (seedStores) {
      for (const s of seedStores) {
        const recMap = new Map<string, any>();
        for (const r of s.records) {
          recMap.set(String(r[s.keyPath]), r);
        }
        this.stores.set(s.name, { keyPath: s.keyPath, records: recMap });
      }
    }
  },
};

vi.mock('idb', () => ({
  openDB: async (_name: string, version = 1, callbacks?: { upgrade?: (db: any, oldVersion: number) => void }) => {
    const dbFacade: any = {
      objectStoreNames: {
        contains: (storeName: string) => fakeIdbState.stores.has(storeName),
      },
      createObjectStore: (storeName: string, opts: { keyPath: string }) => {
        if (!fakeIdbState.stores.has(storeName)) {
          fakeIdbState.stores.set(storeName, { keyPath: opts.keyPath, records: new Map() });
        }
        return {
          createIndex: () => ({}),
        };
      },
      get: async (storeName: string, key: string) => {
        return fakeIdbState.stores.get(storeName)?.records.get(String(key));
      },
      put: async (storeName: string, record: any) => {
        const store = fakeIdbState.stores.get(storeName);
        if (!store) throw new Error(`Missing store ${storeName}`);
        store.records.set(String(record[store.keyPath]), record);
      },
      delete: async (storeName: string, key: string) => {
        fakeIdbState.stores.get(storeName)?.records.delete(String(key));
      },
      clear: async (storeName: string) => {
        fakeIdbState.stores.get(storeName)?.records.clear();
      },
      getAll: async (storeName: string) => {
        const store = fakeIdbState.stores.get(storeName);
        return store ? Array.from(store.records.values()) : [];
      },
      getAllKeys: async (storeName: string) => {
        const store = fakeIdbState.stores.get(storeName);
        return store ? Array.from(store.records.keys()) : [];
      },
    };

    if (fakeIdbState.dbVersion < version) {
      const oldVersion = fakeIdbState.dbVersion;
      callbacks?.upgrade?.(dbFacade, oldVersion);
      fakeIdbState.dbVersion = version;
    }

    return dbFacade;
  },
}));

describe('AI Platform Governance Suite', () => {
  it('should validate all registered model manifests contain valid SHA-256 checksums and metadata', () => {
    const models = Object.values(AI_MODEL_REGISTRY);
    expect(models.length).toBeGreaterThanOrEqual(4);

    // All models must have required structural fields
    for (const model of models) {
      expect(model.id).toBeDefined();
      expect(model.sizeMB).toBeGreaterThan(0);
      expect(model.backend.length).toBeGreaterThan(0);
      expect(model.inputFormats.length).toBeGreaterThan(0);
      expect(model.outputFormats.length).toBeGreaterThan(0);
    }

    // Available (non-placeholder) models MUST have a valid 64-char hex SHA-256 and zero unpinned cdnUrls
    const availableModels = models.filter(m => m.available !== false);
    for (const model of availableModels) {
      expect(model.sha256, `Model '${model.id}' is marked available but has no valid sha256`).toBeDefined();
      expect(model.sha256?.length, `Model '${model.id}' sha256 must be 64 hex chars`).toBe(64);
      expect(model.sha256).toMatch(/^[0-9a-f]{64}$/i);
      expect(model.cdnUrls).toBeUndefined();
    }

    // Unavailable (placeholder) models must be explicitly flagged
    const unavailableModels = models.filter(m => m.available === false);
    for (const model of unavailableModels) {
      expect(model.available, `Model '${model.id}' placeholder must explicitly set available:false`).toBe(false);
    }
  });

  it('should retrieve manifest correctly via getModelManifest()', () => {
    const rmbg = getModelManifest('background-removal-rmbg');
    expect(rmbg.name).toContain('RMBG');
    expect(rmbg.category).toBe('segmentation');
  });

  it('should compute storage metrics via modelManager.getStorageMetrics()', async () => {
    const metrics = await modelManager.getStorageMetrics();
    expect(metrics.totalModels).toBeGreaterThanOrEqual(0);
    expect(metrics.totalSizeMB).toBeGreaterThanOrEqual(0);
  });

  it('should initialize SDK and report capabilities and diagnostics', async () => {
    const caps = await ai.getCapabilities();
    expect(caps.recommendedBackend).toBeDefined();

    const diagnostics = ai.getDiagnostics();
    expect(diagnostics.activeBackend).toBeDefined();
  });

  it('should verify SHA-256 model checksum integrity', async () => {
    const dummyBuffer = new Uint8Array([1, 2, 3, 4, 5]).buffer;
    const isValid = await modelManager.verifyModelIntegrity(dummyBuffer, '74f81fe167d99b4cb41d6d0ccda82278caee9f3e2f25d5e5a3936ff3dcec60d0');
    expect(isValid).toBe(true);

    const isInvalid = await modelManager.verifyModelIntegrity(dummyBuffer, 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff');
    expect(isInvalid).toBe(false);

    // TD-050: Reject missing, empty, whitespace-only, padded, and malformed hashes
    expect(await modelManager.verifyModelIntegrity(dummyBuffer, undefined)).toBe(false);
    expect(await modelManager.verifyModelIntegrity(dummyBuffer, '')).toBe(false);
    expect(await modelManager.verifyModelIntegrity(dummyBuffer, '   \t\n')).toBe(false);
    expect(await modelManager.verifyModelIntegrity(dummyBuffer, ' 74f81fe167d99b4cb41d6d0ccda82278caee9f3e2f25d5e5a3936ff3dcec60d0 ')).toBe(false);
    expect(await modelManager.verifyModelIntegrity(dummyBuffer, 'a'.repeat(63))).toBe(false);
    expect(await modelManager.verifyModelIntegrity(dummyBuffer, 'g'.repeat(64))).toBe(false);

    // Return false when Web Crypto subtle is unavailable
    const cryptoDesc = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    try {
      Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
      expect(await modelManager.verifyModelIntegrity(dummyBuffer, '74f81fe167d99b4cb41d6d0ccda82278caee9f3e2f25d5e5a3936ff3dcec60d0')).toBe(false);
    } finally {
      if (cryptoDesc) Object.defineProperty(globalThis, 'crypto', cryptoDesc);
    }

    // Metadata-only cache helpers reject invalid hashes cleanly without loading buffer into callers
    expect(await getCachedModelMetadata('u2netp-mobile', '1.0')).toBeNull();
    expect(await hasCachedModelMetadata('u2netp-mobile', '1.0', '')).toBe(false);
  });

  it('should reject missing, empty, whitespace, or malformed manifest SHA-256 without caching bytes', async () => {
    const store = new Map<string, { version: string; buffer: ArrayBuffer; sha256?: string }>();
    let saveCalls = 0;
    const cacheAdapter: ModelCacheAdapter = {
      getCachedModel: async (id, ver) => {
        const rec = store.get(id);
        return rec && rec.version === ver ? rec.buffer : null;
      },
      saveCachedModel: async (id, ver, buf, _max, sha256) => {
        saveCalls++;
        store.set(id, { version: ver, buffer: buf, ...(sha256 ? { sha256 } : {}) });
      },
      clearModelCache: async (id) => {
        if (id) store.delete(id);
        else store.clear();
      },
      getAllCachedModelIds: async () => Array.from(store.keys()),
    };

    const mgr = new ModelManagerService(cacheAdapter);
    const badHashes = [undefined, '', '   ', 'a'.repeat(63), 'z'.repeat(64)];
    for (const badHash of badHashes) {
      const baseManifest: ModelManifest = { ...getModelManifest('u2netp-mobile') };
      if (badHash === undefined) {
        delete baseManifest.sha256;
      } else {
        baseManifest.sha256 = badHash;
      }
      await expect(mgr.ensureModelAvailable(baseManifest)).rejects.toThrow('Integrity verification failed');
    }
    expect(saveCalls).toBe(0);
    expect(store.size).toBe(0);
  });

  it('should verify downloaded bytes inside fallback loop and ignore unpinned bare cdnUrls', async () => {
    const validBytes = new Uint8Array([1, 2, 3, 4, 5]).buffer;
    const validSha256 = '74f81fe167d99b4cb41d6d0ccda82278caee9f3e2f25d5e5a3936ff3dcec60d0';
    const mirrorBytes = new Uint8Array([9, 8, 7]).buffer;
    // SHA-256 of [9, 8, 7] computed via subtle
    const digest = await crypto.subtle.digest('SHA-256', mirrorBytes);
    const mirrorSha256 = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');

    const store = new Map<string, { version: string; buffer: ArrayBuffer; sha256?: string }>();
    const cacheAdapter: ModelCacheAdapter = {
      getCachedModel: async (id, ver) => {
        const rec = store.get(id);
        return rec && rec.version === ver ? rec.buffer : null;
      },
      saveCachedModel: async (id, ver, buf, _max, sha256) => {
        store.set(id, { version: ver, buffer: buf, ...(sha256 ? { sha256 } : {}) });
      },
      clearModelCache: async (id) => {
        if (id) store.delete(id);
        else store.clear();
      },
      getAllCachedModelIds: async () => Array.from(store.keys()),
    };

    const mgr = new ModelManagerService(cacheAdapter);
    const originalFetch = globalThis.fetch;
    const fetchedUrls: string[] = [];

    try {
      // 1. Primary returns tampered bytes; legacy bare cdnUrls must NEVER be tried; nothing cached
      globalThis.fetch = (async (url: string) => {
        fetchedUrls.push(String(url));
        return { ok: true, arrayBuffer: async () => new Uint8Array([0, 0, 0]).buffer };
      }) as unknown as typeof fetch;

      const bareFallbackManifest: ModelManifest = {
        ...getModelManifest('u2netp-mobile'),
        sha256: validSha256,
        cdnUrls: ['https://unverified.example.com/model.onnx'],
      };
      await expect(mgr.ensureModelAvailable(bareFallbackManifest)).rejects.toThrow('Integrity verification failed');
      expect(fetchedUrls).toHaveLength(1);
      expect(store.size).toBe(0);

      // 2. Primary tampered, verified cdnSources mirror succeeds with its own independent SHA-256
      fetchedUrls.length = 0;
      globalThis.fetch = (async (url: string) => {
        fetchedUrls.push(String(url));
        if (String(url).includes('mirror-valid')) {
          return { ok: true, arrayBuffer: async () => mirrorBytes };
        }
        return { ok: true, arrayBuffer: async () => new Uint8Array([0, 0, 0]).buffer };
      }) as unknown as typeof fetch;

      const mirrorManifest = {
        ...getModelManifest('u2netp-mobile'),
        sha256: validSha256,
        cdnSources: [
          { url: 'https://bad-mirror.example.com/nohash.onnx', sha256: '' },
          { url: 'https://mirror-valid.example.com/model.onnx', sha256: mirrorSha256 },
        ],
      } as ModelManifest;

      const resolved = await mgr.ensureModelAvailable(mirrorManifest);
      expect(resolved.byteLength).toBe(3);
      expect(fetchedUrls.some(u => u.includes('nohash.onnx'))).toBe(false);
      expect(store.get('u2netp-mobile')?.sha256).toBe(mirrorSha256);

      // 3. Corrupted cached bytes are purged and re-downloaded from valid source
      store.set('u2netp-mobile', {
        version: '1.0',
        buffer: new Uint8Array([99, 99, 99]).buffer,
        sha256: validSha256,
      });
      globalThis.fetch = (async () => ({
        ok: true,
        arrayBuffer: async () => validBytes,
      })) as unknown as typeof fetch;

      const reVerified = await mgr.ensureModelAvailable({
        ...getModelManifest('u2netp-mobile'),
        sha256: validSha256,
      });
      expect(reVerified.byteLength).toBe(5);
      expect(store.get('u2netp-mobile')?.buffer.byteLength).toBe(5);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('should execute ai.run() and support releaseSession()', async () => {
    const mockSession = { run: async () => ({ output: new Float32Array([1, 2, 3]) }), release: async () => {} };
    (ai as any).activeSessions.set('background-removal-rmbg', mockSession);
    if (!(ai as any).diagnostics.loadedModels.includes('background-removal-rmbg')) {
      (ai as any).diagnostics.loadedModels.push('background-removal-rmbg');
    }

    const status1 = await ai.getStatus();
    expect(status1.loadedModels.includes('background-removal-rmbg')).toBe(true);

    await ai.releaseSession('background-removal-rmbg');
    const status2 = await ai.getStatus();
    expect(status2.loadedModels.includes('background-removal-rmbg')).toBe(false);
  });

  it('should support LRU model cache eviction', async () => {
    const { evictLruModelCache } = await import('@/src/ai/model-cache');
    const evicted = await evictLruModelCache(500 * 1024 * 1024);
    expect(typeof evicted).toBe('number');
    expect(evicted).toBeGreaterThanOrEqual(0);
  });

  it('should process YOLOv8 detection output tensors and apply NMS correctly', async () => {
    const { processDetectionOutputs, applyNMS } = await import('@/src/features/detection/postprocess');
    const outputTensor = new Float32Array(84 * 8400);

    // Mock anchor 0: cx=320, cy=320, w=100, h=100, class_0=0.85
    outputTensor[0 * 8400 + 0] = 320;
    outputTensor[1 * 8400 + 0] = 320;
    outputTensor[2 * 8400 + 0] = 100;
    outputTensor[3 * 8400 + 0] = 100;
    outputTensor[4 * 8400 + 0] = 0.85;

    const boxes = processDetectionOutputs(outputTensor, 1280, 720, 0.5);
    expect(boxes.length).toBe(1);
    expect(boxes[0]?.label).toBe('face');
    expect(boxes[0]?.confidence).toBeCloseTo(0.85);

    const candidates = [
      { x: 10, y: 10, width: 100, height: 100, confidence: 0.9, label: 'face' },
      { x: 12, y: 12, width: 100, height: 100, confidence: 0.8, label: 'face' } // Overlapping duplicate
    ];
    const filtered = applyNMS(candidates, 0.45);
    expect(filtered.length).toBe(1);
    expect(filtered[0]?.confidence).toBe(0.9);
  });

  it('should select optimal model via selectOptimalBackgroundModel based on device and preferences', async () => {
    const { selectOptimalBackgroundModel, resolveModelExecutionBackend } = await import('@/src/ai/selector');

    // Default desktop high-precision
    const desktopModel = await selectOptimalBackgroundModel({ imageWidth: 1920, imageHeight: 1080 });
    expect(desktopModel.id).toBe('background-removal-rmbg');
    expect(desktopModel.available).not.toBe(false);

    // Speed priority
    const speedModel = await selectOptimalBackgroundModel({ imageWidth: 1024, imageHeight: 1024, preferredQuality: 'speed' });
    expect(speedModel.id).toBe('u2netp-mobile');

    // Portrait priority MUST skip unavailable modnet-portrait placeholder and fall back safely
    expect(AI_MODEL_REGISTRY['modnet-portrait']?.available).toBe(false);
    const portraitModel = await selectOptimalBackgroundModel({ imageWidth: 512, imageHeight: 512, isHumanPortrait: true });
    expect(portraitModel.id).not.toBe('modnet-portrait');
    expect(portraitModel.available).not.toBe(false);
    expect(portraitModel.id).toBe('background-removal-rmbg');

    const mobilePortraitFallback = await selectOptimalBackgroundModel({
      imageWidth: 512,
      imageHeight: 512,
      isHumanPortrait: true,
      preferredQuality: 'speed',
    });
    expect(mobilePortraitFallback.id).toBe('u2netp-mobile');

    // Enforces WASM-only execution for u2netp-mobile even when WebGPU is supported or requested
    const u2netp = getModelManifest('u2netp-mobile');
    expect(
      resolveModelExecutionBackend(u2netp, { webgpu: true, recommendedBackend: 'webgpu' })
    ).toBe('wasm');
    expect(
      resolveModelExecutionBackend(u2netp, { webgpu: true, recommendedBackend: 'webgpu' }, 'webgpu')
    ).toBe('wasm');

    // Rejects unavailable models explicitly
    expect(() =>
      resolveModelExecutionBackend(AI_MODEL_REGISTRY['modnet-portrait']!, { webgpu: true, recommendedBackend: 'webgpu' })
    ).toThrow(/not available/i);

    // Rejects selection when all segmentation models are marked unavailable
    const rmbg = AI_MODEL_REGISTRY['background-removal-rmbg']!;
    const mobile = AI_MODEL_REGISTRY['u2netp-mobile']!;
    const origRmbgAvail = rmbg.available;
    const origMobileAvail = mobile.available;
    try {
      rmbg.available = false;
      mobile.available = false;
      await expect(selectOptimalBackgroundModel({ imageWidth: 1024, imageHeight: 1024 })).rejects.toThrow(
        /No available background removal model/i
      );
    } finally {
      if (origRmbgAvail === undefined) delete rmbg.available;
      else rmbg.available = origRmbgAvail;
      if (origMobileAvail === undefined) delete mobile.available;
      else mobile.available = origMobileAvail;
    }
  });

  it('should detect worker capabilities cleanly when window is undefined and distinguish shader-f16', async () => {
    const { detectCapabilities, resetCapabilitiesCache } = await import('@/src/ai/capabilities');

    const origWindowDesc = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const origIdbDesc = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
    const origWorkerGlobalDesc = Object.getOwnPropertyDescriptor(globalThis, 'WorkerGlobalScope');

    try {
      Object.defineProperty(globalThis, 'window', { value: undefined, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'WorkerGlobalScope', { value: function WorkerGlobalScope() {}, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'indexedDB', { value: { open: vi.fn() }, configurable: true, writable: true });

      // 1. Worker with WebGPU adapter WITHOUT shader-f16
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          userAgent: 'WorkerTest',
          gpu: { requestAdapter: async () => ({ features: new Set<string>() }) },
        },
        configurable: true,
        writable: true,
      });
      resetCapabilitiesCache();
      const capsBasicGpu = await detectCapabilities({ forceRefresh: true });
      expect(capsBasicGpu.webgpu).toBe(true);
      expect(capsBasicGpu.webgpuShaderF16).toBe(false);
      expect(capsBasicGpu.indexedDB).toBe(true);
      expect(capsBasicGpu.wasm).toBe(true);
      expect(capsBasicGpu.wasmSimd).toBe(true);
      expect(capsBasicGpu.recommendedBackend).toBe('webgpu');

      // 2. Worker with WebGPU adapter WITH shader-f16
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          userAgent: 'WorkerTest',
          gpu: { requestAdapter: async () => ({ features: new Set<string>(['shader-f16']) }) },
        },
        configurable: true,
        writable: true,
      });
      const capsF16Gpu = await detectCapabilities({ forceRefresh: true });
      expect(capsF16Gpu.webgpu).toBe(true);
      expect(capsF16Gpu.webgpuShaderF16).toBe(true);

      // 3. Worker WITHOUT WebGPU adapter (must NOT equate worker context with WebGPU)
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          userAgent: 'WorkerTest',
          gpu: { requestAdapter: async () => null },
        },
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, 'indexedDB', { value: undefined, configurable: true, writable: true });
      const capsNoGpu = await detectCapabilities({ forceRefresh: true });
      expect(capsNoGpu.webgpu).toBe(false);
      expect(capsNoGpu.webgpuShaderF16).toBe(false);
      expect(capsNoGpu.indexedDB).toBe(false);
      expect(capsNoGpu.recommendedBackend).toBe('wasm');
    } finally {
      resetCapabilitiesCache();
      if (origWindowDesc) Object.defineProperty(globalThis, 'window', origWindowDesc);
      else delete (globalThis as any).window;
      if (origNavDesc) Object.defineProperty(globalThis, 'navigator', origNavDesc);
      else delete (globalThis as any).navigator;
      if (origIdbDesc) Object.defineProperty(globalThis, 'indexedDB', origIdbDesc);
      else delete (globalThis as any).indexedDB;
      if (origWorkerGlobalDesc) Object.defineProperty(globalThis, 'WorkerGlobalScope', origWorkerGlobalDesc);
      else delete (globalThis as any).WorkerGlobalScope;
    }
  });

  it('should isolate precision variants in IndexedDB cache while keeping v1 FP32 cache records readable in worker contexts', async () => {
    const origWindowDesc = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const origIdbDesc = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');

    const fp32LegacyBuf = new Uint8Array([1, 2, 3, 4]).buffer;
    const fp16Buf = new Uint8Array([5, 6]).buffer;
    const int8Buf = new Uint8Array([7]).buffer;

    fakeIdbState.reset(1, [
      {
        name: 'models',
        keyPath: 'modelId',
        records: [
          {
            modelId: 'u2netp-mobile',
            version: '1.0',
            buffer: fp32LegacyBuf,
            cachedAt: 1000,
            sha256: '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',
          },
        ],
      },
    ]);
    resetModelCacheForTests();

    try {
      Object.defineProperty(globalThis, 'window', { value: undefined, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'indexedDB', { value: { open: vi.fn() }, configurable: true, writable: true });

      // Existing v1 FP32 record remains readable by legacy 2-arg callers
      const legacyRead = await getCachedModel('u2netp-mobile', '1.0');
      expect(legacyRead).toBe(fp32LegacyBuf);
      const legacyMeta = await getCachedModelMetadata('u2netp-mobile', '1.0');
      expect(legacyMeta?.precision).toBe('fp32');
      expect(legacyMeta?.byteLength).toBe(4);
      expect(
        await hasCachedModelMetadata(
          'u2netp-mobile',
          '1.0',
          '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'
        )
      ).toBe(true);

      // Saving fp16 and int8 variants MUST NOT overwrite legacy fp32 or collide with each other
      await saveCachedModel('u2netp-mobile', '1.0', fp16Buf, undefined, 'a'.repeat(64), 'fp16');
      await saveCachedModel('u2netp-mobile', '1.0', int8Buf, undefined, 'b'.repeat(64), 'int8');

      expect(await getCachedModel('u2netp-mobile', '1.0')).toBe(fp32LegacyBuf);
      expect(await getCachedModel('u2netp-mobile', '1.0', 'fp16')).toBe(fp16Buf);
      expect(await getCachedModel('u2netp-mobile', '1.0', 'int8')).toBe(int8Buf);
      expect(await getAllCachedModelIds()).toEqual(['u2netp-mobile']);

      // Clearing only fp16 preserves fp32 and int8
      await clearModelCache('u2netp-mobile', 'fp16', '1.0');
      expect(await getCachedModel('u2netp-mobile', '1.0', 'fp16')).toBeNull();
      expect(await getCachedModel('u2netp-mobile', '1.0')).toBe(fp32LegacyBuf);
      expect(await getCachedModel('u2netp-mobile', '1.0', 'int8')).toBe(int8Buf);
    } finally {
      await clearModelCache();
      resetModelCacheForTests();
      fakeIdbState.reset(0);
      if (origWindowDesc) Object.defineProperty(globalThis, 'window', origWindowDesc);
      else delete (globalThis as any).window;
      if (origIdbDesc) Object.defineProperty(globalThis, 'indexedDB', origIdbDesc);
      else delete (globalThis as any).indexedDB;
    }
  });

  it('should perform LRU eviction and metadata lookups using model-meta without reading model ArrayBuffers (TD-055, PERF-05)', async () => {
    const origWindowDesc = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const origIdbDesc = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
    const { evictLruModelCache, getAllCachedModelMetadata } = await import('@/src/ai/model-cache');

    fakeIdbState.reset(2, [
      {
        name: 'model-variants',
        keyPath: 'cacheKey',
        records: [
          {
            cacheKey: 'u2netp-mobile:fp32:1.0',
            modelId: 'u2netp-mobile',
            version: '1.0',
            precision: 'fp32',
            buffer: new ArrayBuffer(100),
            cachedAt: 1000,
            lastAccessedAt: 1000,
            sha256: 'a'.repeat(64),
          },
          {
            cacheKey: 'background-removal-rmbg:fp32:2.0',
            modelId: 'background-removal-rmbg',
            version: '2.0',
            precision: 'fp32',
            buffer: new ArrayBuffer(200),
            cachedAt: 2000,
            lastAccessedAt: 2000,
            sha256: 'b'.repeat(64),
          },
        ],
      },
    ]);
    resetModelCacheForTests();

    try {
      Object.defineProperty(globalThis, 'window', { value: undefined, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'indexedDB', { value: { open: vi.fn() }, configurable: true, writable: true });

      // Backfill v2 -> v3 metadata store
      const metas = await getAllCachedModelMetadata();
      expect(metas).toHaveLength(2);
      expect(fakeIdbState.stores.has('model-meta')).toBe(true);

      // Reading u2netp-mobile refreshes its lastAccessedAt, making rmbg the LRU entry
      await new Promise((r) => setTimeout(r, 15));
      expect((await getCachedModel('u2netp-mobile', '1.0', 'fp32'))?.byteLength).toBe(100);

      // Eviction accounts for incomingBytes (150B incoming + 300B cached = 450B > 350B limit -> evicts rmbg 200B)
      const evicted = await evictLruModelCache(350, 150);
      expect(evicted).toBe(1);
      expect(await getCachedModelMetadata('background-removal-rmbg', '2.0', 'fp32')).toBeNull();
      expect((await getCachedModelMetadata('u2netp-mobile', '1.0', 'fp32'))?.byteLength).toBe(100);

      // Storage metrics reports real byte sizes from metadata rather than static manifest.sizeMB
      const metrics = await modelManager.getStorageMetrics();
      expect(metrics.totalModels).toBe(1);
      expect(metrics.cachedModels[0]?.sizeMB).toBe(0);
      expect(metrics.totalSizeMB).toBe(0);
    } finally {
      await clearModelCache();
      resetModelCacheForTests();
      fakeIdbState.reset(0);
      if (origWindowDesc) Object.defineProperty(globalThis, 'window', origWindowDesc);
      else delete (globalThis as any).window;
      if (origIdbDesc) Object.defineProperty(globalThis, 'indexedDB', origIdbDesc);
      else delete (globalThis as any).indexedDB;
    }
  });

  it('should resolve model URLs using globalThis.location in worker contexts and reject unresolvable production relative paths', async () => {
    const origWindowDesc = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const origLocDesc = Object.getOwnPropertyDescriptor(globalThis, 'location');
    const origEnv = process.env.NODE_ENV;
    const origFetch = globalThis.fetch;

    try {
      Object.defineProperty(globalThis, 'window', { value: undefined, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'location', {
        value: { origin: 'https://worker.karuvilab.example', href: 'https://worker.karuvilab.example/ai.worker.js' },
        configurable: true,
        writable: true,
      });

      expect(resolveModelOrigin()).toBe('https://worker.karuvilab.example');

      const sampleBytes = new Uint8Array([10, 20, 30]).buffer;
      const digest = await crypto.subtle.digest('SHA-256', sampleBytes);
      const sampleSha = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');

      const requestedUrls: string[] = [];
      globalThis.fetch = (async (url: string) => {
        requestedUrls.push(String(url));
        return { ok: true, arrayBuffer: async () => sampleBytes };
      }) as unknown as typeof fetch;

      const store = new Map<string, ArrayBuffer>();
      const mgr = new ModelManagerService({
        getCachedModel: async (id, ver, prec = 'fp32') => store.get(`${id}:${prec}:${ver}`) ?? null,
        saveCachedModel: async (id, ver, buf, _max, _sha, prec = 'fp32') => {
          store.set(`${id}:${prec}:${ver}`, buf);
        },
        clearModelCache: async () => {
          store.clear();
        },
        getAllCachedModelIds: async () => [],
      });

      const resolved = await mgr.ensureModelAvailable({
        ...getModelManifest('u2netp-mobile'),
        sha256: sampleSha,
      });
      expect(resolved.byteLength).toBe(3);
      expect(requestedUrls[0]).toBe('https://worker.karuvilab.example/models/u2netp.onnx');

      // In non-test environment without location origin, relative model paths must fail explicitly
      Object.defineProperty(globalThis, 'location', { value: undefined, configurable: true, writable: true });
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      expect(resolveModelOrigin()).toBeNull();
      await expect(
        mgr.ensureModelAvailable({
          ...getModelManifest('u2netp-mobile'),
          sha256: sampleSha,
        })
      ).rejects.toThrow(/runtime origin is unavailable/i);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = origEnv;
      globalThis.fetch = origFetch;
      if (origWindowDesc) Object.defineProperty(globalThis, 'window', origWindowDesc);
      else delete (globalThis as any).window;
      if (origLocDesc) Object.defineProperty(globalThis, 'location', origLocDesc);
      else delete (globalThis as any).location;
    }
  });

  it('should apply guided image filter for alpha refinement', async () => {
    const { applyGuidedFilter } = await import('@/src/features/background-remover/guided-filter');
    const coarseAlpha = new Float32Array([0.0, 0.5, 1.0, 0.5]);
    const guideRGBA = new Uint8Array([0,0,0,255, 128,128,128,255, 255,255,255,255, 200,200,200,255]);

    const refined = applyGuidedFilter(coarseAlpha, guideRGBA, 2, 2);
    expect(refined.length).toBe(4);
    expect(refined[0]).toBe(0.0);
    expect(refined[2]).toBe(1.0);
    expect(refined[1]).toBeGreaterThan(0.0);
  });
});
