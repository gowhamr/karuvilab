---
trigger: glob
globs: "**/src/engine/**, **/src/workers/**, **/src/ai/**, **/src/lib/concurrency*, **/public/sw.js, **/scripts/sync-workers*"
description: "KaruviLab Web Worker, EngineLoader, KL-02 concurrency (max 3 desktop / 2 mobile), worker lifecycle, and Service Worker standards."
---

# Web Workers, Concurrency & Service Worker Standards

## 8. Worker & Engine Loading Standards

### 8.1 EngineLoader Component
All tools loading an external worker, WASM module, or CDN dependency must use `<EngineLoader>` (`components/system/EngineLoader.tsx`).

**Props:** `loadingMessage`, `errorMessage`, `onReady`, `timeout` (default 10s), `onRetry`
**Behavior:** Shows shimmer skeleton → if `onReady` not called within timeout → shows `errorMessage` + Retry button. **Never hangs indefinitely.**

### 8.2 Worker File Loading Pattern

Every external worker file must be:
1. Copied to `public/` via `scripts/sync-workers.js`
2. Referenced with an absolute path
3. Backed by a CDN fallback if local file fails
4. Protected by a 10s timeout via `<EngineLoader>`

```typescript
// Standard worker loading with local + CDN fallback
function initWorkerSrc(): string {
  try {
    // Verify local file exists by checking precache manifest
    return '/pdf.worker.min.mjs';
  } catch {
    return 'https://unpkg.com/pdfjs-dist@4.0.379/build/pdf.worker.min.mjs';
  }
}

pdfjsLib.GlobalWorkerOptions.workerSrc = initWorkerSrc();
```

### 8.3 Initialization Error Handling

**Forbidden:**
```typescript
// ❌ Silent fallback — user has no idea something failed
try {
  await initEngine();
} catch {
  return defaultResult;
}
```

**Required:**
```typescript
// ✅ User-visible error with retry
try {
  await initEngine();
  setEngineReady(true);
} catch (err) {
  setEngineError('Failed to load processing engine. Please retry.');
  logger.error('Engine init failed', err);
}
```

### 8.4 Worker Lifecycle Standards
- Workers must terminate idle tasks where possible
- Transferable objects must be released after processing
- Large buffers must be nulled after completion
- All worker queues must support cancellation and cleanup via `AbortSignal`

---

## 9. Concurrency Enforcement

- Batch image/PDF processing throttled via `src/lib/concurrency.ts`
- Max concurrent worker jobs: **3** desktop, **2** mobile (KL-02; enforced by `WorkerOrchestrator`)
- PDF Merge processes files **one-by-one** (load → copy → release)
- `WorkerOrchestrator` is the **only** entry point for spawning workers (KL-10)

---

## 15. Service Worker Standards

- All tool bundles must be precached
- Worker files use **cache-first** strategy
- Version mismatches must trigger automatic stale cache invalidation
- Dynamic cache growth must be bounded (set explicit max entries)
- Failed cache hydration must degrade gracefully — never crash the tool
- Offline mode must be fully validated as part of every tool's production gate
