---
id: T-P6-251
title: "A record that a type predicate claims is a text (`{ length: number }` tested by `x is string`) is emitted as the record at a text's place: Lean rejects the module"
phase: P6
lane: translate
status: review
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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
