---
id: T-BLT-35
title: "An empty array literal bound to a typed local is emitted as an untyped `[]`: Lean cannot elaborate `xs.length` on it"
phase: BLT
lane: translate
status: done
owner: wf12-impl-T-BLT-35
claimed_at: "2026-11-30T06:40:43Z"
size: S
priority: normal
depends_on: [T-BLT-34, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-OUT-14]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/empty-array-local.test.ts"
  - "packages/translate/test/fixtures/empty-array-local/**"
  - "packages/translate/test/rest-params.test.ts"
  - "vitest.config.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.44]
fulfils: []
relates: [T-BLT-34, T-CHK-14]
---

# T-BLT-35 — Typed empty array literal

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-CHK-14 implementer (`[impl-chk14]`). Pre-existing on `main`, not generic-specific; a loud Lean elaboration error, never a silent wrong value.

## Goal
`export function plainEmpty(n: number): number { const xs: number[] = []; return n + xs.length }` translates to Lean that elaborates and agrees with Node.

## Why
The translation is `let xs := []` followed by `TsLean.Array.length xs` (`xs : List (?m n)`), and Lean reports `don't know how to synthesize implicit argument α`. The element type is known from the declared local type; the emitted list literal carries no ascription. Reproduced on `main` with the real compiler (`lean()` probe) while writing the T-CHK-14 Node-vs-Lean rows (the first draft of `g<T = number>` used the same shape).

## Findings addressed
- C03.44: closed.

## Acceptance criteria
- [x] a Node-vs-Lean row for the program above (and the generic `const xs: T[] = []` of a monomorphized instance) passes through `lean()`
- [x] `pnpm check` exits 0 (baseline-only: see the handoff)
- [x] `node scripts/check-plan.mjs` exits 0

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:45Z · wf12-impl-T-BLT-35 · in-progress → review
- Did: `packages/translate/src/expr.ts` (array literal case): an empty literal `[]` is emitted as `(TsLean.List.ofArray [] : <tyOf(literal type)>)`, the way T-BLT-25 ascribes `JsMap.empty`. New `packages/translate/test/empty-array-local.test.ts` + fixture `fixtures/empty-array-local/` (plainEmpty = the task's program, a string local, a nested `[[]]`, an empty local concatenated with a number list, and `const xs: T[] = []` in the monomorphized instances `genericEmpty__str` / `genericEmpty__bool`); text pins, Node-vs-Lean `#guard` rows through `lean()`, a Node-contradicting control.
- Red first: with the fix stashed the new file fails 2/4 (`failed to infer \`let\` declaration type`, the reported error), green with it.
- Scope amendments (§6.3), all consequences of one uniform rule (every empty literal is ascribed; expr.ts cannot tell a typed-local initialiser from other sites):
  - `vitest.config.ts`: the new Lean-spawning test listed in SPAWNING_TESTS (tests/vitest-projects.test.ts requires it). This made check-plan V8 report unordered overlaps with todo T-TRK-16/T-TRK-29/T-BLT-21; resolved by plan commit 1eca3be3 on main under the lock (T-TRK-16 depends_on += T-BLT-35; T-BLT-21 and T-TRK-29 already follow T-TRK-16), same shape as T-BLT-25's 01366dd6. Reviewer: please confirm the edge.
  - `packages/translate/test/rest-params.test.ts`: the empty rest pack `sum()` now reads `sum (TsLean.List.ofArray [] : (List TsLean.JsNum))` (one expectation updated).
  - `lean/TsLean/Examples/EmittedLoops.lean` (gen-loop-examples): one line, `let mut xs := (TsLean.List.ofArray [] : (List TsLean.JsNum))`; `lake build TsLean.Examples.EmittedLoopProofs` ok, step 53 passes.
  - `lean/TsLeanCorpus/**` (regenerated, R1): PaymentService (initialPaymentState's two empty fields) and PermissionProvenance (3 empty lists) gain ascriptions; both modules build.
  - `packages/cli/test/golden/corpus.report.digest.json` (R3): only `report.bytes`/`report.sha256` change (+95 bytes of ascription); claims part `jq -S '{verdict, steps, summary, register, theorems}'` byte-identical to main (diff empty); verify verdict pass, 586/586 PROVEN. `.reports/tsl/verify/report.json` was restored, not committed (not in touches; it is stale on main by design).
- Acceptance:
  - Node-vs-Lean rows: `pnpm vitest run packages/translate/test/empty-array-local.test.ts` → 4 passed (lean() status 0, no error; control fails as required)
  - `pnpm check` (detached, on the tree rebased onto 1eca3be3) → exit 1 with only: the 3 KNOWN-FAILURE evaluate-decision.differential tests, and 2 tests of `packages/cli/test/oracle-build.test.ts` (load flake: `lake env lean --version` reported "" under load avg ~26-38). Re-run alone: `pnpm vitest run packages/cli/test/oracle-build.test.ts` → 22 passed (loadavg 33.21 before / 37.04 after). Every other step (90, check-steps 49-90 included) passed; vitest is the last step so nothing was skipped. baseline-only: yes (with the known oracle-build load flake, §11.10). The later fixture row (spreadEmpty) touched only the test fixture; its file re-run → passed.
  - `node scripts/check-plan.mjs` → exit 0 (544 tasks valid; 2 tracker-stale warnings, by design on a branch)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `gen-corpus-lean.mjs --check` → 138 byte-identical; `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-loop-examples.mjs --check` → passed in the full run (step 53); vitest `empty-array-local`, `rest-params`, `expr`, `tests/vitest-projects` → 34 passed.
- Mutations: (1) fix removed → 2/4 fail; (2) ascription forced to `(List Bool)` → 2/4 fail (text pin + Lean, through the spreadEmpty row; before that row the Lean test survived because `length` ignores the element type, which is why the row was added); (3) guard widened to `items.length <= 1` → 2/4 fail (nested and spread rows). No survivors.
- `git diff --stat main...HEAD`: 11 files, all inside the amended touches; no tracker edits on the branch.
- Note for the reviewer: plan commit ac7cd803 (wf12-impl-T-P5-10) amends T-P5-10's touches with `packages/translate/src/expr.ts`, so the two in-flight tasks share expr.ts (V9-type overlap, made after my claim). My change is 3 lines in the array-literal case; whichever merges second rebases.
- Open: none.


### 2026-11-30T07:40Z · wf12-rev-T-BLT-35 · review → done
- Review (§9.1): diff matches the goal (3-line ascription in the array-literal case of `packages/translate/src/expr.ts`, new test + fixture); `git diff --stat main...HEAD` 11 files, all inside the amended touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Deviation (§6.3, every empty literal ascribed) accepted: reproduced with a throwaway probe (return position, conditional arm, record field, optional record field, readonly parameter argument, `let` reassigned with a spread): every site gets the literal's own contextual type and elaborates; the downstream changes (rest-params expectation, EmittedLoops line, corpus PaymentService/PermissionProvenance, digest bytes/sha) are generator outputs of that rule. Plan commit 1eca3be3 (T-TRK-16 depends_on += T-BLT-35) confirmed: `node scripts/check-plan.mjs` exit 0 (V8 clean).
- Observation (pre-existing, not a regression, not blocking): `const xs: number[] | undefined = []` (and `| null`) fails to elaborate on main AND on the branch. The front types an empty literal with its whole contextual type (`packages/front/src/lower/expr.ts` ~1057, `common ?? contextualType`), so the literal is typed `Option (List JsNum)` and no `some` conversion is emitted; on main Lean reports `List.isNone` missing, on the branch `Type mismatch` on the ascription. The non-empty `= [n]` is wrapped in `some` and elaborates. Loud, never silent; worth filing as its own C03/FLOW finding.
- Acceptance re-run (clean branch): `pnpm vitest run packages/translate/test/empty-array-local.test.ts packages/translate/test/rest-params.test.ts tests/vitest-projects.test.ts` → 3 files, 16 passed; `node scripts/check-plan.mjs` → exit 0 (546 tasks valid, 2 tracker-stale warnings, by design on a branch).
- Mutations (implementation, against empty-array-local.test.ts): M1 fix removed → 2/4 fail; M2 ascription `(List Bool)` → 2/4 fail; M3 guard `<= 1` → 2/4 fail; M4 fixed `(List TsLean.JsNum)` → 1/4 fail (text pin; Lean rows alone survive since `length` ignores the element type); M5 `List _` → 2/4 fail; M6 ascription without parentheses → 2/4 fail. Tests: T1 control made to agree with Node → fails; T2 plainEmpty expected +1 → fails; T3 spreadEmpty expected +1 → fails. No survivors.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `gen-loop-examples.mjs --check` → exit 0; `pnpm vitest run packages/translate/test/expr.test.ts` → 18 passed.
- Rebased onto 4c8950a0 (T-P5-07 merge). R4: TSIR goldens and Lean corpus `--check` byte-identical; digest regenerated (`pnpm ts-lean verify --gate --report … --digest …`, verdict pass, 586/586 PROVEN) → byte-identical to the branch's committed digest, claims part `jq -S '{verdict, steps, summary, register, theorems}'` identical to main; `.reports/tsl/verify/report.json` restored.
- Full `pnpm check` (once, detached, on the tree rebased onto 4c8950a0) → exit 1: 89/90 steps ok; vitest 4 failed / 11944 passed: the 3 KNOWN-FAILURE evaluate-decision.differential tests and `packages/translate/test/scale-translate.test.ts > 5,000 top-level functions` (ratio 3.24 vs < 3, a timing assertion under load). Re-run alone: `pnpm vitest run packages/translate/test/scale-translate.test.ts` → 5 passed (loadavg 34.43 before / 33.04 after). baseline-only: yes (plus one timing flake that passes alone, §11.10).
- main then moved to c82bdbbe (plan-only filing of T-FLOW-33/34, no code): rebased, `node scripts/check-plan.mjs` exit 0; nothing else affected.
- Note: T-P5-10 (in flight) also lists expr.ts; it rebases over this 3-line change.
- Verdict: approved; status done.
