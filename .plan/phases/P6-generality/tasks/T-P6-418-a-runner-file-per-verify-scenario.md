---
id: T-P6-418
title: "The scenarios of ts-lean verify run one after another in one file, 530 s alone at the end of a check: a runner file for each, and the gherkin files beside the others"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-27T19:50Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "features/README.md"
  - "features/step-definitions/PartOfFeature.ts"
  - "features/ts_lean_verify*.steps.test.ts"
  - "features/ts_lean_analyze*.steps.test.ts"
  - "features/ts_lean_drt*.steps.test.ts"
  - "scripts/lib/test-reuse.mjs"
  - "spec/README.md"
  - "spec/traceability.md"
  - "tests/feature-runners.test.ts"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-458
---

# T-P6-418 — A runner file per scenario of verify

> **Filed 2026-12-27T19:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
No test file above 60 s, and none that runs alone at the end while the processor is idle.

## Why
In the check of 6dc6873ef `features/ts_lean_verify.steps.test.ts` took 530 s and `ts_lean_analyze.steps.test.ts` 69 s, one after the other, of 1,056 s for all tests. Eight scenarios each run the whole `verify`.

## Read first
- `features/step-definitions/VerifySteps.ts`, `SERIAL_PROJECT` in `scripts/lib/test-reuse.mjs`.

## Instructions
1. Runner files that choose their scenarios by tag. No scenario and no step changes.
2. A guard: each scenario of a feature that has a runner runs in exactly one file, also a new one.
3. Gherkin files run beside the others where each file has a process of its own.

## Acceptance criteria
- [x] The guard is red for a scenario that is missing, one that is there twice, and a new one
- [x] The files side by side, several at once, at a load above 40: green
- [x] Seconds per file before and after
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T20:16Z — obj-O3-375 — claimed → review
- **Did:** the ten scenarios of verify are in eight runner files and the six of analyze in two; the runner chooses with `partOf(feature, ids)` (`features/step-definitions/PartOfFeature.ts`). No scenario and no step changed. `scripts/lib/test-reuse.mjs` runs the gherkin files beside the others when they run alone; in vitest they stay one at a time (`vitest.config.ts` is as it was).
- **Why not the tag filter of `describeFeature`:** it leaves the `Rule:` blocks of the other scenarios empty, and vitest calls an empty block red.
- **Guard:** `tests/feature-runners.test.ts`: every scenario of a feature with a runner is in exactly one file; red for one that is missing, twice, new, or without an id; a runner in a form it cannot read is refused.
- **Side by side:** all `ts_lean_*` runner files at once, 13 at a time, traced, three times. Every file ended green. Load 52 to 65: the longest 75 s. Load 58 to 71: 85 s. Load 86 to 90: 119 s. Before, one after the other in the check of 6dc6873ef: 530 + 69 s.
- **Found by the third run:** the two halves into which I had split drt were red once and green when tried again without the shifted date; six later runs of the pair were all green. The oracle was linked again during that run (the base had moved). The second half only asks whether an oracle is there, so it can meet an old or a half written one. I take that as the cause and did not reproduce it. drt is one file again (about 25 s).
- **Not reached:** 60 s per file. Files with one scenario took 70 to 75 s at load 52 to 65. What is left in them is one `verify` with proofs; T-P6-419 (the audit) and T-P6-420 (the tracer) are what can cut it.
- **Changed expectation:** the row "the files of the gherkin project run after all others and one at a time" now holds that they run beside the others.
- **Tests:** test-reuse (all parts), feature-runners, vitest-projects, longest-first-order, test-tree-purity, spread-calls: 145 passed, 1 red: rule (d) of vitest-projects, for two files of T-P6-411, since repaired on its branch and not run again by me. Typecheck of the packages and front hygiene green. 6 mutants made by hand and one runner file taken away: all found. The whole check was not run.
- **Spec:** CCR-EL-458, on the coordinator's decision: a scenario is traced to its feature file and tag, a runner file is named by a pattern (`spec/traceability.md` §4, `features/README.md`). check-ccr, check-links, check-registries, check-contracts and check-dod-table are green.
- **Follow-up:** T-P6-422, the oracle that is linked while somebody asks it.

### 2026-12-27T21:00Z · obj-O3-rev-409 · review → done (approved)
- What can link the corpus oracle of the repository beside drt: only a command that calls `lake build tsl-oracle` there (`drt.test.ts`, `drt-gate.test.ts`, `analyze-lean-replay.test.ts` and the first scenario of drt). None of the files that run beside it now does: `verify --project` and `analyze` build in a workspace of their own in the temporary folder. A second build of an oracle that is up to date links nothing, and the full check and the gate build it before the tests. It can only happen when the Lean sources change during the run (T-P6-422).
- 4 more mutants by hand on the runner files and on `partOf`: 4 killed.
