# KaruviLab (KV) — Bundle Decisions Log

This file tracks every new dependency added to the project, its impact on bundle size, and the justification for its inclusion as required by **KL-08** and **PERF-04**.

---

## Log Format

| Date | Library | Gzipped Size | Purpose | Alternatives Considered | Justification |
|------|---------|--------------|---------|-------------------------|---------------|
| 2026-06-04 | Initial | - | Core Stack | - | Project Bootstrap |

---

## Active Decisions

| 2026-07-10 | `react-image-crop` | ~3.8 KB | Interactive image crop UI | Custom canvas logic | Lightweight, robust, and accessible UI component for dragging and resizing crops. |
| 2026-07-10 | `jsqr` | ~30 KB | QR Code Scanner fallback | `zxing` (too heavy, WASM/worker heavy), `html5-qrcode` (heavy, requires specific UI logic) | The native `BarcodeDetector` API is not supported on Firefox, Safari, and iOS. `jsqr` provides a lightweight pure-JS fallback specifically for QR codes. It does not violate the >20KB feature growth limit significantly given its dynamic import. |
| 2026-08-02 | `onnxruntime-web` | ~0 KB (Dynamic Worker Import) | In-browser local neural network inference engine | TensorFlow.js (heavier, slower WASM SIMD execution) | Industry standard open-source ONNX inference runtime. Loaded dynamically in worker threads only—adds 0 KB to initial JS page loads. Powers privacy-first, offline-first local AI tools (Background Removal, OCR, Upscaling) without cloud APIs. |
| 2026-08-21 | `@tiptap/extension-link` | ~1.5 KB | Markdown Visual Editor Link Support | Built-in StarterKit (does not include Link) | Required to fix a broken feature where users couldn't insert links in the visual markdown editor because `setLink` threw an error. |


### 2026-06-18
- **Library:** `qrcode@1.5.1`
- **Impact:** ~20KB gzipped
- **Purpose:** Client-side QR code generation
- **Alternatives:** None viable (all others require server-side generation)
- **Justification:** Essential for local, privacy-first QR code generation tool without public APIs. Down-versioned to 1.5.1 because 1.5.3 dropped the pre-built browser bundle.

### 2026-06-25
- **Library:** `framer-motion`
- **Impact:** ~35KB gzipped
- **Purpose:** Hardware-accelerated animations
- **Alternatives:** CSS transitions (insufficient for complex orchestration)
- **Justification:** Required for premium enterprise UX, micro-interactions, and view transitions.

- **Library:** `mammoth`
- **Impact:** ~40KB gzipped (Dynamic Import)
- **Purpose:** Client-side .docx parsing and HTML conversion
- **Alternatives:** None viable for browser-only extraction
- **Justification:** Required for document conversion tools without sending data to servers.

- **Library:** `mermaid`
- **Impact:** ~1.2MB gzipped (Dynamic Import strictly required)
- **Purpose:** Client-side diagram generation from Markdown
- **Alternatives:** Server-side PlantUML (violates zero-server-upload)
- **Justification:** Enables local-first diagram rendering for the Markdown tool suite.

- **Library:** `gifenc`
- **Impact:** ~15KB gzipped (Dynamic Import)
- **Purpose:** Client-side GIF generation/encoding
- **Alternatives:** gif.js (abandoned), FFmpeg.wasm (too heavy, ~25MB)
- **Justification:** Lightweight GIF encoder for local image processing tools.

### 2026-07-02
- **Library:** `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`
- **Impact:** ~15KB gzipped
- **Purpose:** Robust 2D grid drag-and-drop reordering for desktop and mobile touch
- **Alternatives:** `framer-motion`'s `Reorder` (limited to 1D lists, glitchy on CSS grids), HTML5 native Drag and Drop (broken on mobile Safari/Chrome without large polyfills).
- **Justification:** Required for a smooth drag-to-reorder UX on grid layouts (e.g., World Clock) across both desktop and mobile devices.

### 2026-07-10
- **Library:** `jsqr@1.4.0`
- **Impact:** ~30KB gzipped (dynamic import — only loaded when native `BarcodeDetector` is absent)
- **Purpose:** QR code decoding fallback for browsers without the native Barcode Detection API (Firefox, Safari, iOS WebKit)
- **Alternatives considered:**
  - `@zxing/browser` (~140KB gzip, supports EAN/Code128/etc.) — exceeds PERF-04 20KB budget for a single-feature addition
  - `html5-qrcode` (~180KB gzip) — too large, also includes camera management we already handle natively
  - Rolling our own Reed-Solomon decoder — significant implementation risk, maintenance burden
- **Justification:** `jsqr` is the smallest viable pure-JS QR decoder (no WASM, no native code). It is dynamically imported only when `BarcodeDetector` is unsupported, so Chrome/Edge users pay zero bundle cost. Covers the primary fallback use-case (QR codes) on Firefox/Safari/iOS. Users are shown a clear notice when running in fallback mode explaining the QR-only limitation.

### 2026-07-19
- **Library:** `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/pm`
- **Impact:** ~50KB gzipped
- **Purpose:** Headless rich-text editor for grammar checking overlays
- **Alternatives:** Draft.js (deprecated), Quill (not headless)
- **Justification:** Required for grammar squiggly lines, inline tooltips, and contenteditable support without writing a risky custom DOM manager from scratch.

- **Library:** `nspell`, `dictionary-en`
- **Impact:** ~1.2MB gzipped (Dynamic Import in Web Worker strictly required)
- **Purpose:** Client-side offline spell checking
- **Alternatives:** Typo.js (less maintained, bigger dictionary format)
- **Justification:** Needed for offline spell checking in grammar tool without server API.

- **Library:** `compromise`
- **Impact:** ~250KB gzipped (Dynamic Import in Web Worker strictly required)
- **Purpose:** Client-side natural language processing (POS tagging)
- **Alternatives:** natural (too heavy), spaCy (Python/Server only)
- **Justification:** The only viable offline NLP library fast enough for browser workers.

- **Library:** `syllable`
- **Impact:** ~2KB gzipped
- **Purpose:** Syllable counting for readability scores
- **Alternatives:** Custom regex (error-prone for English)
- **Justification:** Lightweight reliable syllable counter.

---

### 2026-07-26 — Backfilled Missing Entries (Audit Remediation)

- **Library:** `pdf-lib@1.17.1`
- **Impact:** ~120KB gzipped (Dynamic Import)
- **Purpose:** Browser-side PDF manipulation — merge, split, rotate, watermark, page numbering, lock/unlock, image-to-PDF (10+ tools)
- **Alternatives:** `jspdf` (cannot modify existing PDFs), `pdfjs-dist` (viewing only)
- **Justification:** Core PDF toolchain. Dynamically imported — not in initial bundle.

---

- **Library:** `decimal.js@10.6.0`
- **Impact:** ~10KB gzipped
- **Purpose:** Arbitrary-precision decimal arithmetic for financial calculators (EMI, SIP, GST, compound interest)
- **Alternatives:** Native `Number` (unsafe beyond 15 significant digits), `big.js` (less full-featured), `bignumber.js` (~25KB gzip)
- **Justification:** Financial tools require IEEE 754-safe math. Industry standard with minimal footprint.

---

- **Library:** `lz-string@1.5.0`
- **Impact:** ~4KB gzipped
- **Purpose:** LZW string compression for persisting large notes/markdown content in IndexedDB
- **Alternatives:** `fflate` (binary only, not string-native), native `CompressionStream` (async — not suitable for IDB serialization)
- **Justification:** Enables large document storage in IDB without size limit failures. Synchronous, no worker overhead needed.

---

- **Library:** `html2pdf.js@0.14.0`
- **Impact:** ~50KB gzipped (Dynamic Import — Markdown Editor PDF export path only)
- **Purpose:** Client-side HTML→PDF rendering for Markdown Editor export
- **Alternatives:** `jspdf` alone (cannot render styled HTML), server-side rendering (violates P-09)
- **Justification:** Only viable browser-only styled-HTML-to-PDF solution. Zero cost until feature is used.

---

- **Library:** `workbox-window@7.4.1`
- **Impact:** ~8KB gzipped
- **Purpose:** PWA client-side SW lifecycle coordination (SKIP_WAITING, update detection) — `components/PWARegistration.tsx`
- **Alternatives:** Manual `navigator.serviceWorker` API (complex, error-prone)
- **Justification:** Required for reliable offline-first PWA behavior.

---

- **Library:** `lamejs@1.2.1`
- **Impact:** ~45KB gzipped (Dynamic Import in Web Worker — audio-converter only)
- **Purpose:** Client-side MP3 encoding from PCM audio in a Web Worker
- **Alternatives:** `ffmpeg.wasm` (~25MB, massive PERF-04 violation), Web Codecs API (no MP3 support in any browser)
- **Justification:** Smallest viable pure-JS MP3 encoder. Dynamically imported in worker — zero cost unless audio-converter is used.

---

- **Library:** `dompurify` (v3.4.12)
- **Impact:** ~20KB gzipped (Unified client & worker dependency)
- **Purpose:** Strict HTML sanitization to enforce KL-09 XSS protection across all markdown, rich text, and preview components.
- **Alternatives:** `isomorphic-dompurify` (removed/deduplicated), `sanitize-html` (heavier bundle cost).
- **Justification:** Single, actively maintained source of truth for HTML sanitization in KaruviLab. Enforces overrides in package.json to receive security patches automatically.

---

- **Library:** `resend@6.12.3`
- **Impact:** **Zero client bundle impact** — server-only (`app/api/contact/` + `app/api/send-feedback/` routes only)
- **Purpose:** Transactional email for contact form and feedback submission
- **Alternatives:** `nodemailer` (requires SMTP config), `sendgrid` (heavier SDK)
- **Justification:** API routes only. Confirmed: no import in `src/`, `components/`, or `app/(tools)/`. No client leakage risk.

---

- **Library:** `@tiptap/extension-placeholder@3.28.0`
- **Impact:** Included in existing `@tiptap/*` budget (~50KB total, approved 2026-07-19). Adds <2KB.
- **Purpose:** Placeholder text in the Tiptap editor for grammar checker tool's input
- **Alternatives:** Custom CSS `::before` (does not integrate with Tiptap state)
- **Justification:** Part of the approved Tiptap extension system; negligible incremental size.

---

### 2026-08-03 — Backfilled Missing Entries (Audit Remediation)

- **Library:** `@monaco-editor/react` & `monaco-editor`
- **Impact:** ~2.5MB gzipped (Dynamic Import strictly required)
- **Purpose:** Full-featured code editor with syntax highlighting, minimap, and intellisense for developer tools.
- **Alternatives:** `CodeMirror` (lighter, but less out-of-the-box IDE features).
- **Justification:** Necessary for complex dev tools (JSON formatter, Code playground). Loaded asynchronously to avoid impacting initial bundle size.

- **Library:** `marked`
- **Impact:** ~10KB gzipped
- **Purpose:** Fast, lightweight markdown parsing.
- **Alternatives:** `markdown-it` (slightly heavier), `remark` (heavy AST ecosystem).
- **Justification:** Fast and standard markdown compiler to render markdown preview and documentation pages safely (paired with DOMPurify).

- **Library:** `highlight.js`
- **Impact:** ~15KB gzipped (core), language packs loaded dynamically
- **Purpose:** Code syntax highlighting in markdown previews and code viewers.
- **Alternatives:** `Prism.js` (comparable, but `highlight.js` integrates well with `marked`).
- **Justification:** Lightweight and reliable syntax highlighting.

- **Library:** `yaml`
- **Impact:** ~15KB gzipped
- **Purpose:** Parsing and stringifying YAML for format converters.
- **Alternatives:** `js-yaml` (slightly heavier).
- **Justification:** Compliant and modern YAML parser for developer utilities.

- **Library:** `date-fns-tz`
- **Impact:** ~5KB gzipped
- **Purpose:** Timezone support extension for `date-fns`.
- **Alternatives:** `moment-timezone` (deprecated, massive bundle size), `dayjs-tz` (requires changing core date library).
- **Justification:** Essential for time-conversion tools, extending the already-approved `date-fns` without adding a new base date library.

- **Library:** `@radix-ui/react-*` components
- **Impact:** ~1-5KB gzipped per component
- **Purpose:** Unstyled, accessible UI primitives for dropdowns, modals, sliders, and form controls.
- **Alternatives:** Custom implementations (high risk of accessibility/ARIA violations), Headless UI (comparable).
- **Justification:** Provides WCAG 2.2 AA compliant keyboard navigation, focus trapping, and screen reader support out of the box, fulfilling accessibility standards.

- **Library:** `lucide-react`
- **Impact:** < 1KB gzipped per icon (Tree-shaken)
- **Purpose:** Clean, consistent SVG icon set.
- **Alternatives:** Heroicons, Phosphor Icons.
- **Justification:** Industry-standard icons with excellent tree-shaking support, ensuring only used icons enter the bundle.

- **Library:** `sonner`
- **Impact:** ~4KB gzipped
- **Purpose:** Accessible toast notification system.
- **Alternatives:** `react-hot-toast` (similar size), custom implementation.
- **Justification:** Highly performant, accessible toast manager for user feedback and error surfacing (KL-08).

- **Library:** `clsx` & `tailwind-merge`
- **Impact:** ~2KB gzipped combined
- **Purpose:** Dynamic Tailwind class merging without style conflicts.
- **Alternatives:** Manual string concatenation (leads to CSS specificity bugs).
- **Justification:** Critical for building robust design system UI components that accept conditional classes.

- **Library:** `idb`
- **Impact:** ~1KB gzipped
- **Purpose:** Lightweight promise wrapper for IndexedDB native API.
- **Alternatives:** `localforage`, `dexie` (heavier wrappers).
- **Justification:** Core persistence layer for Zustand stores; minimal footprint over native IDB.

- **Library:** `docx`
- **Impact:** ~55KB gzipped (Dynamic Import)
- **Purpose:** Client-side generation of Microsoft Word (.docx) files.
- **Alternatives:** Server-side generation (violates zero-server-upload), custom XML builders (too complex/brittle).
- **Justification:** Necessary for exporting documents to Word format locally in the browser.

- **Library:** `pdfjs-dist`
- **Impact:** ~350KB gzipped (Dynamic Import in Web Worker strictly required)
- **Purpose:** Robust PDF rendering, page extraction, and text parsing.
- **Alternatives:** Native browser PDF viewers (no API access), `pdf-lib` (only for manipulation, poor text extraction/rendering).
- **Justification:** Essential for PDF-to-Image, PDF-to-Text, and PDF preview tools. Enforces PERF-04 via worker-only loading.

---

### Removal Record

- **Library:** `@onlyrex/pulse@1.0.5` — **PENDING REVIEW** (logged 2026-07-26, TECH_DEBT.md TD-007)
- **Finding:** Zero source import usage (confirmed by grep audit). Only presence: `node_modules/@onlyrex/pulse/postinstall.js`. May be an orphaned or transitively required package.
- **Action:** Determine if required by any dependency. If not, remove and run `npm install`.

- **Library:** `isomorphic-dompurify` (removed 2026-07-31)
- **Finding:** Broke SSG prerendering by failing to initialize properly in Next.js build environment (TypeError: sanitize is not a function).
- **Action:** Replaced with a central security abstraction layer (`src/lib/security.ts`) providing a universal `sanitizeHtml()` function with a regex-fallback for the server and `dompurify` lazy-loading for the client. Enforced by architectural rule P-21.

---

### 2026-07-26 — DevDependency Additions

- **Library:** `@next/bundle-analyzer` (devDependency)
- **Impact:** Zero production bundle impact — build-tool only, runs via `ANALYZE=true npm run analyze`
- **Purpose:** Visual bundle size analysis to enforce PERF-04 (<20KB gzipped per feature). Generates interactive treemap of all JS chunks.
- **Alternatives:** `webpack-bundle-analyzer` standalone (less integrated with Next.js chunk naming), manual size checks (insufficient)
- **Justification:** Required for PERF-04 compliance on a codebase with several heavy dynamic dependencies (monaco-editor, mermaid, pdfjs, nspell+dictionary). Without a visualizer, bundle growth cannot be caught before it ships.

### hash-wasm (v4.12.0)
- **Status**: Approved
- **Actual Installed Size**: 
  - `sha3.umd.min.js`: 12 KB (approx 6 KB gzipped)
  - `blake3.umd.min.js`: 22 KB (approx 10 KB gzipped)
- **Features Consuming**: Hash Generator tool (Streaming SHA-3, BLAKE3, and large-file hashing). Future PBKDF2/V2 support.
- **Why Web Crypto isn't sufficient**: Native Web Crypto API lacks support for the SHA-3 family and BLAKE3. Furthermore, it completely lacks streaming/chunked digest capability (meaning hashing a 1GB file requires loading 1GB into a single `ArrayBuffer`, which crashes browsers with an OOM error).
- **Why streaming is required**: Processing large files (Multi-GB) requires a bounded memory footprint, iterating via `File.stream()` or chunking without storing the entire file in RAM.
- **Why dynamic loading is used**: Avoids loading WASM overhead on the main bundle or for algorithms natively supported by Web Crypto (like SHA-256).
- **Alternatives considered**: `js-sha3`, `blake3` (NPM packages). `hash-wasm` was chosen because it unifies all algorithms under a single streaming WASM interface, simplifying the Web Worker integration.

---

### 2026-10-22 — Tauri 2 Migration (Phase 1)

- **Library:** `@tauri-apps/cli@^2` (devDependency)
- **Impact:** **Zero production bundle impact** — build-tool only (like `@next/bundle-analyzer`). ~45MB installed on disk (node_modules only).
- **Purpose:** CLI toolchain for building Tauri 2 desktop applications. Provides `tauri init`, `tauri dev`, `tauri build` commands.
- **Alternatives:** Electron (~150MB runtime overhead, ships Chromium), Neutralinojs (less mature, smaller ecosystem), Wails (Go-based, smaller community)
- **Justification:** Enables cross-platform desktop builds (Linux/Windows) using the OS native WebView instead of bundling a browser engine. Zero impact on existing web deployment. Required for Phase 1 of the Tauri + Rust migration plan.
