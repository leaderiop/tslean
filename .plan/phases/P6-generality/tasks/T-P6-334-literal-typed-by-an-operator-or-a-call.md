---
id: T-P6-334
title: "A literal with an empty list as the right side of `&&`, or returned by a callback without a result type, is refused TSL-E116"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27T17:38Z
size: S
priority: normal
depends_on: [T-P6-263, T-P6-361]
human_gate: null
touches:
  - "packages/translate/src/expr/conditions.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/fixtures/callee-option-unwrap/input.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/test/empty-list-below-an-operator.test.ts"
  - "packages/translate/test/empty-list-below-an-operator.test.ts"
  - "packages/translate/test/fixtures/empty-list-below-an-operator/**"
  - "packages/translate/test/fixtures/spread-with-an-empty-array/refused.ts"
  - "packages/front/test/spread-with-an-empty-array.test.ts"
  - "fixtures/README.md"
  - "packages/front/src/lower/expr/callback-place.ts"
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/callback-place/**"
  - "packages/front/src/lower/expr/ext-call.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/translate/src/expr/logic.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "vitest.config.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-C3]
adrs: []
evidence: ["commit 202c8d002", "commit 57c3d9c0d", "commit 669a348c2", "commit d415fc945", "commit 9c31d321f", "commit 96838f6a2"]
ccr: CCR-EL-452
---

# T-P6-334 — an empty list below `&&`, or in the result of a callback

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-263, from its probes. Loud: a located refusal, the same before that task, with a spread and without one.

## Goal
A literal that holds an empty list is typed by its place also where an operator or the result of a generic call stands between the two.

## Why
```ts
export interface F { readonly kids: readonly number[]; readonly n: number }
export const and = (o: F | undefined): F | undefined => o && { n: 1, kids: [] }                    // TSL-E116; accepted with kids: [1]
export const andList = (o: F | undefined): readonly number[] | undefined => o && []                 // TSL-E116
export const callback = (qs: readonly F[]): readonly F[] => qs.map((q) => ({ n: q.n, kids: [] }))   // TSL-E116; accepted with kids: [1]
export const lists = (qs: readonly F[]): readonly (readonly number[])[] => qs.map(() => [])         // TSL-E116
```
Since T-P6-263 a literal, a list, a conditional and a function that hold such a literal have the type their place demands (`LANDED`). Two holders do not:
1. `&&`: the literal itself is lowered at its place, but the result of the operator has the checker's type (`{ n: number; kids: never[] } | undefined`), which has no TSIR type. `||` and `??` are accepted.
2. A call: the checker infers the type argument of `map` from the callback (`{ n: number; kids: never[] }`), so neither the contextual type of the literal nor the type of the call has a TSIR type.

## Read first
- `packages/front/src/lower/expr.ts`: `LANDED`, `landedType`, `landedFunctionType`, `literalRecordType`, the lowering of `&&`

## Instructions
1. Red first, against Node: each form above, with a spread, under a nil, in a block body, and as an argument.
2. `&&`: the result is typed by its place where its right side is landed, as a conditional is.
3. The callback: the type parameter that only the callback fixes is the element the place of the call demands, when the call has such a place. Without one it stays refused. If the two parts have no common rule, split the task.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/empty-list-below-an-operator.test.ts packages/translate/test/empty-list-below-an-operator.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Out of scope
- A literal that no place types. `[]` at a union that holds a list: T-P6-306.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/landing.ts`, `expr/object-type.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-27T18:50Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the calls, the translation of `&&`, and the panic sweep, which gets a target for the reads of `callback-place.ts`.

### 2026-12-27T18:37Z · obj-O5 · handoff (claimed → review)
- In the entry of T-P6-306: one branch, one handoff.

### 2026-12-27T20:16Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the mutation scope and its test, which list each source file of the front end; `callback-place.ts` is new.

### 2026-12-27T20:38Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the test that expected `g && g(n)` to be refused; it is accepted now and gets rows.

### 2026-12-27T20:54Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the guard that counts the unwrapped callees of the fixture; two more are emitted since `g && g(n)` is accepted.

### 2026-12-27T21:18Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the condition of an `if`. `u && n` has a value since this task, and a condition took it, so `narrowed-constant.test.ts` was red.

### 2026-12-28T01:08Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O5-rev-306 (with T-P6-306), in the entry above. It lands with the first train of O1, whose commits I replayed on T-P6-451 (`git range-diff`: nothing lost). The evidence names the commits of the branch.
- Green on the train: typecheck, 53 goldens and 158 corpus files identical, the digest of the corpus unchanged, `tests/drt-mutation-post-state.test.ts`, `unsound-programs`, `false-theorems`. The gate follows.

### 2026-12-28T08:25Z · obj-O1-rev-401 · repair in the gate
- `Array.isArray(v) ? v.map((x) => x) : []` at a `readonly unknown[]` was refused `TSL-E305` with a reason about a record, and `TSL-E100` ("a value typed `any` cannot be verified") before this task. The place decided the type parameter although the checker inferred `any` for it, which is not a result that is too narrow. `demandedResult` leaves such a call to the checker's type, so the reason is the `any` again.
- Held by the row `mapped` of `element-of-narrowed-unknown.test.ts`, unchanged: red before, green with it.
- **Review of the repair:** approved at f923f9d30 by agent a868d9042a7000864 (obj-O1-rev-430): 34 functions on main, before and after the repair; none is lost, and the six forms this task wins stay won.
- **Open, filed as T-P6-487:** an `any` below the inferred type (`v.map((x) => [x])`, `v.map((x) => ({ x }))`) is still refused with the reason about a record. A wrong text, no wrong result.
