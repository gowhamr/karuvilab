/**
 * KaruviLab (KV) Generic Local AI Engine Web Worker
 * Rule AI-01: Framework owns infrastructure, features own intelligence
 * Zero image/canvas logic inside worker—handles model loading, ONNX sessions, cancellation, and memory cleanup.
 */

import * as Comlink from 'comlink';
import { ModelManifest, ExtendedModelManifest, ModelBackend, CapabilitiesResult, AiRuntimeStatus, ModelProgress } from '../ai/types';
import { detectCapabilities } from '../ai/capabilities';
import { modelManager } from '../ai/model-manager';
import { createAiSession, type AiSession } from '../ai/runtime';
import { AI_MODEL_REGISTRY, getModelManifest } from '../ai/registry';
import { selectModelBackend } from '../ai/selector';
import { AiError, ModelNotFoundError, InferenceFailedError } from '../ai/errors';
import { preprocessImage } from '../features/background-remover/preprocess';
import { createTransparentCanvas } from '../features/background-remover/postprocess';
import { applyGuidedFilter } from '../features/background-remover/guided-filter';
import { preprocessOcrImage } from '../features/ocr/preprocess';
import { decodeCtcOutput } from '../features/ocr/postprocess';
import { preprocessDetectionImage } from '../features/detection/preprocess';
import { processDetectionOutputs } from '../features/detection/postprocess';
import { preprocessSuperResImage } from '../features/super-resolution/preprocess';
import { createUpscaledCanvas } from '../features/super-resolution/postprocess';

const fp32ScratchUint32 = new Uint32Array(1);
const fp32ScratchFloat = new Float32Array(fp32ScratchUint32.buffer);

export class UnsupportedTensorTypeError extends AiError {
  constructor(modelId: string, actualType: string) {
    super(
      `[UNSUPPORTED_TENSOR_TYPE] Model "${modelId}" produced unsupported tensor data type "${actualType}".`,
      'UNSUPPORTED_TENSOR_TYPE'
    );
    this.name = 'UnsupportedTensorTypeError';
  }
}

function isFloat16ArrayView(value: unknown): value is ArrayBufferView {
  const float16Ctor = (globalThis as { Float16Array?: abstract new (...args: never[]) => ArrayBufferView }).Float16Array;
  return typeof float16Ctor === 'function' && value instanceof float16Ctor;
}

/**
 * Decode a single IEEE-754 binary16 value (unsigned 16-bit integer) into an IEEE-754 binary32 JS number.
 * Preserves signed zero (+0 / -0), normals, subnormals, +-Infinity, and NaN payloads.
 */
export function decodeHalfFloatBits(halfBits: number): number {
  const h = halfBits & 0xFFFF;
  const sign = (h >>> 15) & 0x1;
  const exp = (h >>> 10) & 0x1F;
  const frac = h & 0x03FF;

  let bits32: number;
  if (exp === 0) {
    if (frac === 0) {
      bits32 = sign << 31;
    } else {
      let mantissa = frac;
      let exp32 = 127 - 14;
      while ((mantissa & 0x0400) === 0) {
        mantissa <<= 1;
        exp32 -= 1;
      }
      bits32 = (sign << 31) | (exp32 << 23) | ((mantissa & 0x03FF) << 13);
    }
  } else if (exp === 0x1F) {
    if (frac === 0) {
      bits32 = (sign << 31) | 0x7F800000;
    } else {
      bits32 = (sign << 31) | 0x7FC00000 | (frac << 13);
    }
  } else {
    bits32 = (sign << 31) | ((exp + (127 - 15)) << 23) | (frac << 13);
  }

  fp32ScratchUint32[0] = bits32 >>> 0;
  return fp32ScratchFloat[0]!;
}

/**
 * Decode an array of IEEE-754 binary16 values stored in a Uint16Array into a Float32Array.
 */
export function decodeFloat16ToFloat32(data: Uint16Array): Float32Array {
  const output = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) {
    output[i] = decodeHalfFloatBits(data[i]!);
  }
  return output;
}

function describeUnknownValue(value: unknown): string {
  if (value === null) return 'null';
  if (ArrayBuffer.isView(value)) return value.constructor.name;
  return typeof value;
}

/**
 * Extract a Float32Array from an ONNX Runtime Web output tensor.
 * Preserves FP32 buffers without copying, decodes FP16 Uint16Array/Float16Array buffers,
 * and rejects unsupported tensor data types with UnsupportedTensorTypeError.
 */
export function extractFloat32TensorData(modelId: string, outputVal: unknown): Float32Array {
  if (outputVal instanceof Float32Array) {
    return outputVal;
  }

  if (outputVal && typeof outputVal === 'object' && 'data' in outputVal) {
    const tensor = outputVal as { data: unknown; type?: unknown };
    const declaredType = typeof tensor.type === 'string' ? tensor.type : undefined;

    if (declaredType !== undefined && declaredType !== 'float32' && declaredType !== 'float16') {
      throw new UnsupportedTensorTypeError(modelId, declaredType);
    }

    const rawData = tensor.data;
    if (rawData instanceof Float32Array) {
      if (declaredType === 'float16') {
        throw new UnsupportedTensorTypeError(modelId, 'float16 (Float32Array buffer mismatch)');
      }
      return rawData;
    }

    if (rawData instanceof Uint16Array) {
      if (declaredType === 'float32') {
        throw new UnsupportedTensorTypeError(modelId, 'float32 (Uint16Array buffer mismatch)');
      }
      return decodeFloat16ToFloat32(rawData);
    }

    if (isFloat16ArrayView(rawData)) {
      if (declaredType === 'float32') {
        throw new UnsupportedTensorTypeError(modelId, 'float32 (Float16Array buffer mismatch)');
      }
      return decodeFloat16ToFloat32(
        new Uint16Array(rawData.buffer, rawData.byteOffset, rawData.byteLength / Uint16Array.BYTES_PER_ELEMENT)
      );
    }

    throw new UnsupportedTensorTypeError(modelId, declaredType || describeUnknownValue(rawData));
  }

  throw new UnsupportedTensorTypeError(modelId, describeUnknownValue(outputVal));
}

function toWorkerSafeError(modelId: string, err: unknown): Error {
  if (err instanceof UnsupportedTensorTypeError) {
    return err;
  }
  if (err instanceof AiError) {
    if (!err.message.includes(`[${err.code}]`)) {
      err.message = `[${err.code}] ${err.message}`;
    }
    return err;
  }
  const wrapped = new InferenceFailedError(modelId, err);
  if (!wrapped.message.includes(`[${wrapped.code}]`)) {
    wrapped.message = `[${wrapped.code}] ${wrapped.message}`;
  }
  return wrapped;
}

export function collectUniqueTransferables(result: Record<string, unknown>): Transferable[] {
  // Deduplicate ArrayBuffers to avoid DataCloneError when multiple outputs share a buffer
  const transferableSet = new Set<Transferable>();
  for (const key of Object.keys(result)) {
    const tensor = result[key] as { buffer?: unknown } | ArrayBuffer | null | undefined;
    if (tensor instanceof ArrayBuffer) {
      transferableSet.add(tensor);
    } else if (tensor && typeof tensor === 'object' && tensor.buffer instanceof ArrayBuffer) {
      transferableSet.add(tensor.buffer);
    }
  }
  return Array.from(transferableSet);
}

export class AiWorkerEngine {
  private sessions = new Map<string, { session: AiSession; lastUsed: number }>();
  private manifests = new Map<string, ModelManifest>();
  private activeTasks = new Map<string, AbortController>();
  private pendingControlTaskId: string | null = null;
  private pendingCancelledIds = new Set<string>();
  private activeTasksCount = 0;
  private ocrDictionaryCache: string[] | null = null;
  private readonly MAX_SESSIONS = 2;

  public setPendingTaskId(taskId: string): void {
    this.pendingControlTaskId = taskId;
  }

  private acquireTaskController(prefix: string, modelId: string): { taskId: string; abortController: AbortController } {
    const taskId = this.pendingControlTaskId ?? `${prefix}-${modelId}-${Date.now()}`;
    this.pendingControlTaskId = null;
    const abortController = new AbortController();
    if (this.pendingCancelledIds.delete(taskId)) {
      abortController.abort();
    }
    this.activeTasks.set(taskId, abortController);
    return { taskId, abortController };
  }

  private async evictOldestSessionIfNeeded(): Promise<void> {
    if (this.sessions.size < this.MAX_SESSIONS) return;
    let oldestId: string | null = null;
    let oldestTime = Infinity;
    for (const [id, data] of this.sessions.entries()) {
      if (data.lastUsed < oldestTime) {
        oldestTime = data.lastUsed;
        oldestId = id;
      }
    }
    if (oldestId) {
      await this.disposeModel(oldestId);
    }
  }

  private async getOrCreateSession(
    modelId: string,
    preferredBackend?: ModelBackend,
    onProgress?: (progress: ModelProgress) => void,
    abortSignal?: AbortSignal
  ): Promise<AiSession> {
    const existing = this.sessions.get(modelId);
    if (existing) {
      existing.lastUsed = Date.now();
      return existing.session;
    }

    let manifest = this.manifests.get(modelId);
    if (!manifest) {
      try {
        manifest = getModelManifest(modelId);
        this.manifests.set(modelId, manifest);
      } catch {
        throw new ModelNotFoundError(modelId);
      }
    }

    // LRU Eviction: enforce memory limits (PERF-05)
    await this.evictOldestSessionIfNeeded();

    const resolvedBackend = await selectModelBackend(manifest as ExtendedModelManifest, preferredBackend);
    const buffer = await modelManager.ensureModelAvailable(manifest, onProgress, abortSignal);
    const session = await createAiSession(manifest, buffer, resolvedBackend);
    this.sessions.set(modelId, { session, lastUsed: Date.now() });
    
    return session;
  }

  public async initialize(): Promise<CapabilitiesResult> {
    return await detectCapabilities();
  }

  public async loadModel(
    manifest: ModelManifest,
    onProgress?: (progress: { percent: number; stage?: string; message?: string }) => void
  ): Promise<boolean> {
    this.manifests.set(manifest.id, manifest);

    // If session already loaded, return true instantly (Rule P-04, no duplicate sessions)
    if (this.sessions.has(manifest.id)) {
      if (onProgress) onProgress({ percent: 100, stage: 'caching', message: 'Model ready in memory' });
      return true;
    }

    const { taskId, abortController } = this.acquireTaskController('load', manifest.id);

    try {
      const buffer = await modelManager.ensureModelAvailable(
        manifest,
        (progress: ModelProgress) => {
          if (onProgress) {
            onProgress({
              percent: progress.percent,
              stage: progress.stage,
              message: `Loading ${manifest.name} (${progress.percent}%)`
            });
          }
        },
        abortController.signal
      );

      // Enforce MAX_SESSIONS LRU eviction on explicit preloads too (PERF-05)
      await this.evictOldestSessionIfNeeded();
      const resolvedBackend = await selectModelBackend(manifest as ExtendedModelManifest);
      const session = await createAiSession(manifest, buffer, resolvedBackend);
      this.sessions.set(manifest.id, { session, lastUsed: Date.now() });
      return true;
    } finally {
      this.activeTasks.delete(taskId);
    }
  }

  public async runInference(
    modelId: string,
    feeds: Record<string, unknown>,
    preferredBackend?: ModelBackend
  ): Promise<Record<string, unknown>> {
    const { taskId, abortController } = this.acquireTaskController('inf', modelId);
    this.activeTasksCount++;

    try {
      const session = await this.getOrCreateSession(modelId, preferredBackend, undefined, abortController.signal);
      if (abortController.signal.aborted) {
        throw new Error('Inference task cancelled');
      }

      const result = await session.run(feeds);
      return Comlink.transfer(result, collectUniqueTransferables(result));
    } catch (err) {
      throw toWorkerSafeError(modelId, err);
    } finally {
      this.activeTasks.delete(taskId);
      this.activeTasksCount = Math.max(0, this.activeTasksCount - 1);
    }
  }

  public async runRmbgPipeline(
    modelId: string,
    imageBitmap: ImageBitmap,
    options: { threshold?: number; feather?: number; invert?: boolean; refineHair?: boolean } = {},
    preferredBackend?: ModelBackend,
    onProgress?: (progress: ModelProgress) => void
  ): Promise<{ bitmap: ImageBitmap; tensor: Float32Array }> {
    const { taskId, abortController } = this.acquireTaskController('rmbg', modelId);
    this.activeTasksCount++;

    try {
      const session = await this.getOrCreateSession(modelId, preferredBackend, onProgress, abortController.signal);
      const manifest = (this.manifests.get(modelId) ?? AI_MODEL_REGISTRY[modelId]) as ExtendedModelManifest | undefined;
      const maskWidth = manifest?.input.width || 1024;
      const maskHeight = manifest?.input.height || 1024;

      if (abortController.signal.aborted) throw new Error('Task cancelled');

      // 1. Preprocess inside worker using manifest-declared input dimensions (e.g., 320x320 or 1024x1024)
      const pre = await preprocessImage(imageBitmap, maskWidth, maskHeight);

      // 2. Run inference
      const feeds: Record<string, unknown> = { input: pre.tensorData };
      const out = await session.run(feeds);

      // 3. Extract real model output tensor from ONNX inference result
      const outputKey = Object.prototype.hasOwnProperty.call(out, 'output')
        ? 'output'
        : Object.keys(out)[0];

      if (!outputKey) {
        throw new InferenceFailedError(modelId, new Error('Model produced no output tensors'));
      }

      const outputVal = (out as Record<string, unknown>)[outputKey];
      const outputTensor = extractFloat32TensorData(modelId, outputVal);

      // Verify tensor length matches expected mask size (1 * maskWidth * maskHeight)
      const expectedSize = maskWidth * maskHeight;
      if (outputTensor.length !== expectedSize) {
        throw new InferenceFailedError(
          modelId,
          new Error(`Output tensor size mismatch: expected ${expectedSize}, got ${outputTensor.length}`)
        );
      }

      let processedTensor = outputTensor;
      if (options.refineHair && manifest?.supportsGuidedFilter && typeof OffscreenCanvas !== 'undefined') {
        const guideCanvas = new OffscreenCanvas(maskWidth, maskHeight);
        const guideCtx = guideCanvas.getContext('2d', { willReadFrequently: true });
        if (guideCtx) {
          guideCtx.drawImage(imageBitmap, 0, 0, maskWidth, maskHeight);
          const guideData = guideCtx.getImageData(0, 0, maskWidth, maskHeight).data;
          processedTensor = applyGuidedFilter(outputTensor, guideData, maskWidth, maskHeight);
        }
      }

      const resultBitmap = await createTransparentCanvas({
        outputTensorData: processedTensor,
        maskWidth,
        maskHeight,
        originalImage: imageBitmap,
        threshold: options.threshold ?? 0.5,
        feather: options.feather ?? 2,
        invert: options.invert ?? false
      });

      return Comlink.transfer({ bitmap: resultBitmap, tensor: processedTensor }, [resultBitmap, processedTensor.buffer]);
    } catch (err) {
      throw toWorkerSafeError(modelId, err);
    } finally {
      this.activeTasks.delete(taskId);
      this.activeTasksCount = Math.max(0, this.activeTasksCount - 1);
      // Close original bitmap to save memory
      if (imageBitmap && imageBitmap.close) {
        imageBitmap.close();
      }
    }
  }

  public async runOcrPipeline(
    modelId: string,
    imageBitmap: ImageBitmap,
    preferredBackend?: ModelBackend,
    onProgress?: (progress: ModelProgress) => void
  ): Promise<any> {
    const { taskId, abortController } = this.acquireTaskController('ocr', modelId);
    this.activeTasksCount++;

    try {
      const session = await this.getOrCreateSession(modelId, preferredBackend, onProgress, abortController.signal);
      if (abortController.signal.aborted) throw new Error('Task cancelled');

      const pre = await preprocessOcrImage(imageBitmap, 320, 48);
      const feeds: Record<string, unknown> = { input: pre.tensorData };
      const out = await session.run(feeds);
      
      const outputKey = Object.keys(out)[0];
      if (!outputKey) {
        throw new InferenceFailedError(modelId, new Error('Model produced no output tensors'));
      }
      const outputVal = out[outputKey];
      const outputTensor = extractFloat32TensorData(modelId, outputVal);

      if (!this.ocrDictionaryCache) {
        const dictResponse = await fetch('/lib/dictionary/ppocr_keys_v1.txt', {
          signal: abortController.signal,
        });
        const dict = await dictResponse.text();
        this.ocrDictionaryCache = dict.split('\n').map(l => l.trim()).filter(Boolean);
      }
      const result = decodeCtcOutput(outputTensor, this.ocrDictionaryCache);
      return result;
    } catch (err) {
      throw toWorkerSafeError(modelId, err);
    } finally {
      this.activeTasks.delete(taskId);
      this.activeTasksCount = Math.max(0, this.activeTasksCount - 1);
      if (imageBitmap && imageBitmap.close) {
        imageBitmap.close();
      }
    }
  }

  public async runYoloPipeline(
    modelId: string,
    imageBitmap: ImageBitmap,
    options: { confidenceThreshold?: number } = {},
    preferredBackend?: ModelBackend,
    onProgress?: (progress: ModelProgress) => void
  ): Promise<any> {
    const { taskId, abortController } = this.acquireTaskController('yolo', modelId);
    this.activeTasksCount++;

    try {
      const session = await this.getOrCreateSession(modelId, preferredBackend, onProgress, abortController.signal);
      if (abortController.signal.aborted) throw new Error('Task cancelled');

      const pre = await preprocessDetectionImage(imageBitmap, 640, 640);
      const feeds: Record<string, unknown> = { input: pre.tensorData };
      const out = await session.run(feeds);
      
      const outputKey = Object.keys(out)[0];
      if (!outputKey) {
        throw new InferenceFailedError(modelId, new Error('Model produced no output tensors'));
      }
      const outputVal = out[outputKey];
      const outputTensor = extractFloat32TensorData(modelId, outputVal);

      const boxes = processDetectionOutputs(
        outputTensor, 
        pre.originalWidth, 
        pre.originalHeight, 
        options.confidenceThreshold || 0.45
      );
      return boxes;
    } catch (err) {
      throw toWorkerSafeError(modelId, err);
    } finally {
      this.activeTasks.delete(taskId);
      this.activeTasksCount = Math.max(0, this.activeTasksCount - 1);
      if (imageBitmap && imageBitmap.close) imageBitmap.close();
    }
  }

  public async runEsrganPipeline(
    modelId: string,
    imageBitmap: ImageBitmap,
    options: { scale: number } = { scale: 2 },
    preferredBackend?: ModelBackend,
    onProgress?: (progress: ModelProgress) => void
  ): Promise<any> {
    const { taskId, abortController } = this.acquireTaskController('esrgan', modelId);
    this.activeTasksCount++;

    try {
      const session = await this.getOrCreateSession(modelId, preferredBackend, onProgress, abortController.signal);
      if (abortController.signal.aborted) throw new Error('Task cancelled');

      const pre = await preprocessSuperResImage(imageBitmap, 256, 256);
      const feeds: Record<string, unknown> = { input: pre.tensorData };
      const out = await session.run(feeds);
      
      const outputKey = Object.keys(out)[0];
      if (!outputKey) {
        throw new InferenceFailedError(modelId, new Error('Model produced no output tensors'));
      }
      const outputVal = out[outputKey];
      const outputTensor = extractFloat32TensorData(modelId, outputVal);

      const resultBitmap = await createUpscaledCanvas({
        outputTensorData: outputTensor,
        targetWidth: pre.originalWidth * options.scale,
        targetHeight: pre.originalHeight * options.scale,
        originalImage: imageBitmap,
        scale: (options.scale === 4 ? 4 : 2) as 2 | 4
      });

      return Comlink.transfer({ bitmap: resultBitmap, tensor: outputTensor }, [resultBitmap, outputTensor.buffer]);
    } catch (err) {
      throw toWorkerSafeError(modelId, err);
    } finally {
      this.activeTasks.delete(taskId);
      this.activeTasksCount = Math.max(0, this.activeTasksCount - 1);
      if (imageBitmap && imageBitmap.close) imageBitmap.close();
    }
  }

  public cancelTask(taskId: string): boolean {
    const controller = this.activeTasks.get(taskId);
    if (controller) {
      controller.abort();
      this.activeTasks.delete(taskId);
      this.activeTasksCount = Math.max(0, this.activeTasksCount - 1);
      return true;
    }
    // Guard against cancel arriving before the Comlink RPC registers its AbortController
    if (this.pendingCancelledIds.size >= 64) {
      const oldest = this.pendingCancelledIds.values().next().value;
      if (oldest !== undefined) this.pendingCancelledIds.delete(oldest);
    }
    this.pendingCancelledIds.add(taskId);
    return false;
  }

  public async disposeModel(modelId: string): Promise<void> {
    const sessionData = this.sessions.get(modelId);
    if (sessionData) {
      try {
        if (sessionData.session.session?.release) {
          await sessionData.session.session.release();
        }
      } catch (err) {
        console.error(`Error releasing model ${modelId}:`, err);
      }
      this.sessions.delete(modelId);
      this.manifests.delete(modelId);
    }
  }

  public async disposeAllModels(): Promise<void> {
    for (const modelId of this.sessions.keys()) {
      await this.disposeModel(modelId);
    }
    this.sessions.clear();
    this.manifests.clear();
    this.activeTasks.clear();
    this.activeTasksCount = 0;
  }

  public async getCapabilities(): Promise<CapabilitiesResult> {
    return await detectCapabilities();
  }

  public async getStatus(): Promise<AiRuntimeStatus> {
    const capabilities = await detectCapabilities();
    const loadedModels = Array.from(this.sessions.keys());
    let memoryEstimateMB = 0;

    for (const manifest of this.manifests.values()) {
      memoryEstimateMB += manifest.sizeMB;
    }

    return {
      loadedModels,
      activeTasksCount: this.activeTasksCount,
      backend: capabilities.recommendedBackend,
      memoryEstimateMB: Math.round(memoryEstimateMB),
      version: '1.0'
    };
  }
}

export const aiEngine = new AiWorkerEngine();

// Bridge adapter: WorkerAPI expects ai-prefixed method names (aiLoadModel, aiRunInference, etc.)
// but AiWorkerEngine uses unprefixed names (loadModel, runInference, etc.)
export const aiWorkerAdapter = {
  aiInitialize: () => aiEngine.initialize(),
  aiLoadModel: (manifest: any, onProgress?: any) => aiEngine.loadModel(manifest, onProgress),
  aiRunInference: (modelId: string, feeds: Record<string, unknown>, preferredBackend?: string) =>
    aiEngine.runInference(modelId, feeds, preferredBackend as any),
  aiCancelTask: (taskId: string) => aiEngine.cancelTask(taskId),
  aiRunRmbgPipeline: (
    modelId: string,
    imageBitmap: ImageBitmap,
    options?: any,
    preferredBackend?: string,
    onProgress?: (p: any) => void
  ) => aiEngine.runRmbgPipeline(modelId, imageBitmap, options, preferredBackend as any, onProgress),
  aiRunOcrPipeline: (
    modelId: string,
    imageBitmap: ImageBitmap,
    preferredBackend?: string,
    onProgress?: (p: any) => void
  ) => aiEngine.runOcrPipeline(modelId, imageBitmap, preferredBackend as any, onProgress),
  aiRunYoloPipeline: (
    modelId: string,
    imageBitmap: ImageBitmap,
    options?: any,
    preferredBackend?: string,
    onProgress?: (p: any) => void
  ) => aiEngine.runYoloPipeline(modelId, imageBitmap, options, preferredBackend as any, onProgress),
  aiRunEsrganPipeline: (
    modelId: string,
    imageBitmap: ImageBitmap,
    options?: any,
    preferredBackend?: string,
    onProgress?: (p: any) => void
  ) => aiEngine.runEsrganPipeline(modelId, imageBitmap, options, preferredBackend as any, onProgress),
  aiDisposeModel: (modelId: string) => aiEngine.disposeModel(modelId),
  aiDisposeAll: () => aiEngine.disposeAllModels(),
  aiGetCapabilities: () => aiEngine.getCapabilities(),
  aiGetStatus: () => aiEngine.getStatus(),
};

if (
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as { addEventListener?: unknown }).addEventListener === 'function'
) {
  // Out-of-band cooperative cancellation channel (TD-054): dedicated workers receive
  // owner-only messages (no cross-origin iframes; event.origin is "" in WorkerGlobalScope, ref KL-04).
  (globalThis as { addEventListener: (type: string, cb: (ev: MessageEvent) => void) => void }).addEventListener(
    'message',
    (event: MessageEvent) => {
      const data = event?.data as { __kvControl?: unknown; taskId?: unknown } | null | undefined;
      if (!data || typeof data !== 'object' || typeof data.__kvControl !== 'string') return;
      if (data.__kvControl === 'begin' && typeof data.taskId === 'string') {
        aiEngine.setPendingTaskId(data.taskId);
      } else if (data.__kvControl === 'cancel' && typeof data.taskId === 'string') {
        aiEngine.cancelTask(data.taskId);
      }
    }
  );
  Comlink.expose(aiWorkerAdapter);
}

export type AiWorkerEngineType = typeof aiWorkerAdapter;
