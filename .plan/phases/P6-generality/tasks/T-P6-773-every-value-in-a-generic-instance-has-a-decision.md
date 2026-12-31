---
id: T-P6-773
title: "Every value that a generic instance uses has a decision in the code: a new kind of node or library form without one does not compile"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: "2026-12-31T07:43Z"
size: M
priority: normal
depends_on: [T-P6-767]
human_gate: null
touches:
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr/conditions.ts"
  - "packages/translate/src/expr/held.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/model-run/expr/logic.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/logic.ts"
  - "packages/translate/src/convert.ts"
  - "tests/import-layers-translate.test.ts"
  - "tests/translate-emit-callers-guard.test.ts"
  - "packages/translate/src/instance-nils.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-773 — Every value in a generic instance has a decision

> **Filed 2026-12-31 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order. No task and no row owned this.

## Goal
No value in an instance of a generic function is emitted at another Lean type than the one it is read at because nobody thought of the place.

## Why
T-P6-767 converts what an instance reads from the type of its place to the type of the read. `claims.ts#readInInstance` gives that type for the places it names, and `undefined` for all others, which means "as it is". So a place that is missing is emitted, and Lean rejects the text. Three rounds of the review found one each time: a text at an object type, an element read by index, then `slice`, `toSorted`, `at`, `concat` and `reduce`. Probes found them, and probes do not show that none is left.

## Scope
1. The kind of the node: a decision for each `k` of `TsirExpr`, without a default, so that a new kind does not compile until it has one.
2. The library: a decision for each `FormId`, also without a default. It says what the result is made of: a type of its own, the elements of the receiver or of an argument, or what a callback gives. An external has a rule for all, because its members are open.
3. The ways around the one emitter (`expr/emit.ts#emitExpr`): each caller of a part of it is named in a guard, which is red when a new one comes.
4. Each decision that is not "a type of its own" has a row against Node at a narrower type argument. What the decisions show to be wrong is converted, or refused by name.

## Acceptance criteria
- [ ] A node kind or a form without a decision is an error of the type check; shown with one of each
- [ ] The guard is red for a new caller of a part of the emitter; shown by a change by hand
- [ ] Rows for every decision that takes or gives the elements of another value
- [ ] The recorded programs whose text changes are counted, with the reason
- [ ] Hand-applied mutants of the changed rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
