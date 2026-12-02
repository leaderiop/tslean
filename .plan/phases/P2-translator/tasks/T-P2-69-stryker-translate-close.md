---
id: T-P2-69
title: "@ts-lean/translate reaches a Stryker mutation score ≥ 80 (closing full run, DoD merge-gate 45)"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P2-65, T-P2-68, T-P2-70, T-P2-71, T-P2-72, T-P2-73, T-P2-74, T-P2-75, T-P2-76, T-P2-83, T-P2-84, T-P2-85, T-P2-86, T-P2-87, T-P2-88, T-P2-89, T-P2-90, T-P2-91, T-P2-92]
human_gate: null
touches:
  - "packages/translate/test/mutation-*.test.ts"
  - "packages/translate/test/fixtures/mutation-*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-69 — @ts-lean/translate reaches a Stryker mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Owner decision (2026-12-01):** "Skip-Lean switch, then split". T-P2-65 lands the first file; T-P2-68 adds the switch and re-measures; the orchestrator then files one M task per area from T-P2-68's table (candidates, worst first in T-P2-65's partial run: model-run, expr, funs, stmt, convert, backward-mode, facade/print/program, sourcemap/codec/externals/names) and adds each to this task's `depends_on`. This task is the package acceptance that T-P2-65 carried before.

## Goal

`TSL_STRYKER_PACKAGE=translate npx stryker run stryker.config.mjs` exits 0: score ≥ 80 under T-P2-16's break threshold, with no change to the threshold, the `mutate` set or the skip list.

## Instructions

1. (Re-scoped 2026-12-01: T-P2-70 turns on `ignoreStatic` for translate; cite the Ignored count with the score.) Run the full package once, `TSL_STRYKER_INCREMENTAL=1` so earlier per-area results are reused, under the §14 load guard. T-P2-65 measured about 20 h at concurrency 4 for a cold run, because 6,504 mutants are covered by nearly every test. Before starting, report the expected wall time; a concurrency above 4 is a §14 machine-time decision for the owner (§10), not this task's.
2. Kill what remains below 80 in `mutation-*.test.ts` files; equivalent mutants are recorded with the reason (over 2 % of the package → stop, §10).
3. Cite the score and `.reports/tmp/stryker/translate/mutation.json`.

## Acceptance criteria

- [ ] `TSL_STRYKER_PACKAGE=translate npx stryker run stryker.config.mjs` exits 0, score ≥ 80
- [ ] `npx vitest run packages/translate` green
- [ ] `git diff main...HEAD -- 'stryker.config.*'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- The gate, its threshold or scope (T-P2-16, DoD 45); other packages.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed on the owner decision for T-P2-65's blocker; takes over T-P2-65's package acceptance.

### 2026-12-01 · orchestrator · re-scoped
- T-P2-68 measured that a static mutant runs all 994 tests (about 5.5 min), so a full run is infeasible. Decision (orchestrator recommendation, owner standing instruction): `ignoreStatic` for translate (T-P2-70); per-area tasks T-P2-71..76 filed and added to depends_on.

### 2026-12-02 · orchestrator · re-planned (the package run is long-running)
- T-P2-72 measured 11.5 to 31 s per mutant. A full package run is therefore tens of hours, even with `ignoreStatic`, and it cannot be waited on inside one implementer session.
- Plan for this task's run:
  - Once every area and slice task is merged, the orchestrator starts the full run on a clean worktree at a pinned main commit.
  - The run is detached and owned outside any agent context. It runs under the §14 load guard at the config's concurrency.
  - The implementer starts from that run's report. It kills what remains below 80 and proves each kill with a narrowed run of the lines involved.
  - Added tests can only kill more mutants, so the full run's score plus those narrowed runs is the acceptance evidence.
- depends_on += T-P2-83..T-P2-92 (the expr.ts slices).
