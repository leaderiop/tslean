---
id: T-P6-09
title: "Class members beyond readonly fields and methods: constructors, accessors and field initialisers lower into the record+methods model"
phase: P6
lane: front
status: in-progress
owner: wf77-impl-T-P6-09
claimed_at: 2026-12-14T23:49:44Z
size: L
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/fixtures/class-member-kinds/**"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/class-member-kinds.test.ts"
  - "packages/translate/test/fixtures/class-member-kinds/**"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/types.ts"
  - "packages/front/test/class-type-positions.test.ts"
  - "packages/front/test/fixtures/class-type-positions/shapes.ts"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/front/test/fixtures/types/input.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/translate/test/module-statements.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-012]
evidence: []
ccr: null
---

# T-P6-09 — Class members beyond readonly fields and methods: constructors, accessors and field initialisers lower into the record+methods model

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#9** — `TSL-E121` *class <name> member is neither a readonly field nor a method*: 13 declarations in 2 libraries (luxon 12, zod 1) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A class with a constructor whose body assigns its fields (once each, from its parameters and pure expressions), `get` accessors that compute from fields, and `static` methods lowers to the record+methods model: the constructor becomes a function returning the record, an accessor a function of the record, a static method a module function.

## Why

`lowerClass` stops at the first member that is neither a `readonly` field without initialiser nor a method; a constructor is such a member, so almost every real class is refused here (luxon's `DateTime`, `Duration`, `Interval`, `Locale`, the formatters). It is the ninth construct gap, and the one that gates T-P6-06's `super(...)` constructors.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `luxon@4262a38` `t:src/datetime.js#DateTime`: Class is outside the v0 record+methods shape: class DateTime member is neither a readonly field nor a method
- `zod@ca42965` `t:src/types.ts#Class`: Class is outside the v0 record+methods shape: class Class member is neither a readonly field nor a method

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/front/src/lower/module.ts` `lowerClass`
- the ownership rules for `this` (TSL-E311) and module state (EL-COMP-005 §2.1)
- [ADR-EL-012](../../../../spec/decisions/012-tier1-ownership.md)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- the member kinds above, lowered, with tests
- the E121 message names the member kind it refuses (`constructor`, `get accessor`, `set accessor`, `static block`, `index signature`, `mutable field`) so the census splits the group

## Instructions

1. First make the refusal name the member kind and regenerate the census: record in the handoff how the 13 split, and admit kinds in that order.
2. Constructor: lower `new C(args)` to the constructor function; the body must assign every field exactly once before any read of `this` and must not let `this` escape; otherwise refuse, located.
3. `get` accessor: a function of the record (TSL-E310 if a record member is read through it where the model needs a plain field). `set` accessors and `static` blocks stay refused, located, unless measured cheap.
4. Field initialisers (`x = 0`, `readonly y = f()`): part of the constructor's assignments.
5. DRT on a class with a constructor, a getter and a static method.

## Acceptance criteria

- [ ] tests for each admitted kind and each refused one — `pnpm vitest run packages/front/test/<the class-member test>` → exit 0
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- A non-readonly field the methods write is mutation of `this`: TSL-E311 rules apply; do not admit it by copying.
- Private `#fields` change `in`/brand checks; refuse them unless modelled.

## Out of scope

- Heritage (T-P6-06)
- Class type positions (T-P6-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/class-member-kinds.test.ts`, `packages/front/test/fixtures/class-member-kinds/**`, `packages/front/test/lower-module.test.ts`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/class-member-kinds.test.ts`, `packages/translate/test/fixtures/class-member-kinds/**`
