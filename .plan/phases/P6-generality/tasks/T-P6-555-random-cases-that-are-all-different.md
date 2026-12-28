---
id: T-P6-555
title: "A test that claims 6,000 random cases tries 307: the random numbers of six tests and two scripts lose digits and repeat"
phase: P6
lane: process
status: in-progress
owner: obj-O7
claimed_at: 2026-12-28T19:25Z
size: S
priority: normal
depends_on: [T-P6-536]
human_gate: null
touches:
  - "tests/support/random.ts"
  - "tests/random-numbers.test.ts"
  - "tests/check-plan.test.ts"
  - "packages/tsir/test/graph.test.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/front/test/object-names.test.ts"
  - "packages/front/test/explicit-stack-walk.test.ts"
  - "packages/front/test/instance-names.test.ts"
  - "packages/front/test/slots-by-name.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/support/hidden-arguments.ts"
  - "packages/translate/test/support/oracle-process.ts"
  - "packages/translate/test/support/random-recursion.ts"
  - "packages/smt/test/fraction-value.test.ts"
  - "packages/smt/test/inputs.test.ts"
  - "packages/smt/test/names.test.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/report-wide.test.ts"
  - "tests/differential/label-lattice.differential.test.ts"
  - "tests/differential/permission-provenance.differential.test.ts"
  - "scripts/gen-loop-examples.mjs"
  - "scripts/grids/array.mjs"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/front/test/fixtures/switch-clause-exits/sweep-generator.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/oracle-native.test.ts"
  - "lean/TsLean/Tests/GridArray.lean"
  - "packages/translate/test/fixtures/constant-long-text/**"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-555 — Random cases that are all different

> **Filed 2026-12-28T19:25Z under PROTOCOL §16** by obj-O7, a slice of O9, on the coordinator's order; found by T-P6-536.

## Goal
A test tries as many different cases as it claims.

## Why
`state * 1103515245` is larger than a number holds exactly (2^53). The low digits are lost, and from the seeds 1, 7 and 42 the state ends in one circle of 10,466 values. Measured at b93616726, with the old numbers and with exact ones:

| place | cases | different, old | different, exact |
| --- | --- | --- | --- |
| `object-names.test.ts` | 6,000 | 307 | 6,000 |
| `graph.test.ts` (repaired in T-P6-536) | 4,000 | 664 | 2,876 |
| `spread-calls.test.ts` | 200 lists | 166 | 197 |
| `array-sort.test.ts`, seed 29 | 70 values below 50 | 23 | 42 |
| `array-to-sorted.test.ts`, seed 53 | 70 values below 50 | 25 | 35 |
| `scripts/grids/array.mjs` | 3 rows | even numbers only | even and odd |
| `check-plan.test.ts` | 400 texts | 400 | 400 |
| `fraction-value.test.ts` | 383 numbers | 383 | 383 |
| `scripts/gen-loop-examples.mjs` | 5,000 pairs | 5,000 | 5,000 |

`tsl drt` draws from fast-check and does not have the fault.

## Instructions
1. One generator in `tests/support/random.ts`, with a test for its period and for the spread of its low bits. Every test and script that draws its own numbers uses it.
2. A guard refuses `Math.random` as a source of cases and any generator beside the shared one.
3. Run each file with the new numbers. A failure that appears is a finding.
4. A test that counts its cases states how many different ones there are.
5. Name the tasks whose evidence rested on the old numbers.

## Acceptance criteria
- [ ] The guard is red on the old line.
- [ ] `object-names.test.ts` tries 6,000 different cases or says how many.

## Handoff notes
