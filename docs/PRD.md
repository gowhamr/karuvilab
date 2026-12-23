# KaruviLab Product Requirements Document (PRD)

> **Verified Counts (2026-12-22):** `216` tool definitions in `src/registry/tools/*.ts` (`216` compiled entries in `src/registry/core-registry.ts`, including 1 uncommitted addition `document-scanner.ts`) across `226` `app/(tools)/**/page.tsx` routes (`216` registry tool pages + `9` category hubs + `1` alternate `/text/grammar-checker/` route). Historical snapshots prior to expansion listed `193` tools.

## Executive Summary
KaruviLab is the world's fastest, most private browser-native productivity platform.

## Vision
To provide local-first, zero-server-upload tools for seamless and secure workflows.

## Goals
- ✅ Implemented: Zero-Server-Upload file processing
- ✅ Implemented: Offline Resilience via Service Workers
- ✅ Implemented: Advanced PDF Editor (Phase 1-2)
- ✅ Implemented: Single source of truth for 19 tool categories
- 🚧 Partially Implemented: Mobile-first ergonomics

## Architecture
Browser-native execution using Web Workers, IndexedDB, and WebAssembly.

## Technology Stack
- Next.js (App Router)
- React
- TypeScript
- Tailwind CSS
- Zustand
- Comlink

## Folder Structure
- `app/`: Next.js App Router
- `components/`: UI components
- `src/engine/`: Web Workers and Task Scheduler
- `src/features/`: Tool-specific logic

## Implemented Features
- Local PDF manipulation
- Hash generation and Security utilities
- Comprehensive developer tools
