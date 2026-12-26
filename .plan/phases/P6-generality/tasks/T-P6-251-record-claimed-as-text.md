---
id: T-P6-251
title: "A record that a type predicate claims is a text (`{ length: number }` tested by `x is string`) is emitted as the record at a text's place: Lean rejects the module"
phase: P6
lane: translate
status: done
owner: wf190-impl-T-P6-251
claimed_at: 2026-12-26T15:06Z
size: S
priority: normal
depends_on: [T-P6-244]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/record-claimed-as-text.test.ts"
  - "packages/translate/test/fixtures/record-claimed-as-text/**"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-251 — a record claimed to be a text

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-impl-T-P6-244, from its probes. The module is rejected by Lean, so no wrong value is silent.

## Goal
A read of a place that is stored as a record, where a type predicate claims its value is of a type with no fields (a text), has a located refusal, whatever the read is used for.

## Why
```ts
interface Len { readonly length: number }
const isText = (x: Len): x is string => true
export function length(x: Len): number { return isText(x) ? x.length : 0 }
export function returned(x: Len): string { return isText(x) ? x : "" }
```

`Len` is satisfied by a text, so the checker accepts the predicate, and the Lean value is still the structure `Record_Len`. The reads are emitted as `TsLean.JsString.length x` and `x`: `Application type mismatch: x has type Record_Len but is expected to have type JsString`. The same holds for an argument of a function, a name (`const y = x`), a field (`h.l`) and the option of the record. A list filtered by the predicate, and a claim that the record is an array, a tuple, a set or a map, are refused `TSL-E500` ("to a type the model has no narrowing to").

T-P6-244 decides which property a value of a given type has. Here the type itself is not the one the value is stored at, so its rule does not apply.

## Read first
- `packages/translate/src/expr.ts`: `claimedContainer` (a claim is asked only where both types are containers), `elementNarrowing`, `storedReceiver`

## Instructions
1. Red first: a field read, an argument, a return, a name, a field path, an option of the record, an element of a list.
2. Decide it where a claim about a container is decided (`claimedContainer`): a container claimed to be of a type that is no container is a claim with no narrowing. No list of consumers.
3. Probe the other pairs the checker accepts (a record of optional fields, `{ readonly size: number }`, a union of kinds with a record member) and cover those with the same cause.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/record-claimed-as-text.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0, the first red before the fix, the rest of the module elaborated by real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A field claimed of a value that is no record (T-P6-244).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T15:19Z · wf190-impl-T-P6-251 · in-progress → review
- Did: `packages/translate/src/expr.ts`. New `claimsAnotherKind(held, claimed)`: a list, a tuple, a set, a map, a function or a record (`containerKind`) claimed to be of any other kind, and a union of kinds claimed to be of a kind it has no narrowing to. Three places ask it:
  - `claimedContainer`: a read of the value is refused `TSL-E500` (`refuseKind`, which names both types), whatever it is read for. No list of consumers.
  - `ofHeldKind`: a test of the value (`typeof`, `Array.isArray`, its truthiness, a nil test) reads the place at the type it is stored at. The static answers of a type test (`typeofDecision`, `typeTestDecision`) now take `heldType`, not the type recorded.
  - the `call` case: the callee is no expression, so `x()` of a record claimed to be a function is refused there.
- **Worse than filed: wrong values were silent.** With `expr.ts` of `main`, `typeof x` of a `Len` claimed `string` is the constant `"string"`, `typeof x === "string"` and `Array.isArray(x)` (claimed a list) are `true`, `typeof x` claimed a function is `"function"`, and Lean accepts them. Node gives `"object"`, `false`, `false`, `"object"` for `{ length: 2 }`. These are answered from the value held now, so they are emitted, not refused.
- `held-types.ts` (T-P6-225), looked at first: it gives a type to what is made of a claimed record that lacks a field. It keeps the claimed type where the kind differs, and says nothing of the read itself; `ofHeldKind` / `heldType` are the place that knows what a read holds, so the rule is there.
- Neighbours probed and covered: a claim of a text, a literal, a union of literals, a number, a boolean, a `Date`, a list, a set, a map, a function, a union of kinds; of a record with an optional field, with none, `{ size: number }`, a union of kinds with a record, a module constant; by `asserts` and by a `typeof` test in place; through an option, a field, an element, a tuple member, a loop, a closure.
- Acceptance:
  - `npx vitest run packages/translate/test/record-claimed-as-text.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0. With the `expr.ts` of `main` the first is red, 3 of 3 tests
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Tests the diff affects: 161 files of `packages/translate/test` by name (claims, predicates, type tests, unions, `mutation-expr-s*`, the source guards) → exit 0, 2335 passed. `tests/vitest-projects.test.ts` → 0; `packages/cli/test/scale-bound.test.ts pipeline.test.ts` → 0; `packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → 0. The whole suite is the reviewer's.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-251`, `gen-tsir-goldens --check`, `gen-loop-examples --check`, `tsl-census --corpus generality --check` → 0; `node scripts/run-check.mjs --step` of 10 11 12 13 60 65 66 67 70 74 77 79 82 83 84 85 86 → 3 (the pass of a partial run)
- Implementer mutations: 18 applied, on a green baseline, 17 killed, 1 equivalent. RC = record-claimed-as-text, FA = field-added-by-predicate.
  - `claimedContainer` does not refuse → RC; the type held loses the option → array-claimed-nils; a nil is another kind → tested-claimed-nil
  - union of kinds: another union is another kind → FA; a kind it has is another kind → FA, RC; never another kind → RC
  - a stored value of no kind counts (`unknown`) → RC, unknown-inspection; only a claim of no kind counts → RC; a tagged union has no kind → FA; a record has none → RC; a function has none → RC
  - `ofHeldKind` without the rule → RC; `typeofDecision` by the claimed type → RC; `typeTestDecision` by the claimed type → RC; a union of kinds undecided in it → RC
  - call: no check → RC; the option of the callee not looked through → RC
  - equivalent: `typeTestDecision` answers `isArray` of a union of kinds too. `unionIsArrayTerm` answers it before, for every union that is not an option of both nils, and that one returns earlier.
- hub packages/translate/src/expr.ts: clean with T-P6-293 (`git merge-tree --write-tree --name-only tsl/T-P6-293-external-lossy-value HEAD` → exit 0)
- Baseline-only: no full check run (§9.2). Regenerated artifacts: unchanged. Flakes: none.
- Deviations: 1. Tests of the kind of a claimed value are answered, not refused: the Goal asks a refusal of a read, and the value held gives Node's answer. 2. `const y = x` alone, and the statement `x;`, are refused too, though nothing reads the value after: the name would have the type claimed. 3. `packages/translate/test/mutation-model-run-exprs.test.ts` (touches +, in the claim commit): one node read a module function at the type `num`, which the rule now calls a claim; it has the type of the function.
- Open: T-P6-336 (filed): `x(1)`, a call **with an argument** of a value claimed to be a function, ends the whole extraction with an internal error in the flow walk of the front end (`packages/tsir/src/flows.ts`), before the translator can refuse it. Not a case of this task: another package, and an invariant T-FLOW-15 pins.
- Rebased onto `main` 92b264b9e (T-P6-301 included), no conflict. Run again there: eight files (this task's, field-added-by-predicate, mutation-model-run-exprs, container-of-a-claimed-record, claimed-element-types, array-claimed-nils, text-cast-to-a-tag, tested-claimed-nil) → exit 0; `gen-corpus-lean --check`, `typecheck:packages`, `--touches-diff` → 0. The other results above are from before the rebase.
- Next: the reviewer runs the pre-merge gate of §9.2.

### 2026-12-26T15:31Z · wf190-rev-T-P6-251 · review → in-progress (changes requested)
- Verdict: changes requested. The rule is right and holds for a record, a list, a function and a union of kinds; it skips one kind of stored value, with the same defect and the same silent wrong values.
- Findings:
  - [x] **F1. A value stored at a library or opaque type (`x: {}`, Lean `TsLean.TslValue`) is not covered.** `containerKind` returns `undefined` for `lib` and `opaque`, so `claimsAnotherKind` is `false` and everything is decided by the type claimed. `{}` is extracted as `{ k: "lib", model: "lib:ts/__type#type" }`; the tests cover only its named form `interface Empty {}`. On the branch, as on `main`, with `const q = (y: {}): y is … => true`:
    - silent, accepted by Lean, not Node's value for `{}`: claimed `string`, `typeof x` is `"string"` and `typeof x === "string"` is `true` (also at a field `h.v`); claimed `readonly number[]`, `Array.isArray(x)` is `true`; claimed `Date`, `x instanceof Date` is `true`. Without the claim, `typeof x === "string"` and `Array.isArray(x)` of the same `x` are refused `TSL-E500`.
    - rejected by Lean, the defect of this task: `return x` claimed `string`; `x ? 1 : 2` claimed `number`; `x.k` claimed `{ k: number }`; `x()` claimed `() => number`; `x ?? ""` of `{} | undefined`; `x.getTime()` claimed `Date`.
    - Same cause, same function: with one line in `containerKind` (`lib`, and `opaque` unless `isUnknownType`, are a kind) all are refused except the two `Date` cases; the 175 test files of `packages/translate/test` that name claims, predicates, libraries, `instanceof` or Effect stay green (1712 tests) and `gen-corpus-lean --check` is byte-identical. That line is a trial, not the fix: `Date` is `opaque` (`es/Date`), so it must be another kind than `{}`, and a library value narrowed by a guard of its library to another type of that library must stay as it is. Keep the `unknown` carrier out.
    - Add rows for each case above, elaborated by real Lean, with mutants of the new branch.
  - [x] **F2. The refusal of a test names the type claimed.** With F1 closed, `typeof` / `isArray` of a claimed `{}` says "on a `str` value is not decided by its static type"; it should name the type held.
  - [x] **F3. Two of my mutants survive:** `set` removed from `containerKind`, and `map` removed from it (this task's test, field-added-by-predicate and tested-claimed-nil stay green). Add a row where a stored set and a stored map are claimed to be another kind, or record why the older path (`elementNarrowing`) gives the same refusal on every reachable input. The message differs for `Readonly<Record<string, number>>` claimed `{ readonly a: number }`.
- Deviations: 1 (a test of the kind is answered from the value held), 2 (`const y = x` and `x;` refused) and 3 (the test node typed as a function) accepted. A text, a list and a function passed at a record place are refused `TSL-E305`, so the answer of the record is the right one.
- Checked on 705718e8d:
  - `npx vitest run packages/translate/test/record-claimed-as-text.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0 (8 tests); `gen-corpus-lean.mjs --check` → 0; `gen-loop-examples.mjs --check` → 0; `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-251` → 0; no tracker edit
  - about 150 probe functions, extracted, translated with `main` and with the branch, and elaborated: no wrong answer and no Lean error for a value stored as a record, a list, a function or a union of kinds
  - 10 reviewer mutants: 8 killed, 2 survive (F3)
- Not run: the pre-merge gate, the rebase (step 5 is for an approval). Baseline-only: not measured.
- Next: the implementer closes F1 to F3.

### 2026-12-26T15:51Z · wf190-impl-T-P6-251 · in-progress → review (F1 to F3 closed)
- **F1, closed.** `containerKind` is now `valueKind`: a value of a library type or of an opaque one has a kind too, by its **carrier**. That is the one of its own model (`Date`, `RegExp`, `Effect`, `Option`, `Result`, whatever the type arguments), or the uninterpreted `TsLean.TslValue` all others share, `{}` included. So `{}` claimed `Date` or `Effect` is another kind; a guard between two values the model does not see into leaves the value as it is; `Effect<S>` claimed `Effect<A>` takes the path it took. The `unknown` carrier has no kind.
  - Not "one kind per library", which I tried first: two uninterpreted values are one Lean value, and no reader answers differently for them; `es/Error` and `es/Date` are of one library and have two carriers.
  - All the cases of the finding are refused `TSL-E500`, both `Date` ones included. Neighbours found and closed by the same rule: `{}` claimed a set, a tagged union, a union of kinds, a literal, an `Effect` (the last was rejected by Lean); a `Date` and an `Effect` claimed a function and called (both rejected by Lean).
- **F2, closed.** The refusals of `typeof`, `Array.isArray` and `instanceof` name the type held: `{}` claimed `string` says "on a `lib` value", as where nothing is claimed. A refused read names a library type by the id of its model (`lib:ts/__type#type`, `pkg:effect/Effect#Effect`), as the conversions do, not `lib`.
- **F3, closed.** Rows for a stored map claimed a record (source), and for a set, a map, a list and a tuple claimed a function (TSIR: I found no source form that shows a set). `typeof` answers `"object"`, the read is refused.
- **A failure of my first commit, fixed.** `mutation-model-run-stmts.test.ts` was red on the branch since 93f47b70e, and neither handoff names it: two nodes read a record local at the default type `num`, which the rule rightly calls a claim. They have the type of the record now. Touches + that file, on `main` (plan(amend), §6.3).
- Implementer mutations, 13 of 13 killed by record-claimed-as-text: `set`, `map`, `tuple`, `array`, `fn` removed from `valueKind`; `lib` has no kind; `opaque` has none; `unknown` has one; every library value is of one kind; each is of a kind of its own; the `instanceof` refusal and the test refusal by the type claimed; the model id not named.
- Acceptance:
  - `npx vitest run packages/translate/test/record-claimed-as-text.test.ts packages/translate/test/field-added-by-predicate.test.ts` (with named-unknown-list and the two mutation-model-run files) → exit 0. `refused.ts` has 22 new functions, `input.ts` 2; both modules elaborated by the real Lean
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Tests the diff affects: 151 files (claims, predicates, `instanceof`, Effect, `mutation-expr-s*`, `mutation-model-run*`, guards, `packages/cli/test/{scale-bound,pipeline}`) → 2267 passed, 1 failed, the stmts file above; it passes after its fix (`mutation-model-run*` and this test: 570 passed). 24 more files (`mutation-*`, `lean-*`) → exit 0, 730 passed. These ran before the rebase below; the acceptance and gate lines after it. The whole suite is the reviewer's.
- Cheap gates, after the rebase: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-251`, `gen-tsir-goldens --check`, `gen-loop-examples --check`, `tsl-census --corpus generality --check`, `packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → 0; `run-check.mjs --step` of the 17 static steps of §9.2 → 3 (its pass)
- hub packages/translate/src/expr.ts: clean with T-P6-293. `git merge-tree` exits 1 for `spec/README.md` alone, which conflicts between T-P6-293 and `main` too and which this branch does not touch.
- Rebased onto `main`, no conflict. Baseline-only: no full check run (§9.2). Regenerated artifacts: unchanged. Flakes: none.
- Deviations: `Error`, `RegExp` and `Option` claimed of `{}` are TSIR rows: the front end refuses the source forms I tried.
- Next: the reviewer runs the pre-merge gate of §9.2.

### 2026-12-26T16:13Z · wf190-rev-T-P6-251 · review → done (approved)
- Verdict: approved, merged under §9.2. F1, F2 and F3 are closed. The rule goes by the kind of the value stored, and no list of consumers is left.
- Independent probes: about 135 functions, extracted, translated with the `expr.ts` of `main` and with the branch, and elaborated by real Lean: exhaustive switches, guards of `Option` and `Result`, `Date` in a union, brands and intersections, tuples, reassignments, `every` / `find` / `filter`, `switch (typeof x)`, closures. No Lean error on the branch. Nothing `main` emitted correctly is refused now; what is newly refused reads, or tests without an answer, a claimed value.
- The answer "object" is right for every caller: a text, a number, a list, a function, a `Date` or a set passed where a record, `object` or an empty interface is declared is refused `TSL-E305` (14 callers).
- Reviewer mutants: 14 applied to the rule and its call sites, 12 killed by this task's tests, 2 survived. Rows added for both (§9.2 rule 2), and each now kills its mutant:
  - the kind is the whole Lean type, type arguments included → `effectArgs` in `refused.ts` (an `Effect` claimed with other arguments keeps its own refusal)
  - the type held loses the option in `claimedContainer` → `keptAnyOption` in `refused.ts` (a claimed `{} | undefined` returned as such is the value stored); `keptAny` is its form without the option
- Deviations accepted: touches + mutation-model-run-stmts.test.ts (two nodes read a record at `num`); kinds by carrier; the TSIR rows.
- Acceptance: `npx vitest run packages/translate/test/record-claimed-as-text.test.ts packages/translate/test/field-added-by-predicate.test.ts` → 0; `gen-corpus-lean.mjs --check` → 0, 158 files byte-identical; `pnpm check` deferred to the sentinel (§9.2).
- Pre-merge gate, on the tree rebased onto 67e38642d:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → 0, 4568 passed, 326 files
  - `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-251`, `gen-tsir-goldens --check`, `gen-loop-examples --check` → 0
  - the 17 static steps of §9.2 rule 3 → 3 (its pass); `71-census-freshness` → 3
  - the source guards → 0; the eight cross-package files of the wave prompt → 0; the corpus report digest → 0; `packages/cli/test/{scale-bound,pipeline}.test.ts` → 0
- `main` moved (T-P6-309 and plan commits): rebased again, its test files and this task's → 0, `typecheck:packages` → 0. `npx vitest run tests/vitest-projects.test.ts` → 1, **not this task's**: rule (d) names `tests/unsound-programs-open-tasks.test.ts` (464e4f6f1, T-P6-309), which is missing from `SPAWNING_TESTS`. The same test fails the same way on `main` cbf1e975a alone, in a clean worktree; it was green on this branch before that commit. It is the sentinel's (§9.2 rule 5).
- R4: no regenerated artifact listed or changed. full-check: deferred to the sentinel. Baseline-only: no full check run. Flakes: none.
