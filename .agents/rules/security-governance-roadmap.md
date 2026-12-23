---
trigger: model_decision
description: "Apply when auditing or changing security/CSP/headers/DOMPurify/IndexedDB encryption, evaluating npm dependencies or bundle budgets, classifying bug severity, logging rule exceptions, checking Phase 1 freeze/roadmap scope, or touching Vercel vs GitHub Pages deployment config."
---

# Security, Bundle Governance, Exceptions, Roadmap & Deployment

## 13. Security Standards

| Rule | Requirement |
|------|-------------|
| HTML rendering | `DOMPurify.sanitize()` on ALL user-provided HTML/Markdown |
| `postMessage` | Validate `event.origin === window.location.origin` (KL-04) |
| Dynamic code | No `eval()`, `new Function()` outside trusted worker contexts |
| Script injection | No dynamic `<script>` tag injection |
| Crypto | Web Crypto API is the only cryptographic library |
| IndexedDB | No sensitive personal data without encryption |
| CSP | Content-Security-Policy headers must be configured in `next.config.mjs`. Tools needing external APIs (like `speed.cloudflare.com` for Speed Tester) must explicitly list domains in `connect-src`. |
| Subresource integrity | CDN fallback URLs must include `integrity` attribute where possible |
| Security Headers | `X-Frame-Options` must be `SAMEORIGIN` (NEVER `DENY`) so the Workbench can frame local tools. |

---

## 19. Bundle Governance

- Every new dependency requires an entry in `docs/decisions/BUNDLE_DECISIONS.md`:
  - Gzipped size impact
  - Alternatives considered and rejected
  - Justification
- Heavy libraries must be dynamically imported via `next/dynamic`
- Duplicate utility libraries are **forbidden** (e.g., don't add `moment` if `date-fns` exists)
- Bundle regression >20KB gzipped requires explicit approval before merge

---

## 22. Severity Classification

| Level | Meaning | Example |
|-------|---------|---------|
| **BLOCKER** | Production crash, memory leak, security breach | KL-series violation, XSS, OOM |
| **CRITICAL** | Architecture violation, severe rendering instability | Full store subscription, dead UI |
| **MAJOR** | Significant UX or performance degradation | Missing error boundary, no empty state |
| **MINOR** | Non-critical standards deviation | Missing `aria-label` on non-critical icon |
| **NIT** | Cosmetic or maintainability issue | Inconsistent spacing, naming style |

> A BLOCKER or CRITICAL must block the merge. MAJOR requires a fix or a logged exception in `docs/decisions/EXCEPTIONS.md`.

---

## 23. Known Fixed Bugs (Regression Prevention)

> These are documented to prevent re-introduction. The KL-series guardrails encode enforcement.

| ID | Summary | Enforced By |
|----|---------|-------------|
| BUG-001 | Minification blocked the main thread | PERF-01, Terser runs in worker |
| BUG-002 | Calculator division-by-zero crashed silently | Input validation required |
| BUG-003 | Uncapped batch concurrency caused OOM | KL-02, WorkerOrchestrator |
| BUG-004 | Checkbox not accessible to screen readers | Radix UI primitives |
| BUG-005 | JSON tree renderer crashed on deep/large trees | Depth + size limits enforced |
| BUG-006 | Blob URLs leaked on component unmount | KL-01, KL-06, blobManager |
| BUG-007 | PDF Merge held all files in memory simultaneously | Sequential one-by-one processing |
| BUG-008 | Silent SSR hydration mismatch on tool load | KL-07, ToolClientWrapper pattern |
| BUG-009 | `postMessage` listener exploitable via iframe | KL-04, origin validation |

---

## 24. Strategic Roadmap

> **North Star:** KaruviLab helps engineers understand technology—not just use it. Every tool is private, offline-first, technically accurate, and teaches the concepts, standards, architecture, security, and real-world engineering behind it.

### Phase 1 — Freeze Features (Complete the Foundation)
**Priority: 🔴 ACTIVE**
- **NO NEW TOOLS.** Focus exclusively on making every existing tool excellent.
- Every tool must be the *best browser-native implementation available*.
- Mandatory completion for every existing tool before moving to Phase 2:
  - Reliable implementation
  - Offline-first & Worker support
  - Mobile optimization & Accessibility
  - Error handling & Failure Cases
  - Learn More section & FAQ
  - Best Practices, Standards/RFC references, and Examples

### Phase 2 — Engineering Learning System (Highest Priority)
**Priority: 🟡 NEXT**
- This differentiates KaruviLab. Every tool must have a structured learning path:
  - `Tool → Learn → How it Works → Algorithm → Architecture → Browser APIs → Security → Performance → Real-world Usage → Standards → Failure Cases → Quiz → Further Reading`

### Phase 3 — Browser Engineering Excellence
- Make KaruviLab known for technical quality. People should inspect any tool to learn how modern browser engineering works:
  - Web Workers, Worker pools, WASM (only where justified), IndexedDB, Service Worker, Background processing, Lazy loading, Bundle/Memory/Mobile optimization.

### Phase 4 — Domain Knowledge (The Biggest Opportunity)
- Focus on domains where very few utility websites have deep expertise. Priority:
  1. **Banking Engineering:** ISO 8583, EMV, TLV, SWIFT, Payment systems
  2. **Cryptography:** RSA, ECC, JWT, OAuth, TLS, X.509
  3. **PDF Engineering:** PDF internals, Digital signatures, PDF/A, Compression, Object model
  4. **Image Engineering:** JPEG, PNG, WebP, AVIF, EXIF, Color spaces

### Phase 5 — Quality Before Quantity
- Create an internal checklist (Functionality, UI/UX, Accessibility, Worker/Offline support, Learn section, Failure cases, Quiz, Standards, References, Examples).
- **Rule:** If one of these is missing, the tool stays in "Work in Progress."

### Phase 6 — Community Trust
- Add: Changelog, Version history, "Last verified" date, Browser compatibility, Source references (RFCs), Educational articles, Engineering blogs.

### What NOT to do
- ❌ Chasing 500 tools.
- ❌ Adding AI to every feature.
- ❌ Adding dependencies without a clear need.
- ❌ Copying competitors feature-for-feature.

---

## 25. Exception Process

Any rule in this manifesto may only be bypassed by:
1. Opening a PR with the exception clearly documented in `docs/decisions/EXCEPTIONS.md`
2. Stating: the rule violated, the reason it cannot be followed, the mitigation applied, and the expected resolution date
3. Getting explicit review approval before merging

**No undocumented exceptions. Ever.**

---

## 27. Deployment Strategy & Environments

KaruviLab operates with a dual-environment deployment strategy to ensure stable production releases while maintaining a live testing ground.

| Environment | Platform | Build Output | Purpose |
|-------------|----------|--------------|---------|
| **Production** | Vercel | Standard Next.js | The live, user-facing application. Utilizes standard Next.js building, allowing for server-side optimizations. |
| **UAT / Staging** | GitHub Pages | `export` (SSG) | User Acceptance Testing. Acts as a staging environment to catch bugs. `next.config.mjs` automatically handles the `output: 'export'` switch and `basePath` mapping when `GITHUB_PAGES` is true. |

> **Requirement:** Never hardcode `output: 'export'` in `next.config.mjs` outside of the `isGithubPages` conditional, as this will cripple the Vercel production build.
