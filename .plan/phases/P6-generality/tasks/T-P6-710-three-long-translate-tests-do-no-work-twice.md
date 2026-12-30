---
id: T-P6-710
title: "Three of the longest translate test files do no work twice"
phase: P6
lane: process
status: done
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
- [x] Processor time of each file before and after, measured in the same way.
- [x] For each changed row: the mistakes that it finds are planted before and after, with the same result. For name-capture one of them is a clash in a single function of a module with several.
- [x] The number of respelled functions and of invented names in name-capture is not smaller than before.

## Handoff log

### 2026-12-30T18:18Z · obj-O7-rev-421 · claimed → review
- **Processor time,** each file alone, one worker, Lean's answers kept, in the low slice of the same evening:

| File | Before | After | Green rows, both times |
|---|---|---|---|
| name-capture | 122.6 s | 71.8 s | 32 |
| throw-free-compared | 90.3 s | 22.2 s | 15 |

- **name-capture:** all functions of a module take an invented name in one translation. Each is still judged by itself, and a failure names it. 2,271 respelled functions before and after.
- **throw-free-compared:** a row asks only the functions that it reads. The first run asks Lean once more, as the program given to it is another one.
- **oracle-native stays as it is.** Its five watched calls (forever, firstAbove, sumUpTo, stepDown, skipRows) are of five different functions, so one watched program for each function saves nothing. A shorter watch would let a late answer of Lean pass (T-TRK-03).
- **Deliberate mistakes:** 13, planted in the old and in the new form, with the same red rows by title.
- **A gap, in the old form too:** with the vocabulary taken out of `reservingFresh` all 32 rows of name-capture stayed green, though the title of one names it. That row has a check now, and is red with the mistake. `mutation-names-lean-names.test.ts` tests the rule too, so the code had a guard.
- **Checked on 1a14b4bb3:** both files whole; `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **Not run:** the whole suite of translate.
- `oracle-native.test.ts` and `support/oracle-process.ts` stand in `touches` and are not changed. No file of a record key is changed.

### 2026-12-30T18:24Z · obj-O1-rev-430 · review → done (head 2a3ba4c9e)
- **Did:** read the whole change, two test files. Looked hardest at whether giving the name to all functions of a module at once hides a clash: the functions of a module share one counter, so a name that one function skips moves the numbers of those after it.
- **Probes:** over the goldens, each of the 2,271 pairs of a function and a name was translated both ways, the function alone respelled and all together. In 356 pairs the name is one that this function itself invents, or one extends the other: the invented names of the function are the same both ways, 356 of 356. In all others they differ at most in their numbers, and nothing is refused either way. So no clash that the old form made is lost.
- **Acceptance:** all criteria met. `throw-free-compared` asks fewer functions, and each row still reads those it judges; the row over all functions is unchanged. That `oracle-native` stays as it is, is reasoned in the entry above. Whole suites: in the gate.
- **Commands:** on 2a3ba4c9e: `name-capture`, `throw-free-compared` and `source-rows-guard`: 101 passed.
- **By the author, not repeated by me:** the processor times, the 13 deliberate mistakes, the four gate parts.
- **Not run by me:** the whole suite of translate, a gate, `pnpm check`, mutants.
- **Limits:** none known.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** 2a3ba4c9e, and a move of it for which `git range-diff` shows equal patches or changed context only.
