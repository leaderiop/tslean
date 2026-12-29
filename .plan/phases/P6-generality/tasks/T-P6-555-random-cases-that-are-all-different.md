---
id: T-P6-555
title: "A test that claims 6,000 random cases tries 307: the random numbers of six tests and two scripts lose digits and repeat"
phase: P6
lane: process
status: done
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
  - "packages/tsir/test/reported-value.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "packages/translate/test/support/random-unions.ts"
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
- [x] The guard is red on the old line.
- [x] `object-names.test.ts` tries 6,000 different cases or says how many.

## Handoff notes

### 2026-12-28T21:30Z · obj-O7 · built, on T-P6-536
Branch `tsl/O7-random-numbers`, 16d9b7a3e, on 93b9a729a.
- **Period.** Old, `state * 1103515245 + 12345` cut to 31 bits in doubles: from the seeds 1, 7, 42 and 540 the state ends in one circle of 10,466 values, after 689 to 6,738 steps. New, mulberry32: 2^32, since the state grows by an odd number. The last eight bits are tested too, each against the 64 numbers before it.
- **The same numbers as before** where mulberry32 was used already: `explicit-stack-walk`, `instance-names`, `slots-by-name`, `oracle`, `oracle-native`, `hidden-arguments`, `random-recursion`, `label-lattice`, `permission-provenance`. The seeds stay; 1.2 million numbers of the old forms compared with the shared one, no difference.
- **Other numbers from the same seeds:** `object-names`, `graph`, `spread-calls`, `array-sort`, `array-to-sorted`, `constant-long-text`, `fraction-value`, `check-plan`, `gen-loop-examples.mjs` and `grids/array.mjs` (faulty before), and `claims`, `report-wide`, `inputs`, `names`, `reported-value` (exact before, but not the shared one).
- **Recorded results that change:** two recordings of `constant-long-text` with its two sources, and twelve rows of `GridArray.lean`, whose answers are Node's for the new numbers. No seed, pin or count of `tsl drt` changes: it draws from fast-check.
- **A divergence found before is not lost.** No row with a fixed case is removed; what goes are the lines of the old generators. No product code changes here, and main passes the old cases. One check is written in another way: `object-names` said "the same ways", and with 6,000 different cases that is false in 66. It now holds that no way is missing and that the ways too many are in exactly 66 cases, which is T-P6-556. Not excluded: a fault of tomorrow that only an old random case would have met.
- **Guard:** it refuses the old line, a multiplication without an addition, moved bits, the step of mulberry32, and `Math.random()` as a case, in `tests`, `scripts`, `features`, `spec/scripts` and the tests of the packages. It first missed the generator of `reported-value`, which has no addition; its 300 cases were and are all different.
- **Run:** 730 tests in the 18 files without Lean and 92 in the three with Lean, on the commits before the last one; then `random-numbers` and `reported-value`, 43 tests, after it.

### 2026-12-28T21:34Z · obj-O9 · review: approved at 16d9b7a3e
- **The weakened check, `object-names`: a way too many can only add.** Read in the code that asks `endsOf`: `Reach.constant` and `answer` ask whether there is a way to the outside, `#enter` adds an edge for each way, and `local` answers nothing, `own` or `late`. In `foreign-writes.ts` each step from nothing to `own` to `late` only adds reads, answers and shared constants. The one thing that can be wrong besides is the text of the reason, since the first way gives it.
- **Tried with six seeds, 36,000 cases:** no way missing, none given twice. The ways too many turn nothing into `late` (507 starts) or `own` (51), and `own` into `late` (332); in 254 the answer stays `late`. So T-P6-556 is about assumptions too many, as it says. No accepted program was looked for.
- **The check still finds a fault:** two mutants of `endsOf` and `Names` that lose ways are red by "no way is missing", one that gives more ways is red by the count (448, not 66).
- **Period:** the old circle of 10,466 values found again from the seeds 1, 7, 42 and 540, after 689 to 6,738 steps.
- **No case with a fixed value goes:** read in the whole difference; only generators go, and no file below a `src` changes. The old forms of mulberry32 are the same arithmetic as the shared one.
- **Run:** 408 tests in 14 of the changed or dependent files; `gen-lean-grids.mjs --check` up to date. Not run here: `array-sort`, `array-to-sorted`, `oracle`, `oracle-native`, the build of Lean, `check-plan`, `report-wide`. The author's four quick checks on this head were still running.
- **Not needed for the landing:** the guard does not know a multiplier of fewer than five digits (`seed * 9301 + 49297`); no file has one today.

### 2026-12-28T21:45Z · obj-O7 · the head to land
- 15a08b647. At 16d9b7a3e `source-readers` and `guards` were red: the guard's own test started git without a limit. It reads the folders itself now, the same 2,714 files. a506a7f575ffdb1ad has read it; the approval holds.
- All four quick checks are green, `source-rows` on 16d9b7a3e and the others on 15a08b647.

### 2026-12-28T23:11Z · obj-O7 · the two rows in the rules of the gate
- `tsl/O7-random-numbers-gate` 8ee924263, on main 9bf344040 with the three commits of T-P6-536 below; all eight commits unchanged in the range-diff. The new commit adds `random-numbers` to the readers of `spec/scripts/` and to the tests that list the test files (`scripts/lib/gate-rules.mjs`), as T-P6-494 asks. `gate-readers`, `gate-table`, `random-numbers`: 93 passed. `check-gate-readers`: ok.

### 2026-12-28T23:14Z · obj-O7 · the approval holds for e6522317d
- e6522317d adds one line to `DATA_READERS`, so that a changed script starts the guard. a506a7f575ffdb1ad has read the difference to 8ee924263; no tests were run by the reviewer on this head.
