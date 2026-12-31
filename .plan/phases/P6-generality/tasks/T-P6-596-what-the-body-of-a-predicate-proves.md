---
id: T-P6-596
title: "A type predicate whose body proves it by `typeof` and a literal, or by `Array.isArray`, is no assumption"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-31T19:53Z
size: S
priority: normal
depends_on: [T-P6-592]
human_gate: null
ccr: CCR-EL-797
touches:
  - "packages/front/src/type-predicates.ts"
  - "packages/front/src/predicate-proof.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "tests/import-layers.test.ts"
  - "spec/changes/CCR-EL-797.md"
  - "packages/front/test/type-predicates-named.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/components/013-tsl-report.md"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-596 — What the body of a predicate proves

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O1 on the coordinator's order (objective O1).

## Goal
The report names a type predicate only where a reader of its body cannot see the proof, and where it names one, the text says which value passes that should not.

## Why
T-P6-592 names each predicate whose body is not of a few known forms. In real code the most frequent forms are not among them: of the 6 entries of qadi, 3 are `value is Record<string, unknown>` and 1 is `input is object`, behind `typeof value === "object" && value !== null`. In our own 704 programs about 45 of 925 entries are of this kind (counted by reading 760 bodies: an estimate).

## Instructions
1. After `typeof x === "string"` a literal is asked further: `typeof v === "string" && (v === "a" || v === "b")` proves `v is "a" | "b"`. So also for numbers and booleans.
2. `typeof x === "object" && x !== null` on an `unknown` proves `x is object`.
3. It does **not** prove `x is Record<string, unknown>`. An array, a `Date`, a `Map` and an instance of a class pass, and the model reads a dictionary there. The entry falls away only where the model reads the claimed type rightly for every value that passes: for instance where the body also asks `!Array.isArray(x)` and for a plain prototype, or where every use is one that is right for all objects. Otherwise it stays, and says what passes ("an array passes too"), so that the authors can close it with one more test.
4. `Array.isArray(x)` proves `x is unknown[]`; with `x.every((y) => typeof y === "number")` behind it, `x is number[]`. Only for the library's own `Array.isArray` and `every`. An array with holes: `every` leaves them out, and the claim says that each element is there.
5. What is not known proves nothing, for both answers, as in T-P6-592.

## Acceptance criteria
- [ ] Rows for each form, one beside each that differs by one test and is not proved, and the random predicates against Node widened by these forms.
- [ ] `Record<string, unknown>`: rows with an array, a `Date`, a `Map` and an instance of a class, run in Node and in the model; the entry stays where one of them passes, and its text names what passes.
- [ ] The number of entries before and after, for qadi and for our programs.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
(append-only)
