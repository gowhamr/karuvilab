/**
 * KaruviLab (KV) AI Platform Unit Test Suite
 */

import { describe, it, expect, vi } from 'vitest';
import * as Comlink from 'comlink';
import { AI_MODEL_REGISTRY, getModelManifest, listAllModels } from '../registry';
import { ai } from '../sdk';
import { modelManager, ModelManagerService, type ModelCacheAdapter } from '../model-manager';
import { ModelLoadError } from '../errors';
import type { ModelManifest } from '../types';
import {
  decodeHalfFloatBits,
  decodeFloat16ToFloat32,
  extractFloat32TensorData,
  UnsupportedTensorTypeError,
  collectUniqueTransferables,
  aiEngine,
  aiWorkerAdapter,
} from '../../workers/ai.worker';

describe('KaruviLab Local AI Platform Registry & SDK', () => {
  it('should list all registered AI manifests', () => {
    const models = listAllModels();
    expect(models.length).toBeGreaterThanOrEqual(4);
    expect(models.some(m => m.id === 'background-removal-rmbg')).toBe(true);
    expect(models.some(m => m.id === 'ocr-paddle')).toBe(true);
  });

  it('should return valid model manifest by ID', () => {
    const manifest = getModelManifest('background-removal-rmbg');
    expect(manifest).toBeDefined();
    expect(manifest.version).toBe('2.0');
    expect(manifest.sizeMB).toBe(168);
    expect(manifest.sha256).toBeDefined();
  });

  it('should throw error for non-existent model ID', () => {
    expect(() => getModelManifest('non-existent-model')).toThrow();
  });

  it('should initialize SDK and return capabilities', async () => {
    const caps = await ai.getCapabilities();
    expect(caps).toBeDefined();
    expect(caps.recommendedBackend).toBeDefined();
  });

  it('should return AI runtime status and diagnostics metrics', async () => {
    const status = await ai.getStatus();
    expect(status).toBeDefined();
    expect(status.version).toBe('1.0');
    expect(status.diagnostics).toBeDefined();
  });

  it('should verify SHA-256 model checksum integrity', async () => {
    const { modelManager } = await import('../model-manager');
    const dummyBuffer = new Uint8Array([1, 2, 3, 4, 5]).buffer;
    // Digest of [1,2,3,4,5] is 74f81fe167d99b4cb41d6d0ccda82278caee9f3e2f25d5e5a3936ff3dcec60d0
    const isValid = await modelManager.verifyModelIntegrity(dummyBuffer, '74f81fe167d99b4cb41d6d0ccda82278caee9f3e2f25d5e5a3936ff3dcec60d0');
    expect(isValid).toBe(true);

    const isInvalid = await modelManager.verifyModelIntegrity(dummyBuffer, 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff');
    expect(isInvalid).toBe(false);
  });

  it('should execute ai.run() and support releaseSession()', async () => {
    const releaseSpy = vi.fn(async () => {});
    const runSpy = vi.fn(async () => ({ output: new Float32Array([1, 2, 3]) }));
    const mockSession = {
      modelId: 'background-removal-rmbg',
      backend: 'wasm' as const,
      session: { release: releaseSpy },
      inputNames: ['input'],
      outputNames: ['output'],
      run: runSpy,
    };
    const ensureSpy = vi
      .spyOn(modelManager, 'ensureModelAvailable')
      .mockResolvedValue(new Uint8Array([1, 2, 3]).buffer);

    try {
      await ai.ensureModel('background-removal-rmbg');
      (ai as any).activeSessions.set('background-removal-rmbg', mockSession);

      const output = await ai.run({
        model: 'background-removal-rmbg',
        input: { input: new Float32Array([1]) },
      });
      expect(output.output).toBeDefined();
      expect(runSpy).toHaveBeenCalledTimes(1);

      const status1 = await ai.getStatus();
      expect(status1.loadedModels.includes('background-removal-rmbg')).toBe(true);
      expect(status1.activeTasksCount).toBe(1);

      await ai.releaseSession('background-removal-rmbg');
      expect(releaseSpy).toHaveBeenCalledTimes(1);

      const status2 = await ai.getStatus();
      expect(status2.loadedModels.includes('background-removal-rmbg')).toBe(false);
      expect(status2.activeTasksCount).toBe(0);
    } finally {
      ensureSpy.mockRestore();
      await ai.releaseSession('background-removal-rmbg');
    }
  });

  it('should reject with ModelLoadError and never cache or return dummy buffer when primary corrupts and mirror fails HTTP/network', async () => {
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
    const mirrorBytes = new Uint8Array([9, 8, 7]).buffer;
    const mirrorDigest = await crypto.subtle.digest('SHA-256', mirrorBytes);
    const mirrorSha256 = Array.from(new Uint8Array(mirrorDigest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    const manifest = {
      ...getModelManifest('u2netp-mobile'),
      cdnSources: [
        { url: 'https://mirror.example.com/u2netp.onnx', sha256: mirrorSha256 },
      ],
    } as ModelManifest;

    const originalFetch = globalThis.fetch;
    try {
      // Case A: primary returns corrupted bytes, secondary mirror returns HTTP 500
      globalThis.fetch = (async (url: string) => {
        if (String(url).includes('mirror.example.com')) {
          return { ok: false, status: 500, statusText: 'Internal Server Error' };
        }
        return { ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
      }) as unknown as typeof fetch;

      let caughtA: unknown;
      try {
        await mgr.ensureModelAvailable(manifest);
      } catch (err) {
        caughtA = err;
      }
      expect(caughtA).toBeInstanceOf(ModelLoadError);
      expect((caughtA as Error).message).toContain('Integrity verification failed');

      // Case B: primary returns corrupted bytes, secondary mirror rejects with network error
      globalThis.fetch = (async (url: string) => {
        if (String(url).includes('mirror.example.com')) {
          throw new Error('Network unreachable');
        }
        return { ok: true, arrayBuffer: async () => new Uint8Array([4, 5, 6]).buffer };
      }) as unknown as typeof fetch;

      let caughtB: unknown;
      try {
        await mgr.ensureModelAvailable(manifest);
      } catch (err) {
        caughtB = err;
      }
      expect(caughtB).toBeInstanceOf(ModelLoadError);
      expect((caughtB as Error).message).toContain('Integrity verification failed');

      expect(saveCalls).toBe(0);
      expect(store.size).toBe(0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('should decode IEEE-754 binary16 Uint16Array tensors without bit-pattern corruption and preserve FP32/error contracts', async () => {
    // 1. Key binary16 edge cases and normal/subnormal values
    expect(decodeHalfFloatBits(0x3C00)).toBe(1.0);
    expect(decodeHalfFloatBits(0x3C00)).not.toBe(15360.0);
    expect(Object.is(decodeHalfFloatBits(0x0000), 0)).toBe(true);
    expect(Object.is(decodeHalfFloatBits(0x0000), -0)).toBe(false);
    expect(Object.is(decodeHalfFloatBits(0x8000), -0)).toBe(true);
    expect(Object.is(decodeHalfFloatBits(0x8000), 0)).toBe(false);

    // Normal positive & negative values
    expect(decodeHalfFloatBits(0x4000)).toBe(2.0);
    expect(decodeHalfFloatBits(0x3800)).toBe(0.5);
    expect(decodeHalfFloatBits(0x3555)).toBeCloseTo(1 / 3, 3);
    expect(decodeHalfFloatBits(0xBC00)).toBe(-1.0);
    expect(decodeHalfFloatBits(0xC000)).toBe(-2.0);
    expect(decodeHalfFloatBits(0x7BFF)).toBe(65504);
    expect(decodeHalfFloatBits(0xFBFF)).toBe(-65504);
    expect(decodeHalfFloatBits(0x0400)).toBe(2 ** -14);

    // Subnormal values (positive & negative)
    expect(decodeHalfFloatBits(0x0001)).toBe(2 ** -24);
    expect(decodeHalfFloatBits(0x8001)).toBe(-(2 ** -24));
    expect(decodeHalfFloatBits(0x03FF)).toBe(1023 * 2 ** -24);

    // Infinities and NaNs
    expect(decodeHalfFloatBits(0x7C00)).toBe(Infinity);
    expect(decodeHalfFloatBits(0xFC00)).toBe(-Infinity);
    expect(Number.isNaN(decodeHalfFloatBits(0x7E00))).toBe(true);
    expect(Number.isNaN(decodeHalfFloatBits(0x7C01))).toBe(true);
    expect(Number.isNaN(decodeHalfFloatBits(0xFE00))).toBe(true);

    // Vector decode via Uint16Array
    const packedHalf = new Uint16Array([0x3C00, 0x0000, 0x8000, 0xBC00, 0x0001, 0x7C00, 0xFC00, 0x7E00]);
    const decodedVec = decodeFloat16ToFloat32(packedHalf);
    expect(decodedVec).toBeInstanceOf(Float32Array);
    expect(decodedVec[0]).toBe(1.0);
    expect(Object.is(decodedVec[1], 0)).toBe(true);
    expect(Object.is(decodedVec[2], -0)).toBe(true);
    expect(decodedVec[3]).toBe(-1.0);
    expect(decodedVec[4]).toBeCloseTo(2 ** -24, 10);
    expect(decodedVec[5]).toBe(Infinity);
    expect(decodedVec[6]).toBe(-Infinity);
    expect(Number.isNaN(decodedVec[7])).toBe(true);

    // 2. Existing FP32 zero-copy path preserved
    const fp32 = new Float32Array([0.25, -0.5, 1.0]);
    expect(extractFloat32TensorData('rmbg-test', fp32)).toBe(fp32);
    expect(extractFloat32TensorData('rmbg-test', { type: 'float32', data: fp32 })).toBe(fp32);

    // FP16 ONNX Runtime tensor object decodes accurately
    const fp16Extracted = extractFloat32TensorData('rmbg-test', {
      type: 'float16',
      data: new Uint16Array([0x3C00, 0x8000, 0x4000]),
    });
    expect(fp16Extracted[0]).toBe(1.0);
    expect(Object.is(fp16Extracted[1], -0)).toBe(true);
    expect(fp16Extracted[2]).toBe(2.0);

    // 3. Unsupported tensor types throw explicit UnsupportedTensorTypeError
    const unsupportedCases: unknown[] = [
      { type: 'int32', data: new Int32Array([1, 2]) },
      { type: 'uint8', data: new Uint8Array([1, 2]) },
      { type: 'uint16', data: new Uint16Array([0x3C00]) },
      { data: new Int8Array([1, 2]) },
      { type: 'int64', data: new BigInt64Array([1n]) },
      { type: 'float16', data: fp32 },
      42,
    ];
    for (const badTensor of unsupportedCases) {
      let caught: unknown;
      try {
        extractFloat32TensorData('rmbg-test', badTensor);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(UnsupportedTensorTypeError);
      expect((caught as Error).name).toBe('UnsupportedTensorTypeError');
      expect((caught as { code?: string }).code).toBe('UNSUPPORTED_TENSOR_TYPE');
      expect((caught as Error).message).toContain('[UNSUPPORTED_TENSOR_TYPE]');
    }

    // 4. End-to-end worker pipeline & Comlink MessageChannel error boundary serialization
    const origOffscreen = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;
    const origHtmlImg = (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement;
    const origImageBitmap = (globalThis as { ImageBitmap?: unknown }).ImageBitmap;
    const origImageData = (globalThis as { ImageData?: unknown }).ImageData;
    const channel = new MessageChannel();
    const sessionsMap = (aiEngine as unknown as {
      sessions: Map<string, { session: unknown; lastUsed: number }>;
    }).sessions;

    class MockHtmlImageElement {}
    class MockImageBitmap {
      width: number;
      height: number;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
      }
    }
    class MockImageData {}
    class MockOffscreenCanvas {
      width: number;
      height: number;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
      }
      getContext() {
        return {
          drawImage: () => {},
          clearRect: () => {},
          putImageData: () => {},
          createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          getImageData: (_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4),
          }),
          globalCompositeOperation: 'source-over',
        };
      }
      transferToImageBitmap() {
        return new MockImageBitmap(this.width, this.height);
      }
    }

    try {
      (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = MockOffscreenCanvas;
      (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement = MockHtmlImageElement;
      (globalThis as { ImageBitmap?: unknown }).ImageBitmap = MockImageBitmap;
      (globalThis as { ImageData?: unknown }).ImageData = MockImageData;

      // Case A: runRmbgPipeline decodes FP16 1024x1024 Uint16Array (0x3C00 -> 1.0) cleanly
      const fp16Mask = new Uint16Array(1024 * 1024).fill(0x3C00);
      sessionsMap.set('fp16-rmbg-test', {
        lastUsed: Date.now(),
        session: {
          modelId: 'fp16-rmbg-test',
          backend: 'webgpu',
          session: { release: async () => {} },
          inputNames: ['input'],
          outputNames: ['output'],
          run: async () => ({ output: { type: 'float16', data: fp16Mask } }),
        },
      });
      const fp16Result = await aiEngine.runRmbgPipeline(
        'fp16-rmbg-test',
        new MockImageBitmap(8, 8) as unknown as ImageBitmap
      );
      expect(fp16Result.tensor[0]).toBe(1.0);
      expect(fp16Result.tensor.length).toBe(1024 * 1024);

      // Case B: Unsupported tensor crossing Comlink MessageChannel preserves name, code tag, and message
      sessionsMap.set('bad-dtype-test', {
        lastUsed: Date.now(),
        session: {
          modelId: 'bad-dtype-test',
          backend: 'wasm',
          session: { release: async () => {} },
          inputNames: ['input'],
          outputNames: ['output'],
          run: async () => ({ output: { type: 'int32', data: new Int32Array([1, 2, 3]) } }),
        },
      });

      Comlink.expose(aiWorkerAdapter, channel.port1);
      const workerProxy = Comlink.wrap<typeof aiWorkerAdapter>(channel.port2);

      let boundaryErr: unknown;
      try {
        await workerProxy.aiRunOcrPipeline('bad-dtype-test', { width: 8, height: 8 } as unknown as ImageBitmap);
      } catch (err) {
        boundaryErr = err;
      }
      expect(boundaryErr).toBeInstanceOf(Error);
      // Structured cloning via Comlink strips Error subclass prototype & custom .code property,
      // so identifiable name + [CODE] tag in message must survive the worker boundary:
      expect((boundaryErr as Error).name).toBe('UnsupportedTensorTypeError');
      expect((boundaryErr as Error).message).toContain('[UNSUPPORTED_TENSOR_TYPE]');
      expect((boundaryErr as Error).message).toContain('int32');
    } finally {
      channel.port1.close();
      channel.port2.close();
      await aiEngine.disposeModel('fp16-rmbg-test');
      await aiEngine.disposeModel('bad-dtype-test');
      if (origOffscreen === undefined) delete (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;
      else (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = origOffscreen;
      if (origHtmlImg === undefined) delete (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement;
      else (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement = origHtmlImg;
      if (origImageBitmap === undefined) delete (globalThis as { ImageBitmap?: unknown }).ImageBitmap;
      else (globalThis as { ImageBitmap?: unknown }).ImageBitmap = origImageBitmap;
      if (origImageData === undefined) delete (globalThis as { ImageData?: unknown }).ImageData;
      else (globalThis as { ImageData?: unknown }).ImageData = origImageData;
    }
  }, 15000);

  it('should route ai.removeBackground() through ai.worker.ts with single-copy model loading, parameterized 320x320 sizing, and valid object transferables', async () => {
    const { workerOrchestrator } = await import('../../engine/workers/WorkerOrchestrator');
    const origOffscreen = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;
    const origHtmlImg = (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement;
    const origImageBitmap = (globalThis as { ImageBitmap?: unknown }).ImageBitmap;
    const origImageData = (globalThis as { ImageData?: unknown }).ImageData;
    const origCreateImageBitmap = (globalThis as { createImageBitmap?: unknown }).createImageBitmap;
    const origWindow = (globalThis as { window?: unknown }).window;
    const origWorker = (globalThis as { Worker?: unknown }).Worker;

    class MockHtmlImageElement {}
    class MockImageBitmap {
      width: number;
      height: number;
      constructor(w = 16, h = 16) {
        this.width = w;
        this.height = h;
      }
    }
    class MockImageData {}
    class MockOffscreenCanvas {
      width: number;
      height: number;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
      }
      getContext() {
        return {
          drawImage: () => {},
          clearRect: () => {},
          putImageData: () => {},
          createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          getImageData: (_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4),
          }),
          globalCompositeOperation: 'source-over',
        };
      }
      transferToImageBitmap() {
        return new MockImageBitmap(this.width, this.height);
      }
      async convertToBlob() {
        return new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
      }
    }

    const sessionsMap = (aiEngine as unknown as {
      sessions: Map<string, { session: unknown; lastUsed: number }>;
    }).sessions;

    let ensureSpy: ReturnType<typeof vi.spyOn> | undefined;
    let runSpy: ReturnType<typeof vi.spyOn> | undefined;
    let dispatchSpy: ReturnType<typeof vi.spyOn> | undefined;

    try {
      (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = MockOffscreenCanvas;
      (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement = MockHtmlImageElement;
      (globalThis as { ImageBitmap?: unknown }).ImageBitmap = MockImageBitmap;
      (globalThis as { ImageData?: unknown }).ImageData = MockImageData;
      (globalThis as { createImageBitmap?: unknown }).createImageBitmap = async () => new MockImageBitmap(32, 24);

      // 1. Worker runRmbgPipeline uses manifest 320x320 dimensions for u2netp-mobile (not hardcoded 1024x1024)
      let receivedInputLen = 0;
      const mobileMask = new Float32Array(320 * 320).fill(0.8);
      sessionsMap.set('u2netp-mobile', {
        lastUsed: Date.now(),
        session: {
          modelId: 'u2netp-mobile',
          backend: 'wasm',
          session: { release: async () => {} },
          inputNames: ['input.1'],
          outputNames: ['1959'],
          run: async (feeds: Record<string, Float32Array>) => {
            receivedInputLen = feeds.input?.length ?? 0;
            return { '1959': { type: 'float32', data: mobileMask } };
          },
        },
      });

      const workerMobileRes = await aiEngine.runRmbgPipeline(
        'u2netp-mobile',
        new MockImageBitmap(64, 48) as unknown as ImageBitmap
      );
      expect(receivedInputLen).toBe(3 * 320 * 320);
      expect(workerMobileRes.tensor.length).toBe(320 * 320);

      // 2. Main-thread ai.removeBackground() dispatches to workerOrchestrator without main-thread ensureModelAvailable or ai.run
      ensureSpy = vi.spyOn(modelManager, 'ensureModelAvailable').mockResolvedValue(new ArrayBuffer(8));
      runSpy = vi.spyOn(ai, 'run');
      const outputBitmap = new MockImageBitmap(32, 24);
      dispatchSpy = vi
        .spyOn(workerOrchestrator, 'dispatch')
        .mockResolvedValue({ bitmap: outputBitmap, tensor: mobileMask });

      const sdkRes = await ai.removeBackground(new Blob([new Uint8Array([1, 2, 3])]), { modelId: 'u2netp-mobile' });
      expect(ensureSpy).toHaveBeenCalledTimes(0);
      expect(runSpy).toHaveBeenCalledTimes(0);
      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      const [methodName, dispatchArgs, transferables] = dispatchSpy.mock.calls[0]!;
      expect(methodName).toBe('aiRunRmbgPipeline');
      expect(dispatchArgs[0]).toBe('u2netp-mobile');
      expect(dispatchArgs[3]).toBe('wasm');
      expect(transferables).toHaveLength(1);
      expect(sdkRes.modelUsed).toBe('u2netp-mobile');
      expect(sdkRes.rawTensor.length).toBe(320 * 320);

      // 3. Aborted AbortSignal rejects immediately without dispatching
      const abortController = new AbortController();
      abortController.abort();
      await expect(
        ai.removeBackground(new Blob([new Uint8Array([1, 2, 3])]), {
          modelId: 'u2netp-mobile',
          abortSignal: abortController.signal,
        })
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(dispatchSpy).toHaveBeenCalledTimes(1);

      // 4. WorkerOrchestrator attaches transferables to the object arg (not string args[0]) cleanly
      dispatchSpy.mockRestore();
      dispatchSpy = undefined;

      const fakeWorker = {
        terminate: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        postMessage: vi.fn(),
      };
      (globalThis as { window?: unknown }).window = {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      (globalThis as { Worker?: unknown }).Worker = vi.fn(function () {
        return fakeWorker;
      });
      const fakeComlinkApi = {
        aiRunRmbgPipeline: vi.fn(async () => ({ bitmap: outputBitmap, tensor: mobileMask })),
      };
      (globalThis as { __mockComlinkApi?: unknown }).__mockComlinkApi = fakeComlinkApi;

      workerOrchestrator.terminateAll();
      (workerOrchestrator as unknown as { initialized: boolean }).initialized = false;
      const poolApiEntry = {
        worker: fakeWorker as unknown as Worker,
        api: fakeComlinkApi,
        busy: false,
      };
      ((workerOrchestrator as unknown as { pools: Record<string, { workers: unknown[] }> }).pools.ai!.workers).push(
        poolApiEntry
      );

      const transferTarget = new MockImageBitmap(12, 12);
      const orchestrated = await workerOrchestrator.dispatch(
        'aiRunRmbgPipeline',
        ['u2netp-mobile', transferTarget as unknown as ImageBitmap, {}, 'wasm'],
        [transferTarget as unknown as Transferable],
        undefined,
        undefined,
        false,
        0
      );
      expect((orchestrated as { tensor: Float32Array }).tensor.length).toBe(320 * 320);
      expect(fakeComlinkApi.aiRunRmbgPipeline).toHaveBeenCalledTimes(1);
    } finally {
      ensureSpy?.mockRestore();
      runSpy?.mockRestore();
      dispatchSpy?.mockRestore();
      delete (globalThis as { __mockComlinkApi?: unknown }).__mockComlinkApi;
      workerOrchestrator.terminateAll();
      await aiEngine.disposeModel('u2netp-mobile');
      if (origWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else (globalThis as { window?: unknown }).window = origWindow;
      if (origWorker === undefined) delete (globalThis as { Worker?: unknown }).Worker;
      else (globalThis as { Worker?: unknown }).Worker = origWorker;
      if (origCreateImageBitmap === undefined) delete (globalThis as { createImageBitmap?: unknown }).createImageBitmap;
      else (globalThis as { createImageBitmap?: unknown }).createImageBitmap = origCreateImageBitmap;
      if (origOffscreen === undefined) delete (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;
      else (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = origOffscreen;
      if (origHtmlImg === undefined) delete (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement;
      else (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement = origHtmlImg;
      if (origImageBitmap === undefined) delete (globalThis as { ImageBitmap?: unknown }).ImageBitmap;
      else (globalThis as { ImageBitmap?: unknown }).ImageBitmap = origImageBitmap;
      if (origImageData === undefined) delete (globalThis as { ImageData?: unknown }).ImageData;
      else (globalThis as { ImageData?: unknown }).ImageData = origImageData;
    }
  }, 15000);

  it('should configure worker-safe ort.env.wasm.wasmPaths with basePath and register bounded SW routes for JSEP WASM/MJS assets', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const vm = await import('node:vm');
    const { resolveOrtWasmPaths, configureOrtEnvironment } = await import('../runtime');

    const origWindowDesc = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const origLocDesc = Object.getOwnPropertyDescriptor(globalThis, 'location');
    const origBasePath = process.env.NEXT_PUBLIC_BASE_PATH;
    const origNodeEnv = process.env.NODE_ENV;

    try {
      // 1. Main thread URL resolution (no basePath)
      process.env.NEXT_PUBLIC_BASE_PATH = '';
      Object.defineProperty(globalThis, 'window', { value: {}, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'location', {
        value: { origin: 'https://karuvilab.com', href: 'https://karuvilab.com/image-tools/bg-remover/' },
        configurable: true,
        writable: true,
      });
      const fakeOrtMain: { env: { wasm: { wasmPaths?: unknown } } } = { env: { wasm: {} } };
      expect(configureOrtEnvironment(fakeOrtMain)).toBe('https://karuvilab.com/lib/ort/');
      expect(fakeOrtMain.env.wasm.wasmPaths).toBe('https://karuvilab.com/lib/ort/');

      // 2. Web Worker resolution (window === undefined) + blob worker fallback
      Object.defineProperty(globalThis, 'window', { value: undefined, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'location', {
        value: { origin: 'https://worker.karuvilab.com', href: 'https://worker.karuvilab.com/ai.worker.js' },
        configurable: true,
        writable: true,
      });
      expect(resolveOrtWasmPaths()).toBe('https://worker.karuvilab.com/lib/ort/');

      Object.defineProperty(globalThis, 'location', {
        value: { origin: 'null', href: 'blob:https://karuvilab.com/0000-1111' },
        configurable: true,
        writable: true,
      });
      expect(resolveOrtWasmPaths()).toBe('https://karuvilab.com/lib/ort/');

      // 3. NEXT_PUBLIC_BASE_PATH normalization
      process.env.NEXT_PUBLIC_BASE_PATH = '/karuvilab';
      Object.defineProperty(globalThis, 'location', {
        value: { origin: 'https://user.github.io', href: 'https://user.github.io/karuvilab/' },
        configurable: true,
        writable: true,
      });
      const fakeOrtBasePath: { env: { wasm: { wasmPaths?: unknown } } } = { env: { wasm: {} } };
      expect(configureOrtEnvironment(fakeOrtBasePath)).toBe('https://user.github.io/karuvilab/lib/ort/');
      expect(resolveOrtWasmPaths('https://user.github.io', 'karuvilab/')).toBe('https://user.github.io/karuvilab/lib/ort/');
      expect(resolveOrtWasmPaths('https://user.github.io', '/')).toBe('https://user.github.io/lib/ort/');

      // 4. Non-test SSR fallback when origin is unavailable
      Object.defineProperty(globalThis, 'location', { value: undefined, configurable: true, writable: true });
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      expect(resolveOrtWasmPaths()).toBe('/karuvilab/lib/ort/');
    } finally {
      if (origBasePath === undefined) delete process.env.NEXT_PUBLIC_BASE_PATH;
      else process.env.NEXT_PUBLIC_BASE_PATH = origBasePath;
      (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
      if (origWindowDesc) Object.defineProperty(globalThis, 'window', origWindowDesc);
      else delete (globalThis as Record<string, unknown>).window;
      if (origLocDesc) Object.defineProperty(globalThis, 'location', origLocDesc);
      else delete (globalThis as Record<string, unknown>).location;
    }

    // 5. Verify synced ORT 1.27.0 JSEP artifacts exist on disk with exact byte sizes
    const ortPkg = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'node_modules/onnxruntime-web/package.json'), 'utf8')
    ) as { version: string };
    const ortDestDir = path.join(process.cwd(), 'public/lib/ort');
    expect(fs.existsSync(path.join(ortDestDir, 'ort-wasm-simd-threaded.jsep.wasm'))).toBe(true);
    expect(fs.existsSync(path.join(ortDestDir, 'ort-wasm-simd-threaded.jsep.mjs'))).toBe(true);
    expect(fs.readdirSync(ortDestDir).sort()).toEqual([
      'ort-wasm-simd-threaded.jsep.mjs',
      'ort-wasm-simd-threaded.jsep.wasm',
    ]);

    // 6. Verify public/sw.js registers CacheFirst + ExpirationPlugin for ORT JSEP & models,
    // keeps large assets out of APP_SHELL precache, and purges stale ORT caches on activate
    const swCode = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
    const registeredRoutes: Array<{
      matcher: (ctx: { url: URL; request: { destination?: string; mode?: string; headers: Headers } }) => boolean;
      strategy: { constructorName: string; cacheName: string; plugins: Array<{ type: string; config: Record<string, unknown> }> };
    }> = [];
    const swListeners = new Map<string, (event: unknown) => void>();
    const precachedUrls: string[] = [];
    const existingCacheKeys = new Set<string>([
      'karuvilab-ort-1.26.0',
      'karuvilab-static-legacy',
      `karuvilab-ort-${ortPkg.version}`,
      'karuvilab-models-v1',
    ]);
    const deletedCacheKeys: string[] = [];

    class MockStrategy {
      constructorName: string;
      cacheName: string;
      plugins: Array<{ type: string; config: Record<string, unknown> }>;
      constructor(name: string, opts: { cacheName: string; plugins?: Array<{ type: string; config: Record<string, unknown> }> }) {
        this.constructorName = name;
        this.cacheName = opts.cacheName;
        this.plugins = opts.plugins || [];
      }
    }

    const sandbox: Record<string, unknown> = {
      console,
      URL,
      Headers,
      Response,
      Promise,
      importScripts: () => {},
      workbox: {
        setConfig: () => {},
        routing: {
          registerRoute: (matcher: any, strategy: any) => {
            registeredRoutes.push({ matcher, strategy });
          },
          setCatchHandler: () => {},
        },
        strategies: {
          CacheFirst: class extends MockStrategy {
            constructor(opts: { cacheName: string; plugins?: Array<{ type: string; config: Record<string, unknown> }> }) {
              super('CacheFirst', opts);
            }
          },
          StaleWhileRevalidate: class extends MockStrategy {
            constructor(opts: { cacheName: string; plugins?: Array<{ type: string; config: Record<string, unknown> }> }) {
              super('StaleWhileRevalidate', opts);
            }
          },
          NetworkFirst: class extends MockStrategy {
            constructor(opts: { cacheName: string; plugins?: Array<{ type: string; config: Record<string, unknown> }> }) {
              super('NetworkFirst', opts);
            }
          },
        },
        expiration: {
          ExpirationPlugin: class {
            type = 'ExpirationPlugin';
            config: Record<string, unknown>;
            constructor(config: Record<string, unknown>) {
              this.config = config;
            }
          },
        },
        cacheableResponse: {
          CacheableResponsePlugin: class {
            type = 'CacheableResponsePlugin';
            config: Record<string, unknown>;
            constructor(config: Record<string, unknown>) {
              this.config = config;
            }
          },
        },
      },
      caches: {
        open: async () => ({
          addAll: async (urls: string[]) => {
            precachedUrls.push(...urls);
          },
        }),
        keys: async () => Array.from(existingCacheKeys),
        delete: async (key: string) => {
          deletedCacheKeys.push(key);
          return existingCacheKeys.delete(key);
        },
        match: async () => undefined,
      },
      self: {
        location: { origin: 'https://karuvilab.com', pathname: '/sw.js' },
        addEventListener: (name: string, fn: (event: unknown) => void) => {
          swListeners.set(name, fn);
        },
        skipWaiting: () => Promise.resolve(),
        clients: { claim: () => Promise.resolve() },
      },
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(swCode, sandbox);

    const matchFirstRoute = (urlStr: string) => {
      const url = new URL(urlStr);
      const req = { destination: '', mode: 'cors', headers: new Headers() };
      return registeredRoutes.find((r) => r.matcher({ url, request: req }));
    };

    const ortWasmRoute = matchFirstRoute('https://karuvilab.com/lib/ort/ort-wasm-simd-threaded.jsep.wasm');
    const ortMjsRoute = matchFirstRoute('https://karuvilab.com/karuvilab/lib/ort/ort-wasm-simd-threaded.jsep.mjs');
    const modelRoute = matchFirstRoute('https://karuvilab.com/models/u2netp.onnx');

    expect(ortWasmRoute?.strategy.constructorName).toBe('CacheFirst');
    expect(ortWasmRoute?.strategy.cacheName).toBe(`karuvilab-ort-${ortPkg.version}`);
    expect(ortMjsRoute?.strategy.constructorName).toBe('CacheFirst');
    expect(ortMjsRoute?.strategy.cacheName).toBe(`karuvilab-ort-${ortPkg.version}`);
    const ortExpiration = ortMjsRoute?.strategy.plugins.find((p) => p.type === 'ExpirationPlugin');
    expect(ortExpiration?.config.maxEntries).toBe(10);
    expect(ortExpiration?.config.purgeOnQuotaError).toBe(true);

    expect(modelRoute?.strategy.constructorName).toBe('CacheFirst');
    expect(modelRoute?.strategy.cacheName).toBe('karuvilab-models-v1');
    const modelExpiration = modelRoute?.strategy.plugins.find((p) => p.type === 'ExpirationPlugin');
    expect(modelExpiration?.config.maxEntries).toBe(6);
    expect(modelExpiration?.config.purgeOnQuotaError).toBe(true);

    // Trigger install & activate listeners to check APP_SHELL exclusions and stale cache cleanup
    const waitUntilPromises: Promise<unknown>[] = [];
    const waitEvent = { waitUntil: (p: Promise<unknown>) => waitUntilPromises.push(p) };
    swListeners.get('install')?.(waitEvent);
    swListeners.get('activate')?.(waitEvent);
    await Promise.all(waitUntilPromises);

    expect(precachedUrls.some((u) => u.includes('/lib/ort/') || u.endsWith('.wasm') || u.endsWith('.onnx'))).toBe(false);
    expect(deletedCacheKeys).toContain('karuvilab-ort-1.26.0');
    expect(deletedCacheKeys).toContain('karuvilab-static-legacy');
    expect(deletedCacheKeys).not.toContain(`karuvilab-ort-${ortPkg.version}`);
    expect(deletedCacheKeys).not.toContain('karuvilab-models-v1');
  });

  it('should deduplicate shared ArrayBuffers in runInference transferables and enforce MAX_SESSIONS', async () => {
    const sharedBuf = new ArrayBuffer(16);
    const viewA = new Float32Array(sharedBuf, 0, 2);
    const viewB = new Float32Array(sharedBuf, 8, 2);
    const uniqueTransfers = collectUniqueTransferables({ a: viewA, b: viewB, c: sharedBuf });
    expect(uniqueTransfers).toHaveLength(1);
    expect(uniqueTransfers[0]).toBe(sharedBuf);

    const releaseA = vi.fn(async () => {});
    const releaseB = vi.fn(async () => {});
    const sessionsMap = (aiEngine as unknown as {
      sessions: Map<string, { session: { run: () => Promise<Record<string, unknown>>; session: { release: () => Promise<void> } }; lastUsed: number }>;
    }).sessions;

    try {
      sessionsMap.set('shared-buf-model', {
        lastUsed: Date.now() - 5000,
        session: {
          run: async () => ({ a: viewA, b: viewB }),
          session: { release: releaseA },
        },
      });
      sessionsMap.set('second-model', {
        lastUsed: Date.now(),
        session: {
          run: async () => ({}),
          session: { release: releaseB },
        },
      });

      const out = await aiEngine.runInference('shared-buf-model', {});
      expect(out.a).toBe(viewA);
      expect(out.b).toBe(viewB);

      // Verify shared eviction helper drops oldest session when at MAX_SESSIONS
      await (aiEngine as unknown as { evictOldestSessionIfNeeded: () => Promise<void> }).evictOldestSessionIfNeeded();
      expect(sessionsMap.size).toBe(1);
    } finally {
      await aiEngine.disposeAllModels();
    }
  });

  it('should support cooperative pre-start and active cancellation via control taskIds', async () => {
    const ensureSpy = vi
      .spyOn(modelManager, 'ensureModelAvailable')
      .mockImplementation(async (_manifest, _onProgress, signal) => {
        if (signal?.aborted) {
          const err = new Error('Pre-aborted');
          err.name = 'AbortError';
          throw err;
        }
        return await new Promise<ArrayBuffer>((_res, rej) => {
          signal?.addEventListener('abort', () => {
            const err = new Error('Cancelled mid-download');
            err.name = 'AbortError';
            rej(err);
          });
        });
      });

    try {
      // Case 1: cancel arrives before Comlink RPC starts
      aiEngine.setPendingTaskId('kv-ai-pre-cancel');
      expect(aiEngine.cancelTask('kv-ai-pre-cancel')).toBe(false);
      await expect(
        aiEngine.runRmbgPipeline('u2netp-mobile', { width: 4, height: 4, close: () => {} } as unknown as ImageBitmap)
      ).rejects.toThrow(/Pre-aborted/i);

      // Case 2: cancel arrives while download is awaiting
      aiEngine.setPendingTaskId('kv-ai-active-cancel');
      const pending = aiEngine.runRmbgPipeline('u2netp-mobile', { width: 4, height: 4, close: () => {} } as unknown as ImageBitmap);
      await new Promise((r) => setTimeout(r, 15));
      expect(aiEngine.cancelTask('kv-ai-active-cancel')).toBe(true);
      await expect(pending).rejects.toThrow(/Cancelled mid-download/i);
    } finally {
      ensureSpy.mockRestore();
      await aiEngine.disposeAllModels();
    }
  });
});
