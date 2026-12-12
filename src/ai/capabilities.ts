/**
 * KaruviLab (KV) Local AI Engine - Browser Capabilities Detector
 * Detects WebGPU, WASM SIMD, SharedArrayBuffer, Threads, and selects optimal backend
 */

import { CapabilitiesResult, ModelBackend } from './types';

interface GpuAdapterLike {
  features?: {
    has?: (feature: string) => boolean;
  };
}

interface NavigatorWithGpu {
  gpu?: {
    requestAdapter?: () => Promise<GpuAdapterLike | null>;
  };
}

let cachedCapabilities: CapabilitiesResult | null = null;

export function resetCapabilitiesCache(): void {
  cachedCapabilities = null;
}

export async function detectCapabilities(options?: { forceRefresh?: boolean }): Promise<CapabilitiesResult> {
  if (cachedCapabilities && !options?.forceRefresh) {
    return cachedCapabilities;
  }

  const runtimeGlobal = globalThis as typeof globalThis & {
    navigator?: NavigatorWithGpu;
    indexedDB?: IDBFactory;
    importScripts?: unknown;
    WorkerGlobalScope?: unknown;
    crossOriginIsolated?: boolean;
  };

  const nav = runtimeGlobal.navigator;
  const indexedDBAvailable =
    typeof runtimeGlobal.indexedDB !== 'undefined' &&
    runtimeGlobal.indexedDB !== null &&
    typeof runtimeGlobal.indexedDB.open === 'function';

  let webgpu = false;
  let webgpuShaderF16 = false;
  const gpu = nav?.gpu;
  if (gpu && typeof gpu.requestAdapter === 'function') {
    try {
      const adapter = await gpu.requestAdapter();
      if (adapter) {
        webgpu = true;
        webgpuShaderF16 = Boolean(
          adapter.features &&
          typeof adapter.features.has === 'function' &&
          adapter.features.has('shader-f16')
        );
      }
    } catch {
      webgpu = false;
      webgpuShaderF16 = false;
    }
  }

  const sharedArrayBuffer =
    typeof SharedArrayBuffer !== 'undefined' &&
    (!('crossOriginIsolated' in runtimeGlobal) || runtimeGlobal.crossOriginIsolated !== false);

  const canUseWorkers =
    typeof Worker !== 'undefined' ||
    typeof runtimeGlobal.WorkerGlobalScope !== 'undefined' ||
    typeof runtimeGlobal.importScripts === 'function';

  const threads = sharedArrayBuffer && canUseWorkers;

  const wasm = typeof WebAssembly !== 'undefined' && typeof WebAssembly.validate === 'function';
  let wasmSimd = false;
  if (wasm) {
    try {
      // Test WASM SIMD support via a minimal valid SIMD v128.const opcode module
      wasmSimd = WebAssembly.validate(
        new Uint8Array([
          0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
          0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b, 0x03,
          0x02, 0x01, 0x00, 0x0a, 0x16, 0x01, 0x14, 0x00,
          0xfd, 0x0c,
          0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
          0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
          0x0b
        ])
      );
    } catch {
      wasmSimd = false;
    }
  }

  const recommendedBackend: ModelBackend = webgpu ? 'webgpu' : 'wasm';

  cachedCapabilities = {
    webgpu,
    webgpuShaderF16,
    wasm,
    wasmSimd,
    threads,
    sharedArrayBuffer,
    indexedDB: indexedDBAvailable,
    recommendedBackend
  };

  return cachedCapabilities;
}
