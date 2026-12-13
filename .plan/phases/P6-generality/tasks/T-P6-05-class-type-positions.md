---
id: T-P6-05
title: "A class the lowering admits as a record maps to that record where its type is used (TSL-E107 refuses every non-adapter class type today)"
phase: P6
lane: front
status: in-progress
owner: wf54-impl-T-P6-05
claimed_at: 2026-12-13T17:14:39Z
size: M
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/class-type-positions.test.ts"
  - "packages/front/test/fixtures/class-type-positions/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-012]
evidence: []
ccr: null
---

# T-P6-05 — A class the lowering admits as a record maps to that record where its type is used (TSL-E107 refuses every non-adapter class type today)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#3** — `TSL-E107` *class <name>*: 66 declarations in 2 libraries (luxon 25, zod 41) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

The type mapper maps a class type to the record the class lowering produces (`lowerClass` in `packages/front/src/lower/module.ts`: readonly fields plus methods) whenever that lowering admits the class, and refuses it TSL-E107 only when the class itself is refused, with the class's own code named.

## Why

Pass 4 of the type collection (`packages/front/src/types.ts`, around `classes are outside v0 records`) refuses EVERY class that is not an Effect data or service class, before and independently of the class lowering, which admits standalone record classes. So a value of an admitted class type still cannot cross a declaration boundary, and every class appears twice in the census (TSL-E107 for the type, TSL-E121 for the shape: luxon 25 vs 24). It is the third construct gap (66 declarations).

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `luxon@4262a38` `t:src/datetime.js#DateTime`: Class types are outside the verified subset: class default (classes are outside v0 records)
- `zod@ca42965` `t:src/ZodError.ts#ZodError`: Class types are outside the verified subset: class ZodError (classes are outside v0 records)

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/front/src/types.ts` pass 4 and `packages/front/src/lower/module.ts` `lowerClass` (the record+methods shape)
- [ADR-EL-012](../../../../spec/decisions/012-tier1-ownership.md) (a class instance is a value, ownership of `this`)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- the type mapper reads the class lowering's verdict (one predicate both use, no second shape check)
- tests: a record class used as a parameter, a field and a return type extracts; a refused class's type is refused naming the class's own code

## Instructions

1. Extract the shape predicate of `lowerClass` (no heritage, no type parameters, readonly fields without initialisers, methods with static keys) into one function both the lowering and pass 4 call.
2. In pass 4, map an admitted class to the record type the lowering emits (`t:<file>#<Class>`); refuse the rest TSL-E107 with the shape code in the message (`class X: TSL-E121 has heritage`).
3. DRT: a program that builds an instance, passes it and reads its fields agrees with Node in real Lean (`ts-lean drt` on a fixture, or the existing class fixtures extended).
4. Regenerate the TSIR goldens and the Lean corpus if a committed fixture's output changes (PROTOCOL §8 R1: add the artifact to touches and justify).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/<the class-type test>` → exit 0, the three positions extract
- [ ] the census's TSL-E107 group falls by at least the classes the lowering admits (measured, in the handoff)
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Class identity: `===` on instances is TSL-E303 and stays so; a record mapping must not make two instances equal by value where Node compares references (ADR-EL-012).
- `instanceof` on a mapped class stays refused unless its model is added here with a test.

## Out of scope

- Heritage (T-P6-06) and other member kinds (T-P6-09)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/class-type-positions.test.ts`, `packages/front/test/fixtures/class-type-positions/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-module.test.ts`
