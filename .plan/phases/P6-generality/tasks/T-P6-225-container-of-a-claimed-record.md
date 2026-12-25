---
id: T-P6-225
title: "A list, an object or a function made of a record that a type predicate adds a field to is refused where nothing reads the field"
phase: P6
lane: translate
status: review
owner: wf186-impl-T-P6-225
claimed_at: 2026-12-25T22:36:43Z
size: M
priority: normal
depends_on: [T-P6-223]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/fixtures/container-of-a-claimed-record/**"
  - "packages/translate/test/fixtures/field-added-by-predicate/**"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/fixtures/array-claimed-nils/input.ts"
  - "packages/translate/test/fixtures/array-claimed-nils/refused.ts"
  - "fixtures/README.md"
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - "packages/translate/test/layout-problems.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-405
---

# T-P6-225 — container of a claimed record

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf178-impl-T-P6-223, from its probes. A located refusal, never a wrong value.

## Goal
A list, an object, a function or a call that holds a record claimed to have more fields is emitted when the program uses only the fields the record is stored with.

## Why
```ts
interface B { readonly v: number | undefined }
interface Extra { readonly v: number | undefined; readonly z: number }
const isExtra = (b: B): b is Extra => b.v !== 5
function list(b: B): number { if (isExtra(b)) { const xs = [b]; return xs.length } return 0 }
function mapped(xs: readonly B[]): readonly (B | null)[] { return xs.map((x) => (isExtra(x) ? x : null)) }
function closure(b: B): number { if (isExtra(b)) { const f = () => b; return f().v ?? 0 } return 0 }
```

T-P6-223 gives a name, a conditional and an assignment the record the value is stored as (`expr.ts#heldRecord`, `namedType`). An element of an array literal, a field of an object literal and the result of a function land at the claimed type instead, so the three functions are refused `TSL-E500`. Before T-P6-223 these three were emitted (Lean infers `List B` and `B → B`), while the same shapes with a read of the field, or a landing at a written type, were rejected by Lean with their whole module.

## Read first
- `packages/translate/src/expr.ts`: `heldRecord`, `checkHeldRecord`, `heldAs`, `storedType`; the handoff log of T-P6-223

## Instructions
1. Red first: the three functions above, an object literal with no written type, a tuple, a nested list, a `filter` or a `find` after the `map`.
2. Extend the type the value is held at to these forms as one function of the expression (the elements of a literal, the result of a lambda, the element a callback returns), and read `xs[0]`, `o.f` and `f()` from it. Do not add a case per consumer.
3. A use of the added field through any of them stays refused where it is made.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/container-of-a-claimed-record.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0, the first red before the change, each function run in Node and in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A claim that changes the type of a field the record has (T-P6-197).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T23:15Z · wf183-impl-T-P6-225 · in-progress → review
- Did:
  - New `packages/translate/src/held-types.ts`, one pass over the program before it is indexed (`translation.ts`). It gives each list, tuple, object, function, conditional and library call the type of what it holds (`[b]` is a `B[]`, `() => b` a `() => B`), and each read of one (`xs[0]`, `o.f`, `f()`, a loop variable, a callback parameter) what it reads. One function of the expression decides (`Holder.expr`). A program without such a claim is returned as it is.
  - `expr.ts`: a value that lands where an added field is declared is refused from the type it was claimed at (`claimedType`, `lackedField`), at any depth; a `_tag` test of a record without the field is refused.
  - One owner for the rules both files need: `present`, `namesOf`, `keepsFields`, `valueBranches` and `lackedField` live in `held-types.ts`, and `expr.ts` asks them (its own copies, and its loop over the fields of a landing, are deleted). What stays apart: the pass compares TSIR types, `expr.ts` Lean types, because the Lean names do not exist before the program is indexed.
  - A claim that adds a field and also changes the type of another (`{ v: number; z: number }` of `{ v: number | undefined }`) holds the record claimed without the added field, checked where the value lands as T-P6-197 does. The draft refused every use of such a value but a direct read of its field. A recursive record with a changed field stays refused, as in T-P6-197.
- Reconciled: T-P6-244 (`hasProperty`) needed no change. T-P6-216 was tried in a temporary merge: the container tests pass there, with four more functions that read `p?.[0]` and `p?.length` of an optional tuple holding a claimed record, and two that read the added field and are refused. They cannot be in this branch before that task merges.
- Acceptance:
  - `npx vitest run packages/translate/test/container-of-a-claimed-record.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0 (part of the affected run below); every function runs in Node and in real Lean, except `placed`, `fromArguments` and `lastOf`, which call an external and are only elaborated. Red before: with the `expr.ts` and `translation.ts` of `main` the 3 tests of the first file fail, and 90 of the 112 functions and constants of `input.ts` are refused
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-225` (15 paths), `gen-tsir-goldens --check`, `gen-loop-examples --check`, `drt-mutation.mjs --check-fresh`, `tsl-census.mjs --corpus generality --check` → exit 0; the 17 static steps of §9.2 with `TSL_PARTIAL_OK=1` → exit 0; the source guards → 14 files, 267 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → passed
- Tests the diff affects: 211 files of `packages/translate/test` by name, on the tree rebased onto 3aa718481 → exit 0, 2889 passed. The package suite is the reviewer's.
- Probes: about 130 throwaway functions against Node in Lean (late `let`, loops, `push`, `concat`, `toSorted`, `flat`, spreads, branches, reassigned functions, defaults, annotated containers, functions passed to functions, false claims of a tag): no emitted function disagrees with Node, except the one filed below.
- Mutations: 53 hand-applied, 51 killed by the three test files `container-of-a-claimed-record`, `field-added-by-predicate` and `array-claimed-nils`. Killed: the claim (lacks, tagged union, changed field, inner field, recursion, kinds, tag), the declared record (variant, tag, smaller of two), the reads (direct, map, constant, loop, `yield*`), joined branches and `&&`, tuples and lists, merges (clash, order, optional source, pinned), callbacks (parameters, result, kept elements, no receiver, Effect rows), landings (`lackedField` in a library type, a union of kinds and an inner field; both callers in `expr.ts`), the `_tag` test, the outcomes of added declarations. The 2 survivors were code with no effect (a rest mark and a library case in `sameType`) and are deleted.
- Tests moved: seven functions of `field-added-by-predicate/refused.ts` are emitted now; five of them stay as rows, or have their form in the new fixture (`intoList`, `spread`, `mixed`, `succeedShared`, `succeedMember`), and `intoField` and `kaBranch` have theirs as `object` and `kindsReturned`. `widerRecord` of `array-claimed-nils` is emitted and has Node-vs-Lean rows (`wideNamed`, `wideGiven`), a false claim included.
- hub `packages/translate/src/expr.ts`: clean with T-P6-216 (`git merge-tree`: the only conflict is the append-only `fixtures/README.md`)
- Baseline-only: no full check (§9.2). Regenerated artifacts: unchanged. Flakes: none.
- Deviations:
  1. `touches` amended on `main`: +held-types.ts, +translation.ts, -stmt.ts at the claim, then the three files of `array-claimed-nils`.
  2. The changed field is beyond the letter of *Out of scope*: that line is about a claim T-P6-197 answers; a claim that does both was answered by neither task.
  3. Code moved out of `expr.ts` to one owner: five private helpers, no import graph change besides the new module. The package suite was left to the reviewer, as the wave prompt says.
- Open:
  - T-P6-255 (filed): a claimed rest parameter is called with one list. Silent, and older than this task.
  - T-P6-241 (already filed): an external whose result type no argument fixes (`Object.values`).
  - For the reviewer of T-P6-216: merged with `main` at cf2ff3ea0 (T-P6-246), its test "by its type: through aliases…" throws in `scoped-names.ts#factsUnderEmissionNames`, because its hand-built function has no `ownership`. This task plays no part in it.
- Next: the reviewer runs the pre-merge gate of §9.2.
