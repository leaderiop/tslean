---
id: T-P6-328
title: "`Number.parseInt`, `Number.parseFloat` and `Map.has` are opaque, although Lean has their model"
phase: P6
lane: translate
status: done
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
- [x] a theorem about `m.has(k)` after `m.set(k, v)` is proved in a fixture
- [x] `npx vitest run packages/translate/test/rows-with-an-unused-model.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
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
### 2026-12-31T17:03Z · obj-O1-rev-430 · claimed → review
- Did: `Map.has`, `Number.isSafeInteger`, `Number.parseInt` and `Number.parseFloat` use the Lean model that was there; they were opaque externals. Two new forms (`Map.has`, `Number.isSafeInteger`) in `forms.ts`; the two parse rows take the forms of the global functions. The emitter (`facade.ts`), the reference run (`model-run/library/keyed.ts`, `table.ts`), and one `null` line for each new form in `packages/smt/src/encode.ts`. Spec 006 and 015, CCR-EL-787.
- What gets the model: a map whose key type is of one kind, with an argument of that kind; one plain number for `isSafeInteger`. An object as a key, a `string | number` key, and an `unknown`, text or `number | undefined` argument of `isSafeInteger` get no model, as before.
- Compared with Node, all equal: `parseInt` (28 texts, each with no radix, 13 radixes and 16), `parseFloat`, `Map.has` (NaN, 0 and -0, Infinity, texts, booleans, a stored `undefined` and `null`), `isSafeInteger` (2^53-1, 2^53, their negatives, -0, NaN, the infinities, 1.5). The model stops, and gives no answer, for a whole number beyond 2^53, a radix with a fraction, and two number keys that both have a fraction; a module constant with such a run is refused, TSL-E502.
- Instruction 2: 940 rows, 123 have a form now (119 before). A row without one whose member name is also a definition in `lean/TsLean`:
  - Joined here, beyond the three of the title: `Number.isSafeInteger`.
  - T-P11-09 (`String`): `charAt`, `charCodeAt`, `codePointAt`, `endsWith`, `indexOf`, `lastIndexOf`, `padEnd`, `padStart`, `slice`, `startsWith`, `substring`, `toLowerCase`, `toUpperCase`, `concat`, `toString`.
  - T-P11-10 (`Array`): `findIndex`, `findLast`, `findLastIndex`, `flatMap`, `join`, `lastIndexOf`, `splice`, `keys`, `values`, `entries`, `toString`; its instruction 5 has the iterators of a map and a set (`keys`, `values`, `entries`; refused today, TSL-E102).
  - T-P11-06: `Number#toString`.
  - T-P12-03 (objects as keys): `delete`, `get`, `has`, `set` of `WeakMap` and `add`, `delete`, `has` of `WeakSet`.
  - A model by another way, so no form is missing: `length` of a text and a list and `size` of a map and a set are property reads; `Map#set`, `Map#delete`, `Set#add` and `Set#delete` are modelled where the collection is built in the function.
  - The name only, no definition of that member: the typed arrays, `ArrayBuffer`, `SharedArrayBuffer`, `Atomics`, `Reflect`, `Function`, `Error#name`, `String#sub`, and `toString` of `BigInt`, `Object` and `Date`.
  - Nothing new to file.
- Acceptance, on 9e8fd1662:
  - a theorem about `m.has(k)` after `m.set(k, v)`: `has_set`, `set_then_has` and `copied_then_has` are proved in the test
  - `npx vitest run packages/translate/test/rows-with-an-unused-model.test.ts` → exit 0, 12 of 12; before the change 4 of its then 5 tests were red
  - `npx vitest run packages/translate/test/unsound-programs.test.ts` → exit 0, 26 of 26; `false-theorems.test.ts` → exit 0, 11 of 11
  - `pnpm run typecheck:packages` → exit 0
  - `constant-kernel-budget` 202, `mutation-model-run-library` 265, `statement-assumptions` 76, `model-stops` 48, `check-builtin-ids` 36, `mutation-catalogue` 13 → exit 0 each
  - front: `external-lossy-arguments` 96, `externals-from-lowered-calls` 9, `externals-params` 14, `externals-register` 2, `lower-expr` 80, `origin` 9; translate: `external-lossy-arguments` 10, `number-predicates-interpreted` 4 → exit 0 each
  - the gate and the whole suites were not run by me: they belong to the landing
- Tree: 983a738bc3408b3c19be4c6fb9b9827a12aceed2 (9e8fd1662), on main 5d6147004; this entry changes only the task file
- Baseline-only: no
- Probes: 19 mutants by hand (`scripts/hand-mutants.mjs`), 19 killed, 0 survived, repeated on 9e8fd1662
- Regenerated artifacts: recordings of the affected fixtures and the golden of the mutation catalogue (four rows: forms and clause; the order in two member lists). Unchanged, each made or checked anew on 9e8fd1662: 594 recordings match, 54 goldens, 161 corpus files, the verify report and its digest, the generality census. Of the 791 programs of the earlier comparison against 1189f198a, 11 changed; each holds one of the four calls
- Flakes: none
- Evidence: this branch; the results above are from runs in the worktree, no report file is committed
- Deviations: (1) `Number.isSafeInteger` beyond the title, by instruction 2, kept by the coordinator. (2) 12 existing tests changed, allowed by the coordinator: nine used `isSafeInteger` as their example of an opaque call. Those that need just some opaque call take `toLocaleString` from `tests/support/opaque-call.ts`; those about a built-in by name use `number | undefined`. In the translate test `external-lossy-arguments`, `m.has(0.25)` is Node's `false` now, where it expected the model to stop.
- Open: `Number.parseInt(s, undefined)` stays an opaque external, though it equals `parseInt(s)`; the global form does the same (found by the reviewer). `s.length.toLocaleString()` is refused (TSL-E214), while `n.toLocaleString()` is an opaque external: loud, and so before this task.
- Next: T-P6-782 changes the same table in `packages/smt/src/encode.ts` and lands later; it keeps the two `null` lines. T-P6-327 brings a third form.

### 2026-12-31T17:06Z · obj-O7 · review → done (head bef266581)
- **Verdict:** approved. bef266581 adds only the handoff to 9e8fd1662, the head whose source I read. The boxes are ticked by me, on the evidence of the handoff and of this entry.
- **No wrong model found.** I ran 23 programs of mine, and two that change a built-in, through the front end of main and of this branch. No program is accepted that main refuses. A subclass with its own `has`, an alias, a closure, a local named `Number`, `Number.parseInt` passed as a value and a replaced `Map.prototype.has` stay refused. In the Lean of `delete` and `clear` before `has` the write is kept.
- **The 12 changed tests** ask what they asked before. `m.has(0.25)` over whole keys is Node's `false`.
- **Instruction 2, counted again by me:** 940 rows, 123 with a form, and the same members without one. T-P11-09 and T-P11-10 do not name most of the members; their goals ask for every member, so the list of the handoff is what to start from there.
- **Run by me:** `rows-with-an-unused-model` 12 of 12 on bef266581. Four mutants of mine, all killed: `hasM` never used, the kind of the argument not checked, the lower bound of a safe integer, `parseFloat` with the form of `parseInt`.
- **From the handoff, not run by me:** the 19 mutants, `unsound-programs`, `false-theorems`, the other test files, the generators and the census. **Run by nobody yet:** the gates and the whole suites (the landing) and `pnpm check` (the sentinel, PROTOCOL §9.2).
- **Correction to the handoff:** T-P6-327 brings no form. The next forms for a `Record` come with T-P6-786, which depends on this task.
- **Open:** `Number.parseInt(s, undefined)`, as the handoff says.

### 2026-12-31T17:23Z · obj-O7 · the `done` holds for 757767f73
- The gate found three reds in the files of the tests: values printed by the test itself, a missing entry in `SPAWNING_TESTS`, and the name of the provenance file. 757767f73 changes these three and no source, program or recording.
- **The test compares the same values.** I took the text that it sends to Lean on 25ce63926 and on 757767f73: 542 guards each, 485 of them identical. The other 57 differ only in how a map and a record are written.
- Run by me on 757767f73: `rows-with-an-unused-model` 12 of 12, `tests/vitest-projects.test.ts` 13 of 13. `value-printer-guard` and `spec-changes --check` were run by the author.

### 2026-12-31T18:06Z · obj-O1-rev-430 · second repair, after the gate at landing place 2; the `done` needs a new confirmation
- **Changed: a fixture program, its recording, two recorded Lean scenarios, one sentence of the spec, and tests. No source.**
- **Places that used `Number.isSafeInteger` as an external** (two were red: the scenario `project-external-hypothesis` and `oracle-native.test.ts`; the others come from a search over tests, scenarios, examples and docs). All use `toLocaleString` now:
  - both `external-hypothesis` scenarios, recorded again, with `pipeline.test.ts` and `lean-scenarios.test.ts`. Exit codes, warnings, theorems and hypotheses are as many as before. `project-external-hypothesis` has 14 more `TSL_DECL` lines: the types of the options of `toLocaleString`.
  - `packages/translate/test/fixtures/oracle/input.ts`: `safeOrZero` is `oneOrZero`; its recording is made again (one new, one dropped).
  - `spec/components/013-tsl-report.md`, the example under "Hypotheses", with its line in CCR-EL-787.
- **`lower-panic-fixtures` (red): no question of the front end fell away.** `flag-dependent-types` asks `unionParts` at 12 lines, as before. The sweep gives a line to the first target that reaches it, and my `number | undefined` in the `expr` fixture made `expr` the first at one of them. With only that line put back, the pick returned. `staticIsSafeInteger` takes a `string` now, which is an external too, and the two targets pick the same lines as before the task. The list SWEEP is unchanged.
- **Left as they are:** `operations.test.ts` and `externals-params` are about the built-in by its name, and the call is an external for an argument that is no plain number.
- Run on this tree, exit 0 each: `lean-scenarios --check` 12 of 12, `lean-scenarios` 31, `pipeline` 95, `oracle-native` 9, `oracle` 7, `effect-oracle` 12, `throw-free-compared` 32, `lower-panic-fixtures` 274, `lower-panic` 145, `lower-expr` 80, `corpus-accounting` 2, `spread-merge` 11, `lean-of-recordings --only oracle` 3 of 3, `record-tsir --check`, `spec-changes --check`, `typecheck:packages`. The whole suites and the gate were not run by me.

### 2026-12-31T18:11Z · obj-O7 · the `done` holds for the second repair (ff39b24dc)
- Read whole: no source changed. Each place that needed an external now uses `toLocaleString`, which no model can give; the theorems and hypotheses of the two scenarios are of the same kinds, over the new external. Three of the theorems of the project scenario depend on `propext` now, since `clamp` compares two texts. A search finds no old name outside the plan.
- Run by me: `oracle-native` 9, `lower-expr` 80, green. Not seen by me when I wrote this: `lower-panic-fixtures`, `lean-scenarios` and `record-tsir --check`; for these I rely on the author's runs and on the gate of the place.
