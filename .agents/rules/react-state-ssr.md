---
trigger: glob
globs: "**/app/**/*.tsx, **/components/**/*.tsx, **/src/store/**, **/src/features/**, **/src/hooks/**"
description: "KaruviLab React 19, Zustand atomic selector rules, KL-07 3-file SSR policy, RSC rules, IndexedDB state persistence, and ErrorBoundary isolation."
---

# React, State Management, Error Isolation & SSR Policy

## 5. React & Reactivity Standards

### 5.1 Zustand Rules
- **Atomic selectors only:** `const field = useStore(s => s.field)`
- **Never:** `const { field1, field2 } = useStore()` — this re-renders on any store change
- Use `useShallow` when selecting objects/arrays: `useStore(useShallow(s => s.obj))`
- Use module-level `EMPTY_ARRAY = []` and `EMPTY_OBJECT = {}` as stable fallbacks
- Tool-specific stores must remain **isolated** — never share raw state between tools

### 5.2 React Rules
- `setState` must never be called during render
- All handlers passed to children must be wrapped in `useCallback`
- Expensive computations must be wrapped in `useMemo`
- Every `useEffect` that subscribes to timers, listeners, or workers **must** return a cleanup function
- `exhaustive-deps` warnings are never suppressed — fix the root cause
- Use `React.memo` for repeated list items with stable props
- Never pass inline objects/arrays as props: `style={{ color: 'red' }}` → extract to a constant or token

### 5.3 Rendering Performance
- Framer Motion `layout` animations only when structurally necessary; prefer `opacity`/`transform`
- No cascade re-renders from global state changes — profile with React DevTools before merging
- Tool switch re-render budget: **<100ms**
- Sidebar interactions: **60fps** sustained

### 5.4 SSR Policy (KL-07)

Any tool using browser-only APIs (Canvas, Web Workers, BarcodeDetector, IndexedDB), heavy libraries (Monaco, PDF.js), or direct DOM manipulation **MUST** use `ssr: false`.

**Required pattern — 3-file structure:**

```typescript
// ToolClientWrapper.tsx — "use client" boundary
"use client";
import dynamic from 'next/dynamic';
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const ToolClient = dynamic(
  () => import('./ToolClient'),
  { ssr: false, loading: () => <ToolSkeleton /> }
);

export default function ToolClientWrapper() {
  return <ToolClient />;
}
```

```typescript
// page.tsx — Server Component, owns metadata
import type { Metadata } from 'next';
import { ToolShell } from '@/components/ui/ToolShell';
import ToolClientWrapper from './ToolClientWrapper';

export const metadata: Metadata = { /* ... */ };

export default function Page() {
  return (
    <ToolShell>
      <ToolClientWrapper />
    </ToolShell>
  );
}
```

```typescript
// ToolClient.tsx — All interactive logic lives here
"use client";
// ... full tool implementation
```

---

## 14. State Management Architecture

### 14.1 Global Stores (cross-tool use only)
- Settings (theme, font scale, preferences)
- Favorites
- Workflow state
- Session persistence

### 14.2 Tool-Specific Stores
- Must remain **isolated** per tool
- Never expose raw tool state to other tools
- Located in `src/features/[tool-id]/store.ts`, not `src/store/`

### 14.3 Persistence Rules
- **IndexedDB via `idb`** is the only persistence layer
- All persisted Zustand stores must define explicit `version` + migration functions
- **Never persist:** `Blob`, `File`, raw `ArrayBuffer`, transient worker state
- IndexedDB writes must be **debounced** when triggered by rapid UI events (e.g., slider input)
- Large binary payloads must never be duplicated across persistence layers
- Expired cache entries must support cleanup via version migration

---

## 16. Error Isolation Standards

- Every tool route must have an `<ErrorBoundary>` with a Retry action (KL-08)
- Worker failures must surface user-safe messages — never raw error objects
- No raw stack traces shown to users in production
- Failed batch items must not terminate the entire queue
- All errors must be logged to `src/lib/logger.ts` with context (tool ID, action, timestamp)

---

## 17. React Server Component Rules

- Server Components must **never** import browser APIs
- `"use client"` only when interactivity is genuinely required — avoid unnecessary client boundaries
- Heavy UI islands must be dynamically imported
- Server Components own data loading whenever network access is required
- `page.tsx` must always remain a Server Component (required for `metadata` export)
