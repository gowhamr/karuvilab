---
name: karuvilab-worker-onnx
description: >-
  Guides changes to KaruviLab Web Workers, WorkerOrchestrator pools, ONNX
  Runtime Web inference, WASM asset syncing, IndexedDB model caching, and
  Service Worker offline caching. Use when editing src/engine/, src/workers/,
  src/ai/, scripts/sync-workers.mjs, or public/sw.js. Don't use for UI/layout
  audits (use karuvilab-tool-audit) or running build/test gates (use
  karuvilab-premerge-check).
---

# KaruviLab Web Workers & ONNX Runtime

Apply `.agents/rules/workers-pwa.md` alongside `GEMINI.md` (`KL-02`, `KL-05`, `KL-10`, `PERF-01`–`PERF-06`) and check open AI/worker items in `docs/developer/TECH_DEBT.md` (`TD-050`–`TD-057`).

## Non-Negotiable Constraints

1. **Orchestration & Concurrency (`KL-02`, `KL-10`)**
   - Spawn and dispatch workers **only** via `WorkerOrchestrator` (`src/engine/workers/WorkerOrchestrator.ts`).
   - Enforce concurrency cap: max **3** desktop / **2** mobile (`1` mobile / `2` desktop on low-memory devices).

2. **Main-Thread & Memory Discipline (`PERF-01`–`PERF-06`)**
   - Keep main-thread tasks ≤5ms (no `>50ms` long tasks).
   - Transfer `ArrayBuffer`s (`transferables`) instead of copying across worker boundaries (`PERF-02`).
   - Propagate `AbortSignal` into worker queues, `fetch()`, and cancellation handlers (`KL-05`).
   - Respect mobile peak memory `<150MB` (`PERF-05`) and never hold duplicate model buffers across realms.

3. **Engine Loading & Assets (`GEMINI.md` §8, §15)**
   - Gate worker/WASM/model initialization with `<EngineLoader>` (10s default timeout + visible Retry, never silent fallback `P-11`).
   - Keep external worker/WASM assets synced via `scripts/sync-workers.mjs` (not hardcoded CDN-only) and bounded in `public/sw.js` with `ExpirationPlugin` (never precache `.onnx`/multi-MB `.wasm` in `APP_SHELL`).

4. **Model Integrity & Persistence (`P-18`, `TD-050`, `TD-055`)**
   - Require non-empty pinned SHA-256 verification before persisting models to IndexedDB.
   - Define explicit `version` and migrations on all IndexedDB stores (`P-18`).
   - Never ship mocked inference output (`AGENTS.md` Rule 4).
