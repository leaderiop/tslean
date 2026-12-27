---
id: T-P6-429
title: '`verify` marks each function as one that the model may stop, gives no reason, and prints nothing: `x / 2` at 0.5 has no answer in Lean and nobody is told'
phase: P6
lane: evidence
status: claimed
owner: obj-O9
claimed_at: 2026-12-27T23:40Z
size: L
priority: critical-path
depends_on: [T-P6-411]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/model-stops.test.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/support/claims-world.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/front/src/trust.ts"
  - "packages/translate/src/operations.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/test/operations.test.ts"
  - "packages/translate/test/recorded/**"
  - "scripts/check-report-claims.mjs"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-C3]
adrs: [ADR-EL-008]
evidence: []
ccr: CCR-EL-477
---

# T-P6-429 — Where the model stops, and why

> **Filed 2026-12-27T21:03Z under PROTOCOL §16** by obj-O9: a slice of O9, ordered by the coordinator; found by obj-O1 (`verify --project` of one file).

## Goal
The report says of each function where the model may stop and why, and says of no function that it may stop when it cannot.

## Why
`half = (x: number): number => x / 2` has no answer in Lean at 0.5. Its row has `modelFault: "possible"` and no reason. So has `(b: boolean) => b ? "a" : "b"`, which cannot stop. The printed line says nothing, `b:model-fault` exists only beside a theorem, and `a:trust-1` says "numeric inputs range over all JS numbers", which is false: the model has one value for all fractions.

## The rule
1. **Cannot stop.** The model stops only where a value `JsFault.model` is built. A function cannot stop when no definition it reaches builds one, it has no opaque constant, and it calls no function it was given. That a type names `JsFault`, or that a `match` takes a fault apart, builds none; today both count, so every function is marked. This is judged on the Lean definitions after the build.
2. **May stop.** Otherwise the row lists the places: the operation, its line in the TypeScript source, and the reasons that its definition can give: a fraction (`nonIntegral`), the sign of a zero (`signOfZero`), a number beyond 2^53 (`unsafeNumber`), no model for it (`unsupported`).
3. **Cannot tell.** A listed place is one that the definition allows, not one that an input was found for (`xs.length + 1` is listed). The text says "may stop", never "stops". A function given as an argument and an opaque constant are named as such. A module that was not built is `not-determined`, never "cannot stop".
4. The printed line of the function shows it, with or without a theorem. `b:model-fault` is in the register when a function may stop.
5. `a:trust-1` says what is true of numbers: whole numbers to 2^53, NaN and the infinities are exact; -0 is held as 0; every fraction is one value, and the model stops where the answer depends on which.

## Instructions
1. The rule goes into EL-COMP-013 and the rows are written red, before `verify.ts` or `claims.ts` changes.
2. Rows: a division, a sum, a comparison, a remainder by zero, `Math.floor`, a text of a number, a built-in without a model, a callback, a call of another function that may stop, a loop; and ones that cannot stop: a choice of two texts, a read of a field, `typeof`, a throw of its own.
3. Every "cannot stop" of the corpus is checked against the DRT report: a function with a case outside the model may not have it.
4. The claims document binds the new fields as it binds `modelFault`: an edited one is found.

## Acceptance criteria
- [ ] `packages/cli/test/model-stops.test.ts` → exit 0, red before the change
- [ ] No function of the corpus that has a case outside the model is said to be unable to stop
- [ ] Hand-applied mutants of each branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)
## Out of scope
- Arithmetic of fractions: T-P11-04, T-P11-05.
## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T23:10Z · obj-O9 · note
- T-P6-441 (`tsl/O1-constant-given-out`) changes the same printing in `verify.ts`: each declaration has one row for each of its theorems, with status and assumptions. Build on it: the mark of a function that can stop goes in the row of the declaration, a fact about a theorem in the row it has.
