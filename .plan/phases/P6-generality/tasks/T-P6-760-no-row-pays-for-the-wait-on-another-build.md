---
id: T-P6-760
title: "No test row pays from its own time limit for the wait on another build of the shared Lean folder"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-31T02:41Z
size: S
priority: critical-path
depends_on: [T-P6-754]
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "packages/cli/test/optional-null-against-node.test.ts"
  - "packages/cli/test/declaration-levels.test.ts"
  - "packages/cli/test/walled-build-without.test.ts"
  - "packages/cli/test/walled-build-twice.test.ts"
  - "packages/cli/test/verify-shipped-project.test.ts"
  - "packages/cli/test/verify-shipped-again.test.ts"
  - "packages/cli/test/proven-needs-extraction.test.ts"
  - "packages/cli/test/analyze-lean-replay-real.test.ts"
  - "packages/cli/test/analyze-lean-replay-build.test.ts"
  - "tests/stryker-lean-skip.test.ts"
  - "packages/cli/test/build-beside.test.ts"
  - "packages/cli/test/drt-filled-objects.test.ts"
  - "packages/cli/test/list-with-a-hole.test.ts"
  - "features/ts_lean_analyze_s51.steps.test.ts"
  - "features/ts_lean_drt.steps.test.ts"
  - "features/ts_lean_verify.steps.test.ts"
  - "features/ts_lean_verify_s42_s44_s60.steps.test.ts"
  - "features/ts_lean_verify_s43.steps.test.ts"
  - "features/ts_lean_verify_s45.steps.test.ts"
  - "features/ts_lean_verify_s57.steps.test.ts"
  - "features/ts_lean_verify_s58.steps.test.ts"
  - "features/ts_lean_verify_s59.steps.test.ts"
  - "features/ts_lean_verify_s61.steps.test.ts"
  - "packages/cli/test/analyze-class-objects.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/analyze-type-valid.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/compiled-fixpoint.test.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/test/dates-against-node.test.ts"
  - "packages/cli/test/derived-class-constructor.test.ts"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
  - "packages/cli/test/drt-class-type-positions.test.ts"
  - "packages/cli/test/drt-closure-at-its-place.test.ts"
  - "packages/cli/test/drt-derived-field-names.test.ts"
  - "packages/cli/test/drt-dropped-void.test.ts"
  - "packages/cli/test/drt-exact-optional-field.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/drt-generic-type-declarations.test.ts"
  - "packages/cli/test/drt-literal-tag-unions.test.ts"
  - "packages/cli/test/drt-post-state.test.ts"
  - "packages/cli/test/drt-primitive-unions.test.ts"
  - "packages/cli/test/drt-record-member-union.test.ts"
  - "packages/cli/test/drt-record-wider-value-plain.test.ts"
  - "packages/cli/test/drt-tag-of-an-encoded-variant.test.ts"
  - "packages/cli/test/drt-thrown-constants.test.ts"
  - "packages/cli/test/drt-thrown-dictionary.test.ts"
  - "packages/cli/test/drt-types-of-a-module-cycle.test.ts"
  - "packages/cli/test/drt-uncaught-syntax-error.test.ts"
  - "packages/cli/test/drt-variant-shape-collision.test.ts"
  - "packages/cli/test/drt-zones.test.ts"
  - "packages/cli/test/effect-gate-corpus.test.ts"
  - "packages/cli/test/effect-oracle-port-data.test.ts"
  - "packages/cli/test/every-name-has-an-owner.test.ts"
  - "packages/cli/test/gave-up.test.ts"
  - "packages/cli/test/lean-wall-reach.test.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "packages/cli/test/libraries-against-node.test.ts"
  - "packages/cli/test/library-takes-no-part-cli.test.ts"
  - "packages/cli/test/merged-values.test.ts"
  - "packages/cli/test/model-stops.test.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/proven-limits.test.ts"
  - "packages/cli/test/proven-needs-every-step.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/statement-assumptions.test.ts"
  - "packages/cli/test/theorem-notes-on-screen.test.ts"
  - "packages/cli/test/two-numbers.test.ts"
  - "packages/cli/test/verify-interrupt.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/walled-build.test.ts"
  - "packages/cli/test/written-export.test.ts"
  - "packages/cli/test/zones-against-node.test.ts"
  - "packages/drt/test/clock-reads.test.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "packages/translate/test/effect-data-channel.test.ts"
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/minus-zero-census.test.ts"
  - "packages/translate/test/oracle-native.test.ts"
  - "packages/translate/test/oracle-post-state.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "scripts/lib/test-reuse.mjs"
  - "tests/check-steps-empty.test.ts"
  - "tests/generality-proofs-step.test.ts"
  - "tests/lean-of-recordings.test.ts"
  - "tests/shared-lean.test.ts"
  - "tests/support/shared-lean.d.mts"
  - "tests/support/shared-lean.mjs"
  - "tests/test-reuse-changes.test.ts"
  - "tests/tsl-census-e2e.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-760 — No test row pays from its own time limit for the wait on another build of the shared Lean folder

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. Found by landing place 1.

## Goal
A test that builds in the Lean folder of the worktree is not red because another check of the same gate builds there. The wait for the lock counts in no row's limit. The build itself does.

## Why
In the gate of place 1 (2026-12-31, 02:31 UTC) `packages/cli/test/analyze-lean-replay.test.ts` was red alone. Its output says: `lake build tsl-oracle has waited 10 s for another build in …/tsl-landing-1: process 4120472, … lake build TsLean.Tests`. The row "corpus mode resolves the oracle lazily …" has a limit of 120 s and was red after 120,043 ms. Two more rows of the file fell with it. In two earlier gates the same file was green (38 tests).

T-P6-754 had the same cause in `tests/stryker-lean-skip.test.ts`, but its repair does not fit here: that test needs nothing of the library, so it got a workspace of its own. The wait was not taken out of a limit there.

## What is known
- A build whose targets are all built takes no lock and waits for nobody (`quick` in `packages/cli/src/lean/build-lock.ts`). So only a file whose target is not built yet can wait.
- Candidates by their source: `analyze-lean-replay`, `drt-gate`, `effect-gate-corpus` (cli), `oracle` (translate), the 308 files that import `lean-probe`, the steps of `features/`, and the tests that start `analyze`, `drt` or `verify`. How many of them can really wait is not known.

## Plan
1. The list: every test that builds in the shared folder, from what the tests do and not from a search in their text alone, with the target and the limit that it runs under.
2. One way for all of them. To be tried first: the shared targets are built before the rows, in one place that waits for the lock without a limit and gives the build its own. The rows then find them built.
3. `build-lock.ts` and the limits of the product stay as they are.

## Acceptance
- [ ] The list is in this task, with the way in which it was found
- [ ] A row holds the lock on purpose for longer than the limit of the row that needs the build, and that row is green; before the change it is red
- [ ] A build that itself takes too long is still red, and says so
- [ ] A run of the one file by hand, without the gate, works in the same way
- [ ] A target that is missing or cannot be built still fails with its own message, never with a silent wait without end
- [ ] No limit was made longer to get there
- [ ] A new test that builds in the shared folder without this way is named by a check, or the task says why that cannot be
- [ ] `pnpm check` exits 0

## Handoff log

