---
id: T-P6-808
title: "Three places compute the same answer with much less processor time"
phase: P6
lane: process
status: review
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

1. The introspection asks for the module of a constant only when it is a theorem, and looks at the name of each module once. Which module a constant is from is what Lean holds (`getModuleIdxFor?`), not a name and not what a file claims. If that is not certain, this part is left out.
2. `lakeHash` computes with two halves of 32 bits. The old form stays in the tests as the oracle.
3. `isDate` asks for the slot without an error.

## Acceptance

- [x] Introspection: the same theorems as before for a library that declares a constant of Lean again, for one that hides a theorem or an axiom under a name of Lean or in a module named like one of Lean's, and for a `sorry` outside the proof library
- [x] `lakeHash`: equal to the old form on random bytes of every length around the block limits, on empty and large files and on all compiled files at hand
- [x] `isDate`: equal to the old form also for a changed prototype, a Proxy and a Date of another realm
- [x] Processor time before and after, measured in the same way
- [x] No recorded answer of Lean changes; of the 10 recorded scenarios only the hash of our program's text does

## Handoff log

### 2027-01-01T05:50Z · a091-successor-2 (obj-O3) · claimed → review
Three commits, each can be taken back alone.

| Commit | The test that holds the old form beside the new one | Inputs |
|---|---|---|
| 45fca4273 introspection | `theorems-of-the-proofs.test.ts`: Lean runs both loops in one environment | 9 libraries: a constant of Lean declared again, the same in a module that imports it, a theorem and an axiom hidden under a name of Lean, a module named like one of Lean's, a library beside ours with a similar name, parts, `Init`, a library that is not there |
| 678cf2e62 `lakeHash` | `lake-hash.test.ts` | 40 random inputs of each length from 0 to 72, edge values at each place, parts of a larger buffer, 65,535 to 65,537 bytes, 3,000,001 bytes, every compiled file of our library |
| 7f31a72de `isDate` | `is-date.test.ts` | 24 values, with a changed prototype, a Proxy and a Date of another realm |

- **What a wrong answer would let through.** Introspection: a theorem of the proof library is missing from the report, or one of Lean or of another library counts as its own. Hash: a changed compiled file passes for the built one, or a built one is called changed.
- **Introspection, why it is the same:** the condition is the old one in another order. The module comes from `getModuleIdxFor?` as before, never from a name. I left the plan's loop over the names a module declares: Lean's table also holds names that exist only as compiled code.
- **Processor time**, each in turns with the old code on the same busy machine:

| | Before | After |
|---|---|---|
| search for the theorems, in Lean | 1.1 to 1.3 s (2.4 s under high load) | 0.19 s |
| comparing an oracle program with its build | 2.7 to 2.9 s | 0.9 to 1.0 s |
| `isDate` for 200,000 objects | 443 ms | 4 ms |
| a whole `verify` of a project of one line, three runs each | 17.3, 17.6, 17.7 s | 14.9, 15.1, 18.1 s |

- **The 500 to 650 s of the goal are not shown.** I estimated them from times under high load. The saving of a whole suite is read from the first gate.
- **Wrong versions, each caught by its rows:** 3 of the introspection (the inner names of Lean kept out no more, the module compared by equality, the theorem chosen by its name), 4 of the hash, 2 of `isDate`. They are not in the branch.
- **Recordings:** 23 `sha256` in 10 files of scenarios, all of our program's text.
- **Checks:** the quick checks and types, exit 0 but for the step that says it was a partial run; step 81; 84 test files of tsir, of the Lean programs and of the scenarios: 83 green, one red because `lake-hash.test.ts` was not on the list of `vitest.config.ts`. It is now, and that file and `vitest-projects.test.ts` are green (18). The 84 did not run again after that line.
- **Not run:** a whole gate; `pnpm check`.
- **Next:** the review by a4acaf9379d5cf3d7, who did not write it.
