---
id: T-P6-204
title: "An `unknown` value that lands inside an object literal, a tuple literal or a ternary at an `unknown` place is refused"
phase: P6
lane: front
status: review
owner: wf173-impl-T-P6-204
claimed_at: 2026-12-25T12:45Z
size: M
priority: normal
depends_on: [T-P6-202]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/fixtures/unknown-inside-literals/**"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/refused.ts"
  - "fixtures/README.md"
  - "packages/front/test/fixtures/unknown-inspection/refused.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-204 — an `unknown` value inside a literal or a ternary

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by the orchestrator, from the review of T-P6-198 (its handoff log records the limit and filed no task). Loud, never a wrong value.

## Goal
A value of static type `unknown` is passed on unchanged wherever the place it lands at is `unknown`, whether the place is a parameter, a field of an object literal, a member of a tuple or array literal, or an arm of a ternary.

## Why
T-P6-198 made an element of `unknown[]` readable after a nil test when it is passed whole. The same read one level deeper is refused `TSL-E500`, because the literal is recorded at the narrowed type of the read (`{}`), not at `unknown`:

```ts
box({ v: xs[0] })      // function box(b: { readonly v: unknown }): string
pair([xs[0], x])       // function pair(p: readonly [unknown, unknown]): string
show(b ? xs[0] : x)    // function show(v: unknown): string
```

The object literal over a parameter typed `unknown` is refused too (`TSL-E305`).

## Read first
- The lowering of object, tuple and array literals and of ternaries under a contextual type, and `unknownReadType`, in `packages/front/src/lower/expr.ts`; `testedCarrier`, `carrierAt`, `namesCarrier` in `packages/translate/src/expr.ts`
- The handoff logs of T-P6-175, T-P6-198 and T-P6-202

## Instructions
1. Record each form red, over an element, a name and a parameter, with and without a nil test before it. Include nested literals and the arms of a ternary inside a literal.
2. Find the one place that decides the type at which such a value is recorded, and make it the type of the place it lands at. One rule for every form, not a branch for each kind of literal.
3. Keep refused, loud, a value whose landing type is not `unknown`: the narrowed `{}` is not evidence of a kind.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/unknown-inside-literals.test.ts packages/translate/test/unknown-element-after-nil-test.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for `null`, `undefined` and a value of each kind
- [x] The refused rows of T-P6-100, T-P6-149, T-P6-175 and T-P6-198 stay refused, or each that moves is explained
- [x] The goldens and corpus checks exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Reading a field of a value typed `unknown`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T13:36Z · wf173-impl-T-P6-204 · in-progress → review
- Did: `packages/front/src/lower/expr.ts`. One rule, `atUnknownPlace`, for a name, a field and an element access: a read of an `unknown` value that the checker narrowed to no kind of the carrier (`{}`, `{} | null`, a union of kinds, a list of typed elements) and that lands at an `unknown` place (`landsAtUnknown`: the checker's contextual type of an argument, a returned value, an arrow body, a member of a literal, an arm of a conditional) is recorded at the carrier and noted in `LANDED`, the T-P6-185 set. The literals, conditionals and functions that hold it then have the type their position demands, by the code T-P6-185 already had. No translator change: the hub `packages/translate/src/expr.ts` was dropped from `touches` at the claim.
  - A `const` bound to such a read holds the carrier (`CARRIER_READS`), one bound to a read at a kind holds the extracted value and keeps its kind.
  - With `noUncheckedIndexedAccess` off, an element of `unknown[]` at an `unknown` place is accepted, absent or not (`TSL-E246` before). An element of another type stays refused.
  - `inspectionOperand` knows the same places, so a union of kinds or a typed list lands too.
  - Removed: `carrierSlots` and `carrierLifted` (T-P6-74), which were this rule for a tuple and for a conditional. Their tests pass unchanged.
- Red first: `unknown-inside-literals.test.ts` with `expr.ts` of `main` → exit 1, 4 failed | 1 passed (5). Probe of `main` (80 forms over an element, a name, a parameter, a field and a tuple member): refused `TSL-E500` for an element, a name or a member in a record, a tuple, a nested literal, under `satisfies` and over a spread; `TSL-E305` for a parameter or a field in a record and for an arm beside a literal. `show(b ? xs[0] : x)` with `x: unknown` was already accepted: the checker types that conditional `unknown`.
- Moved refusal, one: `unknown-inspection/refused.ts#snCond`, an arm of a union of kinds at an `unknown` result, is what this task admits (row `armResult`). The function now has the result `string | number | null`, and its refusal is the same. No other refused row of T-P6-100, T-P6-149, T-P6-175 or T-P6-198 moved.
- Acceptance:
  - `npx vitest run packages/translate/test/unknown-inside-literals.test.ts packages/translate/test/unknown-element-after-nil-test.test.ts` → exit 0 (in the affected run below): 464 constants and 17 calls `#guard`ed in real Lean against Node, over a string, a number, a boolean, `null`, `undefined`, a list and an object
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0 each, nothing changed
  - `pnpm check` → deferred to the sentinel (§9.2)
- Affected tests: 82 files, `--maxWorkers=4` (`lower*`, the four `lower-panic` shards, `*unknown*`, `*is-array*`, `*predicate*`, `*tuple*`, `*conditional*`, `*spread*`, `flag-dependent*`, `typeof-*`, `*claimed*` and others of front and translate; `tests/vitest-projects`; the source guards) → exit 0, 1757 passed. `SWEEP` of the panic sweep is not edited.
- Gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-204`, `tsl-census --corpus generality --check` → 0 each; `TSL_PARTIAL_OK=1 run-check --step` 11, 12, 13, 60, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 82, 83, 84, 85 → 0.
- Tree: `51baf8724757f37d3b0c910267c23a9ded9e10a2` before this entry; base `f4b9eaac3`. Later commits of `main` are plan commits.
- Mutations (hand-applied, on the final source): 35 of 35 killed, by nine test files.
  - `unknown-inside-literals` kills: the rule never (name, field, element); a read never noted; no name holds the carrier; an un-narrowed read noted too; not noted as landed; the recorded type kept; a kind dropped (list, plain object, literal, nils); every list a kind; no and any tuple member; no property; no element; an element of any list; the place's shape not asked by an inspection; members no longer an inspection; no property assignment, shorthand, item, arm, or argument/return/body; flag off with no absent carrier, with any element.
  - `unknown-element-after-nil-test` kills: a kind lands as the carrier too; any name holds the carrier; the place's shape or type not asked.
  - `named-unknown-list` kills: landing not asked; the shorthand's property symbol; a `const` bound to any expression. `unknown-element-is-array` kills: flag off at any place.
  - Nine survived a first run and got rows. One of them showed a fault in a simplification I had tried (a name bound to an extracted list written as the carrier, ill-typed Lean): reverted, rows `listName`, `recordName`, `literalName`, `nullName`.
- Limits, filed (plan commit `11c9e42be`), all loud: T-P6-218 (a list or object literal of `unknown` values at an `unknown` place, refused with no test too), T-P6-219 (`??`, `&&`, `!`), T-P6-220 (a constant that reads a field holding `undefined`, `TSL-E502`: the rows with that value are calls), T-P6-221 (a type the checker infers from the read: `const o = { v: xs[0] }`, `const y = x`, a callback's result). T-P6-217 says which half of it this task admits.
- Regenerated artifacts: unchanged
- Hub: `packages/front/src/lower/expr.ts` shared 2/2: clean (`git merge-tree` against the branch of T-P6-210)
- Baseline-only: not measured (no full check, §9.2). Flakes: none.
- Evidence: the commits of this branch
- Deviations: 1. `touches` amended on `main` with `unknown-inspection/refused.ts` before the edit. 2. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8). 3. The package suites were not run (§9.2, the reviewer's); the task removes two private functions of one file, so §7 (c) asks for them.
- Next: the reviewer runs the `packages/front` and `packages/translate` suites and the static steps of §9.2 rule 3.
