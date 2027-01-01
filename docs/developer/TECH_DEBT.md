# Technical Debt Log

All deferred items must be logged here immediately per AGENTS.md Rule 12.
Format: `[Date] [Severity] Description — context and resolution path`

---

## Open Items

### TD-048 · ~~`metadata-viewer` — Test helpers duplicate worker parsing logic~~ — VERIFIED 2027-01-01
- **Date logged:** 2026-09-28 (Verified 2027-01-01)
- **Severity:** Low
- **Status:** **VERIFIED**
- **Root cause:** `karuvi.worker.ts` mixed Comlink/Worker globals with pure parsing helpers, forcing `src/__tests__/features/metadata-viewer.test.ts` to duplicate them inline.
- **Remediation:** Extracted pure helpers (`MAGIC_MAP`, `toHex`, `identifyMagic`, `EXIF_TAGS`, `GPS_TAGS`, `ExifResult`, `safeStr`, `parseExifJpeg`, `parseExifData`, `PngMeta`, `parsePngMeta`, `classifyPrivacy`) into `src/lib/metadata-utils.ts` and imported them from both `src/workers/karuvi.worker.ts` and `src/__tests__/features/metadata-viewer.test.ts` (added direct tests for `parsePngMeta` and `parseExifJpeg`).
- **Verification:** `npx vitest run src/__tests__/features/metadata-viewer.test.ts` — **46/46 passed**.

### TD-049 · ~~Stray `fix-client.js` in project root~~ — RESOLVED 2026-09-28
- **Resolution:** File deleted (`rm /root/karuvilab/fix-client.js`). No references found in any build script, package.json, or source file.

### TD-001 · `compress-pdf` — No real image downsampling *(PARTIALLY RESOLVED in code 2026-12-27 — Phase 3E Item 2; final build/browser verification pending)*
- **Date logged:** 2026-07-26 (Updated 2026-12-27)
- **Severity:** Medium
- **Source:** TOOL_AUDIT.md Batch 5; Phase 3E Item 2 (2026-12-27)
- **Status:** **Partially Resolved in code (2026-12-27 — Phase 3E Item 2, pending final build and browser verification)**. Zero new dependencies were added.
- **Implemented solution (`src/workers/karuvi.worker.ts` `compressPdf` line 1719, `src/workers/manager.ts` `compressPdf`, `src/features/compress-pdf/components/CompressPdfClient.tsx`, `app/(tools)/pdf-tools/compress-pdf/page.tsx`):**
  - Opt-in **in-place embedded JPEG (`/DCTDecode`) downsampling** via `createImageBitmap` + `OffscreenCanvas` (skips streams `<8 KB`, masked/`SMask`/`Mask`, and CMYK/exotic streams safely; throws explicitly if `OffscreenCanvas` or `createImageBitmap` is unavailable in the worker per `P-11`; preserves selectable vector text and links; replaces a stream only when the re-encoded JPEG is smaller).
  - Opt-in **full-page rasterization** (`rasterizePages: true`) via existing `pdfjs-dist` + `OffscreenCanvas` + `pdf-lib` for scanned/Flate-heavy PDFs (flattens pages to JPEG, stripping metadata and enabling object streams, which permanently discards selectable text, vector sharpness, links, and form fields).
  - Client UI (`CompressPdfClient.tsx`) exposes opt-in `downsampleEnabled` (default `false`), `maxDimensionPx` (`800`–`2400` px, default `1600`), `jpegQuality` (`0.25`–`0.95`, step `0.05`, default `0.7`), `rasterizePages` (default `false`), and a `role="alert"` data-loss warning banner when rasterization is checked.
- **Remaining honest algorithmic gap:** Lossless Flate-encoded raster images inside PDFs are not individually re-encoded in-place without full-page rasterization, and CMYK, masked/`SMask`, exotic, or `<8 KB` JPEG streams are skipped.
- **Confidence:** Medium confidence (direct source inspection across worker, manager, UI, and page). Runtime compression ratios and browser behavior are `NOT VERIFIED` in this pass.
- **Blocked by:** Final Phase 3E build and browser verification.

### TD-012 · Secondary AI ONNX model files are placeholder binaries, orphaned `.bak`, and split manifests
- **Date logged:** 2026-08-12 (Updated 2026-12-05)
- **Severity:** P0 (Feature Availability)
- **Source:** v1.3 QA Audit — AI/ONNX Phase; Browser-Based Model Quantization Assessment (2026-12-05)
- **Description:** `sha256sum` confirms `public/models/modnet.onnx`, `public/models/realesrgan-4x.onnx`, and `public/models/yolov8-face.onnx` are identical byte-for-byte clones of `public/models/u2netp.onnx` (`4,574,861` bytes, SHA-256 `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`), guarded as `available: false` in `src/ai/registry.ts` (lines 75–177). Active real binaries on disk are `rmbg-2.0.onnx` (`176,153,355` B, SHA-256 `8cafcf77...`), `u2netp.onnx` (`4,574,861` B), and `paddle-ocr.onnx` (`10,822,323` B, SHA-256 `06b3e6af...`). *(Update 2026-12-31: duplicate `public/models/rmbg-2.0.onnx.bak` — verified identical SHA-256 `8cafcf77...` — has been deleted; `public/models/` dropped from `365M` to `196M`.)* Additional defects found: (1) `src/features/detection/constants.ts` (lines 7–27) and `src/features/super-resolution/constants.ts` (lines 7–27) duplicate manifests with unverified SHA-256 strings and omit `available: false`; (2) `src/ai/selector.ts` (lines 36–39) returns `modnet-portrait` on `isHumanPortrait` without checking `available !== false`; (3) `components/ui/ai/ModelManagerDialog.tsx` (lines 44, 142–198) lists unavailable models as downloadable. Quantization cannot substitute for sourcing valid trained base weights.
- **Tools affected:** `face-blur`, `super-resolution`, `bg-remover` (portrait mode).
- **Affected files:** `public/models/*`, `src/ai/registry.ts`, `src/ai/selector.ts`, `src/features/detection/constants.ts`, `src/features/super-resolution/constants.ts`, `components/ui/ai/ModelManagerDialog.tsx`.
- **Dependencies & licensing:** Requires real upstream ONNX weights (`Open-Rail` on RMBG, `Apache-2.0` on MODNet/PaddleOCR/U2-NetP, `BSD-3-Clause` on Real-ESRGAN). `face-blur-yolo` currently declares `AGPL-3.0` in `src/ai/registry.ts` (line 176), creating copyleft licensing risk unless replaced with an Apache-2.0/MIT face detector or approved for AGPL compliance. Zero new npm dependencies required.
- **Performance & memory risks:** `realesrgan-4x` declares `estimatedMemoryMB: 220` (`registry.ts` line 147), exceeding the `PERF-05` `<150 MB` mobile memory target unless paired with tiled worker execution (`NOT MEASURED`).
- **Confidence / Complexity:** High confidence (`sha256sum` & direct source inspection) · Complexity: Medium (infra cleanup: Low; sourcing/validating weights: High).
- **Resolution path:** Delete `public/models/rmbg-2.0.onnx.bak`; eliminate duplicate feature manifests in favor of `getModelManifest()`; guard `selector.ts` and `ModelManagerDialog.tsx` on `available !== false`; source, SHA-256-verify, license-clear, and benchmark real `modnet`, `realesrgan-4x` (with tiling), and `yolov8-face` (or permissive replacement) before setting `available: true`.
- **Progress (2027-01-01):** `rmbg-2.0.onnx.bak` removed (2026-12-31); `src/features/detection/constants.ts` and `src/features/super-resolution/constants.ts` now re-export `getModelManifest('face-blur-yolo')` / `getModelManifest('super-resolution-esrgan')` (duplicate fake SHA-256 manifests eliminated); `src/ai/selector.ts` already guards every branch with `isModelAvailable()`.
- **Verification & acceptance criteria:** Zero duplicate placeholder hashes in `public/models/`, `rmbg-2.0.onnx.bak` removed, `selector.ts` avoids `available: false` manifests, and real models pass unit + Chromium inference benchmarks before activation.
- **Blocked by:** Real source/quantized model weights and `AGPL-3.0` licensing decision.

### TD-050 · ~~Model integrity empty-hash bypass and heterogeneous CDN single-hash conflict~~ — VERIFIED 2027-01-01
- **Date logged:** 2026-12-05 (Verified 2027-01-01)
- **Severity:** P0 (Security & Integrity)
- **Status:** **VERIFIED** (minor test-only fallback noted in `TD-072`)
- **Remediation & Verification:** `src/ai/model-manager.ts` enforces `isValidSha256Hex()`, returns `false` on missing/empty/whitespace/malformed hashes, ignores bare unpinned `cdnUrls`, requires per-source `{ url, sha256 }` via `cdnSources`, and purges corrupt IndexedDB cache entries. `src/ai/registry.ts` pins 64-char hex SHA-256 digests on all available models with zero `cdnUrls`. Confirmed via `npx vitest run src/__tests__/ai/ai-platform.test.ts` (**16/16 passed**).

### TD-051 · ONNX multi-precision / FP16 & INT4 tensor support missing in runtime and worker *(Worker FP16 output decode DONE; input marshalling still open)*
- **Date logged:** 2026-12-05 (Revalidated 2027-01-01)
- **Severity:** P1 (AI Quantization Capability)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Current state (2027-01-01):** Worker-side IEEE-754 binary16 output decoding (`decodeHalfFloatBits`, `decodeFloat16ToFloat32`, `extractFloat32TensorData`, `UnsupportedTensorTypeError`) is already implemented in `src/workers/ai.worker.ts` and passing in `src/ai/__tests__/ai-platform.test.ts` (13/13 passed). Remaining gap: (1) `ModelTensorConfig.dataType` in `src/ai/types.ts:12` supports only `'float32' | 'uint8' | 'int32'`; (2) `ModelPrecision` omits `'int4'` and `quantizedVariants` (lines 66–69) is unused; (3) `src/ai/runtime.ts:76` wraps only `Float32Array | Uint8Array | Int32Array`.
- **Tools & files affected:** `src/ai/types.ts`, `src/ai/runtime.ts`, `src/workers/ai.worker.ts`, `src/ai/sdk.ts`, `src/ai/registry.ts`.
- **Dependencies & external requirements:** None (`onnxruntime-web@1.27.0` already installed).
- **Performance, accuracy & memory risks:** Precision compatibility is backend-dependent: WebGPU accelerates FP16 (`shader-f16`), DP4A INT8, and WGSL `MatMulNBits` (INT4); WASM accelerates QDQ/dynamic INT8 via MLAS, upcasts/emulates FP16 in software, and dequantizes INT4 `MatMulNBits` into scratch buffers (high latency and OOM risk). Accuracy, memory, and latency impacts remain `NOT MEASURED`.
- **Security & privacy implications:** Requires per-variant SHA-256 pinning (`TD-050`) before loading any quantized artifact.
- **Confidence / Complexity:** High confidence (`node_modules/onnxruntime-common` & source inspection) · Complexity: Medium.
- **Resolution path:** Add `'float16'` input/output marshalling (`Float16Array` with `Uint16Array` IEEE-754 binary16 conversion fallback) in `runtime.ts` and `ai.worker.ts`; complete `quantizedVariants` schema with per-variant metadata; restrict `fp16`/`int8`/`int4` dispatch to verified operator/backend pairs.
- **Verification & acceptance criteria:** Unit tests verifying IEEE-754 binary16 <-> float32 round-trip accuracy (`<=1e-3`) and runtime tensor dispatch against benchmarked quantized models (`NOT MEASURED`).
- **Blocked by:** `TD-050` and validated quantized model benchmarks.

### TD-052 · Background Remover runs ONNX inference on main thread and double-loads models across realms *(FIXED in code 2026-12-25; Chromium trace pending `TD-062`)*
- **Date logged:** 2026-12-05
- **Severity:** P0 (Architecture / `P-04`, `PERF-01`, `KL-10`)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Current status (re-checked 2026-12-25):** `src/ai/sdk.ts` `removeBackground()` (lines 323–375) delegates preprocessing, model load, ONNX inference, and alpha compositing to `aiRunRmbgPipeline` inside `ai.worker.ts` (mapped to `'ai'` pool in `src/engine/workers/WorkerOrchestrator.ts:164`) using transferable `ImageBitmap`. `BatchProcessingModal.tsx` also offloaded ZIP export to `createZip` worker in Batch 3.
- **Remaining gap:** Live Chromium Performance trace (`PERF-06` <50ms long tasks) blocked by `TD-062`.

### TD-053 · `onnxruntime-web` WASM/JSEP assets unsynced, `wasmPaths` unset, and SW/CSP offline rules unaligned *(Mostly resolved in code 2026-12-26; CSP & offline Chromium pending)*
- **Date logged:** 2026-12-05
- **Severity:** P1 (Offline & Runtime Compliance / `GEMINI.md` §8.2, §13, §15)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Current status (re-checked 2026-12-26):** `scripts/sync-workers.mjs` (lines 38–88) now syncs `ort-wasm-simd-threaded.jsep.wasm` and `.mjs` into `public/lib/ort/`; `src/ai/runtime.ts` (lines 17–27) configures `ort.env.wasm.wasmPaths = resolveOrtWasmPaths()`; `public/sw.js` (line 70) adds runtime caching for `/lib/ort/`.
- **Remaining gap:** Reconcile whether `https://huggingface.co` should stay excluded from CSP `connect-src` (self-hosted-only policy) or be explicitly authorized, and verify offline `U²-NetP` execution in Chromium (`TD-062`).

### TD-054 · `WorkerOrchestrator` hard-terminates AI workers on abort/30s timeout and caller `AbortSignal` is unlinked *(RESOLVED in code & unit tests 2026-12-31; live Chromium trace pending `TD-062`)*
- **Date logged:** 2026-12-05 (Updated 2026-12-31)
- **Severity:** P1 (Lifecycle & Cancellation / `P-05`, `KL-05`, `GEMINI.md` §8.4)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05); Autonomous Performance Optimization (2026-12-30/31)
- **Status:** **Resolved in code and unit tests (2026-12-31)** — `src/ai/sdk.ts` passes `AI_PIPELINE_TIMEOUT_MS = 120_000`; `src/engine/workers/WorkerOrchestrator.ts` sends out-of-band `{ __kvControl: 'begin', taskId }` / `{ __kvControl: 'cancel', taskId }` messages on the `'ai'` pool and waits `AI_CANCEL_GRACE_MS = 1500` ms before falling back to hard `worker.terminate()` so warm ONNX sessions survive cooperative aborts; `src/workers/ai.worker.ts` correlates control IDs (including pre-start cancels via `pendingCancelledIds`), propagates `AbortSignal` into `ensureModelAvailable()` and OCR dictionary `fetch()`, caches the OCR dictionary, and enforces `MAX_SESSIONS` on `loadModel()`; `components/ui/ai/ModelManagerDialog.tsx` wires an `AbortController` + **Cancel** button and aborts on close/unmount.
- **Verification:** Confirmed via `src/__tests__/worker-orchestration.test.ts` (cooperative cancel keeps worker alive; hung worker terminates after 1.5s grace period) and `src/ai/__tests__/ai-platform.test.ts` (pre-start and mid-download cancel). Live Chromium mid-download verification pending (`TD-062`).

### TD-055 · IDB model cache collides across variants, reads all buffers during LRU eviction, and reports static sizes *(RESOLVED in code & unit tests 2026-12-30; browser IDB check pending `TD-062`)*
- **Date logged:** 2026-12-05 (Updated 2026-12-30)
- **Severity:** P1 (Persistence & Memory / `P-18`, `PERF-05`)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05); Autonomous Performance Optimization (2026-12-30)
- **Status:** **Resolved in code and unit tests (2026-12-30)** — `src/ai/model-cache.ts` bumped `DB_VERSION` to `3` (non-destructive upgrade adding metadata-only `model-meta` store with `byModelId` index while preserving `models` and `model-variants` and keeping `kv-ai-models-v1` name for `factory-reset.ts`). `evictLruModelCache(limit, incomingBytes)` reads only `model-meta` (per-key backfill for pre-v3 entries so at most one buffer is inspected at a time) and accounts for `incomingBytes` minus replaced entry size; `getCachedModel()` refreshes `lastAccessedAt` in `model-meta` only; `getCachedModelMetadata()` / `hasCachedModelMetadata()` avoid loading `ArrayBuffer`s; `src/ai/model-manager.ts` `getStorageMetrics()` reports actual stored `byteLength`; `bg-remover`, `super-resolution`, and `face-blur` switched from `getCachedModel()` to `hasCachedModelMetadata()`.
- **Verification:** Confirmed via `src/__tests__/ai/ai-platform.test.ts` (v2→v3 backfill, true LRU eviction accounting for `incomingBytes`, real byte-size reporting). Live browser IndexedDB verification pending (`TD-062`).

### TD-056 · `ai-pdf-cleanup` mocks OCR output and `runOcrPipeline` lacks text-line detection *(Mock removed 2026-12-25; full OCR line detection still deferred)*
- **Date logged:** 2026-12-05
- **Severity:** P1 (Correctness & UX Integrity / `AGENTS.md` Rule 4, `KL-05`)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Current status (re-checked 2026-12-25):** `src/features/document-ai/pipeline.ts` (lines 14–34) no longer downloads `ocr-paddle` or returns hardcoded `"SAMPLE OCR EXTRACTED TEXT"`; it propagates `AbortSignal` and returns `{ cleanedCanvas, blocks: [], extractedText: '' }`.
- **Remaining gap:** Full multi-line OCR text-detection ONNX model & integration remains deferred until real weights pass `TD-050` hash pinning.

### TD-057 · Dynamic precision selection missing in `selector.ts` *(`shader-f16` probing DONE)*
- **Date logged:** 2026-12-05 (Revalidated 2027-01-01)
- **Severity:** P2 (Adaptive Runtime Selection)
- **Source:** Browser-Based Model Quantization Assessment (2026-12-05)
- **Current state (2027-01-01):** `src/ai/capabilities.ts:46-57` already probes `webgpuShaderF16` (`adapter.features.has('shader-f16')`). Remaining gap: `src/ai/selector.ts` and `src/features/background-remover/engine-selector.ts` do not yet read `webgpuShaderF16`, `quantization`, or `quantizedVariants` to select precision variants.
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

### TD-059 · Tauri desktop WebView CSP tightened; raw-path FS IPC scoping still pending plugin approval (F-02)
- **Date logged:** 2026-12-06 (Updated 2027-01-01)
- **Severity:** P0 (Desktop Security — Critical for Tauri builds; N/A to Web/PWA)
- **Status:** **PARTIALLY RESOLVED (CSP tightened 2027-01-01)**
- **Progress (2027-01-01):** Replaced `"csp": null` in `src-tauri/tauri.conf.json:26` with an explicit local-first CSP (zero new dependencies).
- **Remaining blocker:** `src-tauri/src/lib.rs` (lines 88–112) still exposes unrestricted `read_text_file`, `write_text_file`, `read_binary_file`, and `write_binary_file` IPC commands; scoping requires explicit dependency approval for `tauri-plugin-fs` / `tauri-plugin-dialog` (`BUNDLE_DECISIONS.md` / `src-tauri/capabilities/default.json` per `AGENTS.md` Rules 6 & 10).

### TD-060 · ~~`/api/contact` unreferenced & unprotected~~ (DELETED 2027-01-01); distributed rate limiting on `/api/send-feedback` still deferred (F-04)
- **Date logged:** 2026-12-06 (Updated 2027-01-01)
- **Severity:** P1 (API Abuse Exposure)
- **Status:** **PARTIALLY RESOLVED (`/api/contact` deleted 2027-01-01)**
- **Progress (2027-01-01):** Deleted unreferenced `app/api/contact/route.ts` (zero callers confirmed across `app/`, `src/`, `components/`, `scripts/`, `e2e/`, `public/`).
- **Remaining gap:** `app/api/send-feedback/route.ts` uses Turnstile + an in-memory 60s duplicate-submission `Map` (per-instance only). Distributed rate limiting (e.g., Upstash/Redis/WAF) requires external infrastructure approval per `AGENTS.md` Rules 6 & 10.

### TD-061 · GitHub Pages static export security-header & API limitations (`public/ads.txt` DELETED 2027-01-01) (F-05)
- **Date logged:** 2026-12-06 (Updated 2027-01-01)
- **Severity:** P2 (Deployment Parity & Compliance Review)
- **Status:** **PARTIALLY RESOLVED (`public/ads.txt` deleted 2027-01-01)**
- **Progress (2027-01-01):** Removed `public/ads.txt` (`google.com, pub-9410082747856486`) so the repository matches the ad-free statement in `app/privacy/page.tsx:59` and `app/cookies/page.tsx`.
- **Remaining gap:** `.github/workflows/nextjs.yml` builds with `GITHUB_PAGES=true` (`output: 'export'`), which strips `headers()` (CSP/COOP/COEP/X-Frame-Options) and omits `/api/send-feedback/`. Retiring vs securing static export requires deployment decision (`AGENTS.md` Rule 10).

### TD-062 · `world-clock` — Live Chromium E2E execution blocked by headless container crash
- **Date logged:** 2026-12-17
- **Severity:** Low (Verification Environment)
- **Source:** World Clock Country/Code Search & UX Upgrade (2026-12-17)
- **Description:** `e2e/world-clock.spec.ts` is implemented and linted, and Vitest unit + jsdom React component tests (`world-clock.test.ts` and `world-clock-ui.test.tsx`) verify behavior, but live `/usr/bin/chromium` execution inside this headless ARM64 PRoot environment exits at launch (`GPU process isn't usable` under Playwright / `Trace/breakpoint trap` under `chromium-mcp-start.sh` `xvfb-run`).
- **Resolution path:** Run `npx playwright test e2e/world-clock.spec.ts` in an environment with an active X display / healthy Chromium GPU/sandbox support and confirm zero console errors and 320px mobile overflow compliance.
- **Blocked by:** Headless Chromium launch support in current container.

### TD-064 · `air-gap-transfer` — Headed-browser camera/QR loop E2E verification (accepted known-untested-in-this-container)
- **Date logged:** 2026-12-26 (status updated 2026-12-26 close-out)
- **Severity:** P1 (Verification Gate — `AGENTS.md` Rule 2)
- **Status:** Accepted as **known-untested-in-this-container** pending physical camera / headed-device run before public launch announcement.
- **Source:** Air-Gap File Transfer (QR) Manual Verification Request (2026-12-26)
- **Description:** Real screen-to-camera QR loop E2E verification cannot run in this container: `/tmp/.X11-unix/X0` is a dangling symlink (target `/data/data/com.termux/files/usr/tmp/.X11-unix/X0` missing; `DISPLAY=:0` has no active X11 server), `/usr/bin/chromium` under `xvfb-run` exits with `Trace/breakpoint trap`, and no physical camera hardware is attached for `getUserMedia()`. **Update (2026-12-26):** Playwright's bundled headless Chromium (`@playwright/test`, `chromium_headless_shell-1234`) **does** launch and run cleanly in this container for DOM/320px/keyboard/SVG checks, so non-camera UI verification is available — only real camera/QR scanning remains blocked.
- **What IS verified (Node only — NOT browser/camera verification):**
  - `KVA1` encode/out-of-order/duplicate/CRC/session-mismatch tests (`src/__tests__/file-engines.test.ts`, 5/5).
  - `QRCode.create(..., { errorCorrectionLevel: 'M' })` capacity in Node: `400B`→v16 (`81×81`), `900B`→v24 (`113×113`), `1500B`→v31 (`141×141`).
  - Multi-file `fflate` ZIP (`308B`, 2 files totaling `7,350B`, ratio `~24:1`) passes `inspectZipEntries` and `extractZipWithLimits` with zero false rejects (`minBytesForRatioCheck: 1 MB`).
- **Remaining manual checklist (must run on headed device + camera before Phase 3D-1):**
  1. Start `npm run dev` (or HTTPS tunnel/localhost) and open `/security-tools/air-gap-transfer/` in headed Chromium.
  2. Sender: select `<50 KB` test file, confirm QR renders on canvas and auto-advances at `300 ms`.
  3. Receiver: open on second device/window (HTTPS required off `localhost` for `getUserMedia`), grant camera permission, point at sender QR, confirm frames decode and progress increments.
  4. Complete full single-file transfer; confirm CRC-32/SHA-256 passes and downloaded file matches byte-for-byte.
  5. Repeat with 2+ files (ZIP bundle path); confirm safe extraction works without false zip-slip/zip-bomb rejects.
  6. Test `320px` viewport width; verify canvas density (`1,500 B` v31 may be ~1.8 px/module at `264px` inner width — test `400 B`/`900 B` first), controls, and progress UI do not overflow or clip.
- **Blocked by:** Active headed X11 display / Chromium runtime and physical camera hardware (`TD-062`).

### TD-063 · Deferred architecture/dependency decisions & Batch 1–3 browser checks
- **Date logged:** 2026-12-25
- **Severity:** P1 (Governance & Verification)
- **Description:** Tracks items explicitly awaiting external infrastructure, dependency approval (`AGENTS.md` Rule 6 / `BUNDLE_DECISIONS.md`), or live Chromium (`TD-062`):
  1. `script-src 'unsafe-inline'` removal (`next.config.mjs:54`, `vercel.json:13`, flagged in `EXCEPTIONS.md` E-011).
  2. PDF/ZIP encryption WASM libraries (`qpdf`-style / `@zip.js/zip.js`) — KaruviLab standardized on zero-dep `.kvenc v1` (`src/lib/crypto-envelope.ts`) pending explicit package size/approval.
  3. WebRTC P2P signaling/TURN infrastructure and Offline LAN Share (#26) Tauri 2 companion server scope.
  4. `pdf-editor` true rasterize-and-rebuild redaction mode (label/copy corrected in Batch 1; full raster redaction engine remains future work).
  5. Live 320px/offline Chromium checks for Batch 1 (`pdf-editor`, `jwt-decoder`), Batch 2 (`aes-encrypt-decrypt` `.kvenc`), and Batch 3 (`BatchProcessingModal`, `FileValidatorClient`, `RsaCryptClient`, `Base64Client`).

### TD-065 · ~~`totp-generator` — Dynamic inline `style` on countdown progress bar (`P-07`)~~ — RESOLVED via `E-002` 2027-01-01
- **Date logged:** 2026-12-26 (Resolved 2027-01-01)
- **Severity:** Low (Governance / Styling — `P-07`)
- **Status:** **RESOLVED (exception logged in `docs/decisions/EXCEPTIONS.md` `E-002`)**
- **Details:** `TotpGeneratorClient.tsx:527` and `AirGapReceiverPanel.tsx:289` use GPU-composited `transform: scaleX(...)` strictly inside `role="progressbar"` elements (`GEMINI.md` §18). `E-002` in `docs/decisions/EXCEPTIONS.md` was extended on 2027-01-01 to formally cover `transform: scaleX()` alongside dynamic fractional `width` on progress bars.

### TD-066 · `screen-media-studio` — Headed-browser screen capture, GIF & audio extraction manual verification (pending)
- **Date logged:** 2026-12-27
- **Severity:** P1 (Verification Gate — `AGENTS.md` Rule 2)
- **Status:** **`BLOCKED / PENDING MANUAL HEADED-BROWSER VERIFICATION`** — Phase 3E Item 7 is **NOT** complete until the user personally executes the manual checklist below on a headed desktop browser. Automated Vitest/TypeScript/lint/build checks are explicitly insufficient for `getDisplayMedia`, `MediaRecorder`, and end-to-end media codec/container output.
- **Source:** Phase 3E Item 7 (`screen-media-studio`) Verification Gate (2026-12-27)
- **Tools & files affected:** `app/(tools)/media-tools/screen-media-studio/*` (`page.tsx`, `ScreenMediaStudioClientWrapper.tsx`, `ScreenMediaStudioClient.tsx`), `src/registry/tools/screen-media-studio.ts`, `src/workers/karuvi.worker.ts` (`encodeMp3` line 2668, `encodeWav` line 2708, `createGif` line 2753).
- **Description:** Screen capture relies on interactive OS/browser `navigator.mediaDevices.getDisplayMedia()` permission prompts, optional `getUserMedia()` microphone capture, and runtime `MediaRecorder` codec negotiation (`ScreenMediaStudioClient.tsx`). Video→GIF (`gifenc` worker) and audio extraction (`encodeWav` / 128 kbps `lamejs` `encodeMp3` workers) require end-to-end playback and bounds verification in a real headed desktop browser; none of these runtime behaviors can be verified solely by static checks or unit tests.
- **Remaining manual checklist (must run on a headed desktop browser before marking Phase 3E Item 7 complete):**
  1. Open `/media-tools/screen-media-studio/` in a headed desktop browser (Chrome/Edge/Firefox over `localhost` or HTTPS).
  2. Screen Recorder: start capture, confirm OS/browser screen-share permission prompt appears, optionally record system/mic audio, stop recording, confirm playable WebM/MP4 download matches codec actually selected by `MediaRecorder.isTypeSupported()`.
  3. Video→GIF: load the recorded video (or a short MP4/WebM clip), convert to GIF via `gifenc` worker, confirm animated `.gif` opens cleanly and respects target width/FPS/duration bounds.
  4. Extract Audio: load a video clip with an audio track, export **WAV** (`encodeWav`) and **MP3** (`encodeMp3` via `lamejs` 128 kbps), confirm both play cleanly with expected duration and audio channel count (and >2-channel notice appears if applicable).
  5. Test `320px` viewport width and **Cancel** mid-conversion (`AbortSignal`).
- **Blocked by:** Headed desktop browser with `getDisplayMedia` support and manual user verification (`TD-062` / `TD-064`).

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
| **TD-046** | `checkGrammar` stats type incomplete | 2027-01-01 | Revalidated already resolved: `src/workers/types.ts:637-647` defines all 9 fields returned by `src/features/grammar-checker/utils/engine.ts:518-528`. |
| **TD-067** | `html-entities` — detached `<textarea>` `innerHTML` (`P-06`) | 2027-01-01 | Replaced DOM `innerHTML` decoding with pure SSR-safe `NAMED_DECODE_MAP` + bounded numeric/hex codepoint decoder in `app/(tools)/security-tools/html-entities/HTMLEntitiesClient.tsx`. |
| **TD-068** | `html-viewer` — loose `postMessage` validation (`KL-04`) | 2027-01-01 | Tightened `HtmlViewerClient.tsx:143-160` to require `event.source === iframeRef.current.contentWindow`, strict payload array/object checks, narrowed `LogEntry["type"]`, and safe `JSON.stringify` fallback. |
| **TD-069** | `security.ts` — `foreignObject` & wildcard `data-*` in default sanitize | 2027-01-01 | Removed `foreignObject` from `DEFAULT_SANITIZE_CONFIG`, set `ALLOW_DATA_ATTR: false` (explicit `data-src`/`data-lang`/`data-theme`/`data-id` kept), added `formaction`/`xlink:href`/`srcdoc` to `FORBID_ATTR`, and exported `SVG_SANITIZE_CONFIG` (with `HTML_INTEGRATION_POINTS: { foreignobject: true }`) for `MermaidModal.tsx` & `MermaidContainer.tsx`. Verified via `src/__tests__/lib/security-sanitize.test.ts` (4/4). |
| **TD-070** | Unbounded IDB `getAll()` scans in vault, currency rates, and history | 2027-01-01 | Added cursor-based `listSummaries()` + open-failure promise reset in `src/lib/vault-store.ts` (`vault-store.test.ts` 3/3); converted `clearExpiredCurrencyRates()` to cursor & added bounded `getHistory(toolId?, limit?)` in `src/lib/db.ts`; capped `HistorySection.tsx` at 100 entries with null-safe `item.data` and a11y fixes. |
| **TD-071** | Dead code, `unpkg.com` PDF.js fallbacks, stale CSP origins, doc & compliance drift | 2027-01-01 | Removed `unpkg.com` PDF.js fallbacks (6 files) and dead CSP entries (`worker-src https://unpkg.com`, `connect-src https://open.er-api.com`) from `next.config.mjs` & `vercel.json`; added timeout/`onerror`/cleanup to `DeveloperSection.tsx` worker ping; deleted 4 verified-dead files (`BgRemoverClient.tsx`, `BgRemoverClientWrapper.tsx`, `src/workers/image.worker.ts`, `src/features/currency-converter/components/CurrencyConverterClient.tsx`); fixed `currency-converter/page.tsx` (`LocalStorage`→`IndexedDB`), `color-palette-extractor/page.tsx`, `BUNDLE_DECISIONS.md` (`@onlyrex/pulse`), `manifest.json`, `Cargo.toml`, `FeedbackModal.tsx`, `Turnstile.tsx` prod test key, and `privacy`/`cookies`/`terms` *(flagged for human legal review)*. |
| **TD-073** | 4 stubbed worker helpers in `karuvi.worker.ts` (`computePerceptualHash`, `cropImageCenter`, `rotateImageStandard`, `generateSpriteSheet`) | 2027-01-01 | Extracted pure math/geometry/dHash helpers to `src/lib/image-worker-helpers.ts`, replaced all 4 stubs in `src/workers/karuvi.worker.ts:2860-2960` with `createImageBitmap` + `OffscreenCanvas` implementations (`bitmap.close()` in `finally`, `Comlink.transfer`), and added `src/__tests__/lib/image-worker-helpers.test.ts`. |
| **TD-074** | Missing browser-native WebRTC P2P engine, protocol specs (`KVA1`, `.kvenc v1`, `KVP2P1`), threat model, and stale `SECURITY.md` | 2027-01-01 | Implemented zero-dependency `src/lib/p2p/{types,signaling,protocol,session,index}.ts` (`KVP2P1` manual signaling, `KVP2` binary DataChannel framing, backpressure, pause/resume, cancel, SHA-256 verification, direct-vs-relay stats reporting, zero hardcoded TURN creds) with `src/__tests__/lib/p2p-transfer.test.ts`; wired into `app/(tools)/pdf-tools/pdf-share/PdfShareP2PPanel.tsx` as the **Direct P2P** tab; authored `docs/security/KVA1_PROTOCOL_SPEC.md`, `KVENC_V1_SPEC.md`, `P2P_WEBRTC_PROTOCOL_AND_THREAT_MODEL.md`; refreshed `docs/security/SECURITY.md` & `docs/audits/TOOL_INVENTORY.md` counts. *(Real dual-browser WebRTC E2E pending `TD-062`.)* |
| **TD-075** | `password-generator` lacked passphrase (Diceware-style) & secret presets | 2027-01-01 | Added zero-dependency `src/lib/passphrase.ts` (256-word exact 8-bit/word list staying under `PERF-04`, plus 4 CSPRNG secret presets: Hex/Base64URL 160–512 bits), wired Password / Passphrase / Secrets modes into `PasswordGeneratorClient.tsx` with true per-mode entropy reporting, and added `src/__tests__/lib/passphrase.test.ts`. |

---

*This file is maintained per AGENTS.md Rule 12. All deferred items — fixes, decisions, scope cuts — must be logged here immediately.*


### TD-045 · Spell Check V2 Scope Limitations
- **Issue:** Markdown Editor spell checking currently only operates in the raw Monaco view (write/split mode). It does not support the TipTap visual editor.
- **Resolution:** Implement TipTap-compatible spell check decorations using `@tiptap/pm` plugins (similar to Grammar Checker's custom `GrammarDecorations` node).
- **Status:** Deferred to V2.

### TD-046 · ~~CheckGrammar API Type Incompleteness~~ — VERIFIED 2027-01-01
- **Status:** **VERIFIED** (moved to Resolved Items above — `src/workers/types.ts:637-647` already contains all 9 fields returned by `engine.ts:518-528`).

### TD-072 · Deferred minor findings from 2027-01-01 Technical Debt sweep
- **Date logged:** 2027-01-01
- **Severity:** Low / Approval-Dependent
- **Status:** **DEFERRED**
- **Items:**
  1. ~~`src/ai/model-manager.ts:375-387` — `NODE_ENV === 'test'` 1024B zero fallback~~ — **REMOVED 2027-01-01**.
  2. `app/settings/sections/DeveloperSection.tsx:50` — diagnostics ping spawns `new Worker(blobUrl)` directly rather than through `WorkerOrchestrator` (`KL-10`); keep noted or route through a diagnostics helper if `WorkerOrchestrator` is opened for edits.
  3. ~~`src/security/csp.ts:37-41` — `CAMERA_SCOPED_ROUTES` omitted `/security-tools/air-gap-transfer`~~ — **SYNCED 2027-01-01** (`document-scanner-utils.test.ts` updated).
  4. `src/lib/email.ts:106` fallback `gowtham.rg@outlook.com` and `onboarding@resend.dev` sender domain in email API routes — awaiting external Resend/domain configuration approval.
  5. Legal/compliance review required for `app/privacy/page.tsx`, `app/cookies/page.tsx`, `app/terms/page.tsx` (`AGENTS.md` Rule 5). (`public/ads.txt` deleted 2027-01-01 under `TD-061`.)
  6. Native iOS/Android Tauri initialization blocked by missing Android SDK (`sdkmanager`) and macOS Xcode in this Linux ARM64 container.

### TD-047 · Incomplete Accessibility (WCAG 2.2 AA) Audit Remediation
- **Date logged:** 2026-08-30
- **Severity:** Medium
- **Source:** Automated Accessibility Auditor Subagent
- **Description:** A sweep of `components/ui` and `components/system` identified 50 component files lacking `focus-visible:ring-2` on interactive elements, `aria-hidden="true"` on decorative icons, or proper ARIA roles/labels on custom modals/progress bars.
- **Resolution path:** Wrote an automated AST/Node script to safely inject `aria-hidden="true"` onto imported `<LucideIcon>` elements and `focus-visible:ring-2` onto `<button>`/`<Link>` elements, or phase the fixes. The most critical items (DeveloperPanel and ModelManagerDialog) have been patched manually.
- **Blocked by:** Mass AST rewriting in a single pass is unsafe without a tailored ESLint plugin/AST script and thorough visual QA testing.
