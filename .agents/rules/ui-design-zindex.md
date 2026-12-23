---
trigger: glob
globs: "**/app/**/*.tsx, **/components/**/*.tsx, **/src/theme/**, **/src/features/**/*.tsx, **/app/globals.css, **/tailwind.config.ts"
description: "KaruviLab design tokens, border radius, color/motion tokens, UI/UX quality standards, 320px responsive containment rules, and the Z-Index SOP."
---

# UI, Design System, Motion & Z-Index Standards

## 3. Design System & Tokens

### 3.1 Branding
- **Logo:** Circular brand mark, Indigo-to-Blue gradient
- **Wordmark:** DM Serif Display, weight 800

### 3.2 Border Radius Tokens
| Token | Value | Usage |
|-------|-------|-------|
| `rounded-full` | 9999px | Chips, badges, toggle pills, avatars |
| `rounded-6xl` | 48px | Ultra-large hero containers, main app entry wrappers |
| `rounded-5xl` | 40px | Large section containers, landing section blocks |
| `rounded-4xl` | 32px | Bottom sheet top corners, edge-to-edge containers |
| `rounded-3xl` | 28px | Hero cards, large feature cards, modals |
| `rounded-2xl` | 24px | Primary tool cards, large dialogs |
| `rounded-xl` | 20px | Primary buttons, main input fields |
| `rounded-lg` | 16px | Secondary buttons, standard dropdowns, menus |
| `rounded-md` | 12px | Nested card items, secondary utility buttons |
| `rounded-sm` | 8px | Checkboxes, tooltips, small indicators |
| `rounded-xs` | 4px | Hairline dividers, micro-elements |

> ⚠️ Arbitrary values like `rounded-[18px]` are **forbidden**. Use only the tokens above.
> Every component must follow the Parent-Child Radius Rule: $\text{Radius}_{\text{child}} = \text{Radius}_{\text{parent}} - \text{Padding}_{\text{parent}}$.

### 3.3 Color Tokens
| Token | Value | Usage |
|-------|-------|-------|
| `--kv-primary` | `#4F46E5` | Primary actions, accents |
| `--kv-surface` | `#0F172A` | Dark background |
| `--kv-border` | `#1E293B` | Borders, dividers |
| `--kv-surface-2` | `#1E293B` | Elevated surface |
| `--kv-text` | `#F8FAFC` | Primary text (dark mode) |
| `--kv-text-muted` | `#94A3B8` | Secondary text |

### 3.4 Motion Tokens
- **Easing:** `ease-expo` → cubic-bezier(0.16, 1, 0.3, 1)
- **Max duration:** 400ms
- **Transition properties allowed:** `transform`, `opacity` only
- **Forbidden properties:** `width`, `height`, `box-shadow`, `filter` (except `backdrop-blur`)
- **Spring config:** `{ stiffness: 300, damping: 30 }`
- `prefers-reduced-motion` **must** disable all animations globally via `MotionConfig reducedMotion="user"`

---

## 12. UI/UX Quality Standards

### 12.1 Zero Dead Elements (Mandatory Audit)
- Every button, icon, link, toggle, slider, and menu item must perform a functional action
- Elements that appear interactive but do nothing are a **BLOCKER**
- All tool pages must pass the **Dead Element Strike audit** before merging

### 12.2 Micro-interactions
| Interaction | Spec |
|-------------|------|
| Hover (desktop) | Subtle lift 1–2px, shadow elevation, or border accent. Duration <200ms |
| Active/press | Scale to `0.98` with spring feedback |
| Touch feedback | Ripple or scale on primary actions and FABs |
| Loading | Shimmer skeletons matching content dimensions — no blank screens |
| View transitions | Framer Motion springs: `{ stiffness: 300, damping: 30 }` |

### 12.3 Empty States
- Every tool must show a friendly empty state with a clear CTA in its initial state
- Use shared `<EmptyState>` component — no blank canvases

### 12.4 Error & Recovery UX
- All errors must show human-friendly messages with a Retry action (`<RecoveryBanner>`)
- No raw stack traces, no "Unhandled Error" messages shown to users
- Silent failures are **forbidden**

### 12.5 Status Communication
- Use `<StatusBadge>` for all processing states: `Queued | Processing | Complete | Error`
- All status changes announced via `aria-live` regions

### 12.6 Mobile-First Ergonomics
- Touch targets ≥44×44px
- Bottom nav must respect safe-area insets: `pb-[env(safe-area-inset-bottom)]`
- FAB placed `bottom-24` on mobile to avoid overlap
- No horizontal overflow at 320px — test on every new tool
- **Responsive Padding Rule**: Never use static large paddings (e.g., `p-6`, `p-8`, `p-12`) on structural or layout wrappers. Always use fluid responsive spacing (`p-3.5 sm:p-6`, `p-4 sm:p-8`) to prevent layout crushing, horizontal scrolling, and CLS on narrow mobile viewports.
- **Grid Overflow Containment Rule**: All CSS Grid layouts and flex children must include `min-w-0 max-w-full` on both grid containers and items. Without `min-w-0`, CSS Grid items default to `min-width: auto`, which causes long strings, numbers, or unshrinkable content to push layout borders off the screen on 320px–375px viewports.
- **Table Containment Rule**: Tables rendered inside metric cards or workspace panels must be wrapped in `<div className="overflow-x-auto w-full max-w-full min-w-0">` with `truncate` or `whitespace-nowrap` on headers/cells to ensure graceful horizontal scroll without blowing out parent card containers.

### 12.7 Privacy Transparency
- File-processing tools must display `<PrivacyBadge>`: "Processed entirely in your browser"
- Currency Converter must show data freshness: live / cached / stale with timestamp
- No tool may access camera/microphone without explicit permission + clear messaging

---

## 18. Motion Standards

**Allowed animated CSS properties:**
- `transform` (translate, scale, rotate)
- `opacity`

**Forbidden animated properties:**
- `width`, `height` → use `scale` or layout animations
- `box-shadow` → use static tonal elevation tokens
- `filter` → except subtle `backdrop-blur` on capable devices

**Rules:**
- Always respect `prefers-reduced-motion` — `MotionConfig reducedMotion="user"` set globally
- `layout` animations only where structurally required
- Max animation duration: **400ms**
- Spring config: `{ stiffness: 300, damping: 30 }`

---

## 26. Z-Index SOP — Preventing Layout Overlap Regressions

> **This rule exists because sidebar/modal overlap bugs regressed 10+ times.** Root cause: two parallel z-index scales with contradictory values. This SOP permanently eliminates that class of bug.

### 26.1 Single Source of Truth

**`src/theme/zindex.ts` is the ONLY place z-index values may be defined.**

- The `app/globals.css` `@theme` section contains CSS custom properties (`--z-*`) that **must mirror** `zindex.ts` exactly. Never change one without changing the other.
- `tailwind.config.ts` consumes `zindex.ts` via `zIndex: tokens.zIndex`, producing named Tailwind classes.
- Never define a new z-index value anywhere else in the codebase.

### 26.2 Canonical Z-Index Stack

| Token | Value | Use For |
|-------|-------|---------|
| `z-behind` | -10 | Decorative blobs, background pseudo-elements |
| `z-base` | 0 | Document flow (default) |
| `z-content` | 10 | Local stacking helpers inside a component |
| `z-above` | 20 | Slightly-elevated siblings (e.g. active chip) |
| `z-sidebar` | 30 | Desktop sidebar `<aside>`, sticky scroll-container headers |
| `z-header` | 40 | Page-level sticky `<header>` |
| `z-nav` | 60 | Fixed `<BottomNav>` (mobile only) |
| `z-backdrop` | 90 | Dark scrim **behind** a drawer/sidebar (not a modal) |
| `z-dropdown` | 100 | Dropdowns, tooltips, small absolute popovers |
| `z-modalBackdrop` | 400 | Scrim **behind** a full-screen modal/dialog |
| `z-modal` | 500 | Full-screen modals, drawers, search overlay, mobile sidebar panel |
| `z-popover` | 600 | Floating selects that must clear open modals |
| `z-toast` | 800 | Transient session-restored / info banners |
| `z-max` | 1000 | Always-on-top: Toasts, cookie consent |

### 26.3 Prohibited Patterns (enforced by P-19)

```tsx
// ❌ FORBIDDEN — raw numeric class
<div className="fixed inset-0 z-50">...</div>

// ✅ REQUIRED — named design token
<div className="fixed inset-0 z-modal">...</div>
```

The following raw classes are **banned** in production code:
`z-0`, `z-10`, `z-20`, `z-30`, `z-40`, `z-50`, `z-60`, `z-70`, `z-80`, `z-90`, `z-100`

### 26.4 Adding a New Layer

1. Open `src/theme/zindex.ts`
2. Insert the new token with a value that fits logically between existing layers
3. Add the matching `--z-{name}` entry to `app/globals.css` `@theme` section with the same value
4. Use the named class (`z-{token-name}`) in your component
5. Document it in the table in Section 26.2 of this file

### 26.5 Checklist Before Every Push

> Run this mental checklist any time you touch layout, modals, sidebars, or any `fixed`/`sticky` positioned element:

- [ ] Does every new `z-` class use a **named token** from `zindex.ts`?
- [ ] Does anything `fixed` or `sticky` have a z-index? If yes, is it in the stack above?
- [ ] Are `z-backdrop` (90) and `z-modalBackdrop` (400) used correctly? Backdrop = behind drawer; ModalBackdrop = behind full-screen dialog.
- [ ] Is the mobile `BottomNav` (`z-nav=60`) covered by any fixed element that should appear above it?
- [ ] Does any component create an **unexpected stacking context** (e.g., `transform`, `filter`, `will-change`, `isolation: isolate`) that could trap descendant z-indexes?
- [ ] Are `globals.css` CSS custom property values still in sync with `zindex.ts`?

### 26.6 Stacking Context Gotchas

These CSS properties **create a new stacking context**, which means child `z-index` values become relative to that element, not the document root:
- `transform` (any non-none value)
- `filter` (any non-none value)
- `will-change: transform`
- `opacity` < 1
- `isolation: isolate`
- `position: fixed` or `position: sticky`
- `mix-blend-mode`

**Rule:** Never apply `transform`, `filter`, or `will-change` to the `<Sidebar>`, `<Header>`, `<BottomNav>`, or any layout scaffolding component. These properties can trap child z-indexes and cause modals/dropdowns inside them to be clipped at the wrong z level.

### 26.7 Component-to-Token Reference

| Component | File | Required Token |
|-----------|------|----------------|
| Desktop Sidebar `<aside>` | `Sidebar.tsx` | `z-sidebar` |
| Sticky `<header>` | `Header.tsx` | `z-header` |
| BottomNav `<nav>` | `BottomNav.tsx` | `z-nav` |
| Mobile sidebar scrim | `MobileSidebar.tsx` | `z-backdrop` |
| Mobile sidebar panel | `MobileSidebar.tsx` | `z-modal` |
| SearchOverlay | `SearchOverlay.tsx` | `z-modal` |
| Any Modal backdrop/scrim | any | `z-modalBackdrop` |
| Any Modal panel/content | any | `z-modal` |
| QRModal backdrop | `QRModal.tsx` | `z-modalBackdrop` |
| QRModal panel | `QRModal.tsx` | `z-modal` |
| Dropdown menus | `ShareButton`, `ToolMoreMenu` | `z-dropdown` |
| Toast container | `Toast.tsx` | `z-max` |
| Cookie consent | `CookieConsentBanner.tsx` | `z-max` |
| PWA install banner | `PWARegistration.tsx` | `z-max` |
| RecoveryBanner | `RecoveryBanner.tsx` | `z-modal` |
| SessionRestoredBanner | `SessionRestoredBanner.tsx` | `z-toast` |
| FocusModeWrapper overlay | `FocusModeWrapper.tsx` | `z-modal` |
