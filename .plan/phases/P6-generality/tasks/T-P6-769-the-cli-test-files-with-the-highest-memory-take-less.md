---
id: T-P6-769
title: "The six cli test files with the highest memory take 5 to 7 GiB, because a small Lean program in them loads all of Lean, or asks eleven questions in one process"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-31T06:43Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/cli/test/library-takes-no-part-cli.test.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "packages/cli/test/walled-build.test.ts"
  - "packages/cli/test/lean-judge-build.test.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/cli/test/support/walled-library.ts"
  - "packages/translate/test/derived-field-names.test.ts"
  - "packages/translate/test/derived-instance-names.test.ts"
  - "packages/translate/test/json-parse-in-a-carrying-try.test.ts"
  - "packages/translate/test/minus-zero-census.test.ts"
  - "packages/translate/test/union-helper-names.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-769 — The cli test files with the highest memory take less

> **Filed under PROTOCOL §16** (O7). Memory limits how many test files of `cli` run together (T-P6-587, T-P6-765), and that suite decides the length of nearly every gate.

## Goal
More files of the cli suite fit beside one another, with the same rows.

## Why
- Processor seconds and peak of one file alone, on 362f749e3 under load: verdict 344 s and 7,135 MiB, kept-library 214 and 5,142, lean-wall-reach 79 and 5,012, library-takes-no-part-cli 31 and 4,929, lean-wall 123 and 4,896, walled-build 215 and 4,863. All others stay under 3 GiB.
- In five of them the peak is one Lean process of about 4.1 GiB that reads a proof or a package of the test with `import Lean`. What these use stands in `Lean.Elab.Command`.
- In verdict it is one Lean process of 6.6 GiB that is asked eleven questions, and keeps what each of them loaded.

## Scope
1. `import Lean.Elab.Command` in place of `import Lean` where a test needs no more.
2. verdict asks its questions in groups of three, in the same row.
3. What needs the whole of Lean keeps it, and is named here: the judge of `verify` (`toolchain-name` goes by the names of all of Lean), the rows about a user's own `import Lean`, the row of `library-takes-no-part` about a module named `Lean`, the row of `axiom-audit` about a second copy, and the generator of the tokens. Two recorded scenarios keep it too, since their recordings are of that text.
4. `verify-shipped-build` and `proven-needs-every-step` belong to T-P6-735.

## Acceptance criteria
- [x] A table: file, processor seconds and peak, before and after, measured in the same way; none of the six over 3.5 GiB.
- [x] Every row that was there is there and green.
- [x] The table of memory by which the suite places its files has the new peaks.
- [x] After landing: the first gate that runs the suite, its elapsed time and the memory counted, beside the last one before.

### 2026-12-31T07:29Z · obj-O7 · claimed → review
Each file alone, processor seconds and peak of the whole process tree, sampled every half second:

| file | before | after |
|---|---|---|
| verdict | 344 s, 7,135 MiB | 383 s, 3,062 MiB |
| kept-library | 214 s, 5,142 MiB | 280 s, 3,190 MiB |
| lean-wall-reach | 79 s, 5,012 MiB | 56 s, 3,058 MiB |
| library-takes-no-part-cli | 31 s, 4,929 MiB | 29 s, 3,039 MiB |
| lean-wall | 123 s, 4,896 MiB | 103 s, 3,039 MiB |
| walled-build | 215 s, 4,863 MiB | 150 s, 3,105 MiB |

- **The seconds are not a gain that is shown.** The load of the machine was between 58 and 114 meanwhile, and an earlier run gave 352, 251, 64, 31, 92 and 156 s. verdict and kept-library took more in both runs after the change. The peaks were the same within 140 MiB.
- **Code** in 162b0fd8b. `verdict` asks its eleven questions in four Lean programs, in one row; each answer is still held against that of the program that is read as text, and the number of answers against that of the questions.
- **Rows, all green:** verdict 75, kept-library 11, library-takes-no-part-cli 1, lean-wall 31, lean-wall-reach 1, walled-build 22, lean-judge-build 14, verify-matcher-deps 9, derived-field-names 4, derived-instance-names 3, json-parse-in-a-carrying-try 3, minus-zero-census 1, union-helper-names 5. Types and test types.
- **The table of memory** needs no change by hand, as I read `test-reuse.mjs` (`peakOf`): it takes the newest record of a file, whatever that was made of. So the first gate still places these files by their old peaks, and the next one by the new. Not seen in a run; the criterion stays open.
- **Not run:** whole suites, `affected`, static-steps, source-readers.

### 2026-12-31T07:55Z · obj-O1-rev-430 · review → done (head e177be1b2)
- **Did:** read the whole change. Test files and their helpers load `Lean.Elab.Command` in place of all of `Lean`; `verdict` asks its eleven questions in four programs and still holds each answer against that of the program read as text.
- **Acceptance:** the first two rows. The number of tests in each of the 13 files is the one that the handoff gives. The peaks and seconds are the author's; I did not measure them again. Two rows stay open until a gate has run on main: the new peaks in the table of memory, and the elapsed time of the first gate.
- **Commands, on e177be1b2, one file at a time:** verdict 75, kept-library 11, library-takes-no-part-cli 1, lean-wall 31, lean-wall-reach 1, walled-build 22, lean-judge-build 14, verify-matcher-deps 9, derived-field-names 4, derived-instance-names 3, json-parse-in-a-carrying-try 3, minus-zero-census 1, union-helper-names 5, all green. `static-steps`: the partial run passed.
- **A red of my own worktree:** kept-library had 1 of 11 red where no built Lean library stood. In a worktree with one it was green, 11 of 11.
- **Not run by me:** whole suites: in the gate. `affected`, source-readers, deliberate mistakes.
- **Limits:** the author shows no gain in seconds; the gain is the peak of memory.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** a move where range-diff shows only "=".

### 2026-12-31T09:26Z · obj-O7 · the first gate, and the table of memory
The cli suite, as landing place 2 reported it; memory is the most that was counted, of a limit of 16 GiB:

| run | elapsed | processor time | memory |
|---|---|---|---|
| with this task, first run (main bea27bd81) | 1,725 s | 7,824 s | 13.0 GiB |
| with this task, second run (main efa33bc68) | 2,138 s | 8,174 s | 10.3 GiB |
| without it, place 2 (3003b966b, one row red) | 2,216 s | 8,575 s | 11.1 GiB |
| without it, place 1 (red) | 2,194 s | 8,516 s | 11.9 GiB |

- **No gain of the whole suite is shown.** The two runs with this task differ by more than either differs from those without it, the machine was loaded, and the number of reused files was not the same. What is shown is the peak of each file alone.
- **The table of memory** has the new peaks: verdict 2,713 MiB, kept-library 2,911, lean-wall-reach 2,831, library-takes-no-part-cli 2,677, lean-wall 2,706, walled-build 2,726. It takes the newest record of a file from any worktree, so a branch that does not have this task yet writes the old peak again: at 10:26 the newest record of five of the six was such a one. This ends when the open branches are on this main.
