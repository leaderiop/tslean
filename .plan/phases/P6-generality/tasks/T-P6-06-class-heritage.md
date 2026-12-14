---
id: T-P6-06
title: "Class heritage: a class that extends a program class, and a class that extends `Error`, lower to records with the inherited members"
phase: P6
lane: front
status: in-progress
owner: wf77-impl-T-P6-06
claimed_at: 2026-12-14T21:27:47Z
size: L
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/front/test/fixtures/class-heritage/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/class-heritage.test.ts"
  - "packages/translate/test/fixtures/class-heritage/**"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/lower/expr.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/error-throws.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
  - "packages/front/test/fixtures/class-type-positions/input.ts"
  - "packages/front/test/lower-panic.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-007, ADR-EL-012]
evidence: []
ccr: null
---

# T-P6-06 — Class heritage: a class that extends a program class, and a class that extends `Error`, lower to records with the inherited members

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#4** — `TSL-E121` *class <name> has heritage*: 50 declarations in 2 libraries (luxon 12, zod 38) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A class whose only heritage is `extends B`, with `B` a program class the lowering admits or the built-in `Error` (and its standard subclasses), lowers to one record holding its own and its ancestors' fields and to functions for its own and inherited methods; dynamic dispatch on an overridden method is modelled or refused, located.

## Why

The fourth construct gap (50 declarations). The common shapes across both libraries are error hierarchies (`class XError extends Error`, luxon's eight `errors.js` classes) and class hierarchies of a library's core types (zod's `ZodType` subclasses). The current rule refuses any heritage clause outright (`lowerClass`, `packages/front/src/lower/module.ts`).

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `luxon@4262a38` `t:src/errors.js#ConflictingSpecificationError`: Class is outside the v0 record+methods shape: class ConflictingSpecificationError has heritage — v0 supports only standalone record classes
- `zod@ca42965` `t:src/ZodError.ts#ZodError`: Class is outside the v0 record+methods shape: class ZodError has heritage — v0 supports only standalone record classes

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/front/src/lower/module.ts` `lowerClass`
- the thrown-type model (`refineThrowEffects`, EL-COMP-009 §7.3: a thrown `Error` subclass must have a `tsl-value/0` form)
- [ADR-EL-007](../../../../spec/decisions/007-jsresult-carrier.md)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- lowering of `extends` for program classes and for `Error` (and `TypeError`, `RangeError`) with tests
- a registered refusal for every other heritage (`implements` only is not heritage that changes runtime and should be admitted; `extends` of an expression, a generic base, a mixin stays refused)

## Instructions

1. Admit `implements` clauses alone (they change no runtime behaviour); keep refusing `extends <expression>`.
2. For `extends B` with `B` an admitted program class: the record is B's fields then the subclass's; a method not overridden is B's function applied to the subclass's record; an overridden method called through a B-typed value needs dispatch — model it by the record's tag (a variant per concrete class) or refuse the call located; decide in the handoff with evidence.
3. For `extends Error`: model `message` and `name` (the `Error` constructor semantics, ECMA-262 §20.5.1), the `tsl-value/0` encoding of the instance for the throw channel, and `instanceof` of the hierarchy if the thrown-type model needs it.
4. Constructors with `super(...)` are T-P6-09's member kinds; this task depends on how T-P6-09 lands — if T-P6-09 is not done, admit only classes whose constructor is absent or only forwards to `super`.
5. DRT against Node for each admitted shape.

## Acceptance criteria

- [ ] tests for each admitted heritage shape and each refused one — `pnpm vitest run packages/front/test/<the heritage test>` → exit 0
- [ ] a thrown subclass of `Error` round-trips the throw channel against Node (DRT)
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- A subclass's methods see `this` typed as the subclass: the ownership rules for `this` (TSL-E311) apply to inherited methods too.
- `Error.captureStackTrace`, `stack` and `cause` are host-defined or later additions; refuse reads of `stack`.

## Out of scope

- Class member kinds other than readonly fields and methods (T-P6-09)
- Class type positions (T-P6-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/class-heritage.test.ts`, `packages/front/test/fixtures/class-heritage/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-module.test.ts`; `packages/translate/test/**` → `packages/translate/test/class-heritage.test.ts`, `packages/translate/test/fixtures/class-heritage/**`
