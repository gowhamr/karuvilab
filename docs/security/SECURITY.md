# KaruviLab Security Architecture & Audit Summary

**Updated:** 2027-01-01 | **Authoritative Policies:** [`GEMINI.md`](../../GEMINI.md), [`docs/decisions/EXCEPTIONS.md`](../decisions/EXCEPTIONS.md)

## 1. Zero-Server-Upload & Privacy
KaruviLab follows a **local-first** architecture: file inputs and core tool computations run directly inside the user's browser via Web Workers, Canvas/OffscreenCanvas, IndexedDB (`idb`), and WebAssembly. Explicit network-enabled utilities (Currency Converter, Speed Test, optional k-anonymity HIBP check, user-supplied HTML Viewer CDNs, and Feedback submissions via Turnstile/Resend) are disclosed in [`app/privacy/page.tsx`](../../app/privacy/page.tsx) *(subject to human legal review per `AGENTS.md` Rule 5)*.

## 2. Cryptography & Local Protocols
Standard cryptography is executed through the native **Web Crypto API** (`crypto.subtle`) and approved worker libraries (`hash-wasm` streaming SHA-256/SHA-3/BLAKE3), isolated in `src/workers/crypto.worker.ts` via Comlink:
- **Symmetric:** AES-256-GCM (`.kvenc v1` — see [`KVENC_V1_SPEC.md`](./KVENC_V1_SPEC.md))
- **Asymmetric:** RSA-OAEP / RSA-PSS, ECDSA, ECDH, OpenSSH key export (`src/lib/security/openssh-keys.ts`)
- **Key Derivation:** PBKDF2-SHA256 (`600,000` default iterations), HKDF
- **Transfer Protocols:**
  - `KVA1` air-gap framing & CRC-32 — [`KVA1_PROTOCOL_SPEC.md`](./KVA1_PROTOCOL_SPEC.md)
  - `KVP2P1` / `KVP2` browser-native WebRTC P2P engine & threat model — [`P2P_WEBRTC_PROTOCOL_AND_THREAT_MODEL.md`](./P2P_WEBRTC_PROTOCOL_AND_THREAT_MODEL.md)
- **Vault Isolation:** `LocalSecureVault` (`src/lib/vault-store.ts`) stores encrypted `.kvenc v1` envelopes inside dedicated IndexedDB database `karuvilab-vault` (cursor-based `listSummaries()` projection; never stores plaintext filenames in listings).

## 3. Content Security Policy (CSP) & HTTP Headers
Configured identically in [`next.config.mjs`](../../next.config.mjs) and [`vercel.json`](../../vercel.json):
- `default-src 'self'`
- `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net https://unpkg.com https://challenges.cloudflare.com` *(remaining `'unsafe-inline'`/`'unsafe-eval'` tracked in `EXCEPTIONS.md` `E-008` / `E-011` and `TECH_DEBT.md` `TD-063`; `new Function()` and `eval()` have been removed from all runtime code)*
- `style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com` *(Framer Motion runtime inline styles — `E-011`)*
- `worker-src 'self' blob:` *(all `unpkg.com` PDF.js worker fallbacks removed 2027-01-01)*
- `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`, `X-Frame-Options: SAMEORIGIN` (`P-20`)
- `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: credentialless` (`unsafe-none` on `/workbench/` only)
- `Permissions-Policy` locked to `camera=(), geolocation=(), browsing-topics=()` globally, granting `camera=(self)` / `microphone=(self)` solely on explicit capture routes.
- *(Known parity gap: GitHub Pages static export strips response headers — `TD-061`. `src-tauri/tauri.conf.json` CSP was tightened 2027-01-01; raw-path FS IPC scoping remains pending plugin approval — `TD-059`.)*

## 4. Cross-Site Scripting (XSS) & PostMessage Controls
- **HTML Sanitization (`P-06`, `P-21`, `KL-09`):** Centralized in [`src/lib/security.ts`](../../src/lib/security.ts) using **`dompurify`** on the client (never `isomorphic-dompurify`, removed 2026-07-31) with a regex defense-in-depth fallback during SSR.
  - `DEFAULT_SANITIZE_CONFIG` forbids `<script>`, `<iframe>`, `<object>`, `<embed>`, `<base>`, `<foreignObject>`, wildcard `data-*` (`ALLOW_DATA_ATTR: false`; explicit `data-src`, `data-lang`, `data-theme`, `data-id` allowed), `formaction`, `xlink:href`, and `srcdoc`.
  - `SVG_SANITIZE_CONFIG` permits `<foreignObject>` with `HTML_INTEGRATION_POINTS: { foreignobject: true }` strictly for already-rendered Mermaid diagrams.
- **`postMessage` Validation (`KL-04`):** `HtmlViewerClient.tsx` validates `event.origin`, `event.source === iframeRef.current.contentWindow`, object/array shapes, and narrowed log level types.
- **No `eval()` / `new Function()` (`P-16`):** Replaced with pure parsers (`src/lib/safe-math.ts`, `src/lib/jsonpath.ts`).
- **Blob URL Governance (`P-01`, `KL-01`):** Raw `URL.createObjectURL()` exists solely inside `src/lib/blob-manager.ts`.

## 5. Offline Guarantees
KaruviLab uses Workbox (`public/sw.js`, synced via `scripts/sync-workers.mjs`) for precaching core app shell assets, runtime caching of `/lib/ort/` ONNX Runtime Web WASM/JSEP assets, and local IndexedDB persistence.

## 6. Open Security Items Requiring Approval / Hardware Verification
See [`docs/developer/TECH_DEBT.md`](../developer/TECH_DEBT.md) for current statuses: `TD-012` (AI weights / `AGPL-3.0`), `TD-059` (Tauri FS IPC scoping — CSP tightened 2027-01-01), `TD-060` (distributed rate limiting — `/api/contact` removed 2027-01-01), `TD-061` (GitHub Pages CSP parity — `public/ads.txt` removed 2027-01-01), `TD-063` (CSP `'unsafe-inline'`/`'unsafe-eval'` removal), and `TD-064`/`TD-066` (physical browser hardware tests).
