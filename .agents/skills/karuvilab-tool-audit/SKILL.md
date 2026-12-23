---
name: karuvilab-tool-audit
description: >-
  Audits or scaffolds KaruviLab browser tools for 3-file SSR compliance (KL-07),
  atomic Zustand selectors (P-02), blobManager (KL-01), AbortSignal (KL-05),
  sanitizeHtml (P-06/P-21), z-index tokens (P-19), 320px containment, and zero
  dead UI elements. Use when creating, reviewing, or auditing files under
  app/(tools)/, components/, src/features/, or src/registry/tools/. Don't use
  for standalone Web Worker/ONNX runtime tuning (use karuvilab-worker-onnx) or
  running pre-merge validation commands (use karuvilab-premerge-check).
---

# KaruviLab Tool Compliance & Audit

Follow `GEMINI.md` (`P-01`–`P-21`, `KL-01`–`KL-11`) and the scoped rule files in `.agents/rules/` before proposing fixes or marking a tool compliant.

## Checklist

1. **Read Source First (`AGENTS.md` Rule 1)**
   - Inspect `page.tsx`, `*Wrapper*.tsx`, `*Client.tsx`, `src/features/<tool>/`, and `src/registry/tools/<tool>.ts`.
   - Note Phase 1 feature freeze in `.agents/rules/security-governance-roadmap.md` (§24) before adding any new tool.

2. **3-File SSR & Error Isolation (`.agents/rules/react-state-ssr.md`)**
   - `page.tsx`: Server Component owning `metadata` / `generateMetadata` and `<ToolShell>`.
   - `*Wrapper*.tsx`: `"use client"` boundary using `dynamic(() => import(...), { ssr: false, loading: () => <ToolSkeleton /> })` (`KL-03`, `KL-07`).
   - Wrap tool routes with `<ErrorBoundary>` exposing a Retry action (`KL-08`).

3. **Memory, State & Security (`GEMINI.md` §0)**
   - `KL-01` / `P-01`: Zero raw `URL.createObjectURL` outside `blobManager` / `useObjectUrlManager`.
   - `P-02`: Atomic Zustand selectors only (`useStore(s => s.field)` or `useShallow`).
   - `P-05` / `KL-05`: Every async pipeline accepts and propagates `AbortSignal`.
   - `P-06` / `P-21` / `KL-09`: Sanitize user HTML/Markdown via `sanitizeHtml()` in `src/lib/security.ts` (never raw DOMPurify in UI).
   - `P-14`: Use `src/lib/logger.ts`, never `console.log` in production code.

4. **UI, Z-Index, A11y & SEO (`.agents/rules/ui-design-zindex.md`, `.agents/rules/seo-a11y-workflow.md`)**
   - `P-19`: Named z-index tokens from `src/theme/zindex.ts` only (no raw `z-10`..`z-50`).
   - 320px mobile containment: fluid responsive padding, `min-w-0 max-w-full` on grid/flex items, `overflow-x-auto` table wrappers.
   - Zero dead UI elements (`P-12`), WCAG 2.2 AA focus/ARIA/44×44px targets, self-referencing trailing-slash canonical URL, JSON-LD, and ≥400-word E-E-A-T content.

5. **Reporting (`AGENTS.md` Rules 8, 12, 17, 18)**
   - Cite exact rule codes, file paths, line numbers, and confidence level (`High`/`Medium`/`Low`).
   - Log deferred work in `docs/developer/TECH_DEBT.md` and genuine rule exceptions in `docs/decisions/EXCEPTIONS.md`.
