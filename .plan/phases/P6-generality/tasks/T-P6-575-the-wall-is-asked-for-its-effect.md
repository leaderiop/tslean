---
id: T-P6-575
title: 'The probe of the wall tries the calls that the filter forbids, instead of counting filters'
phase: P6
lane: process
status: done
owner: obj-O9
claimed_at: 2027-01-01T07:35Z
size: S
priority: normal
depends_on: [T-P6-472, T-P6-517]
human_gate: null
ccr: CCR-EL-828
touches:
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "packages/cli/test/lean-wall-reach.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-828.md"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "scripts/lib/test-record-trace.c"
  - "tests/test-record.test.ts"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/test-reuse.test.ts"
  - ".github/workflows/wall-arm.yml"
  - "tests/wall-arm-workflow.test.ts"
  - "packages/cli/test/lean-wall-trial.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/gate-rules.mjs"
  - ".plan/phases/P6-generality/tasks/T-P6-816-the-wall-is-tried-on-an-arm-runner.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-575 — The probe of the wall tries the calls that the filter forbids

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O1, for O1 (no false result), on the coordinator's order after the repair of T-P6-472 (85b81a346).

## Goal
`verify` says that the wall holds only when each call that the filter forbids was tried behind it and refused.

## Why
The probe counts the filters of calls: behind the wall there must be more than `verify` has itself. One more filter need not be ours. A `bwrap` that drops ours and adds another passes. No run is known where this happens: the `bwrap` of the system sets the filter that it is given.

What is claimed is the effect. When a container around `verify` refuses these calls already, that is as good.

## Instructions
1. No shell can make such a call, and nothing of the system that can (perl, `keyctl`) is there for sure. A way that needs neither: a program of a few hundred bytes that `wall.ts` writes itself, as it writes the filter, for x86-64 and for AArch64. It makes `add_key`, `request_key` and `keyctl` with arguments that do nothing, on x86-64 also by the second table of numbers (x32), and says what each answered. Only "not permitted" (EPERM) holds the wall.
2. It lies in the folder that the probe may write. Where programs of that folder may not be started (`noexec`), say so in the reason, and look for another place before that costs anyone the wall.
3. Whether the count stays beside it is to be decided: it may not refuse a container that forbids the calls itself.

## Acceptance criteria
- [x] A row: a `bwrap` that drops our filter and sets one that allows everything gives no wall; it gives one today
- [x] A row: under an outer filter that refuses the calls, and under one that allows them, the right `bwrap` gives a wall
- [x] A row for each call: a filter that lets this one through gives no wall
- [x] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T08:58Z · obj-O9 · claimed → review
- Did: the probe no longer counts filters. `wall.ts` writes one small program for each call that the filter forbids (`add_key`, `request_key`, `keyctl`), and the probe runs them behind the wall. Only "not permitted" (EPERM) holds the wall; "answered" and a program that did not start give no wall, each with its own reason. On x86-64 each call is also made by the x32 numbers and by the 32-bit way (`int 0x80`), which the filter forbids too. A kernel without the 32-bit calls stops that program (exit 139); this is taken as good only when the program said "at the call" just before, so a crash for another reason gives no wall. On AArch64 there is one way, and there is **no wall there** until somebody has run the trial on such a machine (order of the coordinator). `docs/cli.md` and `docs/getting-started.md` say so. Spec: EL-COMP-013 §1.2 (CCR-EL-828).
- The count is gone (instruction 3): a container that forbids the calls itself is as good, and the count would have refused it.
- Acceptance:
  - A `bwrap` that drops our filter and sets one that allows everything gives no wall. With the `wall.ts` of 10ffcdb3b it gives one.
  - Under an outer filter that refuses the calls, and under one that allows them, the right `bwrap` gives a wall.
  - For each call and each way to make it, a filter that lets only this one through gives no wall.
  - `npx vitest run packages/cli/test/lean-wall.test.ts packages/cli/test/walled-build.test.ts packages/cli/test/kept-library.test.ts tests/spec-changes.test.ts tests/import-layers.test.ts` exit 0, 173 tests; type check of packages and tests green. The rule for AArch64 came after that run: `lean-wall.test.ts -t "the wall"` ran again, 39 tests green, and once more after the program of the 32-bit call got its line.
- Tree: 44def98f83b54c9e170c81127a305a9ba623135f; base 10ffcdb3b
- Baseline-only: no
- Probes: 24 mutants by hand on the new lines, 23 killed. One lives: without `2>/dev/null` around a program, the words of the shell about a program that died would stand in the output; no answer changes.
- Cost: one trial of the wall took about 115 ms, and about 180 ms before, on the loaded machine.
- Where programs of the folder may not be started: the programs lie in the `/tmp` of the wall, which the wall makes itself, so `noexec` on the folder outside takes the wall from nobody.
- Regenerated artifacts: none
- Not run: the AArch64 programs. They were never run on such a machine, only read with a disassembler; a row holds the bytes. The whole cli suite and `pnpm check` come from the gate.
- Flakes: none
- Evidence: b822a58f8
- Deviations: none
- Open:
  - An outer container whose filter kills the program instead of refusing the call gives no wall now: "killed" is taken as good only for the 32-bit way, where a kernel without it does the same. It errs on the safe side.
  - AArch64 had a wall before this change and has none now: `verify` fails there in the build step with this reason, unless it gets `--trust-proof-build`. Who has such a machine runs `lean-wall.test.ts` with `arm64` added to `SHOWN_ON`. The calls of a 32-bit ARM program are not tried there.
  - On a processor that is neither of the two there is no wall, as the filter knows no numbers for it.
- Next: review, then the gate.

### 2027-01-01T11:44Z · obj-O9 · review → review, the wall under the recorder of the tests
- Did: the gate of place 2 found no wall in tests that run under `scripts/lib/test-record-trace.c`, because its filter killed every x32 and 32-bit call (exit 159), and of two filters a kill wins. Now it answers **only `add_key`, `request_key` and `keyctl`** by those two tables with ENOSYS. **Every other x32 or 32-bit call still ends the program.** Of two filters that both answer with an error the later one counts (seccomp(2)), which is the EPERM of the wall. `wall.ts` is the same and knows of no recorder.
- Why not every such call: a 32-bit program gets ENOSYS for its `exit` too. One with a loop after it never ended, one with `hlt` there crashed.
- Acceptance:
  - A new row in `tests/test-record.test.ts` asks the three numbers, both neighbours, an open and an exit of each table.
  - Under the recorder the wall holds, a `bwrap` that allows everything gives none, and without a wall all nine programs say "answered".
  - Under the recorder (`node scripts/test-record.mjs measure`), on 0ea052555: the tests of the wall 41, `lean-wall.test.ts` 8, `walled-build.test.ts` 19, `kept-library.test.ts` 13, none red at the end. **`kept-library.test.ts` was red at its first try, and the cause is not known: see below.** The first and the second have no reusable record: the disk is asked how full it is, as before, and two rows run `bwrap` in `bwrap`.
- Found by that run: the trial copied its programs to the fixed name `/tmp/call`. Where `bwrap` makes no wall, that is the `/tmp` of the machine, and the file stayed there. Now it has the random name of the wall and is taken away (0ea052555, with a row).
- **The red first try of `kept-library.test.ts`, not explained.** It ran from 11:42:04 to about 11:55:16, with the date moved ahead, beside `lean-wall.test.ts` and then `walled-build.test.ts`, at a load of about 100 to 120. `measure` threw its output away because the second try was green, so nobody knows which row was red. Tried after that on the same commit, with the date moved ahead, 13 rows green each time:

  | Condition | Time |
  |---|---|
  | alone | 526 s and 257 s |
  | beside `lean-wall` and `walled-build` | 365 s |
  | beside 63 small Lean builds in the same folder | 282 s |
  | three corpus modules marked as not built, then built during the run | 243 s |

  Excluded besides: a kill for memory in the scope of the run (journal), a change of the marks in the store of the user, a record of an older recorder (own folder, own tracer). That a row met its time limit is possible and not shown; a rare fault of this change is not excluded.
- So that the next one explains itself (0dc4a4086): the output of a red first try goes to `red-outputs`, with the file, the commit, the load and how it ran, within the same bounds as the others (200 files). The record says "red first, with the date moved ahead, and green at a second try with the right date: it may depend on the date", and no longer that the date is the cause. Such a file has no key, as before, and one that is red twice is red. If it goes red again, its output is read before anybody repeats it.
- Every test record ends once with this change: the text of the recorder is in the key of every test file.
- Tree: code of 4b52822b3, 0ea052555 and 0dc4a4086 (the five older commits are the same patches, on 039dde16b).
- Reviews: a92d7a85af4dcdf1b read the filter, no finding; ab8aa09ce4c03d8c2 followed the jumps, ran a program of its own, no finding. Nobody but the author has read 0dc4a4086 yet.
- Tests of 0dc4a4086: `tests/declared-inputs.test.ts`, `tests/test-reuse.test.ts` and `tests/test-record.test.ts` whole, 419 passed.
- Regenerated artifacts: none
- Not run: the whole suites and `pnpm check`; they come from the gate.
- Next: the review of 0dc4a4086, then the gate.

### 2027-01-01T13:22Z · obj-O7-rev-421 (reviewer) · review → done (bdf2e927a)
- **Read:** every commit of this task and the first part of T-P6-816, which lands with it. The 13 commits are in this branch as bd07ca78f to 22c60653f, the same patches by `git range-diff`. No finding is left.
- **The wall:** nine programs without a wall all answer 43, so the 32-bit way reaches the kernel here. bb033efb0 makes the same bytes for all twelve programs as the head before it. The user documents say that AArch64 has no wall.
- **The filter of the recorder:** each jump followed by hand. A program of mine under the recorder, with and without a later filter that answers EPERM: by both tables the three keyring numbers give ENOSYS alone and EPERM with the later filter; 285, 289, 247 and 251 end the program.
- **The red first try (0dc4a4086):** it can make no red count as green. A red first try puts a reason in `none`, so there is no key; red twice is red; what is new only writes and logs. By reading, not by mutants.
- **The moved tests (T-P6-816):** 31 `it` before, 8 and 23 now; no line lost but two imports, which are split.
- **Run by me:** 140 tests on ddf2accb9 (`lean-wall`, `walled-build`, `kept-library`, `spec-changes`), 108 on d27c3541d (`lean-wall`, `spec-changes`). Nothing on the last head but my own program.
- **Run by others:** landing place 2, `test-reuse`, `declared-inputs` and `test-record` on the same 13 commits (3d5a3ef5e), 425 tests green. Landing place 1, on 078552285, with nothing reused in the four suites: 26 checks green, one red, the front suite, by three files of T-P6-819 and T-P6-821 that were repaired in their tests. cli 129 files green, translate 467, drt 51, script-tests green but for the next point.
- **`tests/kept-results.test.ts` was red once in that gate,** in the row "a forced check, when vitest dies without a report"; green afterwards: the row three times, the file twice, 43 of 43. I read its kept output: at the end neither file of the small repository had a record, so its first run had left none. I do not hold it against this task: the 42 other rows were green in the same run with the same recorder, the filter does the same each time, and the new code for a red first try is not reached there. That /tmp had no inodes left about then is likely the cause and not proven. The row does not ask whether its first run was green, so the output cannot say more.
- **Not explained either:** the red first try of `kept-library.test.ts` under the recorder, told above. It was green in the gate. The coordinator decided that the task lands with it.
- **Open at this time:** the short hold of place 1 on bad157484. It merges only when that is green.
- **Not run:** `pnpm check` (the sentinel, §9.2); mutation tests; any program on AArch64 (T-P6-816).
- **After the `done`, documents only (2027-01-01T14:22Z, landing place 2):** 3305fa495 comes from T-P6-816 and lands under this task, by decision of the coordinator, before the code of T-P6-816. It says in `docs/cli.md`, `docs/getting-started.md` and `spec/components/013-tsl-report.md` that code behind the wall can go on when `verify` is stopped. Read by obj-O7-rev-421. T-P6-816 stays `claimed`.

### 2027-01-01T14:56Z · a091-successor-2 (obj-O3) · a slice after the `done`, by order of the coordinator: an attack that could not be tried (code e781a38c6, branch `tsl/O3-575`, on d9ea30220 of T-P6-823)
- **What was wrong:** under the recorder of the tests no address of the user's systemd was known, so `lean-wall-reach` left that attack out and passed. In `lean-wall` the row of the forged library passed also when the forging program had found no file.
- **Now:** the attack by systemd has a row of its own. The test gives the address itself, so that row runs in a recorded run too. Where no systemd of the user answers, the row is skipped with the name "NOT TRIED, no systemd of the user answers here". The attack is what it was. The forging program writes down which file it found, and the row is red without one.
- **The other rows of the wall:** three rows of `lean-wall-trial` are skipped where perl, the processor or the right to mount is missing. They count as skipped, not as passed. Nothing to change in `walled-build*` and `kept-library`.
- **Price:** `lean-wall-reach` has no key now, since it asks how full a disk is, connects twice, and lists processes. No waiver, by decision of the coordinator.
- **For the next change of `scripts/lib/test-record.mjs`, so that it is not forgotten:** that question about the disk is an `fstatfs` of systemd-run on `anon_inode:[pidfd]`, which is no disk. One line: an operation `f` counts only for a path that begins with `/`. It waits, since that text is in the key of every test file.
- Green on e781a38c6: the static steps with both type checks, `check-gate-readers`, `gate-table` and `source-rows-guard` (120 tests), `lean-wall`, `lean-wall-reach` and `lean-wall-trial` under the recorder (51 tests, none skipped). Not run: whole suites, `pnpm check`.
- Next: a review of this commit. It lands with or after T-P6-823.

### 2027-01-01T15:22Z · a091-successor-2 (obj-O3) · the slice after its review: 8aa953b97 in place of e781a38c6
- **Two findings of a868d9042a7000864, both right, both repaired.** The wall takes the variables of the session away, so `systemd-run` gave up by itself and the row would have passed with the socket open: the library now brings the address along, and the row reads how `systemd-run` ended (1 behind the wall, 0 trusted; 127 would be a missing program). The forged library writes down a find only when it holds the whole forged file.
- **By hand, taken back:** with the two sockets of systemd bound into the wall no step went behind it. With the question of `probe` about mounts switched off for these paths too, that row alone went red.
- **Green on 8aa953b97:** the static steps with both type checks, `check-gate-readers`, `source-rows-guard`, `lean-wall` and `lean-wall-reach` under the recorder (10 tests).
- **Review:** yes for 8aa953b97 by reading the difference; the reviewer ran none of its tests. Not run on this head: `lean-wall-trial`, whole suites, `pnpm check`.
- Next: landing with or after T-P6-823.
