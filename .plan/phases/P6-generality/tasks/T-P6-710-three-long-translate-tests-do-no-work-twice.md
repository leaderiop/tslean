---
id: T-P6-710
title: "Three of the longest translate test files do no work twice"
phase: P6
lane: process
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-30T15:50Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/oracle-native.test.ts"
  - "packages/translate/test/support/oracle-process.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-710 — Three of the longest translate test files do no work twice

> **Filed 2026-12-30T15:42Z under PROTOCOL §16** (O7) from the study of the translate suite that the coordinator ordered on 2026-12-30.

## Goal
name-capture, throw-free-compared and oracle-native take less processor time. No row is lost, and each mistake that a row finds today is still found.

## Why
Measured on 21e916e0d, each file alone with its Lean answers kept. The whole suite takes about 2,380 s of processor time; these three are the most expensive files, 379 s together.

| File | Processor time | What is done more often than needed |
|---|---|---|
| name-capture | 136 s | The row over the corpus translates a module's program again for each function and each invented name. |
| throw-free-compared | 98 s | Ten rows compare every function of the sample, each called 8 times in Node, and read one or two of them. |
| oracle-native | 145 s | 94 s are five native programs that are left spinning for the rest of 20 s each, on calls that never end in Node either. |

Tried on copies, run through vitest (user time):
- name-capture, the row over the corpus alone: 87 s before; 34 s when all functions of a module get the name in one translation.
- throw-free-compared, the whole file: 87 s before; 20 s when only the functions that a row reads are asked. The first run, which has to ask Lean, took 50 s. All 15 rows were green. The program given to Lean changes, so its answers are asked once more.

Nothing was tried for oracle-native.

## Scope
1. name-capture and throw-free-compared as tried. A failure in name-capture still names the function.
2. oracle-native: the late answer of a call on which Node ran out of time has to stay a disagreement (T-TRK-03). Look whether one watched program for each function is enough, or another proof that it goes on. If neither holds, leave it and write down why.

## Acceptance criteria
- [ ] Processor time of each file before and after, measured in the same way.
- [ ] For each changed row: the mistakes that it finds are planted before and after, with the same result. For name-capture one of them is a clash in a single function of a module with several.
- [ ] The number of respelled functions and of invented names in name-capture is not smaller than before.
