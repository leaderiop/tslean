---
id: T-P6-562
title: 'compare-outputs says "0 changed" and exits 0 while it skips a program: two are skipped today, and one of them had changed'
phase: P6
lane: process
status: review
owner: obj-O7
claimed_at: 2026-12-28T20:06Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/compare-outputs.mjs"
  - "scripts/lib/output-baseline.mjs"
  - "scripts/lib/output-worker.mjs"
  - "tests/compare-outputs.test.ts"
  - ".plan/PROTOCOL.md"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-562 — A comparison that skips a program says so

> **Filed 2026-12-28T20:06Z under PROTOCOL §16** by obj-O7, a slice of O9, on the coordinator's order; found at the gate of T-P6-448.

## Goal
`compare-outputs` never looks like a pass when it has not compared a program, and it can compare every program that we have.

## Why
A program that does not end within the limit on both sides is only counted: the last line says "2 without an end on both sides", names none, and the exit code is 0. At the gate of T-P6-448 it said "0 of 703 programs changed". One of the two skipped programs had changed: in `no-prototype-deep` the function `first` is refused now. A comparison by hand showed it.

The cause is `spell` in `scripts/lib/output-worker.mjs`: it writes a value that is used in many places once for each path to it, which is 2^30 times for a chain of 30 pairs. The two packages themselves need 1 s and 5 s for these programs. When the front end stage gives no text, the translator is not asked at all, so neither TSIR nor Lean nor outcomes are compared.

**Since when, and what:**

| from | to | program | not compared |
| --- | --- | --- | --- |
| 2026-12-27 00:47, the first commit of the tool (T-P6-390) | 04:05 the same day, T-P6-388 | `packages/front/test/fixtures/nil-key-at-open-union/recursive` | the Lean text; the TSIR was compared (T-P6-361) |
| 2026-12-28 12:29, T-P6-382 (in its own branch and those stacked on it: earlier) | today | `packages/translate/test/fixtures/shared-types` | everything |
| the same landing | today | `packages/front/test/fixtures/no-prototype-deep` | everything |

**Tasks that relied on the tool while a program was skipped:**
- The first program: T-P6-390, 360, 372, 274 and 352 (its first run) quote "1 without an end"; T-P6-361 names the program. Not compared again here.
- The two of today, with the skip in the words of the task: T-P6-410, 435, 448, 476, 484 and 523.
- The two of today, without a word about it: T-P6-464 (0 of 697), 467 (12 of 702), 522 (0 of 703), 538, 541 and 542 (2 of 703). All of these trees have both programs.
- T-P6-468 (5 of 670) and the first runs of T-P6-476 (670) and 484 (671): their entries do not say whether their tree had the two programs.

**What was compared by hand**, each shared value hashed once: TSIR, diagnostics, outcomes, Lean files and the results of the translator of both programs.
- Main of this morning (50c91cb32) against main at 0104f8575: the same in every part, for both. So nothing that landed in between changed them unseen.
- 0104f8575 against the joined tree of gate 2 (0873f28a2): the front end the same; the translator differs only by the refusals that T-P6-448 names.

## Instructions
1. Name every program that was not compared, with its stage and the reason, also when both sides fail in the same way.
2. An exit code of its own for "nothing changed, but not all was compared". It is not 0, and the header of the script lists it. A program that throws the same error on both sides has an answer, but no output: decide whether it counts, and say why.
3. Write a value that is shared once, so that both programs of today are compared. Two results that differ only in what is shared stay equal. The same for the TSIR text, which is made by `toCanonicalJson` of the packages: do not change what the packages write.
4. PROTOCOL §7 says what the new exit code asks of the author: compare by hand, and name the program in the handoff.

## Acceptance criteria
- [ ] Rows, red before, for: the names, the exit code, and a chain of 30 pairs that is compared and whose change is found
- [ ] `compare-outputs` over the whole repository: no program without an end; the run says so
- [ ] With 0104f8575 against the main that has T-P6-448 the tool itself names `no-prototype-deep` and `shared-types` as changed
- [ ] After gate 2: both programs of today compared by hand once more, 50c91cb32 against the new main
- [ ] Hand-applied mutants of the new code are killed

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T21:17Z · obj-O7 · ready for review
Branch `tsl/T-P6-562-a-skip-is-named`, e5c7a9491, on main bfd606dc6 and later plan commits.
- **What changed.** `output-worker.mjs`: a nested value whose text is longer than 4,000 characters stands as `#` and the hash of its text, and that text once below. The name comes from what the value holds and not from what is shared, so a copy of a part reads as the part. `compare-outputs.mjs`: each program without an end on both sides is named, with exit 3 when nothing else changed; a program that throws the same error on both sides is named too and counts as compared, since the error is its answer. PROTOCOL says what exit 3 asks.
- **Whole repository**, 0104f8575 → bd062885d (the tree of gate 2): 2 of 703 programs changed, 0 not compared, exit 1. The two are `no-prototype-deep` and `shared-types`, as T-P6-448 names them. So the third criterion holds, and the tool says so itself.
- **50c91cb32 against main after gate 2**, both programs: TSIR the same. The translator differs only by what T-P6-448 names: `first`; the 37 declarations of `deep.ts`; another reason for `claimedAgain`, `claimedMore` and `listOfTwo`. Nothing changed unseen in between.
- **Tests:** 87 of 87 at b3546a087; one row was extended after that.
- **Mutants:** 13. 11 killed at once; one survived (the long text below something thrown) and is killed by the extended row; one, without the memory for shared values, ended by the time limit of the test and not by an assertion: it is the old fault itself.
- **Not tested:** exit 3 through the command. The row asks the function that decides the code, since the limits of 120 s and 20 s cannot be set from outside.
