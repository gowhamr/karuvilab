# KaruviLab (KV) — Elite Engineering Manifesto
**Version:** 3.3.0 | **Last Updated:** 2026-12-22 | **Status:** ACTIVE

> This document is the **single source of truth** for KaruviLab's identity, architecture, and engineering standards.
> All human contributors and AI agents (Antigravity / AGY, Cursor, Claude Code, etc.) **must** adhere strictly to every rule defined herein and in `.agents/rules/`.
> No rule may be bypassed without a formal exception logged in `docs/decisions/EXCEPTIONS.md`.
> Personal baseline instructions (`Core Behavior`, `How I Work`, `Communication`, `Never`) are inherited from global `~/.gemini/config/GEMINI.md`.
> **Legacy config notice:** `.gemini/settings.json` is retained for legacy non-AGY compatibility only; AGY CLI 1.6.1 does **not** read `<workspace>/.gemini/settings.json` (persistent CLI settings live in global `~/.gemini/antigravity-cli/settings.json`, or per-session via `--settings`).

---

## Documentation Index

### Modular Agent Rules (`.agents/rules/`)
- [UI, Design Tokens, Motion & Z-Index SOP](.agents/rules/ui-design-zindex.md) (§3, §12, §18, §26)
- [React, Zustand, State, Error Isolation & SSR (`KL-07`)](.agents/rules/react-state-ssr.md) (§5, §14, §16, §17)
- [Web Workers (`KL-02`), EngineLoader & Service Worker](.agents/rules/workers-pwa.md) (§8, §9, §15)
- [Accessibility, SEO, Tool Workflow & Break-Time](.agents/rules/seo-a11y-workflow.md) (§10, §11, §21, §28)
- [Security, Bundle Governance, Exceptions & Roadmap](.agents/rules/security-governance-roadmap.md) (§13, §19, §22–§25, §27)

### Core
- [Architecture & Standards](docs/architecture/ARCHITECTURE.md)
- [Product Requirements](docs/PRD.md)
- [Roadmap](docs/roadmap/ROADMAP.md)
- [Changelog](docs/roadmap/CHANGELOG.md)
- [Top 100 Action Plan](docs/roadmap/ACTION_PLAN_TOP_100.md)

### Security
- [Security Guidelines](docs/security/SECURITY.md)

### Performance
- [Performance Expectations](docs/performance/PERFORMANCE.md)

### Accessibility
- [Accessibility Audit & Guidelines](docs/audits/ACCESSIBILITY.md)

### AI Platform
- [AI Integration](docs/ai/README.md)

### Developer & Tech Debt
- [Design System](docs/developer/DESIGN_SYSTEM.md)
- [Framework Spec](docs/developer/ELS_v1.0_Framework_Spec.md)
- [Tech Debt](docs/developer/TECH_DEBT.md)
- [Bundle Decisions](docs/decisions/BUNDLE_DECISIONS.md)
- [Exceptions](docs/decisions/EXCEPTIONS.md)

### Knowledge Vault (KV) Tools
- [KV Index](docs/kv/README.md)

### Audits & Checklists
- [Code Audit](docs/audits/CODE_AUDIT.md)
- [SEO Audit](docs/audits/SEO_AUDIT.md)
- [UX Audit](docs/audits/UX_AUDIT.md)
- [Tool Audit](docs/audits/TOOL_AUDIT.md)
- [Tool Inventory](docs/audits/TOOL_INVENTORY.md)
- [Heavy Ops Inventory](docs/audits/HEAVY_OPERATIONS_INVENTORY.md)
- [Heavy Ops Compliance](docs/audits/HEAVY_OPS_COMPLIANCE_CHECKLIST.md)
- [PDF Tools Audit](docs/audits/PDF_TOOLS_AUDIT.md)

---

## 0. Hard Prohibitions ⛔

The following patterns are **NEVER** allowed under any circumstances:

| # | Prohibited Pattern | Required Alternative |
|---|-------------------|----------------------|
| P-01 | Raw `URL.createObjectURL` | Use `blobManager` or `useObjectUrlManager` |
| P-02 | Full store destructure `const { ... } = useXxxStore()` | Atomic selectors only: `useStore(s => s.field)` |
| P-03 | `// eslint-disable-next-line react-hooks/exhaustive-deps` | Fix the dependency array |
| P-04 | Main-thread CPU work >5ms | Offload to Web Worker via `WorkerOrchestrator` |
| P-05 | Non-abortable async operations | Every promise chain must accept `AbortSignal` |
| P-06 | Raw HTML injection | Always wrap with `sanitizeHtml()` from `src/lib/security.ts` (never raw DOMPurify) |
| P-07 | Inline styles bypassing Tailwind tokens | Use design token system in `src/theme/` |
| P-08 | New dependencies without bundle justification | Add entry to `BUNDLE_DECISIONS.md` |
| P-09 | Server-side processing for local tools | Browser-only execution always |
| P-10 | Client components importing Node-only APIs (`fs`, `path`) | Use browser-safe equivalents |
| P-11 | Silent fallback to degraded mode | Notify user of any degradation |
| P-12 | Dead UI elements | Every interactive element must perform an action |
| P-13 | `any` TypeScript type without justification | Narrow the type; document the exception |
| P-14 | `console.log` in production code | Use structured logger from `src/lib/logger.ts` |
| P-15 | Hardcoded colors, spacing, radii | Use design tokens exclusively |
| P-16 | `eval()` or `new Function()` outside trusted worker contexts | Use safe alternatives |
| P-17 | Non-semantic HTML (e.g., `<div>` for buttons) | Use correct semantic HTML elements |
| P-18 | Unversioned IndexedDB stores | All stores must define an explicit `version` |
| P-19 | Raw numeric z-index Tailwind classes (`z-10`, `z-20`, `z-30`, `z-50`, etc.) | Use named tokens from `src/theme/zindex.ts` (`z-content`, `z-modal`, etc.) |
| P-20 | Setting `X-Frame-Options` to `DENY` | Must use `SAMEORIGIN` to allow Workbench to frame local tools |
| P-21 | Direct import of security libs (DOMPurify, etc.) in UI | Always go through project abstraction layer (`src/lib/security.ts`) |

---

## 1. Project Identity & Philosophy

- **Name:** KaruviLab (KV)
- **Tagline:** KaruviLab — Every Tool Teaches.
- **Vision:** Empowering people to learn technology through practical tools.
- **Mission:** Build high-quality browser tools that solve real problems while teaching the knowledge behind them.
- **Philosophy:** KaruviLab is an offline-first platform where every tool not only solves a problem but also teaches the technology behind it. Users should understand how, why, and when to use a technology—not just click a button and download a result.

- **Non-Negotiable Pillars / Principles:**

| Pillar | Meaning |
|--------|---------|
| **Learn while using** | Every tool teaches its concepts. Expose the "why" and "how". |
| **Privacy-First** | Your data stays in your browser. No telemetry, no tracking, no server uploads. |
| **Fast & Offline** | Works locally without uploading files (Web Workers, IndexedDB, WASM). |
| **Built for Engineers & Learners** | Practical tools with real-world knowledge. Raycast/Linear-tier UX. |
| **Free for Everyone** | Simple, accessible, and useful. |

### Platform Stability Policy

Core platform components are feature-frozen after reaching maturity.

**Examples:**
- WorkerOrchestrator
- Performance Inspector
- Security Layer
- Routing
- Bundle Optimization

**Changes are permitted only for:**
- Bug fixes
- Security vulnerabilities
- Browser compatibility
- Measured performance improvements
- New platform capabilities with documented justification

Avoid feature additions that increase maintenance without clear user value. This complements the philosophy of quality over quantity and helps keep the project focused.

### Curriculum & Content Boundaries

**What users will learn:**
- Engineering concepts
- Algorithms
- Security
- Standards
- Performance
- Browser APIs
- Best practices
- Failure cases
- Real-world public use cases
- Interactive quizzes

**What KaruviLab will never publish:**
- Proprietary or banking product internals

---

## 2. Tech Stack

| Technology | Version | Purpose |
|------------|---------|---------|
| Next.js | 16.2+ | App Router, SSR/SSG, strict Server/Client separation |
| React | 19.0.6 | Concurrent Mode, Server Components |
| TypeScript | strict | No `any` without documented justification |
| Tailwind CSS | v4.2.4 | JIT, container queries, design tokens |
| Zustand | 5.0+ | Atomic state, IndexedDB persistence via `idb` |
| Comlink | 4.4 | RPC-style worker communication |
| Framer Motion | 12.38+ | Hardware-accelerated animations |
| DOMPurify | 3.1+ | XSS protection on all HTML rendering |
| pdf-lib | 1.17+ | Client-side PDF manipulation |
| Terser | 5.47+ | In-worker JS minification |
| fflate | latest | In-worker compression |
| date-fns | latest | Tree-shakable date utilities |

> **Dependency Rule:** Never add a library without a corresponding entry in `docs/decisions/BUNDLE_DECISIONS.md` with gzipped size impact, alternatives considered, and justification.

---

## 4. Architecture & Directory Structure

```
/
├── app/                         # Next.js App Router
│   ├── (tools)/                 # Category-based tool routes
│   │   └── [category]/[tool-id]/
│   │       ├── page.tsx         # Server Component — metadata + ToolShell
│   │       ├── ToolClientWrapper.tsx  # "use client" + ssr:false boundary
│   │       └── ToolClient.tsx   # Interactive logic
│   ├── layout.tsx
│   ├── sitemap.ts
│   └── robots.ts
├── components/
│   ├── ui/                      # Shared atomic UI (ToolShell, MetricCard, ToolInput, SliderField, KVLogo)
│   └── system/                  # System-level (EngineLoader, ErrorBoundary, EmptyState, StatusBadge)
├── src/
│   ├── engine/
│   │   └── workers/             # karuvi.worker.ts, WorkerOrchestrator, TaskScheduler
│   ├── features/                # Tool-specific logic — isolated from UI
│   ├── store/                   # Global Zustand stores (settings, favorites, session)
│   ├── lib/                     # Stateless utilities — pure functions only
│   ├── registry/                # Tool metadata and discovery
│   └── theme/                   # Design token definitions
├── public/                      # Static assets, worker files (synced via scripts/)
├── scripts/                     # Build-time: sync-workers.mjs, favicons, etc.
├── docs/decisions/BUNDLE_DECISIONS.md  # Required log for every new dependency
└── docs/decisions/EXCEPTIONS.md        # Required log for every rule exception
```

---

## 6. Immutable Architectural Guardrails (KL-Series)

> These rules **cannot be reverted**. Each was established after a real production failure. Violations are classified as **BLOCKER** severity.

| Rule | Constraint | Why It Exists |
|------|-----------|---------------|
| **KL-01** | Zero raw `URL.createObjectURL` outside `blobManager` | Memory leaks from unreferenced Blob URLs |
| **KL-02** | Worker concurrency: max **3** desktop / **2** mobile via `WorkerOrchestrator` | OOM crashes on low-memory devices |
| **KL-03** | Every `dynamic()` import must have `<Suspense>` + `<ToolSkeleton>`. No `loading: null` | Blank screen flash on slow connections |
| **KL-04** | All `postMessage` listeners must validate `event.origin === window.location.origin` | XSS via malicious iframes |
| **KL-05** | All async pipelines (workers, fetch, ZIP) must accept and propagate `AbortSignal` | Resource leaks on navigation/cancel |
| **KL-06** | Store-owned Blob URLs revoked only by store lifecycle (`removeFile`/`clearFiles`) | Double-revoke crashes |
| **KL-07** | Browser-only tools loaded with `ssr: false` via `ToolClientWrapper` pattern | SSR hydration mismatches |
| **KL-08** | Every `ErrorBoundary` must expose a Retry action — never a dead end | Users get stuck with no recovery path |
| **KL-09** | All user-provided HTML/Markdown rendered through `DOMPurify.sanitize()` | Stored XSS via file content |
| **KL-10** | `WorkerOrchestrator` is the **only** entry point for spawning workers | Duplicate workers exhaust thread limits |
| **KL-11** | No automatic config injection (`static_site_generator: next`) in GitHub Actions | The `configure-pages` action's AST parser crashes on complex `next.config.mjs` files |

### 6.1 Performance Manifesto (PERF-Series)

| Rule | Constraint |
|------|-----------|
| **PERF-01** | No synchronous heavy computation on the main thread (`zipSync`, crypto, parsing >5ms) |
| **PERF-02** | `ArrayBuffer` must be **transferred** (not copied) when passed to/from workers |
| **PERF-03** | Main-thread responsiveness is non-negotiable — 60fps regardless of background tasks |
| **PERF-04** | Initial JS bundle growth per new feature: **<20KB gzipped** |
| **PERF-05** | Mobile peak memory target: **<150MB** |
| **PERF-06** | Long tasks (>50ms) on the main thread are **forbidden** — break with `scheduler.yield()` |

---

## 7. Performance Budgets

| Metric | Budget |
|--------|--------|
| Main thread max blocking per task | 5ms |
| Long task threshold (forbidden) | 50ms |
| Tool switch re-render time | <100ms |
| Sidebar interaction frame rate | 60fps |
| Mobile peak memory | <150MB |
| Initial JS bundle growth per feature | <20KB gzipped |
| Bundle regression requiring approval | >20KB gzipped |
| Worker concurrency (desktop) | 3 max |
| Worker concurrency (mobile) | 2 max |
| EngineLoader default timeout | 10s |

---

## 20. Testing Standards

### 20.1 Required Before Every Production Merge
```bash
npm run typecheck    # Zero TypeScript errors
npm run lint         # Zero ESLint warnings/errors
npm run test         # All unit/integration tests pass
npm run build        # Clean production build
```

### 20.2 Manual Validation Required
- [ ] Mobile viewport at 320px — no overflow, usable layout
- [ ] Offline mode — works after first visit with no internet
- [ ] Worker cancellation — cancel mid-task, verify no memory leak
- [ ] Keyboard-only navigation — all interactions reachable
- [ ] Screen reader announcement — all state changes announced
- [ ] DevTools heap snapshot — no memory leak after 5 tool operations
- [ ] Dead Element Strike audit — every interactive element does something

---

*This manifesto evolves with the platform. Domain-specific rules live in `.agents/rules/`. Every architectural decision that prevents a production failure must be added here or in `.agents/rules/` with its KL/PERF rule number. Version this document — increment the version header on every material change.*
