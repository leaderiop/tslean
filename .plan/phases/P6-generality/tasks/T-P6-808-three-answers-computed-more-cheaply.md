---
id: T-P6-808
title: "Three places compute the same answer with much less processor time"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2027-01-01T05:50Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "packages/cli/src/lean/built.ts"
  - "packages/cli/test/theorems-of-the-proofs.test.ts"
  - "packages/cli/test/lake-hash.test.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/node-util.d.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/tsir/test/is-date.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-808 — Three places compute the same answer with much less processor time

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

The cli suite takes 500 to 650 s less processor time, and no answer of ours changes.

## Why

The cli suite took 8,005 s of processor time in the green round of 2027-01-01 05:25. Three places take more of it than their answer needs:

- **The introspection** looks for the theorems of the proof library among all constants, 143,281 in a project of one line. It asks each for its module: 2.4 s in each start, and 94 to 149 starts in the suite.
- **`lakeHash`**, which compares compiled files with what their build made, computes 64-bit products with BigInt: 2.9 s for an oracle program.
- **`isDate`** throws and catches an error for every object that is no date.

## Plan

Three commits, so that each can be taken back alone.

1. The introspection goes through the modules of the proof library and the constants that each of them declares. Which module a constant is from is what Lean holds (`getModuleIdxFor?`), not a name and not what a file claims. If that is not certain, this part is left out.
2. `lakeHash` computes with two halves of 32 bits. The old form stays in the tests as the oracle.
3. `isDate` asks for the slot without an error.

## Acceptance

- [ ] Introspection: the same theorems as before for a library that declares a constant of Lean again, for one that hides a theorem or an axiom under a name of Lean or in a module named like one of Lean's, and for a `sorry` outside the proof library
- [ ] `lakeHash`: equal to the old form on random bytes of every length around the block limits, on empty and large files and on all compiled files at hand
- [ ] `isDate`: equal to the old form also for a changed prototype, a Proxy and a Date of another realm
- [ ] Processor time before and after, measured in the same way
- [ ] No recording changes its content

## Handoff log
