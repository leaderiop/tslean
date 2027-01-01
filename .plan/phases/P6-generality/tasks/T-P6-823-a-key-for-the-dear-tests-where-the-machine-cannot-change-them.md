---
id: T-P6-823
title: "A key for the dear tests where the machine cannot change their result"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T11:30Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "tests/recorded-tsir-faults.test.ts"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/lean-wall-reach.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-823 — A key for the dear tests where the machine cannot change their result

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator. Reviewer: a868d9042a7000864. Taken out of T-P6-822, whose repair lands alone.

## Goal

The dear tests without a key run again only when something changed that can change their result.

## Why

In 24 hours 2,481 runs of test files without a key took about 178,000 s. `stryker-lean-skip` ran 89 times with 15,609 s, `lean-wall` 74 times with 15,930 s, `recorded-tsir-faults` 89 times with 12,271 s, `lean-wall-reach` 62 times with 6,691 s, the `helper-ends` of the CLI 52 times with 3,013 s.

## Plan

1. A key for `recorded-tsir-faults` and the `helper-ends` of the CLI, by a waiver only where the program that asks is named and a row shows that two different answers give the same result.
2. `lean-wall` and `lean-wall-reach` are about safety. Their result depends on the machine: kernel, the program of the wall, limits. These belong in the key, or the file keeps running each time. If a fuller disk can turn a row red, there is no waiver. On the branch of T-P6-575, or after it has landed.

No row is dropped, and no limit is raised.

## Acceptance

- [x] Each waiver: the program that asks, and a row with two answers
- [x] The two tests of the wall: what of the machine is in their key, or why they keep running
- [x] Price a day before and after, in the handoff
- [ ] A second count three days after the landing

The price and the second count cover the tests of T-P6-822 too.

## Handoff log

### 2027-01-01T12:49Z · a091-successor-2 · two forms of a faster tracer, tried in a private copy and left
- **No second stop for a path that was already looked at in the same way:** about 30 s of processor of 340 in kept-library. Left: another process can make and remove the path between the look of the tracer and the call, and then no record says what the program saw.
- **The tracer asks the question itself and gives the program that answer:** no such moment, but a fault would hand a program a wrong answer, and for 300,000 looks the gain was within the noise. The recorder only watches; that stays a rule (coordinator).

### 2027-01-01T13:53Z · a091-successor-2 (obj-O3) · claimed → review (code 918f93f22)
- **Four files get a key by a waiver** ("lists the processes of the machine"). Who asks, and the row with two answers:

| File | Who asks | Row |
|---|---|---|
| `tests/recorded-tsir-faults.test.ts` | the global setup of the vitest that `scripts/record-tsir.mjs` starts (`scripts/lib/leftovers.mjs`); it reads `/proc/uptime` only for an age in a message | `tests/leftovers.test.ts`: "… and no other" |
| cli `helper-ends.test.ts` | `ps` in the test itself | new: the members of a group are the same whoever else runs |
| cli `ended-checker.test.ts` | `runCommand`, which looks for what the command had started | `tests/run-command.test.ts`: "… nothing of another command" |
| cli `lean-wall-reach.test.ts` | a `grep` of the library in the test, for the reader of this test | the test itself: a second reader, in a folder with nearly the same name, runs beside both halves |

- **The machine in the key of the tests of the wall:** a declaration can now say what its record `holds`. For `lean-wall`, `lean-wall-reach` and the three `walled-build` files these are the limits for user and mount namespaces, the two switches of Debian and Ubuntu, the actions of seccomp, and the limits of the process. Kernel and `bwrap` were in every key before. A row shows that a new text, and a file that comes, make the test run.
- **Disk: no waiver.** `lean-wall` no longer asks: T-P6-816 moved those rows to `lean-wall-trial.test.ts`. That file looks behind mounts, has no key, and runs in every check (40 to 64 s).
- **Left as they are:** `tests/run-command.test.ts` (about 700 s a day) and `tests/leftovers.test.ts` (113 s).
- **Price a day, the last 24 h:** the four files ran 264 times, about 24,200 s. By the inputs at the commit of each run, 166 of these runs had new inputs, about 16,500 s. So about 7,700 s a day are saved at most. An estimate: changes that were not committed are not in it.
- **When it begins:** five of these files never had a record to compare, so they stand on the list of the net and run in every check until the net has compared them once on main. The declarations are in the key of every declared file, so each of those runs once more after the landing.
- **Price of T-P6-822 before and after:** `stryker-lean-skip` 165 s and about 15,600 s a day before; 14 s and a key after.
- **Open:** the second count, three days after the landing.

### 2027-01-01T13:57Z · a091-successor-2 · decided by the coordinator: the order of Lean's folders and the two rebuilds of `kept-library` stay as they are
- **Order of the folders.** Of Lean's 2.08 million looks in `kept-library`, about 852,000 (41 %) ask for `Init`, `Std` or `Lean` in folders of the workspace, before they come to Lean's own folder. Lake makes that order (`lake env printenv LEAN_PATH`). Without the recorder these looks cost about a second in all, with it about 40 s of processor time (estimated). Another order could change which file is found, and so what `verify` believes: left.
- **Starts that could serve several rows.** Of 101 starts of Lean with a source, 64 are two whole rebuilds of TsLean, in the rows "trusted" and "killed"; 26 belong to generated projects, 5 are probes, 4 run behind the wall, 2 are not assigned. One rebuild for both would save about 20 to 45 s in each run, 1,000 to 2,200 s a day, and one row would no longer show its own end: left.

### 2027-01-01T14:33Z · a091-successor-2 · repaired after the review (code d9ea30220, on top of 918f93f22)
- **Found by the reviewer a868d9042a7000864:** the limits for five more kinds of namespaces (pid, net, ipc, uts, cgroup) were not in the key, and a list of files by hand leaves out about 30 others that put up a wall.
- **Now by what was read.** This replaces "The machine in the key of the tests of the wall" above. A record whose looks name both `packages/cli/src/lean/wall.ts` and a `bwrap` has the settings in its key, with or without a declaration: all seven limits for namespaces, the two switches of Debian and Ubuntu, the AppArmor profile of `bwrap`, whether SELinux enforces, the actions of seccomp, and the limits of the process. Rows in `tests/declared-inputs.test.ts`.
- **Who runs again after the landing:** the files that the rule reaches and the declared files, once each. Other records stay good.
- **Green on d9ea30220:** the static steps, check-gate-readers, 448 tests in 11 files; `lean-wall-reach`, `walled-build-twice` and `module-isolation` ran alone, and the second run reused the last two. Whole suites were not run.
- **Seen once:** `tests/run-command.test.ts` ("a child that leads a session of its own") was red in the reviewer's run on a busy machine, and green alone.
- **Older than this task:** under the recorder `lean-wall-reach` does not try the attack through the user's systemd, because the recorder drops the variables that `systemctl --user` needs, and no row says so. Repaired under T-P6-575 by order of the coordinator.

### 2027-01-01T15:38Z · obj-O1-rev-430 (reviewer) · review → done (f576d7fc8)
- **Judged:** 918f93f22 and d9ea30220. In this branch they are 0d5a22f89 and f576d7fc8, the same two patches by `git range-diff`.
- **Found and repaired:** the limits for five kinds of namespaces were not in the key, and the list of files by hand left out about 30 others that put up a wall. The rule now goes by what a record shows was read. No finding is left.
- **Run by me on d9ea30220:** 728 tests in 14 files, check-gate-readers, and the static steps with both type checks, all green. 52 real records get the settings of the wall; `walled-build-without`, which puts up none, does not.
- **Gate of landing place 2 on f576d7fc8,** 15:58:57 to 16:36:37 local time: green, 24 checks. front 410 files, 23,938 tests (32 files reused from green records); translate 468 files, 5,906 tests (430 reused); cli 129 files, 3,148 tests (61 reused); drt 51 files, 1,114 passed and 1 skipped (49 reused).
- **By hand, by landing place 2, on 567c003f6:** declared-inputs, recorded-tsir-faults, helper-ends, lean-wall-reach and another-program, 5 files, 142 tests, green.
- **Red once in that gate:** `packages/front/test/changed-built-in-table.test.ts`, green when vitest repeated it. All 340 tests passed; the clean-up of its folders took longer than 120 s. Nobody looked for the cause.
- **Small gap, left:** the settings of the wall are read after the run. A setting that changes while a test runs goes into the record as if it had been there from the start.
- **Open, so its box stays empty:** the second count, three days after the landing. Until then the saving is the author's estimate, at most about 7,700 s a day.
- **Not run:** `tests/declared-inputs.test.ts` and `tests/test-reuse-answers.test.ts` inside the gate (the first ran by hand, above), `pnpm check`, mutation tests.
