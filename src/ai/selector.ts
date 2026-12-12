/**
 * KaruviLab (KV) AI Engine - Intelligent Runtime Model Selector
 * Phase 2: Automatically chooses the optimal background removal model based on hardware & image heuristics
 */

import { detectCapabilities } from './capabilities';
import { AI_MODEL_REGISTRY } from './registry';
import { CapabilitiesResult, ExtendedModelManifest, ModelBackend } from './types';

export interface SelectionContext {
  imageWidth: number;
  imageHeight: number;
  isHumanPortrait?: boolean;
  requiresHighPrecision?: boolean;
  preferredQuality?: 'auto' | 'speed' | 'quality';
}

export function isModelAvailable(manifest?: Pick<ExtendedModelManifest, 'available'>): boolean {
  return Boolean(manifest && manifest.available !== false);
}

/**
 * Resolve the safe execution backend using ModelManifest.backend and ModelManifest.preferredBackend.
 * Rejects unavailable models and guarantees WASM-restricted models (such as u2netp-mobile)
 * never silently dispatch to WebGPU.
 */
export function resolveModelExecutionBackend(
  manifest: Pick<ExtendedModelManifest, 'id' | 'backend' | 'preferredBackend' | 'available'>,
  capabilities: Pick<CapabilitiesResult, 'webgpu' | 'recommendedBackend'>,
  requestedBackend?: ModelBackend
): ModelBackend {
  if (!isModelAvailable(manifest)) {
    throw new Error(`Model '${manifest.id}' is not available in KaruviLab AI Registry.`);
  }

  const allowedBackends: ModelBackend[] = manifest.backend.length > 0 ? manifest.backend : ['wasm'];
  const wasmRestricted =
    manifest.preferredBackend === 'wasm' ||
    !allowedBackends.includes('webgpu') ||
    manifest.id === 'u2netp-mobile';

  if (wasmRestricted) {
    if (allowedBackends.includes('wasm')) {
      return 'wasm';
    }
    return allowedBackends[0]!;
  }

  if (requestedBackend && allowedBackends.includes(requestedBackend)) {
    if (requestedBackend === 'webgpu' && !capabilities.webgpu) {
      return allowedBackends.includes('wasm') ? 'wasm' : allowedBackends[0]!;
    }
    return requestedBackend;
  }

  if (
    manifest.preferredBackend &&
    allowedBackends.includes(manifest.preferredBackend) &&
    (manifest.preferredBackend !== 'webgpu' || capabilities.webgpu)
  ) {
    return manifest.preferredBackend;
  }

  if (capabilities.webgpu && allowedBackends.includes('webgpu')) {
    return 'webgpu';
  }

  return allowedBackends.includes('wasm') ? 'wasm' : allowedBackends[0]!;
}

export async function selectModelBackend(
  manifest: Pick<ExtendedModelManifest, 'id' | 'backend' | 'preferredBackend' | 'available'>,
  requestedBackend?: ModelBackend
): Promise<ModelBackend> {
  const capabilities = await detectCapabilities();
  return resolveModelExecutionBackend(manifest, capabilities, requestedBackend);
}

export async function selectOptimalBackgroundModel(
  context: SelectionContext
): Promise<ExtendedModelManifest> {
  const caps = await detectCapabilities();

  const runtimeGlobal = globalThis as typeof globalThis & {
    navigator?: Navigator & { deviceMemory?: number };
    window?: { innerWidth?: number };
  };
  const nav = runtimeGlobal.navigator;
  const win = runtimeGlobal.window;

  const deviceRamMB = typeof nav?.deviceMemory === 'number' && nav.deviceMemory > 0
    ? nav.deviceMemory * 1024
    : 4096;
  const isMobile = Boolean(
    (nav?.userAgent && /Android|iPhone|iPad|iPod/i.test(nav.userAgent)) ||
    (typeof win?.innerWidth === 'number' && win.innerWidth < 768)
  );

  // 1. Force Speed or Constrained Memory Mobile Device (< 1.5GB RAM or Mobile Viewport without WebGPU)
  if (context.preferredQuality === 'speed' || (isMobile && !caps.webgpu) || deviceRamMB < 1536) {
    const mobileModel = AI_MODEL_REGISTRY['u2netp-mobile'];
    if (isModelAvailable(mobileModel)) return mobileModel!;
  }

  // 2. Human Portrait Optimization (only if portrait model weights are genuinely available)
  if (context.isHumanPortrait) {
    const portraitModel = AI_MODEL_REGISTRY['modnet-portrait'];
    if (isModelAvailable(portraitModel)) return portraitModel!;
  }

  // 3. Default High-Precision Desktop WebGPU Workstation
  const defaultModel = AI_MODEL_REGISTRY['background-removal-rmbg'];
  if (isModelAvailable(defaultModel)) return defaultModel!;

  if (defaultModel?.fallbackModelId) {
    const fallbackById = AI_MODEL_REGISTRY[defaultModel.fallbackModelId];
    if (isModelAvailable(fallbackById)) return fallbackById!;
  }

  // 4. Fallback to first available segmentation manifest
  const fallback = Object.values(AI_MODEL_REGISTRY).find(
    m => m.category === 'segmentation' && isModelAvailable(m)
  );
  if (!fallback) {
    throw new Error('No available background removal model manifest found in registry');
  }
  return fallback;
}
