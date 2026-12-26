# KaruviLab Roadmap & Vision

> **North Star:** KaruviLab helps engineers understand technology—not just use it. Every tool is private, offline-first, technically accurate, and teaches the concepts, standards, architecture, security, and real-world engineering behind it.

## Current Release (v2.2) — World-Class Tools
*Focus entirely on user-facing improvements.*

### Phase 1 (Highest Priority)
Complete the PDF suite:
- [x] Remove Pages (`/pdf-tools/remove-pages/`)
- [x] Extract Pages (`/pdf-tools/extract-pages/`)
- [x] Organize Pages (`/pdf-tools/organize-pdf/`)
- [x] Crop PDF (`/pdf-tools/crop-pdf/`)
- [x] Metadata Editor (`/pdf-tools/edit-metadata/`)
- [x] Reverse Pages (`/pdf-tools/reverse-pages/`)
- [x] Delete Blank Pages (`/pdf-tools/delete-blank-pages/`)
- [x] Page Size Converter (`/pdf-tools/page-size-converter/`)
- [x] True Rasterize-and-Rebuild PDF Redaction Mode (`src/features/pdf-editor/utils/raster-redact.ts`, 2026-12-26)
- [ ] Real PDF Encrypt/Decrypt WASM Engine (`qpdf`-wasm — awaiting `BUNDLE_DECISIONS.md` Rule 6 approval)

### Phase 2
ELS v2 for every tool:
- [ ] What?
- [ ] Why?
- [ ] How?
- [ ] Where?
- [ ] When?
- [ ] Problems
- [ ] Standards
- [ ] Security
- [ ] Performance
- [ ] Interactive Quiz

### Phase 3
Tool workflow chaining:
- [ ] "Open output in…" actions
- [ ] Memory-based blob passing between compatible tools
- [ ] No intermediate downloads

### Phase 4
Tool quality checklist:
- [ ] Performance budget
- [ ] Accessibility
- [ ] Mobile usability
- [ ] Offline support
- [ ] Large-file testing
- [ ] Worker cancellation
- [ ] Error recovery
- [ ] Documentation complete

---

## Next Release (v2.3)
*Approved but not started.*

- Domain Deep Dive: Cryptography & Security (FIPS standards, threat models)
- Domain Deep Dive: Banking Engineering (ISO 8583, EMV TLV, SWIFT)
- Community & Trust Building (Dynamic Changelogs, Last Verified timestamps, RFC citations)

---

## Backlog
*Ideas that are intentionally deferred.*

- Comprehensive global performance profiling
- Specialized Image Engineering Deep Dives (WebAssembly integration, EXIF parsing internals)
- Release marketing focused on the unique ELS value proposition
