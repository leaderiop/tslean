---
id: T-P6-562
title: 'compare-outputs says "0 changed" and exits 0 while it skips a program: two are skipped today, and one of them had changed'
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-28T20:06Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/compare-outputs.mjs"
  - "scripts/lib/output-baseline.mjs"
  - "scripts/lib/output-worker.mjs"
  - "tests/compare-outputs.test.ts"
  - ".plan/PROTOCOL.md"
  - "packages/translate/test/constants-of-a-type.test.ts"
  - "packages/translate/test/spread-of-a-variant.test.ts"
  - "packages/translate/test/fixtures/constants-of-a-type/**"
  - "packages/translate/test/fixtures/spread-of-a-variant/**"
  - "packages/translate/test/recorded/**"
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
- `shared-types` alone: T-P6-353, both runs (668 programs, "1 without an end"); its first run speaks for T-P6-350 and 351 too. T-P6-382 says in its handoff that the tool has no answer for it.
- The two of today, without a word about it: T-P6-464 (0 of 697), 467 (12 of 702), 522 (0 of 703), 538, 541 and 542 (2 of 703). All of these trees have both programs.
- Open: the first runs of T-P6-476 (670) and 484 (671). Their entries do not say whether their tree had the two programs. T-P6-468 (5 of 670) is not affected: neither of its trees has them.

**What was compared by hand**, each shared value hashed once: TSIR, diagnostics, outcomes, Lean files and the results of the translator of both programs.
- Main of this morning (50c91cb32) against main at 0104f8575: the same in every part, for both. So nothing that landed in between changed them unseen.
- 0104f8575 against the joined tree of gate 2 (0873f28a2): the front end the same; the translator differs only by the refusals that T-P6-448 names.

## Instructions
1. Name every program that was not compared, with its stage and the reason, also when both sides fail in the same way.
2. An exit code of its own for "nothing changed, but not all was compared". It is not 0, and the header of the script lists it. A program that throws the same error on both sides has an answer, but no output: decide whether it counts, and say why.
3. Write a value that is shared once, so that both programs of today are compared. Two results that differ only in what is shared stay equal. The same for the TSIR text, which is made by `toCanonicalJson` of the packages: do not change what the packages write.
4. PROTOCOL §7 says what the new exit code asks of the author: compare by hand, and name the program in the handoff.

## Acceptance criteria
- [x] Rows, red before, for: the names, the exit code, and a chain of 30 pairs that is compared and whose change is found
- [x] `compare-outputs` over the whole repository: no program without an end; the run says so
- [x] With 0104f8575 against the main that has T-P6-448 the tool itself names `no-prototype-deep` and `shared-types` as changed
- [x] After gate 2: both programs of today compared by hand once more, 50c91cb32 against the new main
- [x] Hand-applied mutants of the new code are killed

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

### 2026-12-28T21:19Z · obj-O9 · review of e5c7a9491: changes requested
The repair of the known fault holds. A run can still end with 0 without a comparison, in four ways; 1, 2 and 3 were tried with stand-in programs in the tool's own test repository.
1. **The tool's own failure counts as the program's answer.** A result nested 100,000 deep overflows the stack of the writer in `output-worker.mjs`, on both sides. The report says "the same error on both sides", exit 0, although the outcome had changed. An error of the writer has to stop the comparison, as a value it can not write does.
2. **An error of the translator hides the rest of its result.** The stage throws `defects[0]`, so the Lean and the outcomes that were made are not looked at: a changed outcome gave exit 0. No program of today has one. That is "not compared", not an answer; an error thrown by the front end or by `translate` itself may stay one.
3. **A program that only one side has** is counted, not named, and what became of it is not said: a new one that ends its process and a new one that throws gave exit 0. Name new and gone ones, and give a new one without an answer or an end a code that is not 0.
4. **Two programs are in no count:** `constants-of-a-type/claims.json` and `spread-of-a-variant/refused.json` in `packages/translate/test/fixtures` are configurations that tests extract, but the list takes only names `tsconfig*.json`. So 703 is the number of names of that form, and nothing compares it with what the fixtures hold. Rename them or take them in, with a row that fails on the next one.

**The mutant without the memory:** agreed that it is caught, and it can be a clean kill. With `limits: { front: 5, translate: 5 }` in the row of the 40 pairs it fails by an assertion (`unfinished`), and the real code passes. Please put that in.

**Since when:** the dates hold; `shared-types` came to main with d23ee80b8 and `no-prototype-deep` with c425e451d, both 2026-12-28 12:29. To correct in the list:
- T-P6-353 is missing: both of its runs (668 programs) had `shared-types` and say "1 without an end"; the first one speaks for T-P6-350 and 351 too.
- T-P6-382 is missing: its own handoff says that the tool has no answer for `shared-types`, so it was known before it landed.
- T-P6-468 is not affected: neither a76ca303f nor 75e5d1f52 has the two programs. The first runs of T-P6-476 and 484 stay open.

**Run by the reviewer:** `tests/compare-outputs.test.ts` 87 of 87. 0104f8575 → bd062885d: 2 of 703 changed, exit 1, the two by name; all from the store, so it repeats the author's results and does not make them again. The comparison by hand was not repeated. Read, not tried: a job without an answer can not vanish between the list and the result, and exit 1 before 3 is fine, since the names are printed.

### 2026-12-28T21:45Z · obj-O7 · what the review asked for is built
Branch `tsl/T-P6-562-a-skip-is-named`, 39667a240.
- An error of the tool while it writes a result stops the comparison (exit 2). An error of the translator beside its result is "not compared" (exit 2); the row of T-P6-464 that held it to be the outcome is turned around. New and gone programs are named, a new one with what it gave: no answer is exit 2, no end is exit 3.
- `constants-of-a-type/claims.json` and `spread-of-a-variant/refused.json` are called `tsconfig.*.json` now, so the tool sees them. A row over the whole repository fails on the next configuration by another name; it was red on exactly these two.
- 94 of 94 tests of the tool. Mutants and the runs over the whole repository follow here.

### 2026-12-28T21:47Z · obj-O9 · review of 39667a240: the code is approved, `done` waits for the runs
- **The four ways to a false 0 are closed.** Read, each with its row: an error while the tool writes a result or something thrown is exit 2; an error of the translator beside its result is "not compared", exit 2, on one side or both; new and gone programs are named, and a new one without an answer is 2, without an end 3; the two configurations are programs, and a row finds the next one by another name.
- **What stays 0, and is named:** the same error thrown by the front end, by `translate` or by reading the TSIR back on both sides, and a new program that throws. That is right: the error is the answer there.
- **Run:** 101 tests in 3 files (the tool, and the tests of the two renamed configurations). By the command, bfd606dc6 against this head for eight programs: 0 changed, exit 0, the two renamed ones named as new, `shared-types` and `no-prototype-deep` compared, the translator run anew for all six on the side before.
- **Limit of the new row:** a configuration that has a comment before its first brace and only `files` or `include` is not seen. None is there today.
- **Owed by the author before `done`:** the two runs over the whole repository, the last three mutants, the four quick checks at 39667a240.

### 2026-12-28T21:51Z · obj-O9 · review: approved at 39667a240, done
What was owed, as the author reports it; the reviewer did not repeat it:
- 0104f8575 → bfd606dc6: 2 of 703 programs changed, exit 1, `no-prototype-deep` and `shared-types`; before 703 run, 0 from the store; after 697 run, 6 from the store.
- bfd606dc6 → this head: 0 of 705 changed, 2 new (the renamed configurations, both with a result), exit 0. In neither run a program that was not compared or that throws on both sides.
- Mutants 10 of 10 killed; `source-readers`, `source-rows`, `static-steps` and `guards` green at 39667a240.

### 2026-12-28 · obj-O2 · one commit after the review
- With T-P6-494 on the same tree, `check-gate-readers.mjs` was red: the new row of `tests/compare-outputs.test.ts` reads the configurations under `fixtures/`, and no rule of the gate started the test when one of them changes.
- a16a6959638695214 wrote the repair and ran it: rows for `fixtures/analyze-claims/*.json`, `fixtures/generality/` and `fixtures/ownership/*.json`, and the test leaves `fixtures/golden/` and `fixtures/test262/` out. obj-O2 read it: no JSON file of these two folders has `compilerOptions` or `extends`. So `scripts/lib/gate-rules.mjs` is in `touches` too.
