---
id: T-P6-328
title: "`Number.parseInt`, `Number.parseFloat` and `Map.has` are opaque, although Lean has their model"
phase: P6
lane: translate
status: claimed
owner: obj-O1-rev-430
claimed_at: 2026-12-31T15:54Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/number.ts"
  - "packages/tsir/src/builtins/es/collections.ts"
  - "packages/smt/src/encode.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/model-run/library/keyed.ts"
  - "packages/translate/src/model-run/library/table.ts"
  - "packages/translate/test/rows-with-an-unused-model.test.ts"
  - "packages/translate/test/fixtures/rows-with-an-unused-model/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/number-predicates-interpreted.test.ts"
  - "packages/translate/test/fixtures/number-predicates-interpreted/**"
  - "packages/front/test/external-lossy-arguments.test.ts"
  - "packages/front/test/externals-from-lowered-calls.test.ts"
  - "packages/front/test/fixtures/externals-from-lowered-calls/**"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/fixtures/externals-params/**"
  - "packages/front/test/externals-register.test.ts"
  - "packages/front/test/fixtures/externals-register/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/expr/**"
  - "packages/front/test/origin.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/cli/test/statement-assumptions.test.ts"
  - "packages/cli/test/model-stops.test.ts"
  - "tests/check-builtin-ids.test.ts"
  - "tests/support/opaque-call.ts"
  - "vitest.config.ts"
  - "packages/cli/test/fixtures/lean/external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/project-external-hypothesis.scenario.json"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/translate/test/fixtures/oracle/**"
  - "packages/translate/test/oracle-native.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/effect-oracle.test.ts"
  - "spec/components/013-tsl-report.md"
  - "fixtures/provenance/**"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/changes/CCR-EL-787.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-787
---

# T-P6-328 — `Number.parseInt`, `Number.parseFloat` and `Map.has` are opaque, although Lean has their model

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The three use the existing definitions.

## Why
The row was not joined to the model, so nothing can be proved about a program that uses it, and the user learns it only during the proof.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3 and 6.4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/tsir/src/builtins/forms.ts`
- `packages/translate/src/facade.ts`

## Instructions
1. Join the rows. `Number.parseInt` is the same function as `parseInt`.
2. List every other catalogue row whose name has a definition in `lean/TsLean` and no form; join it or file it under P11's library tasks.

## Acceptance criteria
- [ ] a theorem about `m.has(k)` after `m.set(k, v)` is proved in a fixture
- [ ] `npx vitest run packages/translate/test/rows-with-an-unused-model.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T15:54Z · obj-O1-rev-430 · claimed
- On the coordinator's order. Branch `tsl/T-P6-328`. Hub `forms.ts` shared 2/2 (with T-P6-766), hub `facade.ts` shared 1/2.
- T-P6-766 holds `packages/translate/test/**`; this task names only new files there. Tests of others that change are added by name when they are known.
- A new form needs one line in `packages/smt/src/encode.ts`, which T-P6-782 holds. It is not in `touches` until the coordinator has decided that.

### 2026-12-31T15:54Z · obj-O1-rev-430 · touches +packages/smt/src/encode.ts
- Its table must name every form, so the new form `Map.has` needs the one line `"Map.has": null` there. T-P6-782 holds the file too: the coordinator allows this line; T-P6-782 lands after this task and keeps both changes.

### 2026-12-31T16:35Z · obj-O1-rev-430 · touches +12 existing tests and what they read, +tests/support/opaque-call.ts
- `Number.isSafeInteger` is joined too (instruction 2, study N2), and 9 of these tests used it as their example of an opaque call; the other 3 pin a call of `Map#has` or the forms of the catalogue. Allowed by the coordinator: the files under T-P6-766 are edited only after it is on main; those under T-P6-495 at once.
- A test that needs just some opaque call takes one that no model can ever give, from the shared helper.
- `packages/smt/src/encode.ts` gets two lines (`Map.has`, `Number.isSafeInteger`), both allowed.

### 2026-12-31T17:18Z · obj-O1-rev-430 · touches +vitest.config.ts
- The new test file starts a process, so it needs its one line in `SPAWNING_TESTS` (found by the gate at landing place 2).

### 2026-12-31T17:40Z · obj-O1-rev-430 · touches + the other places that used `Number.isSafeInteger` as the example of an external
- Two recorded scenarios of Lean, the oracle fixture, and the tests that name them (one was red in the gate at landing place 2, one was found by a search).
- `spec/components/013-tsl-report.md`: one sentence gave `Number.isSafeInteger` as an external, which this task makes false. T-P6-312 holds the file; the coordinator allowed the change, and T-P6-312 rebases over it.
