---
id: T-P6-677
title: "An enum of several members, one of them `1e999`, still counts as a change of some built-in object"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-30
size: S
priority: normal
depends_on: [T-P6-653]
human_gate: null
ccr: null
touches:
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/fixtures/panic-changed-built-in/given/input.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-677 — An enum with a number that the checker cannot write

> **Filed 2026-12-30 under PROTOCOL §16** (O5) by obj-O5. Found by the reviewer of 7db2d8c4a, the repair of T-P6-653 for the join of eight.

## Goal
A program with such an enum or such a tuple keeps the functions that it keeps with an ordinary number in the place of `1e999`.

## Why
The checker cannot write the type of a number that is no finite double. Since 7db2d8c4a `Source.typeAt` answers `number` for it, and `Source.partsOf` takes the parts of a union with the kinds in the place of its literals. Two forms stay, both on the safe side: more is refused than with `5`, and nothing is hidden.
- `enum E { A = 1e999, B = 2 }` with a value of the type `E`, also of `E | undefined` or with a text member: every function that reads a built-in is refused with TSL-E244. The kind of the literals of an enum is probably the enum itself, which holds the number again.
- `const t: [1e999, typeof Math] = …; (t[1] as any).abs = 1`: all users of a built-in are refused in place of the one that reads `Math.abs`.

## Instructions
1. Both forms as rows, with `5` beside `1e999`, red.
2. What such a value can be is asked without the type of the member. No failure of another kind may be taken for a number.
3. The rows in which such a number stands beside a real change stay refused.

4. A row for a mutant that lives on 7db2d8c4a: `partsOf` that answers only `number` and leaves out the other parts. `export const put = (o: 1e999 | typeof Math): void => { (o as any).abs = 1 }` tells the two apart: what reads `Math.abs` is refused, and with the mutant it is not.

## Acceptance criteria
- [ ] Each form has the outcome that it has with `5`.
- [ ] A mutant for each condition is killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
