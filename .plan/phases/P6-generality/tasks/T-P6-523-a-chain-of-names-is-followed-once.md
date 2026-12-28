---
id: T-P6-523
title: "Each read of a constant follows the whole chain of names behind it, and a long chain of answering functions ends in a stack overflow"
phase: P6
lane: front
status: in-progress
owner: obj-O7
claimed_at: 2026-12-28T15:12Z
size: S
priority: normal
depends_on: [T-P6-410]
human_gate: null
touches:
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/lower/expr/own-parameters.ts"
  - "packages/front/test/long-programs.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-523 — A chain of names is followed once

> **Filed 2026-12-28T15:12Z under PROTOCOL §16** by obj-O7, a slice of O7, on the coordinator's order; the first finding is a7fb9eca0ca867727's.

## Goal
What a name is bound to is found once, whoever reads it, and without a stack as deep as the chain.

## Why
Measured at c8681b554, one run each on a busy machine:
- `const c1 = c0; const c2 = c1; ...` with a function at the end: 1,600 constants take 60 s to extract, 400 take 5 s. `functionOf` (`lower/expr/own-parameters.ts`) asks the type checker for each name on the way, again for each constant.
- `sourcesOf` (`external-reads.ts`) follows the same chain again for each question.
- 1,600 functions that each answer what the one before answers: `RangeError` in `answersOf`, so the program gets no result at all.

## Read first
- `packages/tsir/src/graph.ts` (`walked`, `deeper`)

## Instructions
1. Keep the function a `const` is bound to, by its declaration.
2. Make `sourcesOf` a walk that keeps what is complete, also where names lead back to each other.
3. Compare the outcome of both forms on generated programs with chains, rings and branches.

## Acceptance criteria
- [ ] Four times as many names take less than five times the steps, and a long chain of answering functions ends; each row is red on the old code.
- [ ] No outcome, no assumption and no Lean text of a recorded or generated program changes.

## Out of scope
- `evaluationBlocker`: T-P6-350 repairs it.

## Handoff notes

### 2026-12-28T15:12Z · obj-O7 · filed and claimed
- The code is on `tsl/O7-constant-chains` (b63801816), over gate 2. Old and new form give the same output on 750 generated modules: 13,660 declarations, 11,961 assumptions.
