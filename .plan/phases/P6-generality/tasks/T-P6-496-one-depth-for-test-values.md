---
id: T-P6-496
title: "How deep a test value may be depends on the free stack of the engine, so the same program and seed can give two reports"
phase: P6
lane: drt
status: claimed
owner: obj-O2
claimed_at: 2026-12-29T00:29Z
size: S
priority: normal
depends_on: [T-P6-484]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/run.test.ts"
  - "spec/components/009-drt-encoding.md"
  - ".reports/tsl/drt/pr.json"
  - "packages/cli/src/commands/drt.ts"
  - "packages/drt/test/effect-gate.test.ts"
  - "spec/changes/CCR-EL-587.md"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-496 — One fixed depth for test values

> **Filed 2026-12-28T10:32Z under PROTOCOL §16** by obj-O7, a slice of O7, on the coordinator's order. Found in the review of T-P6-484. It does not hold T-P6-484.

## Goal
The same program and the same seed give the same report, whatever the state of the engine.

## Why
Since T-P6-484 a value too deep to draw, to encode or to shrink no longer ends the run: the function is left out with the reason, or the divergence stands without a smaller input. But what is too deep is decided by the engine, when its stack is full. Measured with a chain of records that each require the next, on one machine, at the state of T-P6-484:

| records | what happened |
| --- | --- |
| 1,000 to 2,300 | drawn; shrinking overflowed in a plain process, and did not in the reviewer's runs |
| 2,300 | the list of chains was compared in one process and left out in another |
| 2,400 | compared in one process and left out in another |
| 2,450 and more | left out |

## Requirements
- A fixed depth in our own code, well below what the stack allows, counted while a value is drawn, encoded and shrunk. A measurement chooses the number; it has to be below 1,000, where shrinking overflowed.
- The report says the number, and a function that is left out for it says so.
- The catch of the stack error stays as the last net only.

## To decide
- Whether a case past the depth leaves out the case or the whole function, as now. With a fixed depth both are repeatable.
- Whether the type alone can answer: the expansion has a bound (`maxDepth`) and the smallest values of a declaration have a rank, so the depth of a type's values may be known before one is drawn.

## Acceptance criteria
- [ ] A chain just below the depth is drawn, encoded and shrunk, and one just above it is left out with the number in the reason: as itself, as an optional and in a list, over several seeds.
- [ ] The report is the same byte for byte in a fresh process, and in one where many other values were drawn before.
- [ ] No row reaches the catch of the stack error, except the one that gives the failure on purpose.
- [ ] The reports of the recorded programs change only by the stated number.

## Out of scope
- How deep a value the program under test makes itself: that stays `node-stack`.
