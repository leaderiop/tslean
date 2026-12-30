---
id: T-P6-681
title: "`//@ requires` and `//@ ensures` on a constructor or a method are read"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2026-12-30T02:42Z
size: L
priority: normal
depends_on: [T-P6-678]
human_gate: null
touches:
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "packages/front/test/same-node-guard.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/src/annotation-places.ts"
  - "packages/front/src/comments.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/member-specs.test.ts"
  - "packages/front/test/declared-values.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "packages/front/test/comments-and-checker-panic.test.ts"
  - "packages/front/test/support/annotations-in.ts"
  - "packages/smt/src/index.ts"
  - "packages/smt/src/reify.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/analyze-declared-values.test.ts"
  - "packages/cli/test/fixtures/analyze-declared-values/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-681.md"
  - "docs/cli.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-681 — Contracts on constructors and methods

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order. Found in T-P6-678.

## Goal
A `//@` block above a constructor, a static method or a method of a class reaches the TSIR as that of a function does.

## Why
```ts
export class C {
  //@ requires n >= 1
  constructor(n: number) { this.n = n }
}
```
The front end says `TSL-E261` ("no declaration follows") for it: `annotatedFunction` in `packages/front/src/specs.ts` knows a declaration by `function`, `const`, `let` and `var` only. Nothing false is said, but nothing is proved or searched for either. T-P6-678 tries no call of a member whose `requires` was not read, so `analyze` misses a real counterexample whose object such a call makes.

## Instructions
1. Red first: a block above a constructor, a static method, a method, and one above a member that the front end refuses.
2. Say what the names in a contract of a method mean: the object, `__result` of a constructor, and a field before and after a write. Decide it in the spec first.
3. Say what a theorem about such a member is and who uses it (`verify`, `prove`, `drt`, `analyze`).
4. `analyze` tries the calls that the `requires` allows. One that cannot be evaluated does not count as kept.
5. `TSL-E261` stays for a block above a member that is not in the program.

## Acceptance criteria
- [ ] The rows of 1, in the front end and in `analyze` (corrected 2026-12-30 by obj-O6: the Lean text has the contract of no function, so there is nothing of a member's to show there; only `analyze` reads `specs` for a claim)
- [ ] With `requires n >= 1` a false claim is REFUTED by an object that a permitted call makes, and by no other
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
