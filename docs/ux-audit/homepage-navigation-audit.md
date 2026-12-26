# KaruviLab — Homepage & Navigation UX Transformation Audit

**Date:** 2026-12-24  
**Repository:** `gowhamr/karuvilab` (HEAD `4390ae3d`, `main`)  
**Mode:** Read-Only Analysis & Proposed Architecture (No source files modified)  
**Target Output:** `docs/ux-audit/homepage-navigation-audit.md`  
**Audit Team:** Multi-agent parallel read-only audit — (1) Homepage, Discovery, Content & SEO Auditor, (2) Navigation, Search, Mobile & State Auditor, (3) Design System, Accessibility, Performance & Frontend Architecture Auditor, (4) Coordinator spot-check verification.

---

> [!IMPORTANT]
> **Runtime & Browser Verification Status (`AGENTS.md` §2, §17) — UPDATED 2026-12-25**
> - **Live Playwright Chromium inspection WAS executed** on `2026-12-25` against the existing `.next` production build (`.next/BUILD_ID` dated `2026-12-23 13:12:48Z`, prior to HEAD `4390ae3d` from `2026-12-24`, which touched `src/features/notes/*` plus 1 line each in `app/globals.css` and `src/theme/colors.ts`) served read-only via `next start` on `127.0.0.1:3111` / `127.0.0.1:3112`.
> - **Coverage:** All 6 viewports (`320×740`, `375×812`, `430×932`, `768×1024`, `1440×900`, `1920×1080`), Light & Dark themes, `.high-contrast` toggle check, Sticky `CategoryChips` scroll test, Tab-order walk, `reducedMotion: 'reduce'` check, Detector preview (`SWIFT/BIC`, `Hex`, `JWT`), Search overlay (`Ctrl+K`, blank zero-state, `"json formatter"`, broad `"json"` scrolling & `ArrowDown`×10, `Escape`), `MobileSidebar` drawer, secondary routes (`/developer-tools/`, `/developer-tools/json-formatter/`, `/all-tools/`, `/favorites/`, `/workbench/`, `/text/grammar-checker/`), `Recently used` return test, raw HTTP link/redirect/header/SSR/sitemap checks, and visual inspection of **22 captured PNG screenshots** (all saved inside scratch dir; zero repo source files modified).
> - **Full runtime tables & screenshot findings are in [§13 Verified Playwright Runtime Results](#13-verified-playwright-runtime-results-2026-12-25).**
> - **Not verified in browser:** Real hardware touch swipe/scroll momentum, VoiceOver/NVDA speech output, `curl -L -v` against production Vercel edge headers, and 200% browser zoom text-resize.
> - **Confidence scale:** **High** = verified directly in live Chromium runtime / HTTP response / compiled `.next/` artifacts / full-registry counts; **Medium** = direct source/config inspection; **Low** = reasoned static inference.
> - **Pre-existing dirty workspace preserved untouched:** `.agents/rules/{react-state-ssr,seo-a11y-workflow,ui-design-zindex,workers-pwa}.md` and untracked `karuvilab-audit/` were present before this audit and were not modified.

> [!NOTE]
> **Skills Applied:** `ui-ux-pro-max` (local design-intelligence search ran against flat/high-density app-shell, navigation, WCAG, and Next.js rules; KaruviLab's existing Cobalt Blue brand identity is preserved rather than adopting the generator's unrelated teal/orange palette), `design-taste-frontend` (anti-slop craft, plain copy, flat tonal surfaces, badge restraint, consistent motion/edges), `ui-design`, `better-accessibility` (WCAG 2.2 AA review criteria), `nextjs`, `react`, `tailwind`, `vercel-react-best-practices`, `feature-arch`, `playwright` (verification plan), `seo` (incl. May 7, 2026 FAQPage retirement quality gate), and `karuvilab-tool-audit`.

---

## 1. Executive Summary

KaruviLab's **refactored primary chrome and homepage** (`HomeHero.tsx`, `Header.tsx`, `Sidebar.tsx`, `Footer.tsx`, `HomeDetectorPreview.tsx`, `ToolCard.tsx`, `Button.tsx`, `Card.tsx`) already establish a calm, credible, developer-workspace foundation: clean left-aligned hero framing with no `opacity: 0` LCP trap, non-violet Cobalt Blue tokens (`#1D4ED8` / `#2563EB` / `#60A5FA`), nuanced `"Local-first core"` copy in primary chrome, strong guardrail compliance in `app/` and `components/` (zero `P-01`/`KL-01`, `P-02`, `P-03`, `P-14`, `P-19` violations inside `components/` and `app/Home*.tsx`), versioned IndexedDB persistence (`P-18`), and working `useFocusTrap` dialogs.

**This is NOT a broken site needing a greenfield rewrite.** The highest-value transformation is **fixing factual trust bugs, broken discovery flows, CSS/contrast regressions, and a split visual/bundle architecture** — while organizing navigation around KaruviLab's **actual 216-tool, 9-category registry** (not an assumed "250+" count or a forced 3-bucket "Developer / Document / Utility" split that collides with existing categories).

### Top 10 Findings at a Glance

| # | Priority | Issue | Impact | Evidence | Confidence |
|---|----------|-------|--------|----------|------------|
| 1 | **High (Refined by Browser)** | `.high-contrast` mode sits inside `@layer base` (`app/globals.css:189-203`), losing cascade priority to unlayered `:root[data-theme="light"]` / `:root[data-theme="dark"]` | **Overturned static inference (`1.08:1`)**: verified live in Chromium that `.high-contrast` is a **complete no-op** in both Light (`#0f172a`) and Dark (`#f8fafc`) modes | `app/globals.css:189-203`, `report.json` `contrastVars` | High (Runtime) |
| 2 | **Critical** | Dark-mode `--warning` (`#B45309`) and `--danger` (`#B91C1C`) are never overridden (dead `--warning-spec`/`--danger-spec` defined instead) | Verified live in Chromium (`contrastVars.dark`): `#b45309` (**3.53:1**) and `#b91c1c` (**2.74:1**) on `#111827` | `app/globals.css:230-231,295-307`, `report.json` | High (Runtime) |
| 3 | **Critical** | Homepage Popular subtitle says **`"Most-used across all users"`** | False telemetry claim — `useSearchStore.popularTools` is strictly local per-browser IndexedDB | `app/HomeClient.tsx:611`, `src/store/useSearchStore.ts:66-76` | High |
| 4 | **High** | `getRecentTools()` (`karuvi.recent.paths`) has **no writer anywhere in the repo** | Returning users never see `"Continue working"` or `"Recently used"` in Sidebar/Home | `src/tool-registry.ts:65-118` | Medium |
| 5 | **High (Refined by Browser)** | `MobileSidebar.tsx:92` has `touch-none` class AND `LazyMotion features={domAnimation}` omits `drag`/`layout` | Verified in Chromium: `framer-motion` injects inline `touch-action: pan-y` on `drag="x"` panels (overriding `touch-none` in desktop-emulated Chromium); `domAnimation` still breaks drag/layout transitions, and `All Tools` sits right at `y=812` with `More` links below fold | `components/layout/MobileSidebar.tsx:80,92`, `components/ClientProviders.tsx:77`, `375-mobile-menu.png` | High (Runtime) |
| 6 | **High** | `SearchResults` wraps `VirtualList` inside `overflow-hidden` with inline `height: totalHeight` + broken `/gi` regex highlight + `Escape` bound to `<input>` only + empty first-visit zero-state | Broad searches clip/don't scroll, keyboard arrows move off-screen, alternating match highlights drop, `Escape` fails after Tab | `components/ui/search/SearchResults.tsx:165-178`, `VirtualList.tsx:88-109`, `SearchResultItem.tsx:28-35`, `SearchOverlay.tsx:226` | Medium |
| 7 | **High** | `scripts/generate-registries.mjs` strips **12 `ToolEntry` fields** (`priority`, `lastUpdated`, `difficulty`, `schemaType`, `version`, `lastVerified`, `changelog`, etc.) and `compress.ts` uses `new Date()` | All 9 break-time tools get sitemap `0.8` instead of `0.5`; `"New Releases"` stamps ~30 older tools `"2026-12-23"`; `"Advanced"` filter and ELS changelog/version UI stay dead | `scripts/generate-registries.mjs:27-46`, `src/registry/tools/compress.ts:13` | High |
| 8 | **High** | **154 KB** `core-registry.ts` (112 KB compiled chunk `98782-*.js`) is imported eagerly on **every route** + `AllToolsClientWrapper` uses `ssr: false` + `check-bundle-budgets.mjs` checks missing `pages['/']` | Unnecessary JS on static pages, zero SSR tool links on `/all-tools/`, blind bundle budget gate | `components/Sidebar.tsx:6`, `OfflineSyncIndicator.tsx:7`, `app/all-tools/AllToolsClientWrapper.tsx:6-9`, `scripts/check-bundle-budgets.mjs:18` | High |
| 9 | **High** | Missing CSS classes (`bg-surface-2`, `bg-surface-hover`, `animate-in`/`fade-in`/`slide-in-from-*`, `pt-safe`, `hide-scrollbar`) emit **zero CSS** | Broken modal/dialog styling, missing notch clearance, visible scrollbars where hidden intended | `.next/static/css/28e2e5a67b864c47.css`, `components/Header.tsx:48`, `app/all-tools/AllToolsClient.tsx:175` | High |
| 10 | **High** | Broken links & targets: `HistorySection.tsx:101` produces `//calculators/...`, `ToolMoreMenu.tsx:99` hits missing `/help#documentation`, `systemActions.ts:18` routes `"Open Workbench"` to `/developer-tools/qa-workbench/`, `intelligentDetector.ts:72,110` returns nonexistent IDs, `useCollectionStore.ts:41` uses `"regex"` instead of `"regex-tester"`, **24 broken `related` IDs** | Direct navigation dead ends & misleading counts | Multiple (see §3.4 & §2.1) | High / Medium |

### Accessibility Verdict (`better-accessibility`): **Block**
Multiple `HIGH` WCAG 2.2 AA failures are **verified in Chromium + source**: `2.74:1`/`3.53:1` dark danger/warning text (live `contrastVars.dark`), `#2563EB` low-contrast dark search highlights (visible in `1440-search-json-*.png` & `375-search.png`), `.high-contrast` mode completely non-functional (no-op in both themes due to `@layer base`), zero `scroll-padding-top` (`"auto"` verified live) for the `60px`/`72px` sticky header (WCAG 2.4.11), skip link at `z: 100` instead of `1000`, `ping` animation still **running** under `reducedMotion: 'reduce'`, `ArrowDown`×10 moving `aria-activedescendant` outside `#search-results-list` (`[737, 815]` vs `[153, 763]`), `Escape` check returned `escOnInputClosed: false` in live test, missing `focus-visible` rings across `SearchResults`/`EmptyState`/`ClipboardFallbackModal`/`RecoveryBanner`/`PWARegistration`, unassociated label in `FeedbackModal`, `Clear recent` below 24×24px (WCAG 2.5.8 AA), and nested `<MotionConfig reducedMotion="user">` overriding the user's explicit `"always"` preference.

---

## 2. Current Homepage Analysis

### 2.1 Verified Tool, Category & Route Inventory (Actual vs Claimed)

> The prompt noted "250+ tools." Direct full-file verification shows **exactly 216 registered tools**.

| Source | Exact Count | Notes | Confidence |
|--------|------------:|-------|------------|
| `src/registry/core-registry.ts` (`CORE_TOOLS`) | **216** | Lines 1–6065; matches `app/page.tsx:8,15,29` and `app/metadata.ts:6` | High |
| `src/registry/tools/*.ts` | **216** | Verified via `ls -1 src/registry/tools/ \| wc -l` | High |
| `public/llms.txt` tool entries | **216** | Lines 12–227 | High |
| `app/(tools)/*/*` route directories | **217** | `/text/grammar-checker/` duplicates `/utilities/grammar-checker/` (**216 unique**) | High |
| `src/content/tools/` files | **217** | 1 extra file vs 216 tools (exact filename unverified without diff script) | High (count) / Low (filename) |

**Per-Category Breakdown (`src/tool-registry.ts:34-44` vs `app/(tools)/`):**

| Category ID | Route Folder | Hub `page.tsx`? | Route Dirs | `CORE_TOOLS` Count |
|-------------|--------------|-----------------|-----------:|-------------------:|
| `developer` | `developer-tools/` (+ `file-tools/`) | Yes (`file-tools`: **No**) | 46 + 1 | **47** |
| `calculators` | `calculators/` | Yes | 39 | **39** |
| `pdf` | `pdf-tools/` | Yes | 35 | **35** |
| `security` | `security-tools/` | Yes | 30 | **30** |
| `image` | `image-tools/` | Yes | 29 | **29** |
| `productivity` | `productivity/` | Yes | 12 | **12** |
| `utilities` | `utilities/` | Yes | 11 | **11** |
| `break-time` | `break-time-tools/` | Yes | 9 | **9** |
| `media` | `media-tools/` | Yes | 4 | **4** |
| `text` | `text/` (`grammar-checker` dup) | **No** | 1 (dup) | **0** |
| `banking` / `seo` | None (`types.ts:1` only) | N/A | 0 | **0** |
| **Total** | **11 folders** | **9 hubs / 2 missing** | **217** | **216** |

**Count Drift Locations (hardcoded instead of `ALL_TOOLS.length`):**
- Accurate `216`: `app/page.tsx:8,15,29`, `app/metadata.ts:6`.
- Stale **`215`**: `app/HomeHero.tsx:39,40`, `app/HomeClient.tsx:635`, `app/all-tools/page.tsx:6`, `app/all-tools/AllToolsClient.tsx:111`, `components/ui/search/SearchBar.tsx:36`, `components/ui/search/SearchOverlay.tsx:260`, `components/ui/PrivacyFeatures.tsx:14`, `components/ui/TrustIndicators.tsx:15`, `src/lib/i18n/index.ts:7,28,49` (en/hi/ta).
- Stale **`100+`**: `public/manifest.json:49`.

**Other Registry Integrity Findings:**
- **`popular: true` (11 tools):** `ai-pdf-cleanup`, `bg-remover`, `calculator`, `compress-pdf`, `face-blur`, `fake-data-generator`, `json-csv`, `json-formatter`, `merge-pdf`, `super-resolution`, `unix-timestamp` — `HomeClient.tsx:153` slices alphabetically to 10, permanently dropping `unix-timestamp`.
- **`featured: true` (7 tools):** `calculator`, `data-calculator`, `emi-calculator`, `file-viewer-diff`, `gst-calculator`, `qa-workbench`, `unix-timestamp` — unused on the homepage.
- **`requiresNetwork` drift:** Only `currency-converter` and `internet-speed-test` set `requiresNetwork: true` in `core-registry.ts`, while `ToolShell.tsx:47-51` & `ToolMoreMenu.tsx:16` hardcode 3 optional-network tools (`password-generator`, `html-viewer`, `qa-workbench`). Consequently, `OfflineSyncIndicator` falsely reads `"Runs locally"` and the `"Offline Only"` filter falsely includes them.
- **Duplicate image compressor tools:** Both `compress` (`/image-tools/compress/`) and `image-compress` (`/image-tools/image-compressor/`) are registered; `QuickActionsDashboard.tsx:80` drops images into `image-compressor`, while `starterIds` (`:101`) and `useCollectionStore.ts:52` point to `compress`.
- **Poisoned `lastAdded` dates:** `src/registry/tools/compress.ts:13` evaluates `new Date().toISOString().split('T')[0]` during `generate-registries.mjs:27`, stamping `"2026-12-23"` onto `"status": "new"` across ~30 older tools (many with raw slug-derived names like `"Aes Encrypt Decrypt"`, `"Iso8583 Bitmap Decoder"` and stub keywords).
- **24 broken `related` IDs across 19 tools** in `core-registry.ts` (e.g., `swift-mt-mx`/`track-2-parser` → `iso-8583`, `watermark-pdf` → `protect-pdf`, `wifi-qr-code` → `qr-code`, `word-counter` → `markdown-editor`, `url-encoder` → `base64-encoder`, `chart-generator` → `json-to-csv`/`excel-viewer`, `validate` → `hash`/`file-hash-generator`/`pdf-info`, `yaml-validator` → `json-validator`/`toml-json`, etc.), plus `src/registry/tool-relationships.ts:7-8,38,107-108` references nonexistent `scientific-calculator`/`standard-calculator` (real ID: `calculator`).
- **Broken detector targets:** `src/lib/search/intelligentDetector.ts:72,110` returns nonexistent `"swift-bic-decoder"` and `"hex-viewer"` (also mapped in `HomeDetectorPreview.tsx:45,50`).
- **Broken default collection ID:** `src/store/useCollectionStore.ts:41` seeds `"Developer Tools"` with `"regex"` instead of `"regex-tester"` (badge says `5 tools`, renders `4`).

### 2.2 Section-by-Section Homepage Evaluation (All 13 Required Sections)

| # | Section | Current Implementation (`file:line`) | Identified Usability Issue | Why It Affects Users | Recommended Improvement | Priority | Conf |
|---|---------|--------------------------------------|--------------------------|----------------------|-------------------------|----------|------|
| 1 | Header & brand identity | `components/Header.tsx:42-118`, `components/Sidebar.tsx:332-447` | Mobile shows wordmark (`Header.tsx:73-76`). Desktop hides brand in Header (places `KVLogo` in fixed Sidebar); when `desktopSidebarOpen` is `false`, desktop Header shows hamburger only with zero brand mark. `Footer.tsx:34` wraps 32px `KVLogo size="sm"` inside `w-6 h-6` (overflow). | Collapsed-sidebar desktop users lose brand orientation; footer mark overflows its box. | Show compact `KVLogo` + wordmark in desktop Header when `desktopSidebarOpen === false`; size footer wrapper `w-8 h-8` or add `size="xs"`. | Low | Medium |
| 2 | Primary navigation | `Header.tsx:79-108` (`hidden xl:flex`), `Sidebar.tsx:161-190`, `BottomNav.tsx:11-88` | Desktop `<nav>` disappears below `xl` (1280px) and duplicates `Home`, `All tools`, `Workbench`, `Settings` already in Sidebar at `>=1280px`. `BottomNav` shows 5 unlabeled icons. Most `<Link href>` values omit trailing slashes despite `trailingSlash: true` (`next.config.mjs:47`). | Wasted top-bar slots on desktop; tablet/small-laptop users lose Header nav; mobile users must guess `Layers`/`Grid` icons; internal links trigger redirect hops. | Split responsibilities cleanly (see §9); add compact visible labels to `BottomNav`; normalize all internal `<Link href>` values to trailing slashes. | High | Medium |
| 3 | Hero section | `app/HomeHero.tsx:19-77` (active). Duplicate orphan `app/HomeServer.tsx` exists unused. | Active hero is clean, left-aligned, and avoids `opacity: 0` LCP traps (`y: 8 → 0`). **Risk:** orphan `HomeServer.tsx` holds overstated copy (`"100% Private"`, `"No Uploads"`, `"Instant"`). Also `m.div` eagerly loads `framer-motion` for a tiny 8px slide. | Zero direct harm today, high regression risk if edited by mistake; unnecessary JS for hero entry. | Delete/archive `app/HomeServer.tsx` after confirming zero imports; replace hero `m.div` with pure CSS `@starting-style`/keyframe (disabled under `prefers-reduced-motion`). | Medium | Medium |
| 4 | Homepage headline & description | `app/HomeHero.tsx:32-41` | Clear headline (`"Browser tools for files, code, PDFs, and images"`). Sub-copy hardcodes **`"215 utilities"`**, contradicting `app/page.tsx:8` / `app/metadata.ts:6` (**`"216"`**). | Factual inconsistency between SERP snippet (`216`) and on-page hero (`215`). | Export single `TOOL_COUNT = ALL_TOOLS.length` constant (or pass from Server Component) to Hero, CTA band, AllTools, Search, i18n, and metadata. | High | High |
| 5 | Primary & secondary CTAs | `app/HomeHero.tsx:44-56`, `app/HomeClient.tsx:625-646` | Primary CTA `"Browse all tools"` (`/all-tools/`); secondary action is the search button. Bottom band repeats `"Browse 215 browser tools"`. No quick-launch links to top high-intent tasks. | First-time visitors wanting an immediate task (e.g., Merge PDF, JSON Formatter, Compress Image) must open `/all-tools/` or Search first. | Keep `"Browse all tools"` primary + Search secondary; add 3–4 unobtrusive inline task links below the CTA row (e.g., `Merge PDF`, `JSON Formatter`, `Compress Image`, `EMI Calculator`) and fix `"215"` count. | Low | Medium |
| 6 | Global tool search entry on homepage | `HomeHero.tsx:54`, `components/ui/search/SearchBar.tsx:19-44`, `SearchOverlay.tsx:25-363`, `src/lib/seo.tsx:131` | Hero `SearchBar` is a `<button>` opening the modal palette (`⌘K`/`/`), placeholder hardcodes `"Search 215 tools..."` and hides paste-to-detect capability. `WebSite` JSON-LD advertises `/?q={search_term_string}`, which **no component reads**. | Broken Google Sitelinks Searchbox URL (`/?q=pdf` renders unfiltered homepage); users don't know they can paste JSON/JWT/SQL directly into Search. | Read `?q=` on mount (open palette pre-filled or filter directory) or remove `SearchAction`; update placeholder to mention `"tools or paste JSON, JWT, SQL..."` with `TOOL_COUNT`. | High | High |
| 7 | Popular tools | `app/HomeClient.tsx:153,182-199,607-621` | Default renders 10 of 11 `popular: true` tools (alphabetically drops `unix-timestamp`). Line 611 shows **`subtitle="Most-used across all users"`** for returning users — **false claim** (data is local IndexedDB only!). | Directly contradicts Privacy Policy §3 (implies cross-user telemetry) and drops a tool intentionally marked `popular: true`. | Change subtitle to `"Most-used on this device + starter picks"` (or `"Your most-used & starter tools"`); include all 11 or explicitly rank top 10. | **Critical** | High |
| 8 | Recently added tools | **Absent on homepage** (`app/HomeClient.tsx:579-646`); `"New Releases"` buried inside collapsed Smart Filters (`:50,70-71`) | No homepage strip for newly added tools; underlying `lastAdded` field is poisoned by `new Date()` in `compress.ts:13` (`"2026-12-23"` on ~30 older tools). | Returning users cannot discover real new additions; `"New Releases"` filter shows legacy tools as `"new"`. | Replace `new Date()` with immutable ISO dates in registry source files; then add a compact 4–5 item `"Recently added"` strip powered by true `lastAdded` timestamps. | High | High |
| 9 | Tool categories | `app/HomeClient.tsx:271-323` | Clean 9-card grid with real counts, **but `isAiCategory` erroneously tags `media`** (`audio-converter`, `gif-creator`, `video-metadata-viewer`, `video-trim`) with an **`"AI"`** badge (`HomeClient.tsx:283`; also note `image`/`pdf` are mostly deterministic WASM/Canvas tools!). `file-tools` and `text` folders lack hubs. | Misleading `"AI"` badge erodes trust (`AGENTS.md` §5); high-value domains (Banking ISO 8583/EMV/SWIFT, SEO) are buried under `developer`/`security`. | Remove category-wide `"AI"` badge (apply `"AI"` only on individual tools with actual ONNX/ML inference); expose curated `Banking & Payments` and `SEO` discovery collections/chips. | Medium | High |
| 10 | Developer / Document / Utility discovery | `HomeDetectorPreview.tsx`, `CategoryChips.tsx`, `HomeClient.tsx:46-101,373,452-490`, `QuickActionsDashboard.tsx`, `CollectionsDashboard.tsx` | Sticky `CategoryChips` filters in-place on `/` while `Browse by category` cards directly below **navigate** to `/[category]/` — same 9 labels, two different behaviors. `MainLayout`'s `overflow-x-hidden` traps sticky positioning. `CURATED_SUGGESTIONS` (`HomeClient.tsx:33-39`) puts 2 Break Time games ahead of PDF/Dev tools. `QuickActionsDashboard` is `ssr: false` above detector (CLS jump for returning users) and hidden behind default-off `showQuickActions: false`. `Smart Filters` trigger is an unlabeled sliders icon with 17 OS emojis. `"Advanced"` filter reads dropped `tool.difficulty`. `"Offline Only"` misses 3 optional-network tools. | High cognitive friction, broken paste-detect for SWIFT/Hex, broken default collection count (`5` vs `4`), layout shift for returning users, mismatched first-time recommendations. | Separate filter vs hub clearly; replace `overflow-x-hidden` with `overflow-x-clip`; reorder `CURATED_SUGGESTIONS` to core Dev/PDF/Image/Calc tools; label Smart Filters trigger & swap emojis to `lucide-react`; fix `generate-registries.mjs`, detector IDs, `regex-tester`, and `networkMode`. | High | High |
| 11 | Privacy & security messaging | `HomeHero.tsx:9-13`, `HomeClient.tsx:637-639`; unused `PrivacyFeatures.tsx`, `TrustSection.tsx`, `TrustIndicators.tsx`, `TrustBadges.tsx`, `PrivacyBadge.tsx` | Active homepage copy is accurate and restrained (`"Local-first core"`, `"No account required"`, `"Offline-capable PWA"`). **Gap:** no concise linkable `"How processing works"` / network-disclosure section on `/` linking to `/privacy/`. Dormant legacy components (`TrustSection.tsx:14,35`, `HomeServer.tsx`) still hold overstated `"Zero Server Uploads"` / `"no cookies"` copy. | Visitors cannot inspect which tools connect externally directly from `/`; dormant components risk accidental re-use with non-compliant claims. | Add a compact 3-row factual privacy strip (`Local processing`, `Network-enabled exceptions`, `Local storage & PWA`) linking to `/privacy/`; reconcile/delete dormant overstated trust components. | Medium | High |
| 12 | Product differentiation | `HomeClient.tsx:579-646` | `HomeDetectorPreview` and `Collections` differentiate well for engineers, **but KaruviLab's core philosophy (`"Every Tool Teaches"` — LearningHub, engineering guides, quizzes, RFC references, multi-pane `Workbench`) is completely invisible on `/`**. | First-time visitors perceive KaruviLab as another generic free-tools directory rather than an engineering workbench + learning platform. | Add one calm, scannable `"How KaruviLab is built"` / `"Learn while you work"` band linking directly to `/workbench/`, `/blog/`, and 3 showcase tools with deep LearningHub guides (e.g., ISO 8583 / JWT / PDF). | Medium | Medium |
| 13 | Footer navigation | `components/Footer.tsx:1-96` | Clean minimal badges and 4+4 links, **but all 8 links lack trailing slashes**, omits all 9 category hubs, `/blog/`, `/contact/`, `/disclaimer/`, `/workbench/`, and `/favorites/`, and shows `"Affiliate disclosure"` while About/Privacy/Cookies claim `"100% ad-free"`. | Weakens internal crawl links to category hubs and Blog; omits Contact/Disclaimer from global chrome; trailing-slash hops; legal copy inconsistency. | Normalize trailing slashes; expand to 3–4 compact columns (`Categories`, `Workspace`, `Resources`, `Legal`) + add Contact/Blog/Disclaimer; resolve affiliate/AdSense wording via human legal review. | Medium | High |

### 2.3 Related Discovery Pages Summary
- **`/all-tools/` (`app/all-tools/AllToolsClientWrapper.tsx:6-9`):** Wraps the entire 216-tool directory in `ssr: false` + `<ToolSkeleton />`, **hiding all 216 tool links from initial server HTML** (SEO crawlability regression; `KL-07` only requires `ssr: false` for browser-only APIs). Hardcodes `"215"` (`page.tsx:6`, `AllToolsClient.tsx:111`). `AllToolsClient.tsx:25` lacks hydration guard for `favorites`. Sort `"newest"` uses poisoned `lastAdded`; `"popular"` ignores `useSearchStore.popularTools`. `hide-scrollbar` typo (`:175`).
- **`/favorites/` (`app/favorites/FavoritesClient.tsx:83-91,116`):** Shows **stale notice** claiming Collections/Smart Categories are `"flagged for future releases"` even though `/` already ships them. `href="/all-tools"` lacks trailing slash. `CURATED_SUGGESTIONS` leads with 2 Break Time games.
- **Category hubs (`app/(tools)/*/page.tsx`):**
  - 5 of 9 hubs (`image-tools`, `utilities`, `security-tools`, `media-tools`, `productivity`) compute `groups` by `subCategory` and never render them.
  - 4 hubs (`calculators`, `developer-tools`, `security-tools`, `productivity`) make overstated `"100% browser-side"` / `"all processing happens locally"` claims that contradict `currency-converter`, `html-viewer`, `qa-workbench`, and `password-generator` (HIBP k-anonymity).
  - `media-tools` (89 chars) and `productivity` (92 chars) meta descriptions fall under 120 chars; `productivity` mentions only `"Calendar"`.
  - No in-page search/filter bar on category hubs.
  - Missing hubs: `app/(tools)/file-tools/` and `app/(tools)/text/` have no `page.tsx`.
  - Duplicate route: `/text/grammar-checker/` duplicates `/utilities/grammar-checker/` and points canonical to `/utilities/grammar-checker/` (non-self-referencing canonical, zero redirect).
- **`/dev-tools/` & `/v2/[category]/[toolId]/`:** Both properly marked `noindex, nofollow` and excluded from `sitemap.ts` (note `/dev-tools/` emits `BreadcrumbList` via `ToolShell`, and `/v2/` emits self-canonical on a `noindex` route).

---

## 3. Current Navigation Analysis

### 3.1 Mounted Chrome Architecture (`app/layout.tsx:120-136`)

```mermaid
flowchart TB
  HTML["html (.geist .dmSerif, data-theme, .dark, .high-contrast)"] --> SKIP["Skip link (focus:z-dropdown=100 — BUG: should be z-max=1000)"]
  HTML --> CP["ClientProviders (LazyMotion domAnimation — missing drag/layout)"]
  CP --> OVL["Global Overlays: FeedbackModal, SearchManager->SearchOverlay, DeveloperPanel, RecoveryBanner, PWARegistration"]
  CP --> ML["MainLayout (overflow-x-hidden — BUG: breaks sticky!)"]
  ML --> SB["Sidebar (mounts content TWICE: MobileSidebar + Desktop aside)"]
  SB --> MSB["MobileSidebar (<768px, w-sidebar=280px, z-modal=500, touch-none BUG)"]
  SB --> DSB["Desktop aside (>=768px, w-sidebar=280px, z-sidebar=30, collapsible)"]
  ML --> MAINWRAP["Content Wrapper (overflow-x-hidden, md:ml-sidebar)"]
  MAINWRAP --> HDR["Header (sticky top-0, z-header=40, h-15/md:h-18, pt-safe UNDEFINED)"]
  MAINWRAP --> MAIN["main#main-content (min-h-100dvh, overflow-x-hidden)"]
  MAINWRAP --> FTR["Footer (relative z-content=10, pb-24 without safe-area)"]
  MAINWRAP --> BNAV["BottomNav (<768px, fixed pill, z-nav=60, 5 icon-only buttons)"]
  ML --> LIVE["AriaLiveAnnouncer (single node toggling polite/assertive)"]
```

**Orphaned / Dead Layout Code (`P-12`):** `components/ClientLayout.tsx` is **never mounted** (`app/layout.tsx` uses `MainLayout.tsx`). As a result, `components/ui/GlobalDragDrop.tsx` and `components/ui/ContextualActionBar.tsx` never render, even though `components/ui/BatchQueue.tsx:21,184-185` still writes progress state to `useContextualActionBar`. `components/layout/Backdrop.tsx` is also unused.

### 3.2 Breakpoint Behavior Matrix (Source + Verified in Chromium; see §13.1)

| Viewport | Sidebar | Header (`<nav>`) | BottomNav | Search Entrypoints |
|----------|---------|------------------|-----------|--------------------|
| `320px / 375px / 430px` (`<md`) | `MobileSidebar` drawer (280px) | `h-15` (60px), hamburger + wordmark + icon-only `OfflineSyncIndicator` + `ThemeToggle` | Visible floating pill, 5 icons, **no text labels** | `BottomNav` Search, Drawer button, Hero `SearchBar`, `⌘K`/`/` |
| `768px` (`md`) / `1024px` (`lg`) | Fixed `<aside>` (280px, collapsible) | `h-18` (72px), **no `<nav>` (`hidden xl:flex`)**, `OfflineSyncIndicator` + `ThemeToggle` | Hidden (`md:hidden`) | Sidebar button, Hero `SearchBar`, `⌘K`/`/` |
| `1440px / 1920px` (`>=xl`) | Fixed `<aside>` (280px, collapsible) | `h-18` (72px), shows `Home`, `All tools`, `Workbench`, `Settings` (**duplicated with Sidebar!**) | Hidden (`md:hidden`) | Sidebar button, Hero `SearchBar`, `⌘K`/`/` |

### 3.3 Search Architecture & Bugs
- **Triggers:** `⌘K`/`Ctrl+K`, `/` (`SearchManager.tsx:15-26`), Hero `SearchBar`, Sidebar button, `BottomNav` icon, `QuickActionsDashboard`.
  - **Bug:** `/` listener only ignores `INPUT`/`TEXTAREA` — misses `SELECT` and `contentEditable` (hijacks typing inside rich-text editors like Tiptap/Monaco).
  - **Conflict:** `LiveFilterBar.tsx:15-25` (used in `command-cheat-sheet`) intercepts `⌘K` with `stopImmediatePropagation()`.
  - **Misleading hint:** `SearchOverlay.tsx:346` shows `<kbd>F11</kbd> Focus Mode`, while `FullscreenContext.tsx:109` binds `F11` to Dashboard Mode (`F` = Focus Mode).
- **Algorithm (`src/lib/search/`):**
  - Cached index built synchronously on first query from 216 tools (<5ms expected, unmeasured).
  - Good content-pattern detector (`intelligentDetector.ts`) for JWT, JSON, SQL, XML, YAML, PEM, SSH, IBAN, BIC, PAN/Luhn, ISO 8583, EMV, SWIFT, SAML, Base64, Hex — **but `swift-bic-decoder` (`:72`) and `hex-viewer` (`:110`) do not exist in the registry**.
  - **Multi-word synonym bug (`buildIndex.ts:40`, `synonyms.ts:46-57`):** Tokenization splits keywords into single words *before* calling `expandSynonyms()`, so multi-word keys (`"look at"`, `"remove password"`, `"search engine"`, `"field decoder"`, `"pdf document"`, `"plain text"`) never match.
  - **Single-char token mismatch:** `buildIndex.ts:17` drops length `<= 1`, while `searchEngine.ts:22` keeps length `>= 1`.
  - **Compound/substring gap:** No substring bonus on `tool.name` and fuzzy Levenshtein `<= 1` misses compound typos (e.g., `"jsonformater"`).
- **Rendering & Keyboard Bugs:**
  - **`VirtualList` + `overflow-hidden` (`SearchResults.tsx:165`, `VirtualList.tsx:88-109`):** Parent clips overflow while inner `div` receives `height: totalHeight` so `scrollHeight === clientHeight`; keyboard arrow navigation has no `scrollIntoView` and unmounts out-of-range options, breaking `aria-activedescendant`. Intermediate `<div>` wrappers break strict `role="listbox" > role="option"` ownership.
  - **Highlighter regex bug (`SearchResultItem.tsx:28-35`):** `regex.test(part)` with `'gi'` flag mutates `lastIndex` across `.map()`, dropping highlight on alternating matches.
  - **Blank zero-state:** First-time visitors (no favorites, recent queries, or search clicks) see an empty panel because `popularTools` only reads `useSearchStore.popularTools` with no fallback to `ALL_TOOLS.filter(t => t.popular)`.
  - **Keyboard/A11y gaps:** `Escape` bound to `<input>` only (`SearchOverlay.tsx:226`); zero-state items unreachable via ArrowDown/ArrowUp (`:154`); `aria-expanded` false in zero-state and empty results; `aria-controls="search-results-list"` dangles when list unmounted; no `aria-live` result count announcement; missing `type="search"`/`enterKeyHint="search"`; remove-recent `X` button is `opacity-0` on mobile touch (`SearchResults.tsx:76`) and lacks query-specific `aria-label`; un-cleaned `setTimeout` (`SearchOverlay.tsx:89,125`).
  - **Drop-on-overlay (`SearchOverlay.tsx:83-112`):** Only checks 6 extensions and navigates after 500ms without passing the file to the destination tool.

### 3.4 Links, Routes & Guardrail Status

**Broken / Misrouted Links Found:**
| Location | Current Target | Issue | Severity |
|----------|---------------|-------|----------|
| `app/settings/sections/HistorySection.tsx:101` | `` `/${tool?.href \|\| ''}` `` | `tool.href` starts with `/` → produces protocol-relative **`//calculators/...`** | High |
| `components/ui/ToolMoreMenu.tsx:99` | `window.location.href = "/help#documentation"` | Full reload + `#documentation` anchor does not exist in `app/help/page.tsx` | High |
| `src/lib/search/systemActions.ts:18` | `/developer-tools/qa-workbench/` | `"Open Workbench"` navigates to QA Workbench tool instead of `/workbench/` | High |
| `src/lib/search/systemActions.ts:28-36` | Direct `classList` + `localStorage.theme` | `"Toggle Theme"` bypasses `useSettingsStore`, `data-theme`, `kv-theme` cookie, and IDB | High |
| `app/settings/sections/PrivacySection.tsx:35-72` | `localStorage` only | Export/Import Settings misses IndexedDB (`karuvilab-storage`) where real state lives | High |
| `components/ui/ClientToolShell.tsx:517` | `/all-tools` | `"Browse all"` in Related Tools tab sends user to `/all-tools` instead of the tool's category hub | Medium |
| `Header.tsx`, `Sidebar.tsx`, `BottomNav.tsx`, `Footer.tsx`, `FavoritesClient.tsx`, `QuickActionsDashboard.tsx`, `blog/[slug]/page.tsx`, `help/page.tsx` | Missing trailing `/` | Redirect hops against `trailingSlash: true` (`next.config.mjs:47`) | Medium |
| `next.config.mjs:83` vs `vercel.json:20` | `source: "/workbench"` | Missing trailing slash/wildcard (unlike Vercel's `/workbench(.*)`); may break COEP override on self-hosted `next start` | Medium |

**Guardrail Summary (`GEMINI.md` / `.agents/rules/`):**
- **PASS** (in `components/` & `app/Home*.tsx`): `P-01`/`KL-01` (zero raw `URL.createObjectURL`), `P-02` (atomic Zustand selectors), `P-03` (zero `exhaustive-deps` disables), `P-14` (zero `console.log`; minor `console.warn`/`error` remains), `P-18` (all Zustand IDB stores versioned `1`), `P-19` (zero raw numeric `z-` inside `app/`, `components/`, `src/theme/` — **NOTE:** `.next/static/css` still emits `.z-0..100` & `.rounded-[18px]`, proving violations exist outside those dirs, likely `src/features/`), `P-20` (`X-Frame-Options: SAMEORIGIN`), `KL-04`, `KL-08` (Retry exists, though raw stack exposed in prod).
- **VIOLATIONS:**
  - `P-05`/`KL-05`: `HtmlPrecacher.tsx:13` (`fetch` without `AbortSignal`), `DeveloperSection.tsx:39-61` (no timeout/abort/onerror).
  - `P-12`: Orphan `ClientLayout`/`GlobalDragDrop`/`ContextualActionBar`, dead `#documentation`, broken `//` link, `getRecentTools()` with no writer.
  - `P-13`: `any` casts in `SearchOverlay.tsx:50,59,101`, `SearchResults.tsx:15-16`, `MobileSidebar.tsx:50,76`, `Backdrop.tsx:7`, `PWARegistration.tsx:15`, `ToolShell.tsx:25`, `Icons.tsx` (5× `Record<string, any>`), stores, `app/dev-tools/page.tsx:18`.
  - `P-15`/`P-07`: `text-red-500`/`bg-red-500/10` in `QRModal.tsx:136`, `FeedbackModal.tsx:238`, `SearchResults.tsx:73,87`; `Card.tsx:37` raw rgba shadow.
  - `KL-03`: `ClientProviders.tsx:10-12`, `HelpSection.tsx:9-12` (`dynamic()` without `loading`/`Suspense`); `HomeClient.tsx:13-14` uses plain `<div>` instead of `<ToolSkeleton>`.
  - `KL-10`: `DeveloperSection.tsx:46` spawns `new Worker(blobUrl)` directly instead of `WorkerOrchestrator`.
  - `§5.2`: Un-cleaned `setTimeout` in `SearchOverlay.tsx:89,125`, `ShareButton.tsx:51`, `PrivacySection.tsx:66`, `DeveloperSection.tsx:105`.
  - `§16`: `ErrorBoundary.tsx:143-158` exposes raw `errorStack` in production.
  - `§26.7`: `ToolMoreMenu.tsx:177` uses `z-max` instead of `z-dropdown`; `OfflineSyncIndicator.tsx:121` uses `z-modal` instead of `z-popover`/`z-dropdown`; `globals.css:658-664` uses raw `z-index: 1` / `9999`.

---

## 4. Mobile Usability Findings (`320px`, `375px`, `430px`)

> **Verification status:** Verified in headless Chromium at `320×740`, `375×812`, and `430×932` (0px horizontal overflow; heavy visual card truncation & `BottomNav` overlap confirmed; see §13.1 & §13.4). Real hardware iOS/Android touch momentum & notch rendering remain unverified.

| # | Priority | Issue & File:Line | Impact on 320px–430px Viewports | Fix |
|---|----------|-------------------|----------------------------------|-----|
| M-01 | **High** | `MobileSidebar.tsx:92` sets `touch-none` on entire panel wrapping `<nav className="overflow-y-auto">` (`Sidebar.tsx:268`) | Blocks vertical touch scrolling inside mobile drawer — lower categories, favorites, and support links can become unreachable on short phones | Remove `touch-none` from panel (use `touch-pan-y`); restrict drag to edge/handle; keep `touch-none` only on scrim |
| M-02 | **High** | `Header.tsx:48` uses undefined **`pt-safe`** class with `viewportFit: "cover"` (`app/layout.tsx:28`) | iOS standalone PWA notch/status bar can overlap Header controls | Define `pt-[env(safe-area-inset-top,0px)]` and use `min-h-15` instead of fixed `h-15` |
| M-03 | **High** | `MainLayout.tsx:46-52` has no bottom clearance for floating `BottomNav`; `WorkbenchClient.tsx:78` uses `h-[calc(100vh-4rem)]`; `Footer.tsx:29` omits `env(safe-area-inset-bottom)` | Floating `BottomNav` overlaps bottom controls inside Workbench and mobile pages without Footer | Add `pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-0` on scroll container / Footer; use `100dvh` on Workbench |
| M-04 | **High** | `HomeClient.tsx:299,317,534,581` uses `grid-cols-2 gap-3` inside `px-4` with `ToolCard.tsx:66,73,103` (`p-4 pr-10`, 40px icon + 44px heart) and no `min-w-0 max-w-full` (`§12.6`) | At **320px**, each card is only `~138px` wide (`~66px` text track next to icon + heart), risking severe truncation or overflow | Use `grid-cols-1 min-[380px]:grid-cols-2` (or compact horizontal card on `<400px`) and add `min-w-0 max-w-full` to all grid parents & items |
| M-05 | **Medium** | `BottomNav.tsx:33-85` renders 5 icon-only buttons with no visible text labels | Ambiguous icons (`Layers` = Workbench, `Grid` = All Tools) slow mobile discovery | Add short visible labels (`11–12px` min legible) under each icon and consider surfacing `Categories` or `Favorites` |
| M-06 | **Medium** | `SearchOverlay` lacks top safe-area inset on `<sm` fullscreen sheet; `SearchResults.tsx:76` hides remove-recent `X` with `opacity-0 group-hover:opacity-100` | Notch overlap in mobile PWA; mobile users cannot see delete button on recent searches | Add `pt-[env(safe-area-inset-top,0px)]` and always show delete `X` on `<md` touch devices |
| M-07 | **Medium** | Static large paddings (`§12.6`): `Card.tsx:43-44` (`p-6`/`p-8`), `system/EmptyState.tsx:29` (`p-12`), `ui/EmptyState.tsx:199` (`p-8 md:p-12`), `GlobalDragDrop.tsx:240` (`p-12`) | Crushes inner content width on 320px–375px screens | Convert to fluid spacing (`p-4 sm:p-6`, `p-6 sm:p-10`) |
| M-08 | **Medium** | Sub-44px touch targets (`§12.6`): `FocusModeToolbar.tsx:180-219` (~26px), `WorkbenchClient.tsx:114,126` (`w-8 h-9`), `QRModal.tsx:114,148` (32px/36px), `RecoveryBanner.tsx:55,61` (28px), `PWARegistration.tsx:167,203,210` (32px/36px), `SessionRestoredBanner.tsx:35-42`, `HistorySection.tsx:103` (40px), `SearchResults.tsx:87` (~18px — fails **WCAG 2.5.8 AA 24px**) | Mis-taps and inaccessible actions on touch devices | Apply `min-w-11 min-h-11` across interactive controls |
| M-09 | **Low** | `AllToolsClient.tsx:175` & `QuickActionsDashboard.tsx:251,273,295` use nonexistent `hide-scrollbar` (globals defines `.no-scrollbar`) | Unwanted horizontal scrollbars on chip rows | Replace `hide-scrollbar` with `no-scrollbar` |
| M-10 | **Low** | `FeedbackModal.tsx:200,217,240` inputs use `text-sm` (14px) | Triggers iOS Safari auto-zoom on input focus | Use `text-base` (16px) on form inputs |

---

## 5. Accessibility Findings (WCAG 2.2 AA)

### 5.1 Computed Contrast Ratios (IEC 61966-2-1 sRGB Formula, ±0.05)

| Theme | Foreground / Background | Ratio | Threshold | Status | Evidence |
|-------|-------------------------|------:|-----------|--------|----------|
| Light | `#0F172A` (`--text`) / `#FFFFFF` (`--bg`) | **17.86:1** | 4.5:1 | Pass | `globals.css:225-248` |
| Light | `#475569` (`--text-3`) / `#EBEEF3` (`--surface-elevated`) | **6.51:1** | 4.5:1 | Pass | `globals.css:237,251` |
| Light | `#FFFFFF` / `#1D4ED8` (`--primary`) | **6.70:1** | 4.5:1 | Pass | `globals.css:225` |
| Light | `#047857` (`--success`) / `#FFFFFF` | **5.48:1** | 4.5:1 | Pass | `globals.css:229` |
| Light | `#B45309` (`--warning`) / `#EBEEF3` (`--surface-elevated`) | **4.32:1** | 4.5:1 | **FAIL** | `globals.css:230,237` |
| Light | `placeholder:text-text-secondary/60` / `#FFFFFF` | **~3.38:1** | 4.5:1 | **FAIL** | `ToolInput.tsx:62` |
| Light | `text-text-4 opacity-60` / `#FFFFFF` | **~2.91:1** | 4.5:1 | **FAIL** | `FeedbackModal.tsx:246` |
| Light | `text-red-500` (`#EF4444`) / `#FFFFFF` | **~4.04:1** | 4.5:1 | **FAIL** | `SearchResults.tsx:73,87` |
| Light | `#CBD5E1` (`--border`) / `#FFFFFF` | **1.48:1** | 3:1 (if UI border) | **FAIL if interactive** | `globals.css:253` |
| Dark | `#F8FAFC` / `#090D16` / `#111827` | **18.58 / 16.95:1** | 4.5:1 | Pass | `globals.css:308-311` |
| Dark | `#94A3B8` / `#1A2234` | **6.20:1** | 4.5:1 | Pass | `globals.css:314-315` |
| Dark | `#FFFFFF` / `#2563EB` (`--primary`) | **5.17:1** | 4.5:1 | Pass | `globals.css:299` |
| Dark | `#60A5FA` (`--accent-text`) / `#1A2234` | **6.25:1** | 4.5:1 | Pass | `globals.css:301` |
| **Dark** | **`#B45309` (`--warning`) / `#111827` / `#1A2234`** | **3.53 / 3.16:1** | 4.5:1 | **CRITICAL FAIL** | `globals.css:230,304`, `Badge.tsx:31` |
| **Dark** | **`#B91C1C` (`--danger`) / `#111827` / `#1A2234`** | **2.74 / 2.46:1** | 4.5:1 | **CRITICAL FAIL** | `globals.css:231,305`, `Badge.tsx:32`, `ToolCard.tsx:105` |
| **Dark** | **`#2563EB` (`text-brand-primary`) / `#090D16` / `#111827` / `#1A2234`** | **3.76 / 3.43 / 3.07:1** | 4.5:1 | **FAIL** | `EmptyState.tsx:221,246`, `SearchOverlay.tsx:229,311`, `SearchResultItem.tsx:34` |
| **Dark** | **`.high-contrast` mode (Light & Dark)** | **No-op** (identical to standard mode) | N/A | **HIGH BUG (Overturned `1.08:1` static guess)** | `globals.css:189-203` inside `@layer base` loses to unlayered `:root[data-theme=...]` — verified live! |
| Dark | `#2A3447` (`--border`) / `#090D16` | **1.56:1** | 3:1 (if UI border) | **FAIL if interactive** | `globals.css:330` |

> **Important:** Do NOT simply override `--warning`/`--danger` to `#FBBF24`/`#F87171` without splitting **fill vs text tokens** — `#FFFFFF` on `#FBBF24` is `1.67:1` and on `#F87171` is `2.77:1` (would break `Button.tsx:59` `bg-danger text-white` and `RecoveryBanner.tsx:26` `bg-warning text-white`).

### 5.2 Structured Accessibility Findings (`better-accessibility` format)

| Severity | Location | Before | After | Why |
|----------|----------|--------|-------|-----|
| **HIGH** | `app/globals.css:189-203` | `.high-contrast` + `[data-theme="dark"] .high-contrast` inside `@layer base` | Move **outside** `@layer base` and use compound `:root[data-theme="dark"].high-contrast, html.dark.high-contrast` | **WCAG 1.4.3 / High-contrast preference** — live Chromium confirmed `.high-contrast` is currently a complete no-op in both Light and Dark themes. |
| **HIGH** | `app/globals.css:230-231,295-307` | Dead `--warning-spec`/`--danger-spec`; light `--warning`/`--danger` bleed into dark | Split `--warning-bg`/`--warning-text` and `--danger-bg`/`--danger-text` (light `#92400E`/`#B91C1C`, dark `#FBBF24`/`#F87171`) | **WCAG 1.4.3** — 2.46–3.53:1 dark error/warning text and 4.32:1 light warning on `--surface-elevated`. |
| **HIGH** | `app/globals.css` (missing) | Zero `scroll-padding-top` | `html { scroll-padding-top: 4.5rem; } @media (min-width: 768px) { html { scroll-padding-top: 5rem; } }` | **WCAG 2.4.11** — sticky `60px`/`72px` header can obscure focused elements. |
| **HIGH** | `components/ui/EmptyState.tsx:177-189`, `system/EmptyState.tsx:83`, `SearchResults.tsx:40,63,72,85,101,139`, `ClipboardFallbackModal.tsx:68-102`, `RecoveryBanner.tsx:55,61`, `PWARegistration.tsx:167,203,210` | Missing `focus-visible:` ring (or low-contrast `/5`–`/10` ring) | Add `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2` | **WCAG 2.4.7 / 1.4.11** — keyboard users lose track of focus. |
| **HIGH** | `components/ui/search/SearchOverlay.tsx:226,238-243`, `SearchManager.tsx:21`, `PWARegistration.tsx:148` | `Escape` only on `<input>`; `/` fires inside `SELECT`/`contentEditable`; dangling `aria-controls`; `PWARegistration` dialog lacks focus trap/`Escape`; `VirtualList` wraps `role="option"` in `<div>` | Move `Escape` to dialog root; guard `SELECT`/`isContentEditable`; unmount `aria-controls` when hidden; add `useFocusTrap`+`Escape` on PWA dialog; render `role="option"` directly or presentational wrappers (`role="none"`) | **WCAG 2.1.1 / 2.1.2 / 4.1.2** — keyboard & screen-reader task failure. |
| **HIGH** | `app/HomeClient.tsx:365`, `app/offline/page.tsx:10`, `src/tool-engine/core/ToolShell.tsx:55`, `app/globals.css:388-395,424-427` | Nested `<MotionConfig reducedMotion="user">` overrides `"always"`; accordion animates `height` without reduced-motion guard; `animate-ping`/`animate-spin` lack `motion-reduce:animate-none` | Remove nested `<MotionConfig>`; honor `prefers-reduced-motion: reduce` on all keyframes & utility spinners | **WCAG 2.3.3** & `GEMINI.md` §3.4/§18 — ignores user motion preference. |
| **HIGH** | `components/ui/search/SearchResults.tsx:87` | `Clear recent` button ~18px tall | Add `min-h-11 px-2` | **WCAG 2.5.8 AA** (below 24×24px minimum). |
| **HIGH** | `components/ui/FeedbackModal.tsx:257` | `<label>Diagnostic Info</label>` unassociated | Use `<p id=...>` or associate with `<textarea>`/`<fieldset><legend>` | **WCAG 1.3.1 / 4.1.2** — orphaned form label. |
| **MEDIUM** | `app/layout.tsx:127` | Skip link `focus:z-dropdown` (100) | `focus:z-max` (1000) | **WCAG 2.4.1** — occluded behind modals/banners/toasts. |
| **MEDIUM** | `src/lib/a11y/AriaLiveAnnouncer.tsx:22-23`, `QRModal.tsx:136`, `SearchOverlay.tsx` | Single live node toggling `polite`/`assertive`; QR error lacks `role="alert"`; search lacks result-count status | Split into two static nodes (`role="status"` + `role="alert"`); add `role="alert"` on QR error & polite count on Search | **WCAG 4.1.3** — unreliable screen-reader announcements. |
| **MEDIUM** | `system/EmptyState.tsx:47,52,74`, `QRModal.tsx:108,116,152`, `FeedbackModal.tsx:167,185,208,243`, `ClipboardFallbackModal.tsx:70`, `RecoveryBanner.tsx:66`, `PWARegistration.tsx:169,175,189`, `SearchResults.tsx` | Decorative icons missing `aria-hidden="true"` | Add `aria-hidden="true"` on decorative icons/emojis | **WCAG 1.1.1** — noisy screen-reader output. |
| **MEDIUM** | `components/ui/Breadcrumbs.tsx:10-41`, `ToolInput.tsx:91,116`, `SegmentedControl.tsx:78`, `Footer.tsx:77` | `/` spans instead of `<ol>/<li>`; empty `aria-describedby=""`; colliding `id="tab-..."`; `aria-label` on `<li>` | Semantic `<ol>/<li>`, `undefined` when empty, `useId()` prefix, remove `aria-label` on copyright `<li>` | **WCAG 1.3.1 / 4.1.2** — cleaner AT semantics. |
| **LOW** | `app/layout.tsx:26-30` | `initialScale: 1, maximumScale: 5` (PASS) | Keep; fix `FeedbackModal` `text-sm` → `text-base` | **WCAG 1.4.4 / 1.4.10** — zoom preserved; prevents iOS auto-zoom. |

*Checks not run (marked `Not verified`):* Screen-reader announcement pass (VoiceOver/NVDA), full live Tab-order walk, rendered focus-ring contrast in Chromium, 200% zoom reflow in Chromium.

---

## 6. User Journey Analysis (All 8 Real Journeys)

| # | Journey | Current Path & Clicks | Friction, Confusing Labels & Dead Ends | Target After Transformation |
|---|---------|----------------------|----------------------------------------|-----------------------------|
| 1 | **First-time visitor discovers a tool** | Land `/` → 1 click (Popular / Recommended) or 2 clicks (Category card → Tool, or Chip → Tool) | `"215"` vs `"216"`; `"AI"` badge on Media; `CURATED_SUGGESTIONS` puts 2 mini-games before core Dev/PDF tools; sticky `CategoryChips` filters in-place while Category cards navigate (same 9 labels, two behaviors); heavy detector above categories for non-devs | Dynamic `216`, accurate tags, core-task curated picks, clear label distinguishing `"Filter below"` vs `"Browse category hubs"`, compact task shortcuts in Hero |
| 2 | **Searches for JSON Formatter** | `⌘K`/`/` + type + `Enter` (2 interactions), or click Hero SearchBar + type + click (2 clicks + typing) | Exact match #1 works, **but** blank zero-state on first visit, `/gi` highlight bug skips alternating tokens, `/` fires inside `SELECT`/`contentEditable`, broad queries like `"json"` hit `VirtualList` `overflow-hidden` clip bug | Pre-populated zero-state with starter tools, fixed highlight, fixed scroll + `scrollIntoView`, safe `/` guard, `?q=` URL support |
| 3 | **Navigates to Developer category** | Desktop: 1 click (Sidebar or Category card). Mobile: 2 taps (Hamburger → Developer Tools) | Chip click stays on `/` (browser Back leaves site!) instead of `/developer-tools/`; mobile drawer blocked by `touch-none`; `/developer-tools/` has no in-page search/filter and uses older uppercase styling | Working mobile drawer scroll, filter/search bar on category hubs, aligned hub typography, clear chip-vs-hub affordance |
| 4 | **Discovers tool without exact name** | `⌘K` intent search, or unlabeled Smart Filters slider icon, or `HomeDetectorPreview` paste | Multi-word synonyms fail (`buildIndex.ts:40`); `"make my pdf smaller"` misses (`"smaller"` unmapped); Smart Filters lacks visible text label; `swift-bic-decoder`/`hex-viewer` detector targets missing; `GlobalDragDrop` unmounted; `QuickActionsDashboard` default-off | Multi-word phrase synonym expansion, labeled Smart Filters with icons (not emojis), fixed detector IDs, optional global paste/drop re-enabled cleanly |
| 5 | **Navigates from tool page back to category** | Breadcrumb `Developer Tools` (**1 click**), Sidebar (**1 click** desktop / **2 taps** mobile) | `"Browse all"` in `Related tools` tab links to `/all-tools` instead of the category hub (`ClientToolShell.tsx:517`); static `<Badge>` beside `<h1>` looks clickable; `Related tools` tab ignores `content.relatedTools` (24 broken IDs) | Link `"More in <Category>"` to `/[category]/`, make category badge a link (or subtle plain label), render curated `relatedTools` visibly |
| 6 | **Mobile user discovers & opens a tool** | `BottomNav` Search icon → type → tap (2 taps), or `Grid` icon → filter → tap (2+ taps) | Drawer vertical scroll blocked by `touch-none`; `pt-safe` undefined (notch risk); `BottomNav` lacks text labels & bottom clearance in Workbench; `SearchOverlay` lacks notch padding & hides remove-recent `X`; 320px 2-col `ToolCard` crowding; `hide-scrollbar` typo | Smooth drawer scroll, safe-area top/bottom padding, labeled `BottomNav`, `1-col <380px` cards, always-visible touch remove `X`, `no-scrollbar` |
| 7 | **Returning user finds frequently used tool** | Favorites: 1 click (Sidebar / `/favorites/` / Search zero-state). **Recently used: BROKEN.** | `getRecentTools()` has **no writer**; `incrementToolVisit()` only runs on Search clicks; Collections hidden on `/` tab (`"regex"` missing → 5 vs 4); `/favorites/` falsely says Collections are `"future releases"`; Calc History in `/settings/` produces **`//calculators/...`** | Add lightweight `recordRecentTool(id)` writer on tool mount + `incrementToolVisit` on navigation; expose Collections in Sidebar/`/favorites/`; fix `"regex-tester"`, `//` link, stale notice, and `AllTools` hydration |
| 8 | **Understands local vs remote processing** | Hero/Footer/OfflineSyncIndicator/Privacy Policy show nuanced messaging | `ToolShell` disclosure starts **collapsed** (no inline `<PrivacyBadge>` above the fold per `§12.7`); `HelpSection`, `DeveloperSection`, `about`, `llms.txt`, and 4 category hubs overstate `"100% browser-side"` / `"never leave your device"`; `qa-workbench` / `password-generator` / `html-viewer` show `"Runs locally"` in `OfflineSyncIndicator`; `HomeClient.tsx:611` falsely says `"Most-used across all users"` | Single registry `networkMode: 'none' \| 'optional' \| 'required'`, always-visible compact `<PrivacyBadge>` / `<NetworkBadge>` on tool pages, reconciled claims across hubs/docs/`llms.txt`/settings, truthful `"local"` popular subtitle |

---

## 7. Prioritized UX & Engineering Improvements

### 7.1 Must Fix (Blockers, Trust Bugs, Contrast, Broken Flows, WCAG AA)
1. **Fix dark-mode contrast failures:** `.high-contrast` compound selector (`globals.css:197`), split `--warning-bg`/`--warning-text` & `--danger-bg`/`--danger-text`, replace `text-brand-primary` → `text-accent-text`, remove `opacity-60` on readable text, replace `text-red-500` → `text-danger`.
2. **Fix false/contradictory claims:** `HomeClient.tsx:611` (`"Most-used across all users"`), dynamic `TOOL_COUNT = 216` everywhere (kill `"215"` & `"100+"`), reconcile `networkMode` across `core-registry.ts`/`OfflineSyncIndicator`/`ToolShell`/`ToolMoreMenu`, fix overstated hub/settings/`about`/`help`/`llms.txt` copy, remove `"AI"` badge from `media` category (and category-wide `"AI"` badges).
3. **Fix broken links & dead targets:** `HistorySection.tsx:101` (`//` double slash), `ToolMoreMenu.tsx:99` (`#documentation`), `systemActions.ts:18` (`/workbench/`), `systemActions.ts:28-36` (theme store sync), `intelligentDetector.ts:72,110` (`swift-bic-decoder`/`hex-viewer`), `useCollectionStore.ts:41` (`regex` → `regex-tester`), `HomeClient.tsx` / `SearchManager` `?q=` support (or drop `SearchAction`), 24 broken `related` IDs, `ui/EmptyState.tsx:188` dropped files swallowed.
4. **Fix mobile drawer & Search UX:** Remove `touch-none` on `MobileSidebar.tsx:92`, define `pt-safe`, add `BottomNav` bottom clearance in `MainLayout`/`Workbench`/`Footer`, fix `SearchResults` `VirtualList` + `overflow-hidden` clipping + `role="option"` ownership + `scrollIntoView`, fix `SearchResultItem` `/gi` highlight regex, move `Escape` to dialog root, guard `/` on `SELECT`/`contentEditable`, populate Search zero-state for first-time visitors, fix `<24px` `Clear recent` button.
5. **Fix WCAG 2.2 AA & motion bugs:** Add `scroll-padding-top` (2.4.11), skip link `focus:z-max`, add `focus-visible` rings on all unstyled buttons/links, remove nested `<MotionConfig reducedMotion="user">`, switch `domAnimation` → `domMax` (or remove `drag`/`layout`), honor `prefers-reduced-motion` on accordion/spinners, split `AriaLiveAnnouncer` into two static nodes, fix `FeedbackModal` unassociated label + `text-base` inputs, add `aria-hidden` to decorative icons, fix `PWARegistration` focus trap/`Escape`.
6. **Fix broken CSS utilities & sticky layout:** `MainLayout.tsx:41,49` & `globals.css:352` `overflow-x-hidden` → `overflow-x-clip`; replace `bg-surface-2` → `bg-surface-elevated`, `bg-surface-hover` → `bg-hover`, `hide-scrollbar` → `no-scrollbar`, replace dead `animate-in`/`fade-in`/`slide-in-from-*` with real CSS keyframes or `<m.*>`; fix circular `--font-sans` → `--font-geist`.
7. **Fix registry build & SEO regressions:** Preserve all 12 stripped `ToolEntry` fields in `scripts/generate-registries.mjs` (restores break-time `0.5` sitemap priority, `lastUpdated`, `difficulty`, `version`, `lastVerified`, `changelog`, `schemaType`); remove `new Date()` from `compress.ts:13`; remove `ssr: false` from `AllToolsClientWrapper.tsx` (restore crawlability of 216 tool links); fix `title.template` double suffix (`<Tool> – KV | KaruviLab`); normalize trailing slashes on all internal `<Link href>` values; fix `next.config.mjs:83` `/workbench/:path*`.
8. **Fix `getRecentTools()` writer & `PrivacySection` export/import:** Write `karuvi.recent.paths` on tool mount (and call `incrementToolVisit` on navigation, not only Search); include IndexedDB in Settings export/import.

### 7.2 Recommended (Discovery, Performance, IA, Visual Cohesion)
1. **Fix `scripts/check-bundle-budgets.mjs`** to inspect App Router `rootMainFiles` + route chunks instead of nonexistent `buildManifest.pages['/']`.
2. **Split `core-registry.ts` (112 KB compiled)** into tiny `categories.ts` (~1 KB), `network-tools.ts` (<1 KB), and lazy-loaded search/full-registry chunks; refactor `HomeClient.tsx` so static Hero, Categories, Popular, and CTA render as Server Components with small client islands; tighten `components/ui/Icons.tsx` types (`LucideIcon`, removing 5× `P-13` `any`).
3. **Elevate returning-user & learning differentiation:** Add real `"Recently added"` strip once `lastAdded` dates are immutable; swap `CURATED_SUGGESTIONS` from mini-games to core Dev/PDF/Image/Calc tools; add a compact `"How KaruviLab is built"` section highlighting local Worker/WASM architecture, LearningHub guides/quizzes, and multi-pane Workbench.
4. **Upgrade Category Hubs & Related Tools:** Render unused `subCategory` groups in the 5 flat hubs, add an in-page filter input on hubs, point `ClientToolShell`'s `"Browse all"` link to `/[category]/`, render inline `<PrivacyBadge>`/`<NetworkBadge>` above the fold on tool pages, and display curated `relatedTools` visibly (not buried in a closed tab).
5. **Visual consistency & mobile ergonomics:** Add short labels to `BottomNav`; switch `ToolCard` grids to `grid-cols-1 min-[380px]:grid-cols-2` with `min-w-0 max-w-full`; replace 17 `SMART_CATEGORIES` emojis with `lucide-react` icons; harmonize unmigrated modal/empty-state typography from `font-black uppercase tracking-widest` to calm `font-medium` sentence case; consolidate duplicate `EmptyState.tsx`; delete confirmed orphans (`HomeServer.tsx`, `ClientLayout.tsx`, `Backdrop.tsx`, unused `GlobalDragDrop`/`ContextualActionBar` or wire them cleanly); expand `Footer` with Categories + `/blog/`, `/contact/`, `/disclaimer/`.
6. **Clean up taxonomy duplicates:** Redirect `/text/grammar-checker/` → `/utilities/grammar-checker/` (single-hop in `next.config.mjs`) and reconcile `compress` vs `image-compress` (pick one canonical, redirect the other). Add hub or redirect for `/file-tools/` (currently only contains `file-viewer-diff`, category `developer`).
7. **Token & repo hygiene:** Reconcile stale indigo hexes (`src/theme/constants.ts`, `shadows.ts`, `tool-registry.ts`), `radius.ts` comments, `extendTailwindMerge` in `src/lib/utils.ts`, dead `darkMode` in `tailwind.config.ts:44`, and `.agents/rules/ui-design-zindex.md` (`z-modal-backdrop`, `DM Serif Display` weight `400`, Cobalt Blue palette).

### 7.3 Optional Enhancements
1. Re-enable `GlobalDragDrop` (properly integrated into `MainLayout` with file handoff to target tool — not just navigation).
2. Persist open Workbench tab IDs in `useSessionStore` across reloads.
3. Add undo toast for Favorites removal and `"Clear all"` in Favorites / Recent Tools / Intelligence transitions.
4. Add compact `Banking & Payments` and `SEO` curated sub-hub landing sections/chips (without changing existing tool route URLs).
5. Add subtle `prefers-reduced-motion`-safe view transitions on category filtering, respecting `KL-03` skeletons.
6. Replace `ErrorBoundary.tsx` raw stack exposure in production with a safe diagnostic code + copy-for-bug-report button.

### 7.4 Unrelated Findings Surfaced Separately (`AGENTS.md` §9) & Human Review Flags (`§5`)
- **LEGAL / HUMAN REVIEW REQUIRED:** `public/ads.txt:2` contains active Google AdSense publisher entry `pub-9410082747856486`, `app/contact/page.tsx:53` invites advertising inquiries, and `app/affiliate-disclosure/page.tsx` is live in Footer/sitemap — yet `app/privacy/page.tsx:58`, `app/cookies/page.tsx:41`, and `app/about/page.tsx:80` claim `"100% ad-free"` / `"zero third-party ad scripts"` (and no AdSense script exists in `app/layout.tsx`). Needs explicit human legal decision; do not auto-rewrite compliance pages.
- **Privacy doc gaps:** `app/privacy/page.tsx:45` omits `https://open.er-api.com` (present in CSP) and `/api/contact`; `app/cookies/page.tsx:27-31` omits `kv-theme` cookie read by `app/layout.tsx:69`.
- **Conflicting support emails:** `KaruviLab@proton.me` (legal/`api/contact`), `support@karuvilab.com` (`FeedbackModal`), and hardcoded personal fallback `'gowtham.rg@outlook.com'` in `src/lib/email.ts:106`.
- **API security / Turnstile gap:** `app/api/contact/route.ts` lacks Turnstile verification (though `app/contact/page.tsx` has no form); `Turnstile.tsx` & `FeedbackModal.tsx:97` emit `"cf-fallback-token"` which production API rejects with HTTP 400. Both API routes keep 60s cooldown maps in memory (ineffective across serverless instances).
- **Truncated / boilerplate blog articles (`src/content/blog/articles.ts`):** `iso-8583-vs-iso-20022-complete-guide` ends at `<!-- Section 10 -->\n</ol>\n`; `compress-images-without-quality-loss` opens with `"In the digital age..."` (forbidden by `§11.4`).
- **0-byte leftover:** `public/manifest.tmp.json`.
- **Potential `QuizWidget` prop mismatch:** `app/(tools)/security-tools/password-generator/page.tsx:67` passes `question=` vs `questions=` elsewhere (**Low confidence**, inspect before editing).
- **Extra file in `src/content/tools/`:** 217 files vs 216 tools (unidentified without diff).
- **Out-of-scope `P-19` & `rounded-[18px]`:** Present in compiled CSS outside `app/`, `components/`, `src/theme/` (likely `src/features/` — needs dedicated grep pass).
- **`FAQPage` JSON-LD (Info):** Per `seo` skill Quality Gates, Google retired FAQ rich results for all sites on May 7, 2026. Keep existing `FAQPage` as-is (do not recommend removal or claim AI citation benefit), do not add new `FAQPage` for Google SERP gain, and update `.agents/rules/seo-a11y-workflow.md` §11.3/§21.2.
- **Note on `KL-11` / `§27`:** `next.config.mjs` correctly keeps `output: 'export'` conditional on `isStaticExport` (`isGithubPages || isTauri`).

---

## 8. Proposed Homepage Structure

Goal: **Reduce clicks to a tool to 1–2**, communicate KaruviLab's real identity (**local-first browser engineering + learning platform**), preserve **fast Server Component rendering**, and keep every claim 100% truthful.

| Order | Section | Render Mode | Purpose & Contents |
|-------|---------|-------------|--------------------|
| 1 | **Hero** | Server Component (+ tiny `SearchBar` island) | Keep strong headline (`"Browser tools for files, code, PDFs, and images"`), dynamic `216` count, accurate local-first + network-disclosure sub-copy, Primary CTA `"Browse all tools"` + Search trigger (`"Search 216 tools or paste JSON, JWT, SQL…"`), 3 quiet factual trust lines, optional 4 inline quick-launch text links (`Merge PDF`, `JSON Formatter`, `Compress Image`, `EMI Calculator`). Pure CSS entrance (no eager `framer-motion`). |
| 2 | **Resume / Your Workspace** *(returning users only, reserved height / compact row)* | Small client island (`QuickActionsDashboard` slimmed) | Renders ONLY when user has favorites, valid recent tools (after fixing writer!), or pinned collections — compact horizontal row (`Favorites` + `Recently used` + `Open Collections`). No heavy banner shift above Detector. |
| 3 | **Category & Task Discovery** | Server Component (links to `/[category]/`) + optional filter island | **9 Category Hub cards** (using real counts, NO misleading `"AI"` badge on `media`, clean Cobalt icon tiles) + labeled compact **Task Filter chips** (`PDF`, `Developer`, `Finance`, `Banking & Payments`, `SEO`, `Security`, `Image`, `Offline-only`, `Advanced`) clearly scoped to filtering the inline grid (or linking to `/all-tools/?filter=...` with URL sync so Back works!). |
| 4 | **Most Popular & Essential Tools** | Server Component (hydration-safe favorite heart island) | Show all 11 `popular: true` tools (or deliberately curated 10 + `"View all 216"`). Honest subtitle: `"Essential starter tools"` (or `"Most-used on this device + starter picks"` when local usage exists). |
| 5 | **Input Detector & Launcher** | Client island (`HomeDetectorPreview`) | Strong differentiator — placed cleanly after Categories/Popular so non-developers (PDF/Calculator/Image users) aren't slowed down, while devs reach it immediately above/near the fold on 1440px. Fix missing `swift-bic-decoder` & `hex-viewer` targets! Flatten card nesting to ≤2 borders. |
| 6 | **Recently Added** *(once `lastAdded` is fixed)* | Server Component | 4–5 truly recent tools sorted by immutable ISO `lastAdded` dates (never `new Date()`). |
| 7 | **How KaruviLab Works & Teaches** | Server Component | Compact 3-column factual strip (flat tonal cards, no gradients): (1) `Local-first runtime` (Workers/WASM/IndexedDB + explicit network exceptions → `/privacy/`), (2) `Every tool teaches` (guides, RFC references, quizzes → 3 deep-link examples + `/blog/`), (3) `Multi-pane Workbench` (side-by-side local tools → `/workbench/`). |
| 8 | **Browse All Band** | Server Component | Dynamic `TOOL_COUNT` (`"Browse all 216 browser tools"`), honest disclosure line, primary button → `/all-tools/`. |

*(Smart/Custom Collections remain accessible inside the workspace row on `/`, inside Sidebar, and directly on `/favorites/` — eliminating the hidden tab and stale notice.)*

---

## 9. Proposed Navigation Structure

### 9.1 Validation Against the Prompt's Suggested Structure

The prompt suggested evaluating: `Logo`, `Tools dropdown`, `Developer`, `Document`, `Utility`, `Global search`, `Favorites`, `Theme switcher`.

**Evidence-based verdict:** **Do NOT replace the 9 real categories with a 3-bucket `Developer / Document / Utility` top-level nav**, because:
1. `"Document"` does not exist in `src/registry/` — it fractures `pdf` (35), `utilities` (11), and `productivity` (12).
2. `"Utility"` collides with `utilities` (11), `calculators` (39), `productivity` (12), `image` (29), and `media` (4).
3. `"Developer"` splits crypto/banking/SEO tools across `developer` (47) and `security` (30).
4. KaruviLab **already** has 9 well-balanced category hubs with clean URLs, breadcrumbs, sitemaps, and `CollectionPage` JSON-LD — preserving them avoids breaking mental models, URLs, and SEO.

Instead, **group visually inside the Categories dropdown/Sidebar** into 3 scannable clusters *without renaming or removing routes*:
- **Code & Security:** Developer Tools (47) · Security & Crypto (30) *(incl. Banking/SEO sub-links)*
- **Documents & Media:** PDF Tools (35) · Image Tools (29) · Media Tools (4)
- **Everyday & Planning:** Calculators (39) · Productivity (12) · Utilities (11) · Break Time (9)

### 9.2 Desktop Architecture (`>=768px` / `>=1280px`)
Eliminate Header ↔ Sidebar duplication:
- **Sticky Header (`60px` mobile / `72px` desktop, `z-header=40`, `scroll-padding-top` matched):**
  - Left: Sidebar toggle button + compact `KVLogo` wordmark *(shown whenever sidebar is collapsed or on `<md`)* + optional Breadcrumb trail on tool pages *(or slim inline search trigger on non-home pages)*.
  - Center/Right: **Global Search pill** (`Search 216 tools…  ⌘K`, single crisp trigger instead of hidden in sidebar on collapsed mode) + **compact primary links (ONLY when useful / non-duplicated):** `All Tools`, `Favorites` *(with count if >0)*, `Workbench`, `Blog` — OR keep top bar ultra-clean (`Search ⌘K` + `All Tools` dropdown with 3-cluster mega-menu when sidebar is collapsed, `OfflineSyncIndicator`, `ThemeToggle`, `Settings` icon).
- **Collapsible Sidebar (`280px`, `z-sidebar=30`):**
  - Brand mark (`KVLogo` + `"KaruviLab"`).
  - Global Search button (`⌘K`).
  - **Personal group:** `Favorites` (with live count), `Recently Used` (working once writer added!), `Collections` (links to `/favorites/#collections`).
  - **Workspace:** `Home`, `All Tools`, `Workbench`.
  - **Categories (3 subtle headings, 9 real links with counts):** Code & Security / Documents & Media / Everyday & Planning.
  - **Resources (bottom):** `Blog`, `Help`, `Privacy`, `About`, `Settings`.
  - *(Note: remove duplicate `Home`/`All Tools`/`Workbench`/`Settings` from Header when Sidebar is open at `xl`!)*
- **Footer (all viewports, trailing-slash links, `pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]` mobile-aware):**
  - 4 clean columns: `Brand & runtime badges` · `Categories` (9 hubs) · `Workspace & Learn` (`All Tools`, `Workbench`, `Favorites`, `Blog`, `Help`) · `Company & Legal` (`About`, `Contact`, `Privacy`, `Terms`, `Cookies`, `Disclaimer`, `Affiliate Disclosure` pending legal review).

### 9.3 Mobile Architecture (`<768px`)
- **Compact Sticky Header (`min-h-15` + `pt-[env(safe-area-inset-top,0px)]`):** Hamburger (`min-w-11 min-h-11`, `aria-expanded`, `aria-controls="mobile-sidebar"`), `KVLogo` + wordmark, `OfflineSyncIndicator` (icon + accessible label), `ThemeToggle` (`min-w-11 min-h-11`).
- **Bottom Navigation Bar (`z-nav=60`, floating pill with `env(safe-area-inset-bottom)` + matching main clearance):** **5 items WITH visible 11–12px labels** (each `min-h-11`): `Home` · `Tools` (`/all-tools/`) · `Search` (opens sheet) · `Saved` (`/favorites/`) · `More` (opens drawer — or `Bench` if user prefers Workbench over drawer, keeping Hamburger accessible).
- **Accessible Mobile Drawer (`MobileSidebar`, `z-modal=500`, `touch-pan-y`):** Smooth vertical scroll, edge-only swipe dismiss (or clean close button), focus trap + focus restore, 3-cluster categories + Personal + Workspace + Resources.
- **Mobile Search Sheet:** Fullscreen `<sm` with safe-area top inset, `type="search"` + `enterKeyHint="search"`, pre-populated starter tools on blank query, always-visible remove-recent `X` (`min-w-11 min-h-11`), fixed scroll + `scrollIntoView`.

---

## 10. Design System Recommendations

Keep **KaruviLab's Cobalt Blue, flat, high-density workspace identity** (no shadcn/ui migration, no new npm packages, no unrelated palette replacement):

1. **Color & Contrast Tokens (`app/globals.css`, `src/theme/colors.ts`, `constants.ts`, `shadows.ts`, `tool-registry.ts`):**
   - Preserve Cobalt Blue: Light `--primary: #1D4ED8` (6.70:1 w/ white), Dark `--primary: #2563EB` (5.17:1 w/ white), Dark `--accent-text: #60A5FA` (6.25–7.65:1).
   - **Retire stale Indigo/Violet hexes** (`#4F46E5`, `#6366F1`, `#7C3AED`, `#A855F7`) from `constants.ts`, `shadows.ts`, and `tool-registry.ts` (note `design-taste-frontend` also advises avoiding generic SaaS violet/indigo).
   - **Split semantic fill vs text tokens** so both buttons and inline text pass WCAG 4.5:1:
     - `--warning-bg` / `--warning-text` (Light text `#92400E` passes even on `#EBEEF3`!; Dark text `#FBBF24`, dark button text `#0F172A` or dark fill `#B45309` w/ white).
     - `--danger-bg` / `--danger-text` (Light `#B91C1C`, Dark text `#F87171`, dark button fill `#DC2626` or `#B91C1C` w/ white).
     - Delete dead `--success-spec`, `--warning-spec`, `--danger-spec`.
   - Fix `.high-contrast` selector on `<html>` (compound selector `:root[data-theme="dark"].high-contrast, html.dark.high-contrast`).
   - Raise interactive input/button resting borders from `--border` (1.48–1.56:1) to `--border-strong` (`#64748B`, 3.73–4.76:1, passes WCAG 1.4.11 3:1!).
2. **Typography & Readability:**
   - Fix circular `--font-sans` in `globals.css:25` by naming the `next/font` variable `--font-geist`.
   - Update `.agents/rules/ui-design-zindex.md` §3.1 (`DM Serif Display` loaded at weight `400`, not `800`).
   - Standardize component micro-copy to `text-xs` / `text-tiny` (13px floor via `typography.ts`) instead of ad-hoc `text-[13px]` or sub-12px `text-[10px]`.
   - Harmonize unmigrated modals/empty states/category hubs from `font-black uppercase tracking-widest` to calm `Geist` `font-medium` sentence case (`design-taste-frontend` one-system rule).
   - Replace 17 `SMART_CATEGORIES` emojis + `⚡` with consistent `lucide-react` stroke icons (`aria-hidden="true"`).
3. **Radii, Elevation & Motion:**
   - Reconcile `src/theme/radius.ts` comments with actual CSS values (`card: 16px, btn: 12px, input: 12px, bottom-sheet: 24px, dialog: 20px`).
   - Replace undefined `bg-surface-2` → `bg-surface-elevated` and `bg-surface-hover` → `bg-hover`; replace dead `animate-in`/`fade-in`/`slide-in-from-*` with lightweight CSS `@keyframes` (disabled under `prefers-reduced-motion: reduce`) or `<m.*>`.
   - Extend `twMerge` via `extendTailwindMerge` in `src/lib/utils.ts` for custom tokens (`rounded-card`, `rounded-btn`, `text-tiny`, `z-modal`).
   - Keep flat tonal surfaces; remove `kv-glass` from `FeedbackModal.tsx:143` and flatten `HomeDetectorPreview` nesting to ≤2 borders.
   - Replace `overflow-x-hidden` with `overflow-x-clip`; eliminate nested `<MotionConfig reducedMotion="user">`; align `LazyMotion` with actual `drag`/`layout` usage (`domMax` or remove `drag`/`layout`).
4. **Z-Index & Rule Doc Sync:**
   - Update `ui-design-zindex.md` §26.2/§26.7 (`z-modal-backdrop` kebab-case, Cobalt Blue, `DM Serif Display` 400) and `src/theme/zindex.ts:8-11` comment drift.
   - Skip link → `focus:z-max`; `ToolMoreMenu` → `z-dropdown`; `OfflineSyncIndicator` popover → `z-popover`/`z-dropdown`; move view-transition z-indices into documented tokens or scoped exception.
5. **Tailwind v4 Cleanup:** Remove dead `darkMode` from `tailwind.config.ts:44`.

---

## 11. Component-Level Implementation Plan (Phased, `AGENTS.md` §3)

Each phase touches **2–6 files** with an explicit verification checkpoint before moving on. No new dependencies, no shadcn/ui migration, no tool route changes (except single-hop redirects for duplicate/alias cleanup in Phase 7).

### Current vs Proposed Data & Rendering Architecture

```mermaid
flowchart LR
  subgraph Current["Current (Every Route)"]
    CR1["core-registry.ts (154KB / 112KB chunk)"] --> TR1["src/tool-registry.ts"]
    TR1 --> SB1["Sidebar + OfflineSyncIndicator + CategoryChips"]
    TR1 --> HC1["HomeClient (668L 'use client')"]
    TR1 --> AT1["AllToolsClientWrapper (ssr:false!)"]
  end
  subgraph Proposed["Proposed (Lean RSC + Lazy Islands)"]
    CAT["categories.ts (~1KB)"] --> SB2["Sidebar + CategoryChips"]
    NET["network-tools.ts (<1KB Set)"] --> OSI["OfflineSyncIndicator (Header)"]
    IDX["core-registry.ts (Server / Lazy)"] --> HS["Home Server Sections (SSR)"]
    IDX --> ATS["AllTools Server Grid (SSR links!)"]
    IDX -.dynamic on open/idle.-> SO2["SearchOverlay + buildIndex"]
  end
```

### Phase 1 — Critical Contrast, CSS Utilities & Sticky/Motion Fixes (5–6 files)
- `app/globals.css` — fix `.high-contrast` compound selector, split `--warning-bg`/`--warning-text` & `--danger-bg`/`--danger-text`, delete dead `*-spec`, rename `--font-sans` ref → `--font-geist`, add `scroll-padding-top` (`4.5rem`/`5rem`), add CSS keyframes replacing `animate-in` (w/ reduced-motion guard), replace `overflow-x-hidden` on `html, body` with `overflow-x-clip`.
- `app/layout.tsx` — rename `next/font` variable to `--font-geist`, skip link `focus:z-max`, drop unused `Script` import.
- `components/ClientProviders.tsx` — `domMax` (or remove `drag`/`layout` in Phase 3), add clean `<Suspense>`/boundaries where needed.
- `components/system/MainLayout.tsx` — `overflow-x-clip`, mobile bottom clearance for `BottomNav`, remove unused `dynamic` import.
- `components/ui/Badge.tsx` & `components/ui/Button.tsx` — consume `--warning-text`/`--danger-text` and contrast-safe fill pairs.
- *Checkpoint:* `npm run typecheck`, `npm run build`, Playwright dark/light/high-contrast screenshot + computed contrast check + sticky chips check.

### Phase 2 — Registry Integrity, `TOOL_COUNT` & Claims Accuracy (5–6 files)
- `scripts/generate-registries.mjs` — preserve all 12 dropped `ToolEntry` fields (`priority`, `lastUpdated`, `difficulty`, `schemaType`, `canonicalUrl`, `searchIntent`, `sampleAssetKey`, `analyticsId`, `visibleExamples`, `version`, `lastVerified`, `changelog`), add `networkMode: 'none' | 'optional' | 'required'`, fix `llms.txt` network statement, fix `.mjs` comment.
- `src/registry/tools/compress.ts` — remove `new Date()`, set immutable ISO date (audit remaining `"2026-12-23"` entries in targeted sub-batch).
- `src/lib/search/intelligentDetector.ts` + `components/ui/HomeDetectorPreview.tsx` — fix missing `swift-bic-decoder` & `hex-viewer` targets; flatten card nesting.
- `src/store/useCollectionStore.ts` — fix `"regex"` → `"regex-tester"`.
- `src/tool-registry.ts` — export `TOOL_COUNT`, add `recordRecentTool(id)` writer for `karuvi.recent.paths`, update stale indigo hexes to Cobalt tokens.
- *Sub-batch 2B:* Fix 24 broken `related` IDs across 19 `src/registry/tools/*.ts` files (batches of 5–6 files), `src/registry/tool-relationships.ts`, and `public/manifest.json:49` (`"100+"` → `"216"`).
- *Checkpoint:* Verify `core-registry.ts` diff, break-time sitemap `0.5` priority, detector matches, collection count (`5` = `5`).

### Phase 3 — Mobile Drawer, Header, BottomNav & Footer (6 files)
- `components/layout/MobileSidebar.tsx` — remove `touch-none` from panel (`touch-pan-y`), edge-only drag or clean close, remove `as any` ref.
- `components/Header.tsx` — replace undefined `pt-safe` with `pt-[env(safe-area-inset-top,0px)]`, `min-h-15`, `matchMedia` instead of `resize` listener, show compact wordmark when desktop sidebar collapsed, normalize trailing slashes, remove duplicated desktop `<nav>` links when sidebar open.
- `components/Sidebar.tsx` — 3-cluster category grouping (keeping all 9 real routes!), live Favorites count, Collections link, fix trailing slashes, avoid double-mounting duplicate content where possible, invoke `incrementToolVisit` / wire `Recently used`.
- `components/BottomNav.tsx` — add visible short labels, `min-h-11`, `Saved` (`/favorites/`), trailing slashes.
- `components/Footer.tsx` — trailing slashes, Categories + Resources + Legal columns, fix `KVLogo` box (`w-8 h-8`), safe-area bottom padding, remove unnecessary `z-content`.
- `components/ui/Breadcrumbs.tsx` — semantic `<ol>/<li>` with `aria-hidden` separators.
- *Checkpoint:* Playwright at `320/375/430/768/1440/1920`, drawer vertical scroll, bottom-nav overlap check, trailing-slash link check.

### Phase 4 — Global Search, Overlays & A11y Fixes (6 files)
- `components/ui/search/SearchManager.tsx` — ignore `SELECT`/`contentEditable` on `/`, respect `?q=` URL parameter cleanly.
- `components/ui/search/SearchOverlay.tsx` — move `Escape` to dialog root, populate zero-state from `ALL_TOOLS.filter(t => t.popular)` on first visit, fix `aria-expanded`/`aria-controls`/live result count, clean up `setTimeout`, mobile notch padding, `type="search"` + `enterKeyHint="search"`, fix `F11` shortcut footer hint, replace `text-brand-primary` → `text-accent-text`.
- `components/ui/search/SearchResults.tsx` — remove `overflow-hidden` clipping, fix `VirtualList` `role="option"` DOM ownership + `scrollIntoView`, add `focus-visible` rings, fix `<24px` `Clear recent`, always show remove `X` on `<md` with descriptive `aria-label`, replace `bg-surface-hover`/`text-red-500`.
- `components/ui/search/SearchResultItem.tsx` — fix `/gi` `regex.test()` bug, replace `text-brand-primary` → `text-accent-text`.
- `src/lib/search/buildIndex.ts` + `src/lib/search/synonyms.ts` — expand multi-word phrases before tokenizing, align token length filter.
- `src/lib/search/systemActions.ts` — fix `"Open Workbench"` → `/workbench/` via router, route `"Toggle Theme"` through `useSettingsStore` + shared theme helper.
- *Sub-batch 4B (Modals & Banners, 6 files):* `components/ui/EmptyState.tsx` (forward dropped files + `focus-visible` + consolidate `system/EmptyState.tsx`), `QRModal.tsx`, `FeedbackModal.tsx` (associated label, `text-base`, `bg-surface-elevated`), `ClipboardFallbackModal.tsx`, `RecoveryBanner.tsx`, `PWARegistration.tsx` (focus trap + `Escape`), `AriaLiveAnnouncer.tsx` (2 static nodes), `ToolMoreMenu.tsx` (`z-dropdown`, Arrow keys, fix `#documentation`).
- *Checkpoint:* Full keyboard-only search flow, Escape from any focused child, screen-reader tree snapshot, `better-accessibility` re-audit.

### Phase 5 — Homepage Redesign (Server-First) & Discovery Hubs (6 files)
- `app/HomeHero.tsx` — dynamic `TOOL_COUNT`, pure CSS entrance, optional quick-launch task links, accurate search placeholder.
- `app/HomeClient.tsx` — remove nested `<MotionConfig>`, fix `"Most-used across all users"`, remove category-wide `"AI"` badge, replace 17 emojis with `lucide-react` icons, fix `CURATED_SUGGESTIONS`, add `"Recently added"` & `"How KaruviLab works & teaches"` sections, replace `bg-surface-2` / `hide-scrollbar`, reserve/slim returning-user row, split static sections into Server Components.
- `app/all-tools/AllToolsClientWrapper.tsx` + `app/all-tools/AllToolsClient.tsx` + `app/all-tools/page.tsx` — remove `ssr: false` (SSR tool links!), dynamic `TOOL_COUNT`, add hydration guard for `favorites`, fix `hide-scrollbar`, real `popularTools` sort.
- `app/favorites/FavoritesClient.tsx` — remove stale `"future releases"` notice, trailing slash, reorder `CURATED_SUGGESTIONS`, link Collections directly.
- *Sub-batch 5B (Tool Shell & Category Hubs, batches of 5–6 files):* `ClientToolShell.tsx` (inline `<PrivacyBadge>`/`<NetworkBadge>` above fold, call `recordRecentTool(id)` & `incrementToolVisit(id)`, link `"Browse all"` → `/[category]/`, render curated `relatedTools` visibly), `ToolCard.tsx` (`min-w-0 max-w-full`, 320px layout, human `category.label`, `text-danger`), `OfflineSyncIndicator.tsx` (use `networkMode`, `z-popover`), category hubs (render `subCategory` groups, add compact filter bar, fix overstated descriptions).
- *Checkpoint:* SSR HTML link check (`curl` on `/all-tools/` and `/`), visual screenshots at all 6 viewports, zero CLS from returning-user state.

### Phase 6 — Bundle Optimization, Settings Fixes & Orphan Cleanup (6 files)
- Split `src/registry/categories.ts` (~1 KB) & `src/registry/network-tools.ts` (<1 KB); dynamically import `core-registry.ts` inside `SearchOverlay` on open/idle.
- `scripts/check-bundle-budgets.mjs` — measure App Router `rootMainFiles` + route chunks accurately.
- `app/settings/sections/HistorySection.tsx` — fix **`//`** double-slash link, `aria-label`, `min-w-11 min-h-11`.
- `app/settings/sections/PrivacySection.tsx` + `HelpSection.tsx` + `DeveloperSection.tsx` — include IndexedDB in Export/Import, align local-vs-network copy, replace `Worker` in `DeveloperSection` (`KL-10`), add `AbortSignal` (`KL-05`).
- `src/theme/constants.ts`, `shadows.ts`, `radius.ts`, `src/lib/utils.ts` (`extendTailwindMerge`), `tailwind.config.ts`.
- Delete confirmed orphans (`app/HomeServer.tsx`, `components/ClientLayout.tsx`, `components/layout/Backdrop.tsx`, `public/manifest.tmp.json`, consolidate `system/EmptyState.tsx` & wire or remove `GlobalDragDrop`/`ContextualActionBar`).
- *Checkpoint:* Compare real App Router JS gzipped budgets before vs after; verify zero broken imports.

### Phase 7 — SEO, Redirects, Config & Rules Alignment (5–6 files)
- `src/lib/seo.tsx` + `app/metadata.ts` — eliminate double title suffix (`<Tool> – KV | KaruviLab`), trailing slashes on `WebSite.url`/`Organization.url`, fix `getApplicationCategory` for non-finance calculators, add 1200×630 OG image fallback for tool pages, decide `?q=` vs `SearchAction`.
- `next.config.mjs` — fix `/workbench/:path*` COEP header match, add single-hop redirect `/text/grammar-checker/` → `/utilities/grammar-checker/` and canonicalize duplicate `compress`/`image-compress` (after confirming which implementation is superior).
- `app/sitemap.ts` — remove `/settings/`, drop dead ternary, verify break-time `0.5` priority.
- `components/ui/Icons.tsx` — type maps as `Record<string, LucideIcon>` (remove 5× `P-13`), fix stale keys (`standard-calculator`, `lock-unlock`).
- `app/workbench/WorkbenchClient.tsx` — `100dvh` mobile height clearing `BottomNav`, `min-w-11 min-h-11` tab buttons.
- *(Human-approved separately)* Reconcile `public/ads.txt` vs legal/policy copy (`app/privacy`, `app/cookies`, `app/about`, `app/affiliate-disclosure`, `app/contact`), `src/lib/email.ts`, `app/api/contact/route.ts`, `Turnstile.tsx`, `src/content/blog/articles.ts`, and `.agents/rules/ui-design-zindex.md` + `seo-a11y-workflow.md`.

---

## 12. Testing & Verification Plan

### 12.1 Automated Pre-Merge Gates (`GEMINI.md` §20.1)
```bash
npm run typecheck    # Zero TypeScript errors
npm run lint         # Zero ESLint warnings/errors
npm run test         # All Vitest unit/integration tests pass
npm run build        # Clean production build (+ updated generate-registries.mjs)
node scripts/check-bundle-budgets.mjs  # After Phase 6 fix: App Router chunks verified
```

### 12.2 Playwright End-to-End & Visual Regression Plan (Once Approved / Permitted)
Test against a **fresh production build** (`npm run build && npx next start -H 127.0.0.1 -p 3111`), never mocked HTML:
1. **Viewport matrix (`320×740`, `375×812`, `430×932`, `768×1024`, `1440×900`, `1920×1080`):**
   - Assert `document.documentElement.scrollWidth <= window.innerWidth` (zero horizontal overflow).
   - Capture before/after screenshots (dark, light, and **dark + high-contrast**!).
   - Verify sticky `CategoryChips` actually sticks inside `MainLayout` during scroll.
   - Verify `BottomNav` never obscures interactive footer/Workbench controls.
   - Verify `ToolCard` readability & truncation at `320px` and `375px`.
2. **Navigation & Link Health:**
   - Crawl every `<a href>` on `/`, Header, Sidebar, BottomNav, Footer, `/all-tools/`, `/favorites/`, and sample category/tool pages: assert HTTP `200`, **zero 404/500**, zero multi-hop redirects, and direct trailing-slash URLs.
   - Test `MobileSidebar` real touch scroll (`page.touchscreen` / mobile context) and drawer focus trap/restore.
   - Test `/workbench/` iframe loading (check COEP/X-Frame-Options headers on `/workbench/`).
   - Test `HistorySection` calculator link resolves to single-slash `/calculators/.../`.
   - Test `ToolMoreMenu` `"Help & Docs"` lands on valid route/anchor.
3. **Search & Discovery Flows:**
   - Open search via `⌘K`, `/`, Hero button, Sidebar button, and Mobile BottomNav.
   - Confirm blank zero-state shows popular starter tools for a fresh profile.
   - Search `"json formatter"` → assert exact #1, highlight marks BOTH tokens, Enter opens `/developer-tools/json-formatter/`.
   - Search `"json"` (10+ results) → assert internal scrolling works, ArrowDown scrolls active option into view, `aria-activedescendant` points to mounted DOM element.
   - Press `Escape` while focused on Paste/Cancel/result → closes & restores focus to trigger.
   - Confirm `/` inside Tiptap/Monaco/`<select>` does NOT open Search.
   - Paste JWT, JSON, SWIFT/BIC, and Hex into `HomeDetectorPreview` → verify valid target links.
   - Visit `/?q=pdf` → confirm query handled.
   - Verify `Recently used` populates after opening tools and reloading.
4. **Accessibility & Motion Checks:**
   - Full Tab-order walk (verify skip link is #1, visible above overlays, `scroll-padding-top` prevents sticky-header occlusion on every stop).
   - Automated `axe` check (if approved/available) or computed contrast checks for light, dark, and dark+high-contrast (`>=4.5:1` text, `>=3:1` UI borders).
   - Verify every interactive control meets `>=24×24px` (WCAG 2.5.8) and target `>=44×44px` (`§12.6`), zero missing `aria-label`s, zero `role="listbox"` orphan divs.
   - Test `reducedMotion: 'reduce'` AND in-app `reduceMotion: true` — confirm zero transforms/infinite spins/accordion heights run.
   - Verify `document.fonts` loads `Geist` and `DM Serif Display` cleanly, zero console errors/warnings, zero failed network/CSP requests.
5. **Performance & SEO Checks:**
   - Record before/after LCP, CLS (<0.1), INP (<200ms), initial JS/CSS transfer sizes on `/`, `/about/`, `/all-tools/`.
   - `curl -s http://127.0.0.1:3111/all-tools/` → verify all 216 tool `<a href>` links appear in raw SSR HTML.
   - Inspect `<title>`, `<link rel="canonical">`, JSON-LD, and `sitemap.xml` (verify break-time tools = `0.5`, zero duplicate titles/suffixes, trailing slashes).
   - `curl -L -v` against production/staging for all 33 redirects + `/text/grammar-checker/`.

---

## 13. Verified Playwright Runtime Results (2026-12-25)

All measurements below were collected directly from headless Chromium (`/usr/bin/chromium`, Playwright) against the existing `.next` build served read-only on `127.0.0.1:3111` / `127.0.0.1:3112`. Zero source files were modified. Screenshots and `report.json` reside in the session scratch directory (`.../scratch/pw-audit/`).

### 13.1 Viewport Matrix & Layout Metrics (`/`)

| Viewport | `scrollWidth` / `innerWidth` | Overflow | Header | Sidebar | Main | BottomNav | DOM Nodes | Missing Name | `<24px` | `<44px` | Truncated `<h3>` Count |
|----------|-----------------------------:|---------:|-------:|--------:|-----:|----------:|----------:|-------------:|--------:|--------:|-----------------------:|
| `320×740` | `320 / 320` | **0px** | 60px | 0px | 320px | 62px | 1254 | 0 | 1 *(skip link)* | 1 *(About `w:39`)* | 0 *(measured w/o `line-clamp`)*† |
| `375×812` | `375 / 375` | **0px** | 60px | 0px | 375px | 62px | 1254 | 0 | 1 *(skip link)* | 1 | 0† *(visual check shows heavy ellipsis!)* |
| `430×932` | `430 / 430` | **0px** | 60px | 0px | 430px | 62px | 1256 | 0 | 1 *(skip link)* | 1 | 0† |
| `768×1024` | `768 / 768` | **0px** | 72px | **280px (36.5%!)** | **488px** | 0px | 1255 | 0 | 1 *(skip link)* | 1 | **11 of 15 tool cards** |
| `1440×900` | `1440 / 1440` | **0px** | 72px | 280px | 1160px | 0px | 1254 | 0 | — | — | 0† *(3 Popular cards truncate visually)* |
| `1920×1080` | `1920 / 1920` | **0px** | 72px | 280px | 1640px | 0px | 1252 | 0 | 1 *(skip link)* | 1 | 0† |

> †Note: `scrollWidth > clientWidth` misses CSS `line-clamp` ellipsis clipping; visual inspection of `home-375x812-full.png` and `home-1440x900-full.png` confirms severe visible truncation (`AI Document...`, `Background...`, `AI Face Blur &...`, `Fake Data...`, `Image Upscaler (2x / ...`, `Currency...`, `QR Code...`, `Reaction Time...`).

### 13.2 Console, Network, Fonts & Baseline Performance (`1440×900`)
- **Console errors:** `0` | **Console warnings:** `0` | **Uncaught `pageerror`s:** `0` | **Failed requests (≥400):** `0`
- **Loaded fonts (`document.fonts`):** `Geist (100 900)`, `DM Serif Display (400)`
- **Baseline Core Web Vitals (localhost production build, unthrottled):**
  - **LCP:** `1062ms` (`h1: Browser tools for files, code, PDFs, and imag`)
  - **CLS:** **`0.0003`** (single shift at `1928ms`)
  - **TTFB:** `32ms` | **DCL:** `473ms` | **Load:** `1226ms`
  - **Transfer sizes:** JS `366.4 KB` transfer / **`1144.5 KB` decoded** (29 scripts) · CSS `37.0 KB` transfer / **`269.9 KB` decoded** (2 files) · Fonts `46.6 KB` (2 files) · Total `515.3 KB`.
- **Homepage SEO metadata live:** `title`: `"KaruviLab — Browser Tools for Files, PDFs, Code, and Images"`, `canonical`: `"https://karuvilab.com/"`, `metaDescLen`: `142`, `jsonLdCount`: `3`, `has215: true`, `has216: false`.
- **Landmarks:** `1 <header>`, `1 <main>`, `1 <aside>`, `1 <footer>`, `6 <nav>` (`"Main navigation"` ×2 — mobile + desktop sidebar double-mounted, `"Header navigation"`, `"Site navigation"`, `"Legal links"`, `"Mobile navigation"`).

### 13.3 Static Hypotheses Confirmed vs Overturned by Real Browser Execution

| Hypothesis from Static Audit | Runtime Evidence | Verdict |
|------------------------------|------------------|---------|
| `.high-contrast` dark mode renders `#000` on `#090D16` (`1.08:1`) | `contrastVars.darkHighContrast`: `--bg: "#090d16"`, `--text: "#f8fafc"`, `--border: "#2a3447"` (and `lightHighContrast` identical to `light`!). **Cause:** `.high-contrast` sits inside `@layer base`, losing to unlayered `:root[data-theme=...]` | **OVERTURNED** *(complete no-op in both themes — still a High bug!)* |
| Dark `--warning`/`--danger` not overridden | `contrastVars.dark`: `--warning: "#b45309"`, `--danger: "#b91c1c"` | **CONFIRMED (Critical)** |
| `overflow-x-hidden` on `MainLayout` breaks sticky `CategoryChips` | `mainOverflow: { x: "hidden", y: "auto" }`, `wrapperOverflow: { x: "hidden", y: "auto" }`; scrolling `950px` moved bar from `topBefore: 497` → `topAfter: -453` (`497 - 950 = -453`) | **CONFIRMED (High)** |
| Missing `scroll-padding-top` (WCAG 2.4.11) | `scrollPaddingTop: "auto"`; Tab stops 1–3 (`Skip to content` `z: 100`, `KaruviLab home`, `Close sidebar`) sit at `y: 14–16` | **CONFIRMED (High)** |
| `reducedMotion: 'reduce'` still animates | `reducedMotion.anims`: `[{ name: "ping", state: "running" }]` (`OfflineSyncIndicator`) | **CONFIRMED (High)** |
| `MobileSidebar` `touch-none` blocks vertical scroll | `panelTouchAction: "pan-y"` (Framer Motion injects inline `pan-y` for `drag="x"`!), `scrollerClientH: 684`, `scrollerScrollH: 1088` | **REFINED** *(inline `pan-y` overrides class in Chromium; still verify real iOS/Android touch + `domMax`)* |
| Detector fails on `SWIFT/BIC` & `Hex`, works on `JWT` | `DEUTDEFF` → `"No match — Format not recognized"`; `48 65 6C 6C 6F...` → `"No match"`; `JWT` → `"JWT token 99% confidence JWT Decoder"` | **CONFIRMED (High)** |
| Search zero-state blank on first visit | `1440-search-empty.png` shows empty search box + footer hints only | **CONFIRMED (High)** |
| Search `VirtualList` + `overflow-hidden` breaks scroll & active option | `listOverflowY: "hidden"`, `listClientH: 610`, `listScrollH: 1936`, `innerClientH: 1920`, `innerScrollH: 1934`, `directChildren: ["div[role=null]"]`; after `ArrowDown`×10, `activeId: "search-result-9"` has **`inViewport: false`** (`[737, 815]` vs list `[153, 763]`) | **CONFIRMED (High)** |
| Search `"json formatter"` returns noisy ranking & low-contrast highlight | Returned **30 results** (incl. `Banking Tools`, `Base64`, `Box Shadow Generator` on `375-search.png` + `Csv To Json` raw casing); `#2563EB` highlight visibly low-contrast on dark surface in both `1440` and `375` | **CONFIRMED (High)** |
| Search `Escape` handling issue | `desktopSearch.escOnInputClosed: false` after `ArrowDown`×10 (repro & fix during Phase 4 implementation) | **NEW RUNTIME FINDING (High)** |
| `getRecentTools()` never populates | After visiting `/developer-tools/json-formatter/` and returning to `/`: `hasRecentlyUsed: false`, `hasContinueWorking: false` | **CONFIRMED (High)** |
| `/all-tools/` hides all 216 tool links from SSR HTML | HTTP `200`, `bodyLen: 95356`, **`toolHrefMatches: 0`**; live page also hits `4736` DOM nodes & `"215"` text | **CONFIRMED (High)** |
| Missing trailing slashes cause redirect hops | All 10 non-slash core links (`/all-tools`, `/workbench`, `/settings`, `/favorites`, `/help`, `/about`, `/privacy`, `/terms`, `/cookies`, `/affiliate-disclosure`) returned **`308`** | **CONFIRMED (Medium)** |
| Missing category hubs & duplicate route | `/file-tools/` → **`404`**, `/text/` → **`404`**, `/text/grammar-checker/` → **`200`** with non-self canonical `https://karuvilab.com/utilities/grammar-checker/` | **CONFIRMED (High)** |
| `next.config.mjs` COEP `/workbench` vs `/workbench/` | On `next start`, **`/workbench/`** returned `coep: "unsafe-none"`, `xfo: "SAMEORIGIN"`, `coop: "same-origin"` (matched cleanly; `/workbench` `308`s) | **REFINED** *(works on `next start` `3112`; wildcard still cleaner)* |
| Double `<title>` suffix | `/developer-tools/json-formatter/` → `"JSON Formatter – KV \| KaruviLab"`, `/favorites/` → `"Favorites – KV \| KaruviLab"`, `/all-tools/` → `"All browser tools — KaruviLab \| KaruviLab"` | **CONFIRMED (High)** |
| Sitemap break-time priority & `/settings/` | `locCount: 258`, **`snakeGamePriority: "0.8"`**, `devHubPriority: "0.9"`, **`includesSettings: true`** | **CONFIRMED (High)** |

### 13.4 Visual Critique from Captured Screenshots (22 PNGs Inspected)
- **What looks strong:** Light & dark `1440×900` / `1920×1080` hero, Cobalt Blue CTA, crisp `Geist` / `DM Serif Display` wordmark, flat tonal cards, and empty `/workbench/` look clean and trustworthy — genuinely anti-slop developer-tool craft.
- **Concrete visual defects seen in pixels:**
  1. **Tablet `768×1024` is severely cramped** (`home-768x1024-top.png`): `280px` sidebar leaves `488px` (`36.5%` chrome!), fitting only `2.2` category chips and truncating **11/15** card titles. **Add to Phase 3:** collapse desktop sidebar by default below `lg` (`1024px`) or shrink tablet rail!
  2. **Heavy `ToolCard` title truncation on `375px` & `1440px`** (`home-375x812-full.png`, `home-1440x900-full.png`, `route-all-tools-1440.png`): `AI Document...`, `AI Face Blur & Privacy...`, `Image Upscaler (2x / ...`, `Compound Interest...`, `Currency...`, `QR Code...`, `Reaction Time...`, `Bmi Calculator` (casing bug!), plus raw category pills (`"Pdf"`, `"Break-Time"`).
  3. **Clashing typography across routes:** `Home` / `All tools` use calm sentence-case `font-medium`, while `Favorites` (`BROWSE ALL TOOLS`, `RECOMMENDED TOOLS`, black `<h1>`), `Developer Tools` (`ANALYZERS & VIEWERS`, `CONVERTERS` in blue ALL-CAPS), and `JSON Formatter` (`SOURCE JSON`, `INDENTATION`, `TRANSFORM`, `PRO TIP`) retain an older bold/ALL-CAPS style.
  4. **Misleading online status pill:** `Cached` with an orange dot + crossed-out WiFi icon appears on **online** desktop & mobile headers, resembling an offline/error warning.
  5. **Floating `BottomNav` covers content on mobile scroll** (`home-320x740-top.png`, `home-375x812-full.png`, `route-developer-tools-375.png`, `route-json-formatter-375.png` — sits directly over `Input Data` textarea and category cards at scroll).
  6. **Sparse `Footer` on `1440px`** (`home-1440x900-full.png`): huge empty middle gap between brand (left) and 4 links (right); zero category hubs or Blog.
  7. **`1920×1080` `CategoryChips` clips `Media Tools` chip** behind the sliders filter button even on a 1920px wide screen.
  8. **Header ↔ Sidebar casing mismatch:** Header says `"All tools"` while Sidebar says `"All Tools"`.
  9. **Search overlay (`1440-search-json-broad.png`, `375-search.png`):** Row #10 (`Csv To Json` / `Banking Tools` / `Box Shadow Generator`) clips directly behind the bottom `ESC CLOSE` bar; `JSON Formatter` highlight blue (`#2563EB`) looks visibly dim on dark surface.
  10. **`/all-tools/` `"Popular first"` sort is alphabetical** (`Calculator`, `Age Calculator`, `Bmi Calculator`, `CAGR Calculator`, `Compound Interest...`).

### 13.5 Updated Priority Note for Phase 1 & Phase 3
- **Phase 1:** Move `.high-contrast` rules **outside** `@layer base` (with compound selector `:root[data-theme="dark"].high-contrast, html.dark.high-contrast`) so they actually override unlayered theme variables!
- **Phase 3:** Default-collapse desktop sidebar below `lg` (`1024px`) so `768×1024` tablets stop losing `36.5%` width to chrome.
- **Phase 4:** Diagnose & fix `escOnInputClosed: false` in `SearchOverlay` (and tighten `"json formatter"` relevance scoring + clip/scroll).
- **Phase 5:** Fix `"Bmi Calculator"` title casing, `"All tools"`/`"All Tools"` casing, and `OfflineSyncIndicator` crossed-wifi icon when online (`Cached` → calmer neutral `"Ready offline"` / check-cloud icon).

---

## Stop & Await Approval

No application source files, global configuration, or packages were modified. Please confirm:
1. Whether you would like me to **re-run the Playwright browser inspection** (to capture baseline before-screenshots and verify rendered viewports at `320/375/430/768/1440/1920` before editing code), and
2. Which phases from §11 you approve to execute (recommended starting point: **Phase 1 + Phase 2** after capturing baseline screenshots).
