---
id: T-P6-39
title: "extract-internal-error.test.ts fails in the full run (vi.mock not applied): make it independent of file order under isolate:false"
phase: P6
lane: process
status: in-progress
owner: wf33-impl-T-P6-39
claimed_at: "2026-12-02T00:37:59Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/test/extract-internal-error.test.ts"
  - "packages/cli/test/pipeline.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-39 — the internal-error test of `extract` holds in any file order

> **Found by:** T-P6-29's reviewer (wf30, 2026-12-01): in a full `pnpm check`, 5 tests of `packages/cli/test/extract-internal-error.test.ts` (T-P6-34) failed with "expected 0 to be 1"; the file passes alone and in `npx vitest run packages/cli`.

## Goal

Find the root cause and remove it; no retry, no skip. The likely cause is a module-level `vi.mock` that is not applied because another file in the same worker already imported the mocked module (`isolate: false`). The clean fix is a test that does not depend on module-cache state: inject the failure through a seam the CLI already has, or spawn the CLI with an env-controlled fault (then classify it in `SPAWNING_TESTS`), or `vi.resetModules()` plus a dynamic import, whichever states the behaviour most directly.

## Instructions

1. Reproduce: run the cli project the way `pnpm check` does (same pool and `isolate`) with a file that imports the mocked module first; show the failure.
2. Fix the test so it does not depend on order. If a `src` seam is needed, amend `touches` (§6.3) and keep the change minimal and production-neutral.
3. Prove it: the reproduction from step 1 passes; 20 runs of the cli project with `--sequence.shuffle` pass.

## Acceptance criteria

- [ ] the step-1 reproduction fails on main and passes on the branch (cite both)
- [ ] `npx vitest run packages/cli --sequence.shuffle` × 20 green
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- From T-P6-29's review (non-blocking finding 2).

### 2026-12-02T00:45Z · wf33-impl-T-P6-39 · claimed → in-progress
- Touches amended (§6.3): `packages/cli/src/commands/extract.ts`, for an explicit extractor seam on `runExtract` (the shape of `runVerify(argv, deps)` and `runReport(argv, combine)`), so the test injects the failure instead of relying on `vi.mock` reaching a module cache another file of the same worker may already have filled. No other claimed/in-progress/review task touches that file (checked on main at claim time).
- Touches amended again (§6.3): `packages/cli/test/pipeline.test.ts`. Its structural test "every command that extracts imports extractTypeValid from pipeline/extract.ts" found users by the literal text `extractTypeValid(`; the seam's default `(deps.extract ?? extractTypeValid)(…)` no longer matched (shuffle seed 1 run: `expected [ 'commands/analyze.ts', …(2) ] to deeply equal [ … (3) ]`). The detector now counts any reference outside import declarations (comments stripped), a strict superset of calls, so the gate is broadened, not weakened; the expected user list is unchanged. No claimed/in-progress/review task touches that file.
