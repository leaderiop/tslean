---
id: T-P6-470
title: "`analyze` takes 8 GB for 100 small functions: the memory of a retired solver is never given back"
phase: P6
lane: smt
status: claimed
owner: obj-O7
claimed_at: 2026-12-28T05:12Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/smt/src/check.ts"
  - "packages/smt/test/check-isolation.test.ts"
  - "packages/smt/test/solver-memory.test.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
---

# T-P6-470 — The memory of `analyze` does not grow with the program

> **Filed 2026-12-28T05:12Z under PROTOCOL §16** by obj-O7, a slice of O7. Found while the memory of T-P6-463 was measured.

## Goal
The memory of `analyze` has a bound that does not depend on how many functions the program has.

## Why
Measured on the code of `main` (86f2a4f0d with T-P6-459, which does not touch the solver):

| What | Memory |
| --- | --- |
| `analyze` on 100 functions `(a, b) => a > b + i ? a - b : 1` with one `ensures` | 8.2 GB, 46 s |
| the suite of `packages/smt` with one worker | 7.7 GB |
| `check-isolation.test.ts` alone | 4.2 GB |

84 equal checks through `runCheck` in one process grow by about 12 MB each, also with a forced garbage collection after each one, and do not fall at the 48th, where the instance is retired (T-PS-14). The heap of JavaScript stays near 100 MB. So retiring an instance does not free it. What still holds it is not known.

## Read first
- `packages/smt/src/check.ts`; `kill-threads.js` and `high-level/high-level.js` of `z3-solver`

## Instructions
1. Find what holds a retired instance.
2. Release it, or give the solver a process of its own that ends with it. The isolation of the checks (T-PS-14) and the answers stay.
3. State the time per check before and after.

## Acceptance criteria
- [ ] A row, red before: many checks in one process stay under a stated bound
- [ ] `analyze` on 100 and on 300 small functions: the same memory, within a stated margin
- [ ] The answers on the corpus and on the bench are unchanged
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
