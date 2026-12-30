---
id: T-P6-648
title: "A counterexample that holds an object of a class is confirmed where a call of its constructor gives it"
phase: P6
lane: drt
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T23:24Z
size: M
priority: normal
depends_on: [T-P6-647]
human_gate: null
touches:
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/src/export-names.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/export-names.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/replay-target.ts"
  - "packages/smt/test/precision.test.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/plain-objects.ts"
  - "packages/front/src/types/plain-types.ts"
  - "packages/front/test/plain-types.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/tsrunner.fixtures.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/test/analyze-class-objects.test.ts"
  - "packages/cli/test/fixtures/analyze-class-objects/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-650.md"
  - "docs/cli.md"
  - "vitest.config.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/probe.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-650
---

# T-P6-648 — REFUTED with an object that Node's constructor made, and the call is printed

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order. The second half of T-P6-647, which makes every such counterexample "not confirmed".

## Goal
REFUTED comes back where it is earned: the object of the counterexample is one that a caller can have.

## Why
After T-P6-647 a real fault is only "not confirmed" when the input holds an object of a class. Price of today: 0 functions (T-P6-647); it grows when more classes are extracted.

## Instructions
1. A class with a private, protected or `#` member: only its constructor (or a subclass) makes a value of it. A counterexample that no call gives is not REFUTED.
2. A class with public members only: TypeScript takes an object literal for it, so a caller can pass one. REFUTED may stand, and the report says that the object was written as a literal and not made by the constructor.
3. Where a call of the constructor that gives the object is found and run in Node, the function runs on that object, REFUTED stands, and the call is printed.
4. The same inside a record, a list and a union, and for a class with a field initialiser or a static factory.
5. What cannot be told stays "not confirmed", with the reason.
6. Look whether `drt` should draw such parameters by the constructor too: it passes a record of the drawn fields.

## Acceptance criteria
- [ ] A row for each of 1 to 4, with Node's answer; the printed call is run again by the test and gives the object
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
