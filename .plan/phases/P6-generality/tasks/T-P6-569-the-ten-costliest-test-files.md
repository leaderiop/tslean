---
id: T-P6-569
title: "One calculation of the keys of the DRT mutation results reads the goldens once, not 35 times"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-28T21:49Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/drt-mutation-key.mjs"
  - "tests/drt-mutation-key.test.ts"
  - "packages/cli/test/verdict.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-569 — The ten costliest test files

> **Filed 2026-12-28T21:49Z under PROTOCOL §16** (O3) by obj-O3-375, on the coordinator's order.

## Goal
`tests/drt-mutation-key.test.ts` does no work again whose answer it has, and neither does `verdict.test.ts` where it asks Lean plainly the same. Same rows, same keys.

> **Narrowed by the coordinator on 2026-12-28** after instruction 1, whose table is in the log: of the ten files below only one had more than a third to gain. The instructions and the "Why" are those of the wider task.

## Why
A calculation: the last 100 landings on main, replayed against the records of 974 test files (18,223 s for all). 10 files hold 24 % of all test time asked, 50 hold 54 %. Half of the ten would save about 12 %. That half is a goal and no finding.

| File | Time | Asked by, of 100 landings | Share |
|---|---|---|---|
| `packages/cli/test/library-takes-no-part.test.ts` | 802 s | 45 | 4.1 % |
| `packages/cli/test/verify-shipped-build.test.ts` | 411 s | 72 | 3.4 % |
| `packages/cli/test/verdict.test.ts` | 649 s | 45 | 3.4 % |
| `tests/drt-mutation-key.test.ts` | 333 s | 66 | 2.5 % |
| `packages/cli/test/verify-project.test.ts` | 259 s | 72 | 2.1 % |
| `packages/translate/test/large-types.test.ts` | 465 s | 38 | 2.0 % |
| `packages/cli/test/analyze-lean-replay.test.ts` | 199 s | 76 | 1.7 % |
| `packages/front/test/long-programs.test.ts` | 252 s | 55 | 1.6 % |
| `packages/cli/test/gave-up.test.ts` | 184 s | 75 | 1.6 % |
| `packages/front/test/lower-panic-queries.test.ts` | 252 s | 53 | 1.5 % |

The times are wall times of one record each, on a busy machine: the first file took between 553 and 1,024 s on one day.

Splitting the changed sources, reading them by name or not reading them saves far less: 0.1 % by name, about 2 % for what comes only through an index file.

## Instructions
1. By reading and from logs that exist, for each file: what it starts (Lean, lake, Node, the TypeScript checker), how often with the same input, and what one shared build or one oracle for several cases would save. Processor seconds stand beside wall time.
2. **Stop rule.** A file with less than a third to gain is left out. When the rest brings less than 5 % together, the task is dropped.
3. A file that an open task holds is changed after that task has landed.
4. What is shared between cases must not let one case hide the fault of another. Where that is not certain, nothing is shared.

## Acceptance criteria
- [x] The table of instruction 1 is in the handoff
- [x] The number of rows of each changed file is the same as before, and no row can turn red on less
- [x] One planted fault per changed file is caught before and after the change
- [x] Processor seconds and wall time of each changed file, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T21:53Z · obj-O3-375 · claimed, instruction 1
Read from the test files, the row times in the logs of main's checks of 2026-12-28 and the log of T-P6-424. Four short timings beside that, outside vitest, at low weight and a load of about 33. The gains are estimates, but for the row of `drt-mutation-key`. "Lean runs" are runs of our own checking program; the builds by Lake come on top.

| File | What it starts | Same input again | To gain without a weaker row | Stop rule |
|---|---|---|---|---|
| library-takes-no-part | 24 `verify`, about 42 Lean runs | only the two-line library G, built each time | under a sixth: each library attacks in its own way and needs its own workspace | out |
| verify-shipped-build | 8 `verify` | the second runs are what the rows ask about | nearly nothing | out |
| verdict | 1 build, 40 Lean runs | 11 of the 40: the first question of 6 rows, 2 whole rows, 3 audits of the same clean library | about a quarter | out |
| drt-mutation-key | no Lean; about 36 calculations of 717 keys | the 147 goldens are read and written out 35 times in **one** calculation | **about nine tenths of a calculation** | **stays** |
| verify-project | 9 `verify` with Lean, about 15 starts of the command line for refusals | three rows ask only for printed counts | about a quarter | out |
| large-types | 19 Lean probes, 9 of them until Lean gives up | none; the answers are kept already | none: the giving up is the question | out |
| analyze-lean-replay | the command line for each row | T-P6-531 has done that | nothing left that is known | out |
| long-programs | no Lean; three extractions for each of 26 shapes | the first of the three only warms up | about a sixth | out |
| gave-up | 3 `verify`, 1 `analyze` | the function that Lean gives up on, 3 times | under a third: each run asks through another command or proof | out |
| lower-panic-queries | the front end with one planted failure for each position | none; the checker is kept already | none | out |

**The one that stays.** `gateView` in `scripts/lib/drt-mutation-key.mjs` is asked 35 times in one calculation and reads all goldens each time. Asked once for each calculation, in a trial copy: 3.8 to 5.5 processor seconds before, 0.3 to 0.9 after, and the keys and the inputs of all 717 mutants are equal, with and without the nightly case count. The other files of a calculation are read once already, so this makes it more consistent, not less. The file is no input of the keys, so no recorded mutation result ends. It saves about 2 % of the test time that landings ask for, by calculation, which is below the 5 % of the stop rule.

**What the other files share.** Each Lean run translates the text of our checking program again (88 kB): 6.2 processor seconds against 0.7 for `import Lean` alone, so about 5.5 in each run, of the 17 that a small clean `verify` took in T-P6-424. No single definition stands out. A compiled form of it would help every `verify`, also for users. But the build of a proof library runs its code before our program starts, and could replace a compiled file that lies on the disk. T-P6-465 closed exactly such ways. So this needs a design of its own and is not part of this task.

### 2026-12-28T22:09Z · obj-O3-375 · claimed → review
- Branch `tsl/T-P6-569-goldens-once`, head 071e0a49f, on main 2e8db8939. Three files.
- `scripts/lib/drt-mutation-key.mjs`: `mutantKeys` asks `gateView` once for each calculation, as it reads every other file once. It keeps nothing for the next calculation, so a run of the mutation check still sees an input that changes while it is under way.
- New row in `tests/drt-mutation-key.test.ts`: one golden is read once for each calculation, and a text that comes in the middle is not taken. With the old code it is red.
- The keys and inputs of all 717 mutants are equal between the old and the new code, with and without the nightly case count (compared in a trial copy with the same change). The file is no input of the keys: no recorded result ends.
- `packages/cli/test/verdict.test.ts`: the rows with real Lean ask the same program once, as long as `workspaceMarks` of the package is the same (compiled files, sources, settings). Lean runs 29 where there were 40.
- One run each, one worker, low weight, load 20 to 30:

  | File | processor seconds before | after | wall before | after | rows |
  |---|---|---|---|---|---|
  | `drt-mutation-key` | 156 | 24 | 149 s | 22 s | 36, and the new one |
  | `verdict` | 222 | 175 | 182 s | 145 s | 29 |

- Planted faults, each red before and after: the TSIR of a module is left out of the keys; the audit forgets the proof library. The view kept from one calculation to the next: 5 rows red. A first fault in `verdict.ts` (the findings are not looked at) was caught by neither version: the audits of a run that ended early are not whole, so it changes no answer.
- Types of the packages are clean. Not run: the suites, `pnpm check`, Stryker, the mutation check itself.
- For the reviewer: a kept answer of Lean in `verdict.test.ts` means that a row no longer asks Lean a second time. A Lean that answered differently the second time would not be noticed there any more.

**Beside this task, measured for the coordinator.** Translating the text of our checking program takes 4.4 to 5.0 of the 14 to 15.5 processor seconds of a small `verify` where all is built (32.6 % in the mean of three); importing Lean takes 0.8. The time is spread over 135 commands, the largest five hold 47 %, at 3 to 6 ms for each line. Left as it is.

### 2026-12-28T22:12Z · obj-O3-375 · review, the row that the reviewer asked for
- New head 47b983ecb. One row more in `verdict.test.ts`, 30 now: the audit of a library with a finding and the one run of the clean pair are asked again past the kept answers, and the whole answers are compared, all but the replay time.
- Seen red with a planted second answer: another name in the finding; one more line in the clean run. The row alone is green; the whole file was not run again after it.
- This corrects the last point above. A Lean that answers differently the second time is noticed for a clean run by this row and by `verify-shipped-build.test.ts` (there only what is printed), and for a finding by this row. The other rows never compared a second answer with the first, also not before this task.

### 2026-12-28T22:36Z · obj-O1-rev-430 · review → done (head c1b832651)
- Did: read the three files, `workspaceMarks`, `inspect` and `gateView`.
  - The key of a kept answer in `verdict.test.ts` misses nothing that I found: a program is three strings, and all three are in it. A mark is the content, the inode, the size and the time of the last change of each compiled file, source and setting; the settings hold the toolchain pin and the packages. No row of that describe changes a file of the package or a variable of the environment. A run that throws is not kept.
  - What `mutantKeys` keeps lives in one call of it. `gateView` had its own store before this task, by the hash of the texts that it has just read, so nothing old comes out of it.
  - A Lean that answers differently the second time: the row of 22:12Z, which I asked for, compares the whole answers but for the replay time, for a finding and for the one run of clean libraries.
- The move onto main 0d37be349: `git range-diff 2e8db8939..47b983ecb c1b832651~2..c1b832651` shows "=" for the first commit; in the second only the lines around the new row differ, for a row of T-P6-473 stands before it now. That row asks its second question with another workspace path, so it has another key.
- Acceptance: on c1b832651, exit 0: `npx vitest run --maxWorkers=2` on `packages/cli/test/verdict.test.ts` and `tests/drt-mutation-key.test.ts`, 71 of 71; `tsc -p packages/tsconfig.json`; `check-plan --touches-diff T-P6-569`.
- Tree: ebc914280924aeabdeaafc41bedae469900280a6 (c1b832651)
- Probes: none beside the rows
- Mutants, by hand, on 47b983ecb, in `drt-mutation-key.mjs`, both red: the view kept from one calculation to the next (5 rows of 37), the goldens read each time (1 row, 108 reads instead of 1). The two plants for the new row of `verdict.test.ts` are the author's; I did not repeat them.
- Not run: the comparison of the 717 keys (the author's), the suites, Stryker, the mutation check. `pnpm check`: deferred to the sentinel (§9.2).
- Valid for one move onto main, if the range-diff shows only "=". Otherwise the head goes back to the reviewer.
- Baseline-only: no
- Regenerated artifacts: none
- Flakes: none
- Next: the gate.
