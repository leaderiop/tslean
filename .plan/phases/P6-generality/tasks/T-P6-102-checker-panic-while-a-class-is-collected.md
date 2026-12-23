---
id: T-P6-102
title: "A contained checker panic while a record class is collected throws the extraction, or drops the class without a refusal"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-90, T-P6-93, T-P6-94]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/panic-classes/**"
  - "fixtures/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-102 — a checker panic while a class is collected

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf135-impl-T-P6-94.

## Goal
A contained checker panic (`CheckerPanicError`) met while a record class is collected refuses that class and what uses it, located. The extraction never throws, and no class leaves the output without a refusal.

## Why
The panic sweep (`packages/front/test/lower-panic.test.ts`, T-CHK-04) has no class in a target where the type collection's reads are swept. Measured with `main`'s `lower/expr.ts` by appending one class to `packages/front/test/fixtures/panic/input.ts`, then running the test:

- A class with a field and a constructor (`readonly n: number; constructor(n: number) { this.n = n }`): the `panic: typeOfSymbol` (site `collect.ts:401`) and `panic: sourceFileOf` (site `context.ts:492`) cases report `the extraction threw (ts-lean internal error: record slot n not found in {"k":"ref",…})`. The constructor function survives the loss of the class's record.
- A class with one method and no field (`one(): number { return 1 }`): `panic: symbolAt` (`collect.ts:154`), `panic: typeAt` (`collect.ts:157`), `panic: properties` (`collect.ts:385`) and `panic: sourceFileOf` (`context.ts:492`) report `fragment dropped without a refusal`.

Neither accepts a wrong program. The first loses the whole project's output to one panic, the second hides that a class was lost.

## Read first
- `packages/front/src/types/collect.ts` (the two passes and their containment), `noteDeclSite` in `packages/front/src/types/context.ts`, `lowerClass` in `packages/front/src/lower/module.ts`, the header of `packages/front/test/lower-panic.test.ts`

## Instructions
1. Add a sweep target `panic-classes`, before `panic` in the list so that the collection's reads are picked there, holding both classes above and a caller of each. Record the failures red.
2. A class whose collection a panic interrupted is refused, and so are its constructor and its methods (`TSL-E217` for their callers).
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0 with the new target, red before the fix
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Panics outside the collection of classes.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
