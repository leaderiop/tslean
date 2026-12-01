---
id: T-P2-65
title: "Raise the Stryker mutation score of @ts-lean/translate to ≥ 80 (DoD merge-gate 45)"
phase: P2
lane: translate
status: claimed
owner: wf29-impl-T-P2-65
claimed_at: 2026-12-01T10:30:13Z
size: L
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

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Found by:** T-P2-16 (wf19-impl-T-P2-16, 2026-12-01). **Owner decision (2026-12-01):** T-P2-16 lands the gate mechanics now; its acceptance "scores ≥ 80 for the three packages" moves to T-P2-65 (@ts-lean/translate), T-P2-63 (tsir), T-P2-64 (front) and T-P2-65 (translate). The 80 threshold stays, and nothing is excluded from Stryker's `mutate` set.

## Goal

`TSL_STRYKER_PACKAGE=translate npx stryker run stryker.config.mjs` exits 0: mutation score ≥ 80 under the break threshold T-P2-16 set, with no change to the threshold, the `mutate` set or the skip list.

## Why (measured)

Not yet measured. T-P2-16's dry run: 13,609 mutants, suite 69 s (404 in-process tests). The Lean-probe tests spawn processes and are outside the mutation run, so translate's emit paths may have low coverage. Step 1 is the first measurement.

## Read first

- T-P2-16's handoff (`.plan/phases/P2-translator/tasks/T-P2-16-*.md`): how to run Stryker per package, `TSL_STRYKER_MUTATE` to narrow a run to files, the skip list, reports under `.reports/tmp/stryker/translate/`.
- PROTOCOL §14 load guard: a full run of this package is long; run it under the guard, never two Stryker runs at once from this task.

## Instructions

1. Measure. Use the latest full report if one exists for the current `main`; otherwise run the full package once and keep `mutation.json`. List the files by surviving + no-coverage mutants, worst first.
2. Work file by file, worst first: run Stryker narrowed to that file (`TSL_STRYKER_MUTATE=<file>`), read the survivors, and write tests that kill them in new files `packages/translate/test/mutation-<area>.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-<area>/`). Tests assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in table is killed by a test that reads that row's observable effect.
3. A mutant that no observable behaviour can tell apart is equivalent: record it in the handoff with the reason. If more than 2 % of the package's mutants are equivalent, stop and report per §10 rather than adding `// Stryker disable` comments (they need `src` touches and an owner decision).
4. Finish with one full run of the package; cite the score and the report path.
5. If an existing test file must change, amend `touches` per §6.3 in the first commit.

## Acceptance criteria

- [ ] `TSL_STRYKER_PACKAGE=translate npx stryker run stryker.config.mjs` exits 0, score ≥ 80 (cite the score and `.reports/tmp/stryker/translate/mutation.json`)
- [ ] `npx vitest run packages/translate` green
- [ ] the threshold (80), the `mutate` set and `stryker.config.skip.json` are unchanged — `git diff main...HEAD -- 'stryker.config.*'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Changing the gate, its threshold or its scope (T-P2-16, DoD 45).
- Other packages (T-P2-63 tsir, T-P2-64 front).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed on the owner decision that unblocks T-P2-16 (land the mechanics; the ≥ 80 acceptance moves here, per package).
