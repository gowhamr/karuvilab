# Technical Debt Log

All deferred items must be logged here immediately per AGENTS.md Rule 12.
Format: `[Date] [Severity] Description — context and resolution path`

---

## Open Items

### TD-048 · `metadata-viewer` — Test helpers duplicate worker parsing logic
- **Date logged:** 2026-09-28
- **Severity:** Low
- **Source:** Metadata Viewer Audit (2026-09-28)
- **Description:** `src/__tests__/features/metadata-viewer.test.ts` reproduces the magic-byte detection, `safeStr`, and privacy classification functions inline because `karuvi.worker.ts` mixes Comlink/Worker globals with pure logic, making it untestable without a browser Worker context. Tests pass but logic is duplicated.
- **Resolution path:** Extract pure utility functions (`identifyMagic`, `safeStr`, `parseExifJpeg`, `parsePngMeta`, `classifyPrivacy`) into `src/lib/metadata-utils.ts` (pure, no Worker globals). Import them from both the worker and the test. This eliminates the duplication safely.
- **Blocked by:** Requires coordinating the karuvi.worker.ts refactor — safe to defer.

### TD-049 · ~~Stray `fix-client.js` in project root~~ — RESOLVED 2026-09-28
- **Resolution:** File deleted (`rm /root/karuvilab/fix-client.js`). No references found in any build script, package.json, or source file.

### TD-001 · `compress-pdf` — No real image downsampling
- **Date logged:** 2026-07-26
- **Severity:** Medium
- **Source:** TOOL_AUDIT.md Batch 5
- **Description:** `pdf-lib` save with object streams and metadata removal optimizes PDF structure and strips unused objects; it does NOT downsample high-resolution raster images or convert colorspaces. Image-heavy PDFs see modest compression.
- **Resolution path:** Integrate a lightweight client-side downsampling pipeline or WASM-based Ghostscript build (e.g. `ghostscript.js`). Ensure strict bundle budget approval per AGENTS.md Rule 6.
- **Blocked by:** Requires user approval for new dependency (AGENTS Rule 6).

### TD-012 · Secondary AI ONNX model files are placeholder binaries, orphaned `.bak`, and split manifests
- **Date logged:** 2026-08-12 (Updated 2026-12-05)
- **Severity:** P0 (Feature Availability)
- **Source:** v1.3 QA Audit — AI/ONNX Phase; Browser-Based Model Quantization Assessment (2026-12-05)
- **Description:** `sha256sum` confirms `public/models/modnet.onnx`, `public/models/realesrgan-4x.onnx`, and `public/models/yolov8-face.onnx` are identical byte-for-byte clones of `public/models/u2netp.onnx` (`4,574,861` bytes, SHA-256 `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`), guarded as `available: false` in `src/ai/registry.ts` (lines 75–177). Active real binaries on disk are `rmbg-2.0.onnx` (`176,153,355` B, SHA-256 `8cafcf77...`), `u2netp.onnx` (`4,574,861` B), and `paddle-ocr.onnx` (`10,822,323` B, SHA-256 `06b3e6af...`). Additional defects found: (1) `public/models/rmbg-2.0.onnx.bak` duplicates the `176,153,355`-byte `rmbg-2.0.onnx` file in static assets; (2) `src/features/detection/constants.ts` (lines 7–27) and `src/features/super-resolution/constants.ts` (lines 7–27) duplicate manifests with unverified SHA-256 strings and omit `available: false`; (3) `src/ai/selector.ts` (lines 36–39) returns `modnet-portrait` on `isHumanPortrait` without checking `available !== false`; (4) `components/ui/ai/ModelManagerDialog.tsx` (lines 44, 142–198) lists unavailable models as downloadable. Quantization cannot substitute for sourcing valid trained base weights.
- **Tools affected:** `face-blur`, `super-resolution`, `bg-remover` (portrait mode).
- **Affected files:** `public/models/*`, `src/ai/registry.ts`, `src/ai/selector.ts`, `src/features/detection/constants.ts`, `src/features/super-resolution/constants.ts`, `components/ui/ai/ModelManagerDialog.tsx`.
- **Dependencies & licensing:** Requires real upstream ONNX weights (`Open-Rail` on RMBG, `Apache-2.0` on MODNet/PaddleOCR/U2-NetP, `BSD-3-Clause` on Real-ESRGAN). `face-blur-yolo` currently declares `AGPL-3.0` in `src/ai/registry.ts` (line 176), creating copyleft licensing risk unless replaced with an Apache-2.0/MIT face detector or approved for AGPL compliance. Zero new npm dependencies required.
- **Performance & memory risks:** `realesrgan-4x` declares `estimatedMemoryMB: 220` (`registry.ts` line 147), exceeding the `PERF-05` `<150 MB` mobile memory target unless paired with tiled worker execution (`NOT MEASURED`).
- **Confidence / Complexity:** High confidence (`sha256sum` & direct source inspection) · Complexity: Medium (infra cleanup: Low; sourcing/validating weights: High).
- **Resolution path:** Delete `public/models/rmbg-2.0.onnx.bak`; eliminate duplicate feature manifests in favor of `getModelManifest()`; guard `selector.ts` and `ModelManagerDialog.tsx` on `available !== false`; source, SHA-256-verify, license-clear, and benchmark real `modnet`, `realesrgan-4x` (with tiling), and `yolov8-face` (or permissive replacement) before setting `available: true`.
- **Verification & acceptance criteria:** Zero duplicate placeholder hashes in `public/models/`, `rmbg-2.0.onnx.bak` removed, `selector.ts` avoids `available: false` manifests, and real models pass unit + Chromium inference benchmarks before activation.
- **Blocked by:** Real source/quantized model weights and `AGPL-3.0` licensing decision.

### TD-050 · Model integrity empty-hash bypass and heterogeneous CDN single-hash conflict
- **Date logged:** 2026-12-05
- **Severity:** P0 (Security & Integrity)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Description:** Existing uncommitted edits in `src/ai/model-manager.ts` reject SHA-256 mismatches when `manifest.sha256` is non-empty and disallow missing `crypto.subtle`, but two integrity gaps persist independently of quantization: (1) `verifyModelIntegrity()` (line 62: `if (!expectedSha256) return true;`) and `ensureModelAvailable()` (line 171: `if (manifest.sha256)`) silently pass verification and write unverified buffers into IndexedDB whenever `sha256` is empty `""` or omitted; (2) `src/ai/registry.ts` (lines 15–20) and `src/features/background-remover/constants.ts` (lines 13–18) pair a single `sha256` (`8cafcf77...` for `rmbg-2.0.onnx`) with heterogeneous `cdnUrls` (`briaai/RMBG-1.4/onnx/model.onnx` and `Xenova/birefnet-general/onnx/model_quantized.onnx`), causing guaranteed SHA-256 mismatch on CDN fallback.
- **Tools & files affected:** `src/ai/model-manager.ts`, `src/ai/registry.ts`, `src/ai/types.ts`, `src/features/background-remover/constants.ts`.
- **Dependencies & external requirements:** None.
- **Security, privacy & accuracy risks:** Any manifest or fallback artifact missing a pinned 64-hex `sha256` bypasses integrity validation and persists unverified payloads in IndexedDB.
- **Confidence / Complexity:** High confidence (direct source inspection) · Complexity: Low–Medium.
- **Resolution path:** Return `false` from `verifyModelIntegrity()` when `!expectedSha256` in all non-test paths; replace flat `cdnUrls: string[]` with per-source/per-variant `{ url, sha256, sizeMB }` descriptors so every fallback mirror or quantized variant enforces its own exact SHA-256 before caching or execution.
- **Verification & acceptance criteria:** Unit tests proving empty/missing/mismatched `sha256` throws `ModelLoadError` and never writes to IndexedDB, plus per-source hash verification tests for CDN mirrors.
- **Blocked by:** Pinning exact SHA-256 digests for any retained CDN mirror URLs.

### TD-051 · ONNX multi-precision / FP16 & INT4 tensor support missing in runtime and worker
- **Date logged:** 2026-12-05
- **Severity:** P1 (AI Quantization Capability)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Description:** `onnxruntime-web@1.27.0` (`onnxruntime-common`) supports `'float16'` (`Float16Array` / bit-packed `Uint16Array`), `'uint4'`, `'int4'`, WebGPU `shader-f16` / `MatMulNBits`, and WASM MLAS INT8, whereas KaruviLab's AI layer lacks multi-precision plumbing: (1) `ModelTensorConfig.dataType` in `src/ai/types.ts` (line 12) supports only `'float32' | 'uint8' | 'int32'`; (2) `ModelManifest.quantization` (line 42) omits `'int4'` and `quantizedVariants` (lines 66–69) is unused; (3) `src/ai/runtime.ts` (lines 55–58, 73–76) wraps only `Float32Array | Uint8Array | Int32Array`; (4) `src/workers/ai.worker.ts` (lines 181–183) converts non-`Float32Array` output via `new Float32Array(rawData)`, which corrupts IEEE-754 half-float `Uint16Array` outputs (interpreting bit pattern `0x3C00` as `15360.0` instead of `1.0`).
- **Tools & files affected:** `src/ai/types.ts`, `src/ai/runtime.ts`, `src/workers/ai.worker.ts`, `src/ai/sdk.ts`, `src/ai/registry.ts`.
- **Dependencies & external requirements:** None (`onnxruntime-web@1.27.0` already installed).
- **Performance, accuracy & memory risks:** Precision compatibility is backend-dependent: WebGPU accelerates FP16 (`shader-f16`), DP4A INT8, and WGSL `MatMulNBits` (INT4); WASM accelerates QDQ/dynamic INT8 via MLAS, upcasts/emulates FP16 in software, and dequantizes INT4 `MatMulNBits` into scratch buffers (high latency and OOM risk). Accuracy, memory, and latency impacts remain `NOT MEASURED`.
- **Security & privacy implications:** Requires per-variant SHA-256 pinning (`TD-050`) before loading any quantized artifact.
- **Confidence / Complexity:** High confidence (`node_modules/onnxruntime-common` & source inspection) · Complexity: Medium.
- **Resolution path:** Add `'float16'` input/output marshalling (`Float16Array` with `Uint16Array` IEEE-754 binary16 conversion fallback) in `runtime.ts` and `ai.worker.ts`; complete `quantizedVariants` schema with per-variant metadata; restrict `fp16`/`int8`/`int4` dispatch to verified operator/backend pairs.
- **Verification & acceptance criteria:** Unit tests verifying IEEE-754 binary16 <-> float32 round-trip accuracy (`<=1e-3`) and runtime tensor dispatch against benchmarked quantized models (`NOT MEASURED`).
- **Blocked by:** `TD-050` and validated quantized model benchmarks.

### TD-052 · Background Remover runs ONNX inference on main thread and double-loads models across realms
- **Date logged:** 2026-12-05
- **Severity:** P0 (Architecture / `P-04`, `PERF-01`, `KL-10`)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Description:** `app/(tools)/image-tools/bg-remover/ToolClient.tsx` (line 307) and `src/features/background-remover/components/BatchProcessingModal.tsx` (line 87) call `ai.removeBackground()` (`src/ai/sdk.ts` lines 277–390), which executes main-thread `this.run()` (line 323 -> lines 73–108 `createAiSession` + `session.run`) rather than `ai.worker.ts` via `WorkerOrchestrator`, violating `P-04`, `PERF-01`, and `KL-10`. Additionally, `sdk.ts` (lines 134, 166, 196, 227) calls `modelManager.ensureModelAvailable()` on the main thread before `ai.worker.ts` (line 54) loads the same model inside the worker, holding duplicate model `ArrayBuffer` copies across realms (two copies of `176,153,355` B for `rmbg-2.0.onnx`). `ai.worker.ts` `runRmbgPipeline()` (lines 158, 191) also hardcodes `1024x1024`, incompatible with `320x320` `u2netp-mobile`.
- **Tools & files affected:** `app/(tools)/image-tools/bg-remover/ToolClient.tsx`, `src/features/background-remover/components/BatchProcessingModal.tsx`, `src/ai/sdk.ts`, `src/workers/ai.worker.ts`.
- **Dependencies & external requirements:** None.
- **Performance & memory risks:** Main-thread ONNX session initialization and CPU fallback inference block UI interactivity; duplicate cross-realm buffering increases peak memory risk against `PERF-05` (`<150 MB` mobile target; runtime memory `NOT MEASURED`).
- **Security & privacy implications:** Preserves local-only execution.
- **Confidence / Complexity:** High confidence (direct call-path trace) · Complexity: Medium.
- **Resolution path:** Parameterize `runRmbgPipeline()` dimensions from `manifest.input` (`1024x1024` / `320x320`); route `ai.removeBackground()` and guided-filter/mask postprocessing through `workerOrchestrator.dispatch('aiRunRmbgPipeline', ...)` using transferable `ImageBitmap`; perform `ensureModelAvailable()` exclusively inside `ai.worker.ts`.
- **Verification & acceptance criteria:** Chromium Performance trace on `/image-tools/bg-remover/` confirms zero main-thread long tasks `>50ms` (`PERF-06`) and single-copy worker model buffering.
- **Blocked by:** None.

### TD-053 · `onnxruntime-web` WASM/JSEP assets unsynced, `wasmPaths` unset, and SW/CSP offline rules unaligned
- **Date logged:** 2026-12-05
- **Severity:** P1 (Offline & Runtime Compliance / `GEMINI.md` §8.2, §13, §15)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Description:** `scripts/sync-workers.mjs` (lines 9–35) syncs PDF.js, Monaco, Dictionary, and Workbox assets into `public/`, but omits `onnxruntime-web@1.27.0` runtime files in `node_modules/onnxruntime-web/dist/` (`ort-wasm-simd-threaded.wasm` `13,479,978` B; `ort-wasm-simd-threaded.jspi.wasm` `15,046,878` B; `ort-wasm-simd-threaded.asyncify.wasm` `24,254,953` B; `ort-wasm-simd-threaded.jsep.wasm` `26,827,543` B plus companion `.mjs` loaders). `src/ai/runtime.ts` (line 33) never configures `ort.env.wasm.wasmPaths`. `public/sw.js` (lines 104–119) lacks caching routes for `/lib/ort/` or `/models/`, and CSP `connect-src` in `vercel.json` (line 11) and `next.config.mjs` (line 59) omits `https://huggingface.co` referenced in `src/ai/registry.ts` (lines 16–17, 50).
- **Tools & files affected:** `scripts/sync-workers.mjs`, `src/ai/runtime.ts`, `public/sw.js`, `next.config.mjs`, `vercel.json`.
- **Dependencies & external requirements:** None (`onnxruntime-web@1.27.0` already installed); hosting footprint review required for self-hosted `.wasm` artifact selection.
- **Performance & memory risks:** Syncing all four `.wasm` variants (`~79.6 MB` raw total) or adding `.wasm`/`.onnx` files to `sw.js` `APP_SHELL` precache would bloat deployments and PWA installs; select only the minimal required `.wasm`/`.mjs` build (e.g., JSEP `.jsep.wasm`+`.jsep.mjs` if WebGPU+WASM fallback is active, or non-JSEP `.wasm`+`.mjs` for WASM-only) and cache lazily at runtime with `ExpirationPlugin` (`GEMINI.md` §15).
- **Security & privacy implications:** Self-hosting selected ORT WASM eliminates implicit third-party CDN execution (`Privacy-First`); external model mirrors require explicit CSP `connect-src` authorization and `TD-050` hash pinning.
- **Confidence / Complexity:** High confidence (`scripts/`, `public/lib/`, `sw.js`, `runtime.ts`, CSP configs inspected) · Complexity: Medium.
- **Resolution path:** Sync the single minimal required ORT `.wasm`/`.mjs` variant to `public/lib/ort/`, set `ort.env.wasm.wasmPaths` to `${basePath}/lib/ort/` in `runtime.ts`, add bounded runtime `CacheFirst` routes in `public/sw.js`, and reconcile `cdnUrls` with CSP `connect-src`.
- **Verification & acceptance criteria:** DevTools Network shows 200 OK local `/lib/ort/*` fetches; offline Chromium test runs `U²-NetP` cleanly with zero external requests.
- **Blocked by:** Hosting/WASM-variant selection and CSP origin policy decision.

### TD-054 · `WorkerOrchestrator` hard-terminates AI workers on abort/30s timeout and caller `AbortSignal` is unlinked
- **Date logged:** 2026-12-05
- **Severity:** P1 (Lifecycle & Cancellation / `P-05`, `KL-05`, `GEMINI.md` §8.4)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Description:** `src/engine/workers/WorkerOrchestrator.ts` handles `abortSignal` (line 371) and its 30s default timeout (line 397) by invoking `workerEntry.worker.terminate()`, destroying all warm ONNX sessions in `ai.worker.ts` (`MAX_SESSIONS = 2`). Inside `ai.worker.ts`, internal `AbortController` entries (`activeTasks` at lines 77–78, 111–112, 150–151, 230–231, 271–272, 312–313) are disconnected from caller signals (`aiCancelTask` is never called by `src/ai/sdk.ts`), and `components/ui/ai/ModelManagerDialog.tsx` (line 76) passes `undefined` for `abortSignal`.
- **Tools & files affected:** `src/engine/workers/WorkerOrchestrator.ts`, `src/workers/ai.worker.ts`, `src/ai/sdk.ts`, `components/ui/ai/ModelManagerDialog.tsx`.
- **Dependencies & external requirements:** None.
- **Performance & memory risks:** Default 30s timeout can abort legitimate cold downloads or CPU WASM runs on slower devices; hard termination forces expensive shader/session re-creation (`NOT MEASURED`).
- **Security & privacy implications:** Cooperative cancellation ensures partial download buffers and `fetch()` streams release cleanly without memory leaks.
- **Confidence / Complexity:** High confidence (direct source inspection) · Complexity: Medium.
- **Resolution path:** Propagate cooperative task IDs (`aiCancelTask`) for download/pre-inference cancellation, pass task-appropriate download timeouts, and wire an `AbortController` + Cancel control in `ModelManagerDialog.tsx` (keeping `worker.terminate()` as last-resort hang fallback).
- **Verification & acceptance criteria:** Cancelling mid-download aborts `fetch()` without evicting warm sessions; throttled cold download (`>30s`) completes cleanly.
- **Blocked by:** None.

### TD-055 · IDB model cache collides across variants, reads all buffers during LRU eviction, and reports static sizes
- **Date logged:** 2026-12-05
- **Severity:** P1 (Persistence & Memory / `P-18`, `PERF-05`)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Description:** `src/ai/model-cache.ts` creates `kv-ai-models-v1` (`DB_VERSION = 1`, line 9) with `keyPath: 'modelId'` (line 30), so caching another quantization (`fp16` vs `fp32` vs `int8`) under the same `modelId` overwrites prior entries. `evictLruModelCache()` (line 59) calls `db.getAll(STORE_NAME)`, reading every cached model `ArrayBuffer` into JS memory simultaneously to total `byteLength`. Meanwhile, `getStorageMetrics()` in `src/ai/model-manager.ts` (lines 35–38) sums static `manifest.sizeMB` rather than stored `byteLength`.
- **Tools & files affected:** `src/ai/model-cache.ts`, `src/ai/model-manager.ts`, `components/ui/ai/ModelManagerDialog.tsx`.
- **Dependencies & external requirements:** None.
- **Performance & memory risks:** `db.getAll()` can exceed `PERF-05` (`<150 MB` mobile peak target) whenever large models are cached (`NOT MEASURED`); IDB eviction thresholds in `model-cache.ts` (lines 44, 49: `500 MB` mobile/default `<8 GB`, `1.5 GB` `>=8 GB`) constrain multi-variant caching.
- **Security & privacy implications:** Maintain wipe compatibility with `src/lib/factory-reset.ts` (`kv-ai-models-v1` database name).
- **Confidence / Complexity:** High confidence (direct source inspection) · Complexity: Low–Medium.
- **Resolution path:** Increment `DB_VERSION` (`P-18`) with migration to composite key `${modelId}:${precision}:${version}` and separate metadata store (`sizeBytes`, `lastAccessedAt`) from raw `ArrayBuffer` records so LRU checks and `getStorageMetrics()` avoid materializing weights in heap.
- **Verification & acceptance criteria:** IDB v1->v2 upgrade test, multi-precision cache coexistence test (`fp16` + `int8`), and accurate byte-size reporting in `ModelManagerDialog`.
- **Blocked by:** `TD-050` / `TD-051` variant identifier schema.

### TD-056 · `ai-pdf-cleanup` mocks OCR output and `runOcrPipeline` lacks text-line detection
- **Date logged:** 2026-12-05
- **Severity:** P1 (Correctness & UX Integrity / `AGENTS.md` Rule 4, `KL-05`)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Description:** `src/features/document-ai/pipeline.ts` (lines 20–31) downloads `'ocr-paddle'` (`10.3 MiB`) via `ai.ensureModel('ocr-paddle')` then returns hardcoded `"SAMPLE OCR EXTRACTED TEXT\nDocument Intelligence Pipeline Header..."` without running inference and without accepting `AbortSignal` from `app/(tools)/pdf-tools/ai-pdf-cleanup/ToolClient.tsx` (lines 69, 88). Additionally, `ai.worker.ts` `runOcrPipeline()` (lines 237, 247) resizes full images directly to `320x48` without a text detector and fetches `/lib/dictionary/ppocr_keys_v1.txt` without `abortSignal`.
- **Tools & files affected:** `src/features/document-ai/pipeline.ts`, `app/(tools)/pdf-tools/ai-pdf-cleanup/ToolClient.tsx`, `src/features/notes/components/OCRButton.tsx`, `src/features/ocr/*`, `src/workers/ai.worker.ts`.
- **Dependencies & external requirements:** Lightweight ONNX text-detection weights if full-page multi-line OCR is pursued (`TD-012` hash verification required). Zero new npm packages.
- **Performance, accuracy & memory risks:** Quantizing `paddle-ocr.onnx` to INT8 prior to adding text-box detection will not fix multi-line page accuracy (`NOT MEASURED`).
- **Security & privacy implications:** Hardcoded sample output contradicts `AGENTS.md` Rules 4 & 5.
- **Confidence / Complexity:** High confidence (direct source inspection) · Complexity: Medium–High.
- **Resolution path:** Propagate `AbortSignal` through `runDocumentAiPipeline()` and `/lib/dictionary/ppocr_keys_v1.txt` fetch; replace mocked text in `ai-pdf-cleanup` with real `ai.runOcrPipeline()` output or honestly scope UI copy until text detection + recognition passes validation.
- **Verification & acceptance criteria:** Real extracted text verified against document test fixtures, or removal of mocked extraction claims in Chromium.
- **Blocked by:** Product decision on `ai-pdf-cleanup` OCR scope vs sourcing a text-detection ONNX model.

### TD-057 · Dynamic precision & WebGPU feature probing (`shader-f16`, DP4A) missing in `selector.ts`
- **Date logged:** 2026-12-05
- **Severity:** P2 (Adaptive Runtime Selection)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Description:** `src/ai/capabilities.ts` (lines 10–54) checks `navigator.gpu` presence and WASM SIMD only, without inspecting WebGPU `adapter.features.has('shader-f16')`. `src/ai/selector.ts` (lines 18–51) and `src/features/background-remover/engine-selector.ts` do not read `quantization` or `quantizedVariants` metadata to match device memory tiers and backend capabilities.
- **Tools & files affected:** `src/ai/capabilities.ts`, `src/ai/selector.ts`, `src/features/background-remover/engine-selector.ts`.
- **Dependencies & external requirements:** Depends on `TD-050`, `TD-051`, `TD-055`.
- **Performance & memory risks:** Selecting FP16 weights on WebGPU adapters lacking `shader-f16` or falling back to CPU WASM can degrade speed or exhaust memory (`NOT MEASURED`).
- **Security & privacy implications:** Keep GPU adapter capability flags strictly ephemeral in memory (`P-09`, zero telemetry).
- **Confidence / Complexity:** Medium confidence (source inspection of `capabilities.ts` & `selector.ts`) · Complexity: Low–Medium.
- **Resolution path:** Probe `adapter.features.has('shader-f16')` in `detectCapabilities()` and route `selector.ts` across verified `quantizedVariants` (`fp16` for WebGPU+f16, `int8` for WASM/DP4A, `fp32` fallback).
- **Verification & acceptance criteria:** Unit tests covering WebGPU+f16, WebGPU-without-f16, WASM-only, and `<1.5 GB` mobile fallback branches.
- **Blocked by:** `TD-050`, `TD-051`, `TD-055`.

### TD-058 · Local quantized browser LLM (`Qwen 0.5B`) conflicts with `PERF-05` & Phase 1 freeze (NVIDIA `/api/ai` removed)
- **Date logged:** 2026-12-05 (Updated 2026-12-06)
- **Severity:** P2 (Strategic Architecture / `PERF-05`, `GEMINI.md` §19, §24)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05); NVIDIA Removal & QA Remediation (2026-12-06)
- **Description:** The server-side NVIDIA NIM proxy (`app/api/ai/route.ts`, `src/lib/ai-client.ts`, and `CodeFormatterClient.tsx` "Explain Code (NVIDIA AI)") has been completely removed; `/developer-tools/format/` now operates 100% locally. Introducing a local 4-bit quantized LLM (`Qwen2.5-0.5B`) via `@huggingface/transformers` or `@mlc-ai/web-llm` remains deferred: (1) neither package is installed (`npm ls`) and 4-bit `0.5B` weight downloads (~350–500 MB) + runtime workspace exceed `PERF-05` (`<150 MB` mobile peak target); (2) blocked by `GEMINI.md` §24 Phase 1 `NO NEW TOOLS` feature freeze; (3) requires new npm dependency approval (`AGENTS.md` Rule 6, `BUNDLE_DECISIONS.md`) and CSP `connect-src` updates for shard hosting.
- **Tools & files affected:** `package.json`, `docs/decisions/BUNDLE_DECISIONS.md`, `next.config.mjs`, `vercel.json`.
- **Dependencies & external requirements:** `@huggingface/transformers` or `@mlc-ai/web-llm` plus external quantized model shard hosting (`AGENTS.md` Rule 6, `BUNDLE_DECISIONS.md`).
- **Performance, accuracy & memory risks:** High OOM/tab-crash risk on mobile browsers and low-RAM devices; 4-bit `0.5B` quality and cross-browser tokens/sec remain `NOT MEASURED`.
- **Security & privacy implications:** Requires shard integrity pinning and explicit CDN download disclosure (`AGENTS.md` Rule 5).
- **Confidence / Complexity:** High confidence (`package.json`, `CodeFormatterClient.tsx` inspected; external LLM specs unmeasured locally) · Complexity: High.
- **Resolution path:** Keep Local Browser LLM out of Phase 1 (`GEMINI.md` §24); for Phase 2+ opt-in Desktop WebGPU execution, obtain human approval for runtime selection (`WebLLM` vs `Transformers.js`), `BUNDLE_DECISIONS.md`, CSP origins, and `EXCEPTIONS.md` (`PERF-05` mobile memory exemption), then execute Chromium/mobile benchmark matrix (`NOT MEASURED`).
- **Verification & acceptance criteria:** Formal `BUNDLE_DECISIONS.md` and `EXCEPTIONS.md` sign-off, capability-gated non-WebGPU fallback checks, and benchmarked memory/latency/quality telemetry before release.
- **Blocked by:** `GEMINI.md` §24 Phase 1 feature freeze and human architectural approval (`AGENTS.md` Rules 6 & 10).

### TD-059 · Tauri desktop WebView `"csp": null` and unrestricted raw-path FS IPC commands (F-02)
- **Date logged:** 2026-12-06
- **Severity:** P0 (Desktop Security — Critical for Tauri builds; N/A to Web/PWA)
- **Source:** Security Audit F-02 (2026-12-06)
- **Description:** `src-tauri/tauri.conf.json` (line 26) sets `"csp": null` while `src-tauri/src/lib.rs` (lines 88–112) exposes unrestricted `read_text_file`, `write_text_file`, `read_binary_file`, and `write_binary_file` IPC commands accepting arbitrary filesystem paths without dialog/allowlist scoping.
- **Blocked by:** Explicit architectural approval on Tauri capability scoping (`tauri-plugin-fs` / `tauri-plugin-dialog` dependencies and `BUNDLE_DECISIONS.md` / `src-tauri/capabilities/default.json` design per `AGENTS.md` Rules 6 & 10).

### TD-060 · `/api/contact` unreferenced & lacks bot/rate-limit protection; distributed rate limiting absent on API routes (F-04)
- **Date logged:** 2026-12-06
- **Severity:** P1 (API Abuse Exposure)
- **Source:** Security Audit F-04 (2026-12-06)
- **Description:** `app/api/contact/route.ts` has no active UI consumers (`app/contact/page.tsx` uses `mailto:KaruviLab@proton.me`) and lacks Turnstile verification, origin checks, and rate limiting. `app/api/send-feedback/route.ts` has Turnstile + an in-memory 60s duplicate-submission `Map`, which is per-instance only and not distributed across serverless workers.
- **Blocked by:** Product/infrastructure decision on whether to remove `app/api/contact/route.ts` or gate it with Turnstile, and whether to provision distributed rate limiting (e.g., Upstash/Redis/WAF) per `AGENTS.md` Rules 6 & 10.

### TD-061 · GitHub Pages static export security-header & API limitations, plus `public/ads.txt` compliance review (F-05)
- **Date logged:** 2026-12-06
- **Severity:** P2 (Deployment Parity & Compliance Review)
- **Source:** Security Audit F-05 & Privacy Compliance Audit (2026-12-06)
- **Description:** `.github/workflows/nextjs.yml` builds with `GITHUB_PAGES=true` (`output: 'export'`), which strips `headers()` (CSP/COOP/COEP/X-Frame-Options) and omits `/api/send-feedback/` and `/api/contact/`. Additionally, `public/ads.txt` (`google.com, pub-9410082747856486`) exists in the repository while `app/privacy/page.tsx` and `app/cookies/page.tsx` state KaruviLab is ad-free and loads no ad scripts.
- **Blocked by:** Human deployment decision on retiring vs securing GitHub Pages static export (e.g., `<meta>` CSP / `NEXT_PUBLIC_API_BASE_URL` / hiding feedback UI in static builds) and legal/compliance review of `public/ads.txt` vs privacy copy (`AGENTS.md` Rules 5 & 10).

### TD-062 · `world-clock` — Live Chromium E2E execution blocked by headless container crash
- **Date logged:** 2026-12-17
- **Severity:** Low (Verification Environment)
- **Source:** World Clock Country/Code Search & UX Upgrade (2026-12-17)
- **Description:** `e2e/world-clock.spec.ts` is implemented and linted, and Vitest unit + jsdom React component tests (`world-clock.test.ts` and `world-clock-ui.test.tsx`) verify behavior, but live `/usr/bin/chromium` execution inside this headless ARM64 PRoot environment exits at launch (`GPU process isn't usable` under Playwright / `Trace/breakpoint trap` under `chromium-mcp-start.sh` `xvfb-run`).
- **Resolution path:** Run `npx playwright test e2e/world-clock.spec.ts` in an environment with an active X display / healthy Chromium GPU/sandbox support and confirm zero console errors and 320px mobile overflow compliance.
- **Blocked by:** Headless Chromium launch support in current container.

---

## Resolved Items

| ID | Description | Resolution Date | Resolution Details |
|----|-------------|-----------------|-------------------|
| **TD-002** | `bg-remover` — Canvas thresholding only | 2026-08-10 | Implemented multi-tier architecture in `src/features/background-remover/` (`instant-canvas.engine.ts`, `u2netp.engine.ts`, `rmbg.engine.ts`, `engine-selector.ts`). |
| **TD-003** | `card-masker` — PAN regex delimiter failures | 2026-08-10 | Updated candidate regex to `/(?<!\d)\d(?:[\s-]*\d){12,18}(?!\d)/g` + Luhn checksum validation in `CardMaskerClient.tsx`. |
| **TD-004** | `split-pdf` — Multi-download blocked by browser | 2026-08-10 | Integrated `fflate` ZIP auto-bundling via Web Worker in `SplitPdfClient.tsx` for multi-page/multi-range outputs. |
| **TD-005** | Productivity timers missing Web Notifications | 2026-08-10 | Implemented Web Notifications API with permission prompt and audio fallback in `PomodoroTimerClient.tsx` and `src/lib/notifications.ts`. |
| **TD-006** | Unbounded SW static cache | 2026-07-26 | Added `ExpirationPlugin(maxEntries: 200, maxAgeSeconds: 30d)` to `CacheFirst` static route in `public/sw.js`. |
| **TD-007** | `@onlyrex/pulse` — Undocumented dependency | 2026-08-15 | Removed `@onlyrex/pulse` from `package.json` and cleaned `node_modules`. |
| **TD-008** | Missing `@next/bundle-analyzer` | 2026-08-15 | Added `@next/bundle-analyzer` to `devDependencies`, wired `next.config.mjs` with `withAnalyzer()`, and logged in `BUNDLE_DECISIONS.md`. |
| **TD-009** | `CHANGELOG.md` under-maintained | 2026-08-22 | Synchronized `docs/roadmap/CHANGELOG.md` with v2.1.1 releases and milestones. |
| **TD-010** | `pdf-to-word` — Format preservation UX clarity | 2026-08-15 | Updated UI copy, button labels ("Extract PDF Content"), and `LearningHub` to clearly explain text extraction vs OCR. |
| **TD-011** | `public/sw.js` — `console.log` in production | 2026-08-15 | Formally logged as architectural exception `E-012` in `EXCEPTIONS.md`. |
| **TD-013** | User signature stored in `localStorage` | 2026-08-18 | Migrated signature storage to IndexedDB in `src/features/pdf-editor/utils/signature-db.ts` with automatic `localStorage` migration shim. |
| **TD-014** | Monaco & PDF.js imported synchronously | 2026-08-18 | Wrapped with `dynamic(() => import(...), { ssr: false })` and `<ToolSkeleton>` in `HtmlViewerClientWrapper.tsx` and `PdfEditorClientWrapper.tsx`. |
| **TD-015** | HEIC Converter injected CDN script at runtime | 2026-08-18 | Bundled `heic2any` and `utif` locally in `package.json` and imported lazily via dynamic `import()`. |
| **TD-016** | `Markdown Editor` — `window.prompt` in TipTap toolbar | 2026-08-22 | Replaced synchronous `window.prompt` with an accessible Link Dialog modal conforming to KV design tokens in `MarkdownVisualEditor.tsx`. |

---

*This file is maintained per AGENTS.md Rule 12. All deferred items — fixes, decisions, scope cuts — must be logged here immediately.*


### TD-045 · Spell Check V2 Scope Limitations
- **Issue:** Markdown Editor spell checking currently only operates in the raw Monaco view (write/split mode). It does not support the TipTap visual editor.
- **Resolution:** Implement TipTap-compatible spell check decorations using `@tiptap/pm` plugins (similar to Grammar Checker's custom `GrammarDecorations` node).
- **Status:** Deferred to V2.

### TD-046 · CheckGrammar API Type Incompleteness
- **Issue:** `src/workers/types.ts` defines `checkGrammar` stats with 5 fields, but `engine.ts` returns 9 fields.
- **Resolution:** Update `types.ts` to include `paragraphs`, `readabilityGrade`, `avgSentenceLength`, and `uniqueWords`.
- **Status:** Needs fixing.

### TD-047 · Incomplete Accessibility (WCAG 2.2 AA) Audit Remediation
- **Date logged:** 2026-08-30
- **Severity:** Medium
- **Source:** Automated Accessibility Auditor Subagent
- **Description:** A sweep of `components/ui` and `components/system` identified 50 component files lacking `focus-visible:ring-2` on interactive elements, `aria-hidden="true"` on decorative icons, or proper ARIA roles/labels on custom modals/progress bars.
- **Resolution path:** Wrote an automated AST/Node script to safely inject `aria-hidden="true"` onto imported `<LucideIcon>` elements and `focus-visible:ring-2` onto `<button>`/`<Link>` elements, or phase the fixes. The most critical items (DeveloperPanel and ModelManagerDialog) have been patched manually.
- **Blocked by:** Mass AST rewriting in a single pass is unsafe without a tailored ESLint plugin/AST script and thorough visual QA testing.
