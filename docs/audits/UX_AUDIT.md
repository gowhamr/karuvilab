# KaruviLab UX Audit (Updated 2026-12-31)

## Audit Scope & Methodology
- **Baseline:** Live headless Chromium Playwright audit (`15` routes × `1440×900` desktop & `320×800` mobile), visual inspection of `13` screenshots, and targeted source reviews (`role="dialog"`, `useFocusTrap`, `KL-07`, `outline-none`, micro-text `<12px`, hardcoded counts).
- **Important Correction:** Earlier versions of this document claimed all modals implemented `useFocusTrap` and flagged already-fixed `BottomNav` / `QuickActionsDashboard` issues. That claim was incorrect; `11` dialogs lacked `useFocusTrap` prior to this remediation pass.

## Fixes Applied (2026-12-31)

### Shell & Mobile (`320px`)
- **`app/all-tools/AllToolsClient.tsx`**: Added `flex-wrap`, `min-w-0 flex-1`, and `shrink-0` to the sort + grid/list toolbar so the List view button is no longer clipped off at `320px`.
- **`components/layout/MobileSidebar.tsx`**: Rendered `{hasOpened || isOpen ? children : null}` so first-open mounts children synchronously before `useFocusTrap` executes (fixing container-`<div>` focus fallback).
- **`components/ui/ClientToolShell.tsx`**: Compacted mobile hero layout (inline `36px` icon beside H1, full-width badges/description below), capitalized `difficulty` badge, and raised mobile category breadcrumb link to `min-h-11`.
- **`components/Footer.tsx`**: Added `min-w-11` to workspace/resource/category links so short labels like `Blog` meet `44×44px`.

### Truthful AI UI & Dialog Accessibility
- **`components/system/DeveloperPanel.tsx`**: Replaced hardcoded/false AI diagnostics (`18.4 MB`, `4 Models`, hardcoded `"Cached"`) with live `AI_MODEL_REGISTRY` + `modelManager.getStorageMetrics()` data; added `useFocusTrap`; replaced sub-12px text and hardcoded color classes with `text-xs` and semantic tokens; raised interactive targets to `min-h-11`.
- **`components/ui/ai/ModelManagerDialog.tsx`**: Disabled `available: false` placeholder models (`MODNet`, `Real-ESRGAN 4x`, `YOLOv8 Face`) instead of offering failing `"Cache"` buttons; added `useFocusTrap`, `role="progressbar"`, `min-h-11`/`min-w-11` targets, `text-xs`, and semantic tokens.
- **`components/PWARegistration.tsx`**: Removed modal focus trapping from the non-modal corner install banner (`aria-modal="false"`), keeping Escape dismissal and focus restoration.
- **`components/ui/BatchQueue.tsx`**: Added `focus-visible:ring-2 focus-visible:ring-error` on the Clear Queue button.
- **9 remaining `role="dialog"` components**: Added `useFocusTrap` to `GifExtractorClient.tsx`, `HeicConverterClient.tsx`, `SnakeGameClient.tsx`, `WordGuessClient.tsx`, `src/features/command-cheat-sheet/index.tsx`, `MarkdownVisualEditor.tsx`, `DiagramTemplateGallery.tsx`, `MermaidModal.tsx`, and `SignatureModal.tsx`.

### Quiz & Copy Accuracy
- **`src/components/els/QuizWidget.tsx`**: Fixed silent drop of questions beyond `questions[0]` across `212` tool pages (`414` total `question:` entries) by adding Previous/Next navigation, question indicator, and score summary with Reset.
- **`app/metadata.ts` & `app/page.tsx`**: Replaced hardcoded `"216"` tool count with `TOOL_COUNT` from `src/shell-registry.ts`.
- **`src/registry/tools/ecdsa-sign.ts`**: Fixed casing `"Ecdsa Sign"` → `"ECDSA Sign"` and regenerated `core-registry.ts` and `shell-registry.ts`.
- **`app/(tools)/image-tools/bg-remover/ToolClient.tsx`**: Removed duplicate `<h1>` header card; synced `U²-NetP` size copy to `U2NETP_MODEL_MANIFEST.sizeMB` (`4.7 MB`) and fixed `RMBG 2.0` offline-cache copy; converted 5-column backdrop grid to wrapping `min-h-11` buttons with `focus-visible` rings.

### Micro-Text & Mobile Polish Cleanup
- Removed literal `text-[9px]`/`text-[10px]`/`text-[11px]` from `MetricCard.tsx`, `ToolSkeleton.tsx`, `BottomNav.tsx`, `StatBar.tsx` (also raised `StatBar` insight/goal triggers to `min-h-11`), `MarkdownEditor.tsx` (outline badge `9px` + snapshot labels), `PdfLayoutToolsClient.tsx` labels (`16`-up visual grid preview keeps `text-[10px]` intentionally inside tiny cell mockups), `TiffConverterClient.tsx`, `GlobalDragDrop.tsx`, `HeicConverterClient.tsx`, `EngineLoader.tsx`, `DeveloperSection.tsx`, `AirGapReceiverPanel.tsx`, `DuplicateFinderClient.tsx`, `SubnetCidrClient.tsx`, `FDCalculatorClient.tsx`, `BackendSelector.tsx`, `AirGapSenderPanel.tsx`, and `AudioStudioClient.tsx`.
- Stacked icon above label on `<380px` viewports in `ScreenMediaStudioClient.tsx` and `PdfLayoutToolsClient.tsx` 3-tab bars so `"Video → GIF"` and `"Interleave"` render without truncation at `320px`.
- Narrowed and softened the right fade gutter in `CategoryChips.tsx` (`w-6`, `from-bg to-transparent`).
- Note: `text-tiny` in `src/theme/typography.ts` maps to `0.8125rem` (`13px`), not sub-12px text.

## Remaining Open Items
- **Low-priority / intentional:** `PdfLayoutToolsClient.tsx:1076` keeps `text-[10px]` inside tiny `16`-up preview cells; markdown secondary panels (`FindBar.tsx`, `DocumentOutline.tsx`, `MarkdownPreview.tsx`, `Toolbar.tsx`, `DiagramTemplateGallery.tsx`) still contain some `text-[10px]`/`text-[11px]` labels inside popovers/sub-panels; raw `16×16`/`20×20` checkboxes in tool forms rely on wrapping `<label>` elements for hit area.
- **Unrelated items tracked separately:** dead duplicate `BgRemoverClient.tsx`, `DeveloperSection.tsx:46` raw `new Worker(blobUrl)` (`KL-10`), `src/workers/image.worker.ts` unused, `HTMLEntitiesClient.tsx:18`, `HtmlViewerClient.tsx:146`, `TD-059`, `TD-061`, `TD-063`.
