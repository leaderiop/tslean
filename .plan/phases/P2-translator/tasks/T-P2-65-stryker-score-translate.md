---
id: T-P2-65
title: "First file of the translate Stryker raise: type-decls.ts ≥ 80 and the package measurement"
phase: P2
lane: translate
status: in-progress
owner: wf29-impl-T-P2-65
claimed_at: 2026-12-01T10:30:13Z
size: S
priority: normal
depends_on: [T-P2-16]
human_gate: null
touches:
  - "packages/translate/test/mutation-*.test.ts"
  - "packages/translate/test/fixtures/mutation-*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-65 — @ts-lean/translate reaches a Stryker mutation score ≥ 80

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** T-P2-16 (wf19-impl-T-P2-16, 2026-12-01). **Owner decision (2026-12-01):** T-P2-16 lands the gate mechanics now; its acceptance "scores ≥ 80 for the three packages" moves to T-P2-65 (@ts-lean/translate), T-P2-63 (tsir), T-P2-64 (front) and T-P2-65 (translate). The 80 threshold stays, and nothing is excluded from Stryker's `mutate` set.
> **Re-scoped (owner decision 2026-12-01, "Skip-Lean switch, then split"):** the package-wide ≥ 80 moves to T-P2-69; the Lean-skip switch is T-P2-68; the per-area tasks are filed from T-P2-68's measurement.

## Goal

Land the measurement and the first file: `packages/translate/test/mutation-type-decls.test.ts` brings `packages/translate/src/type-decls.ts` to ≥ 80 in a narrowed run. The package score is T-P2-69's.

## Instructions

1. Keep the branch's measurement and `mutation-type-decls.test.ts` (17 in-process tests).
2. Run `npx vitest run packages/translate` (the whole package, §7 pre-review gate) and record it.
3. Move to review.

## Acceptance criteria

- [ ] `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/type-decls.ts TSL_STRYKER_BREAK=0 npx stryker run stryker.config.mjs` → `type-decls.ts` ≥ 80 (cite the score)
- [ ] `npx vitest run packages/translate` green
- [ ] `git diff main...HEAD -- 'stryker.config.*'` is empty
- [ ] the partial package measurement (per-file table) is in the handoff
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- The package-wide ≥ 80 (T-P2-69), the Lean-skip switch (T-P2-68), the other files (per-area tasks).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed on the owner decision that unblocks T-P2-16 (land the mechanics; the ≥ 80 acceptance moves here, per package).

### 2026-12-01 · orchestrator · re-scoped
- Owner decision on the wf29 blocker: "Skip-Lean switch, then split". Re-scoped to the first file (size S): the branch's measurement and `mutation-type-decls.test.ts` land as they are. Filed T-P2-68 (the switch, re-measure) and T-P2-69 (package ≥ 80, closing run); T-P2-EXIT now depends on both.
