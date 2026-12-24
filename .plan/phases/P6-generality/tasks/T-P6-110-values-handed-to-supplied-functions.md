---
id: T-P6-110
title: "A record handed to a function the caller supplies (`ps.filter(partFilter ?? …)`, `diffUnit(current, target)`) is refused `TSL-E309`: decide what may admit it"
phase: P6
lane: front
status: done
owner: wf147-impl-T-P6-110
claimed_at: 2026-12-24T19:34Z
size: M
priority: normal
depends_on: [T-P6-91, T-P6-98]
human_gate: null
touches:
  - "packages/front/src/ownership/external.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/extract.ts"
  - ".reports/tsl/census/qadi.json"
  - "fixtures/README.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/test/effect-row-handoff.test.ts"
  - "packages/front/test/fixtures/effect-row-handoff/input.ts"
  - "packages/front/test/fixtures/externals-from-lowered-calls/input.ts"
  - "packages/front/test/fixtures/port-operation-contract/input.ts"
  - "packages/front/test/fixtures/rest-function-types/input.ts"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/mutation-ownership-params-external.test.ts"
  - "packages/front/test/nondeterministic-externals.test.ts"
  - "packages/translate/test/fixtures/callee-option-unwrap/refused.ts"
  - "packages/translate/test/fixtures/flow-conversions/input.ts"
  - "packages/translate/test/record-fn-field-error-type.test.ts"
  - "packages/translate/test/fixtures/record-fn-field-error-type/input.ts"
  - "packages/front/src/ownership/callers.ts"
  - "packages/front/test/supplied-function-hand-off.test.ts"
  - "packages/front/test/fixtures/supplied-function-hand-off/**"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/fixtures/external-and-callback-mutation/input.ts"
  - ".tasks/decisions/D-30-supplied-function-hand-off.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3, TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-379
---

# T-P6-110 — values handed to a supplied function

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-98` (review finding F2).

## Goal
A decided and tested rule for a function value of unknown body that is handed a record or a `Date`: admitted on a condition the program meets or the report states, or refused with the reason recorded.

## Why
R-External (spec 007 §9) refuses it `TSL-E309`, because the function could write what it is handed and the model would keep the old value. The refusal is sound: `mk(s).filter(f).map((p) => p.value)` does read each part again after `f`. Two tempo declarations need the form:
- `format`, once its earlier refusals are gone (T-P6-108, T-P6-109): `parts(…).filter(partFilter ?? (() => true))`. The function comes from the caller of an exported function. Probed on T-P6-98's branch: `ps.filter(f)`, `ps.filter(f ?? (() => true))`, the same through a `const`, `ps.filter((p) => f === undefined || f(p))` and `mk(s).filter(…)` over a fresh array are all `TSL-E309`; `readonly` fields do not help, since `readonly` is not a contract.
- `calendarDiff` (`src/diff.ts`, refused today): `diffUnit(current, target)` and `addUnit(current, -amount)`. It is not exported, and its two calls (in `diff`) pass functions of the program.

## Read first
- the head comment of `packages/front/src/ownership/external.ts`, spec 007 §9, `functionInputAssumptions` in `packages/front/src/external-reads.ts` (T-P6-91), T-P3-17, T-P6-72 (the ASSUMED contract of a port operation)

## Instructions
1. Decide the two cases apart, and record the decision before the code:
   - every function that can reach the parameter is in the program (`calendarDiff`): the bodies decide, with no assumption;
   - it comes from outside (`format`): a located reliance in the register ("writes nothing it is handed, keeps none of it"), as a port operation has, or the refusal stays. A reliance is a new trust in every theorem over the declaration, so it needs a decision record.
2. A function that keeps its argument and writes it later is as bad as one that writes it at once: test both.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] The decision is recorded and spec 007 §9 states it
- [x] `npx vitest run packages/front/test/supplied-function-hand-off.test.ts` → exit 0: both shapes, a supplied function that writes and one that retains its argument
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- An external's contract (T-P3-17); whether a supplied function answers equal calls equally (T-P6-91).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T20:44Z · wf147-impl-T-P6-110 · in-progress → review
- Did: decision [D-30](../../../../.tasks/decisions/D-30-supplied-function-hand-off.md), then the code (CCR-EL-379; EL-COMP-007 §9 *A supplied function*, EL-COMP-008, EL-COMP-013 §3).
  - (a) A private function whose every mention in its module is a call the program holds: the functions those calls hand it decide, no assumption. New `packages/front/src/ownership/callers.ts` reads the mentions off the syntax tree, because a refused declaration's calls have left the TSIR and `export { f }` leaves `exported` false.
  - (b) A parameter of an exported function, or a function-typed field of one: admitted, and the call's existing `a:function-input.<name>.<n>` entry also states that the function writes nothing it is handed and keeps none of it. A reliance no entry would state is an internal error.
  - (c) Every other function value of unknown body stays `TSL-E309`.
- Acceptance (on the rebased tree unless said):
  - `npx vitest run packages/front/test/supplied-function-hand-off.test.ts` and 15 other affected files (front 11, translate 3, `tests/` 2) → exit 0, 618 passed. A function that writes (`refusedWriter`) and one that keeps its argument (`refusedKeeper`) are rows of (a); Node shows why (b) needs its reliance for both.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, census unchanged
  - `npx vitest run packages/front` → not run, the reviewer's (§9.2 rule 1). 43 files that hold callbacks, 5575 tests, ran → exit 0, before the last rebase.
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `check-registries`, `check-links`, `check-ccr`, the `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` → exit 0. Check-steps `70`, `71-tsir-determinism`, `73`, `85`, `88` → exit 0 before the last rebase (`main` then brought T-P6-144 and T-P6-146); `71-census-freshness` → exit 0 after it, on the regenerated census (exit 1 before the regeneration). `node scripts/check-plan.mjs --touches-diff T-P6-110` → exit 0.
- Tree: 19ff9b294e13 (before this entry); base c58e08d8c
- Baseline-only: not run (no full check)
- Probes: 50 hand-applied mutants of `external.ts`, `callers.ts`, `external-reads.ts` and `extract.ts`: 34 killed in the first round (`supplied-function-hand-off`, `external-and-callback-mutation`, `function-parameter-determinism`, `effect-row-handoff`), 16 survivors. Of those, 7 got a test row and were killed in the second round by `supplied-function-hand-off.test.ts`; 7 were in redundant code, now simplified, and the 3 mutants of the code that replaced it are killed; 2 are left, both equivalent: `file === undefined` in `callers.ts` (every function of the program has a source file of the project; the type asks for the test), and `same(parent.expression, node)` for a call (it differs only for a function handed to itself, whose recursive function type is refused `TSL-E118`).
- Regenerated artifacts: goldens, Lean corpus, generality census unchanged. `.reports/tsl/census/qadi.json` regenerated: 95 → 96 of 986, `Wording.ts` `fieldsClause` (`fields.map(term)`) extracts.
- Flakes: none
- Deviations:
  1. The two tempo declarations are not extracted, so TSL-C3 does not move. `calendarDiff` waits on its only caller, `diff` (refused `TSL-E103`, `DiffOptions.skip`), under (a). `format` has earlier refusals (`TSL-E117` at `Format`, T-P6-109).
  2. D-30 was decided by the implementer, not by a panel; it adds a trust to theorems over case (b). The reviewer should judge it as a decision.
  3. Tests that used an exported function's parameter as "a function of unknown body" now use a private, uncalled one. `viaMap` of `record-fn-field-error-type` is admitted, and its caller `mapDbl` is compared between Node and the emitted Lean.
  4. Estimate miss: the claim listed too few files; five `plan(amend)` commits on `main`, each before its edits except the one for `fixtures/README.md` (append-only), which landed after the edit was committed on the branch.
- Open: `format` assigns `partFilter` from a record it also reassigns (`({ date: inputDateOrOptions, partFilter } = inputDateOrOptions)`). (b) refuses a field of a reassigned parameter, and a probe of that shape is refused `TSL-E215` first; check it when T-P6-109 lands.
- Next: review D-30 first, then `callers.ts`.

### 2026-12-24T20:58Z · wf147-rev-T-P6-110 · review → in-progress (changes requested)
- Did: §9 steps 1 to 4 on 43086af3e. D-30 is accepted as a decision, and so are deviations 1 to 6. One defect in the code, in the accepting direction, so it goes back (§9.2 rule 2).
- Findings:
  - [x] **F1 (soundness).** `searchName` in `packages/front/src/ownership/external.ts` keys `seen` by `scope.fn?.id ?? ""`, so every module constant shares one key space, and local ids are unique only inside a declaration (`l:g` in both constants below). The second constant's `g` is taken for the first's and never followed. A function that is the result of a call then reaches a private function's parameter with no refusal and no assumption, against D-30 (c):

    ```ts
    export interface Box { v: number }
    const read = (b: Box): number => b.v
    const mk = (n: number): ((b: Box) => number) => n > 0 ? read : (b) => b.v + 1
    const C1 = [1, 2].map((n) => { const g = read; return collA({ v: n }, g) })
    const C2 = [1, 2].map((n) => { const g = mk(n); return collA({ v: n }, g) })
    export const both = (): number => C1.length + C2.length
    function collA(b: Box, f: (b: Box) => number): number { return f(b) + b.v }
    ```

    Observed: `collA` extracted, its entry without the hand-off clause. Expected, and observed when `C1` is removed: `collA` `TSL-E309`, `C2` `TSL-E217`. Fix tried and reverted: give `Scope` the id of its declaration (function or constant) and key by it; the example is then refused and the 54 task tests pass.
  - [x] **F2 (test).** Add that shape to the fixture, with the good constant first, and show that the row kills the mutant that puts the shared key back for constants (the existing rows kill only the one that drops a function's id).
- Acceptance: the task test and 7 other affected files → exit 0, 472 passed; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; package suites and `pnpm check` not run (the outcome is not an approval).
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-110`, `check-registries`, `check-links`, `check-ccr` → exit 0. Tracker diff empty.
- Baseline-only: not run
- Probes: 17 hand-applied mutants of `external.ts`, `callers.ts` and `external-reads.ts`, 17 killed by `supplied-function-hand-off.test.ts`. About 95 throwaway declarations (aliasing through the result, writes after the hand-off, shadowing, reassignment, generics, overloads, exports by list, each built-in with a callback): no other wrong admission, and no internal error.
- Flakes: none
- Open: none. / Next: after F1 and F2, the review repeats for the new diff, then rebases and runs the pre-merge gate (`main` has moved: T-P6-111).

### 2026-12-24T21:08Z · wf147-impl-T-P6-110 · in-progress → review
- Did: both findings, commit f8585556b.
  - F1: `Scope` in `packages/front/src/ownership/external.ts` carries the id of its declaration, function or constant, and `searchName` keys a local by it. The reviewer's shape is now refused: the private function `TSL-E309`, the second constant `TSL-E217`.
  - F2: that shape is in `fixtures/supplied-function-hand-off/input.ts` (`refusedByConstants`, called by `handsRead` and then `handsAnswer`), with a row in `supplied-function-hand-off.test.ts`.
- Acceptance:
  - `npx vitest run packages/front/test/supplied-function-hand-off.test.ts` → exit 0, 55 passed
  - the task test and 14 other affected files (front 10 with the task test, translate 3, `tests/` 2) → 582 passed, 0 failed
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, census unchanged
  - `npx vitest run packages/front` → not run, the reviewer's (§9.2 rule 3)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-110`, the `--check` of `gen-tsir-goldens`, `gen-corpus-lean` and `gen-loop-examples`, check-steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions` → exit 0. No file under `spec/` changed since the review.
- Tree: 391029157ae1 (before this entry); base c58e08d8c, not rebased. `git merge-tree --write-tree main HEAD` reports no conflict.
- Baseline-only: not run (no full check)
- Probes: 4 hand-applied mutants of the new key, 3 killed, 1 equivalent.
  - the shared key put back for constants (`scope.fn?.id ?? ""`) → killed by `refusedByConstants is refused TSL-E309`, and by that row alone
  - no declaration in the key → killed by the same row and 4 others
  - `scopeOf("", constant.value)` where a constant's calls are entered → killed by `refusedByConstants is refused TSL-E309`
  - `scopeOf("", constant)` where a constant is followed by name → survives, equivalent: a constant's value holds a local only inside a lambda, and the search stops at a lambda, so no local is looked up in that scope
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open: none
- Next: review the diff of f8585556b, then rebase and run the pre-merge gate.

### 2026-12-24T22:47Z · wf147-rev-T-P6-110 · review → done (approved)
- Did: §9 steps 1 to 5 for the new diff (f8585556b), under §9.2. F1 and F2 are closed. No code or test change by the reviewer; the rebase conflict in `spec/README.md` (append-only) kept both rows, CCR-EL-379 renumbered to revision 1.386 above CCR-EL-380.
- Acceptance:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 10040 passed (record fd162d12754e057e), on base debfb216b
  - `npx vitest run packages/front/test/supplied-function-hand-off.test.ts` → exit 0, 55 passed
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `pnpm check` → deferred to the sentinel (§9.2)
- Pre-merge gate: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3741 passed (record e2c92152c298d334), on base 6c6fd9d62; the 8 files the wave names → exit 0, 312 passed. `main` then moved (T-P6-132, T-P6-135, T-P6-138, T-TRK-52): the test files those merges and this task change, and other affected ones → exit 0, on the final base (27 files, 1581 passed) and on the one before it (11 files, 182 passed).
- Cheap gates on the final tree: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-110`, `check-registries`, `check-links`, `check-ccr`, the `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`; check-steps `70`, `71-census-freshness`, `71-tsir-determinism`, `73`, `85` → exit 0. Check-steps `11`, `53`, `72`, `74`, `88` → exit 0 on the first rebase. Tracker diff empty.
- Tree: bd27a85d5f59 (before this entry); base af23a2156001
- Baseline-only: not run (no full check)
- Probes: 7 hand-applied mutants of `external.ts` and `callers.ts` (the shared key for constants; no declaration in the key; one key for the calls entered from constants, and from functions; a hidden caller taken for a body; no writers-only search; other mentions ignored), 7 killed by `supplied-function-hand-off.test.ts`; the shared key for constants by the `refusedByConstants` row alone. Throwaway declarations: a local `g` shared by a function and a constant in both orders, by two lambdas of one constant, an alias of a call's result, a lambda's parameter: each refused `TSL-E309`; two constants that both hand on `read`: extracted.
- Regenerated artifacts: unchanged by the rebase; `qadi.json` fresh at 96/986.
- Flakes:
  - the first run of the whole front suite → exit 1, 10 failed of 10004, in `front-hygiene`, `mutation-specs-effects-specs`, `scale-sweep` and `types`, 9 timeouts and one time budget, 1-minute load 52 at its end (15-minute 96). The four files together at load 27 to 52 → exit 0, 722 passed, and the second run of the suite passed. The test over its budget (20000 functions, 607 s) takes 26 s alone on the branch and 22 to 26 s on `main`: no slowdown.
  - `71-census-freshness` failed once, in the middle of the rebase, with two census workers `extraction-failed` (`Errors.ts`, `PortSpanEncode.ts`), on a machine short of memory; it passed on the final tree.
- Deviations: none
- Open: none beyond the implementer's note on `format` (T-P6-109).
- After `main` moved again (T-P6-139, base bfa735fd6): the same cheap gates and check-steps → exit 0; 26 test files (the changed ones, the panic sweep, the affected ones) → exit 0, 1907 passed.
