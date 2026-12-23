---
name: karuvilab-premerge-check
description: >-
  Runs KaruviLab's required pre-merge verification gates (typecheck, lint, unit
  tests, production build, and bundle budget check) and formats evidence-backed
  completion reports. Use before claiming any task is complete, fixed, or ready
  to merge. Don't use for tool code audits (use karuvilab-tool-audit) or worker
  design changes (use karuvilab-worker-onnx).
---

# KaruviLab Pre-Merge Verification Gate

Follow `GEMINI.md` §20 and `AGENTS.md` Rules 2, 17, and 18. Never claim runtime or UI behavior is verified unless directly observed.

## Commands (`package.json`)

Run the applicable checks after your final edit:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Notes:
- `npm run build` runs `prebuild` (`scripts/generate-registries.mjs` + `scripts/sync-workers.mjs`), `NODE_OPTIONS="--max-old-space-size=4096" next build --webpack` (`EXCEPTIONS.md` `E-013`), and `node scripts/check-bundle-budgets.mjs` (`PERF-04`).
- For scoped edits during iteration, run targeted `npx vitest run <test-file>` first, then full required checks before final sign-off.
- For browser/UI/320px/offline checks, use `chromium-browser` or `playwright-cli` and report any environment limitation explicitly if headless Chromium cannot launch (`TD-062`).

## Reporting Format

- List exact commands run, pass/fail counts, and whether any checks were skipped or mocked.
- Attach file paths, line numbers, and confidence level (`High`, `Medium`, `Low`).
- Log any deferred verification or unresolved gap in `docs/developer/TECH_DEBT.md`.
