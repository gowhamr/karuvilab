---
trigger: glob
globs: "**/app/(tools)/**, **/src/registry/**, **/app/sitemap.ts, **/app/robots.ts, **/app/layout.tsx, **/next.config.*"
description: "KaruviLab WCAG 2.2 AA accessibility, SEO/canonical/E-E-A-T standards, 5-step tool development workflow, pre-merge checklist, and Break-Time tool rules."
---

# Accessibility, SEO, Tool Workflow & Break-Time Standards

## 10. Accessibility Standards (WCAG 2.2 AA — Non-Negotiable)

| Requirement | Detail |
|-------------|--------|
| Keyboard operability | Tab, Enter, Escape, Arrow keys on every interactive element |
| Focus indicators | Visible on all focusable elements — never `outline: none` without replacement |
| Focus trapping | Required in modals, drawers, Command Palette |
| Error announcements | `role="alert"` for critical errors and status messages |
| Icon-only buttons | Must have `aria-label` |
| Color contrast | ≥4.5:1 in all themes (dark, light, high-contrast) |
| Touch targets | ≥44×44px on all interactive elements |
| Motion | `prefers-reduced-motion` must completely disable animations |
| Screen readers | All tool states must be announced via `aria-live` regions |
| Semantic HTML | Use correct elements — `<button>`, `<nav>`, `<main>`, `<section>` |

---

## 11. SEO Standards

### 11.1 Redirects (Zero-Chain Policy)
- **Native redirects only** — define in `next.config.ts` via `redirects()`, never `vercel.json`
- **Single-hop rule** — no redirect may require more than one hop
- Test all redirects with `curl -L -v` before merging

### 11.2 Canonical URLs
- Every page must dynamically generate a unique, self-referencing canonical URL
- **Never** hardcode `alternates: { canonical: "/" }` in root `app/metadata.ts`
- All canonical URLs, sitemap entries, and structured data URLs must end with trailing slash:
  `https://karuvilab.com/tools/[category]/[tool-id]/`
- URL normalization regex: `.replace(/^\/+|\/+$/g, '')` — no accidental spaces

### 11.3 Required Metadata Per Tool Page
Every tool page must include:
- Unique `<title>` following: `[Tool Name] – KV`
- Unique `<meta name="description">` of 120–160 characters
- Valid Open Graph + Twitter Card tags
- `WebApplication` or `SoftwareApplication` JSON-LD with: `datePublished`, `dateModified`, `applicationCategory`, `operatingSystem`, `offers`
- `FAQPage` JSON-LD (if FAQ section present)
- `BreadcrumbList` JSON-LD with canonical URL normalization
- Self-referencing `<link rel="canonical">` with trailing slash

### 11.4 Content Standards (E-E-A-T)
Every tool page must have:
- ≥400 words of original, server-rendered descriptive content
- **Introduction** (150–250 words)
- **How-To-Use** (minimum 4 steps)
- **Practical Examples** (minimum 3)
- **FAQ** (minimum 5 questions)
- **Privacy Section** — explain what data is/isn't collected
- Trust badges displayed prominently: `✓ No Uploads`, `✓ Browser Processing`, `✓ Offline Capable`, `✓ No Account Required`

> ❌ **Forbidden content patterns:** "In today's digital world...", "This powerful tool...", AI-style repetition, generic filler.

### 11.5 Sitemap & Crawling
- Dynamic sitemap (`app/sitemap.ts`) must include all tool pages
- Priority values: `1.0` homepage, `0.9` category hubs, `0.8` tool pages, `0.5` break-time tools
- `robots.txt` must allow all crawlers and reference sitemap index
- No `noindex` on public tool pages

### 11.6 Internal Linking
- Every tool must link to ≥3–5 related tools via `relatedTools` registry field
- `ToolShell` must render a "Related Tools" section when data is present
- Cross-category linking encouraged where logical

---

## 21. Development Workflow & Tool Registry

### 21.1 Adding a New Tool (5-Step Workflow)
1. Add tool metadata to `src/registry/tools/[tool-id].ts`
2. Create route at `/app/(tools)/[category]/[tool-id]/`
3. Implement `page.tsx` (Server Component — metadata + `ToolShell`)
4. Implement `ToolClientWrapper.tsx` (`"use client"` + `ssr: false`)
5. Implement `ToolClient.tsx` (interactive logic — browser-only)

### 21.2 New Tool Pre-Merge Checklist

```
BROWSER APIs
[ ] Uses browser-only APIs? → ToolClientWrapper with ssr: false (KL-07)
[ ] Loads a worker or WASM? → Standard worker loading pattern (local + CDN fallback)
[ ] Worker file needed? → Added to scripts/sync-workers.js

ARCHITECTURE
[ ] Every async init has try/catch → user-visible error state + retry
[ ] No full Zustand store subscriptions → atomic selectors only
[ ] All Blob URLs via blobManager (KL-01)
[ ] All async ops accept AbortSignal (KL-05)

QUALITY GATES
[ ] npm run typecheck → zero errors
[ ] npm run build → clean build
[ ] 320px mobile viewport → no overflow
[ ] Keyboard accessible
[ ] Screen reader friendly
[ ] Works offline after first visit
[ ] Zero dead UI elements
[ ] Memory leak check via DevTools

SEO
[ ] metadata (title, description, OG tags) defined in page.tsx
[ ] JSON-LD structured data (WebApplication + FAQPage + BreadcrumbList)
[ ] Self-referencing canonical URL with trailing slash
[ ] ≥400 words server-rendered content
[ ] Trust badges displayed
[ ] ≥3 related tools in relatedTools registry field
```

---

## 28. Break-Time Category Standards
- **Purpose**: Low-priority mini-games to provide a break. They are not part of the core feature set.
- **Rules**:
  - Must remain strictly client-side.
  - Priority in sitemap is 0.5.
  - No retention guarantees (pending review).
