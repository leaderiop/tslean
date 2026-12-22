---
id: T-P6-85
title: "An overloaded function is extracted through its implementation: `sameDay` and `diffDays` of tempo"
phase: P6
lane: front
status: in-progress
owner: wf132-impl-T-P6-85
claimed_at: 2026-12-22T23:24Z
size: M
priority: critical-path
depends_on: [T-P6-60]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/overloaded-functions.test.ts"
  - "packages/front/test/fixtures/overloaded-functions/**"
  - "packages/translate/test/overloaded-functions.test.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "packages/front/test/overloaded-function-types.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/adapters/async.ts"
  - "packages/drt/test/schema.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-363
---

# T-P6-85 — overloaded functions

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
A function declaration with overload signatures and one implementation is lowered from its implementation, and each call of it converts the arguments and the result between the resolved overload and the implementation signature. Whatever cannot be converted faithfully stays `TSL-E230`.

## Why
21 tempo declarations are refused "is overloaded: … an overload set is outside v0" (`packages/front/src/lower/module.ts`). `sameDay` and `diffDays`, two of the four D-13 §6 properties of T-P6-03b, are among them, and no task covers them.

## Read first
- `packages/front/src/lower/module.ts` (the refusal), the call lowering in `packages/front/src/lower/expr.ts` (hub), spec 005 (functions) and spec 008 (`TSL-E230`)
- `fixtures/generality/tempo@e80e7f2/src/sameDay.ts`, `diffDays.ts`

## Instructions
1. JavaScript runs the implementation whatever overload the checker picks, so the model is the implementation's body at the implementation's signature. TypeScript checks an overload against the implementation only loosely (assignable in either direction): an overload's result type can be narrower than what the body returns, so the checker's type at a call is a claim, not a fact. Decide per direction what is converted, what is refused, and test an overload set that lies.
2. Overloads of a function TYPE, of a method and of an ambient function keep their refusal unless the same argument covers them; say which.
3. If the call site needs `lower/expr.ts` (a hub) or the spec, amend touches first.


## Acceptance criteria
- [ ] `npx vitest run packages/front/test/overloaded-functions.test.ts packages/translate/test/overloaded-functions.test.ts` → exit 0: the shapes of `sameDay` and `diffDays`, an omitted optional argument, an overload whose result type the body does not honour (refused), Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Overload sets with no implementation.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
