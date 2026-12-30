---
id: T-P6-712
title: "The program that notes what a test file reads looks at the same name once, until a name changes: it takes a fifth of the processor time of the long test files"
phase: P6
lane: process
status: dropped
owner: obj-O3
claimed_at: 2026-12-30T16:30Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record.mjs"
  - "scripts/test-record.mjs"
  - "scripts/check-steps/README.md"
  - "tests/test-record*.test.ts"
  - "tests/test-reuse*.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-712 — The tracer looks at a name once

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order: the study of where the time of cli-suite goes.

## Goal
The tracer takes at least 40 % less processor time than today for a test file that runs `verify`, and every record says the same.

## Why
Measured on 2026-12-30 at 5862d13d2, on a busy machine, one run of each file with and without the tracer:

- Nine long files of `packages/cli/test` (proven-needs-every-step, verify-shipped-build, verdict, lean-compiled-files, kept-library, walled-build, library-takes-no-part, verify-project, report-size): 3,211 s of processor time with it, 2,218 s without. The tracer itself took 636 s; the rest is what the stops cost the traced programs, and noise.
- One `ts-lean verify` of a small project, three rounds in turn: 17 to 23 s without it, 24 to 32 s with it. It is asked about 242,650 calls and writes 24,480 records. 97,000 of the calls are Lean asking for a module in a folder that does not have it.
- More than half of the calls come from programs behind mounts. Since T-P6-594 (2026-12-28) such a path is followed link by link. **T-P6-436 was measured on the tracer before that,** and was dropped because it saved under 3 % of a landing.

A prototype that does not look again at a call it has looked at since the last change of a name (same call, flags, path and mounts) skipped 67 % of them:

| One verify, three rounds | Tracer, processor time | Clock |
|---|---|---|
| Today | 7.4, 7.3, 7.0 s | 31.8, 26.9, 23.8 s |
| Prototype, the answer of each call still compared | 4.3, 4.1, 4.1 s | 26.6, 24.7, 20.2 s |

- No skipped call had another answer than before. One pair of logs was compared: the same but for the numbers of processes and what goes with them.
- Not to stop at the end of a skipped call as well saved 0.3 to 0.6 s more. It gives up the comparison of the answers, so it is not proposed.
- Estimate for one cli-suite like that of a18138b78 (7,341 s of processor time, 2,238 s on the clock): 300 to 600 s of processor time and 150 to 200 s on the clock. In processor time that is 1 to 2 % of that landing (28,429 s), so below the 3 % of T-P6-436; but cli-suite is what the landing waits for.

## Read first
- T-P6-436 and its branch `tsl/T-P6-436-memory` (137e8fe63): 19 rows, and a build (`-DCHECK_MEMORY`) that looks again at each skipped call. It is written on the tracer before T-P6-594.
- The handoff of T-P6-594.

## Instructions
1. **Decided on 2026-12-30 by the coordinator:** the clock of the suite that a landing waits for counts; the 3 % rule is about processor time alone. The estimate is to be given for all suites, since the tracer runs in front, translate and script-tests too. Before that: The coordinator said on 2026-12-28 that what decides which test is not run stays as simple as it can be, unless a landing gets 3 % cheaper. Whether the clock of cli-suite counts for that is for the coordinator to say.
2. A call is skipped only when the same thread view (mounts and root), call, flags and absolute path was looked at since the last call that can change where a name leads. The answer is still read, and another answer is looked at. When in doubt, look.
3. What changes where a name leads: everything that creates, removes, renames, links or mounts, `chmod`, `fchmod`, `chown`, `fchown` and their kin, `bind`, and an open that can create.
4. The line for each process that opens the front end (`p`) is never skipped. Neither is a path under `/proc`.
5. It ends every kept record once, so it lands in the round with T-P6-680 and T-P6-354, which end them anyway.
6. In the same round, because it ends the records too: the reason "read a build of Lean that is not made from the sources" names the compiled file (left over from T-P6-713).

## Acceptance criteria
- [x] The rows of T-P6-436, and one for each of instructions 3 and 4, also behind mounts
- [ ] The checking build finds nothing new to say in any skipped call, over all test files that run alone
- [ ] The same key for each test file with the old and the new tracer, or the reason for each that differs
- [x] Rows for a name that is missing and later made, a file replaced between two looks, a link that moves, a folder listed before and after
- [x] The line of a test file without a key names the compiled file that was old
- [ ] Processor time and clock of the nine files above, before and after, in turn

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

**2026-12-30, a091-successor-2: written, not yet measured; still claimed.** Branch `tsl/T-P6-712`, a2f630e64, on 39f576652 (tsl/X-1).
- **What is skipped.** A stat, an open for reading or a question about a file system, with an absolute path, when the same call was looked at since the last change, by a thread with the same mounts and root. The answer and the place of the opened file are still compared. While a call runs that can change a name, nothing is skipped or remembered.
- **Never skipped:** relative paths, `/proc` and `/dev`, the front end's file, `openat2`, and an open that can write.
- **Not seen:** a change by a process that the run did not start. Today's tracer looks again at each call; the new one sees such a change only when the answer or the place of the opened file is another one.
- **The checking build** (`-DCHECK_MEMORY`, `test-record.mjs measure --check-memory`) looks again at each call that it would skip, ends with 125 when one has something new to say, and says at the end how many there were.
- **Rows:** 33, the four of the coordinator among them, all with the checking build; those that can say something there also behind mounts. All green. Before the last rows and the last change of the tracer, all 275 rows of `test-record` and `test-reuse-during` ran with the checking build, green.
- **The reason without a key names the compiled file** ("… not made from the sources (Say)").
- **One verify,** one round on a loaded machine: tracer 8.05 s with the old one, 4.66 s with the new one; 162,972 of 242,598 calls skipped; the logs were the same but for the numbers of processes.
- **Open:** (1) processor time in pairs, old and new in turn, three rounds, 21 files of all parts, and from that the estimate for all suites: begun, stopped by the coordinator because of the load. Four finished pairs: the tracer took 23 to 27 % less there, less than the goal of 40 %, and one of these files was red once under the old tracer at 150 s, reason not looked at. (2) The checking build over all 1,216 test files: stopped after the first few, none red. (3) The same keys with both tracers. (4) Types and static steps on this branch. (5) Fourteen planted mistakes: they need the user's own yes, which the coordinator has asked for; none is planted.

**2026-12-30, a091-successor-2: claimed → review.** Branch `tsl/T-P6-712-land`, 9ba80adc3, on abc366207 (place 1's gate head of 20:24). The tracer and `scripts/lib/test-record.mjs` are byte for byte those of `tsl/T-P6-712` d1e33bc6f, on which everything below was measured; `scripts/test-record.mjs` has one import of T-P6-709 more, and a test one renamed variable.
- **New since the last entry: the mounts are kept too.** Which mounts and root a thread has is asked once and kept until any program makes a call that can change it (chroot, pivot_root, unshare, setns, every call that mounts); then all that is kept ends, for everybody. While such a call runs it is asked each time. A new thread is asked itself. A mount from outside the run is noticed at the tracer's own mount table, and ends all that is kept. A path is walked in one call (`openat2` that refuses links) and folder by folder only when that fails.
- **Taken as given, in `scripts/check-steps/README.md`:** nobody outside the run changes a name while it runs, and nobody enters a program's own mounts to mount there.
- **Rows:** 11 more, ten for the calls that change mounts or root and one for a mount from outside, ten times green each. All of `test-record` with `test-reuse-during`: 320 passed, 15 skipped.

**Measured,** old (39f576652) and new in turn, 30 pairs, 21 files of all parts, load 32 to 63:
| | Old | New |
|---|---|---|
| Tracer, processor time | 41.8 s | 28.2 s (−33 %; cli −37 %) |
| The files, processor time | 529.6 s | 529.3 s |

- By part, processor time of the files: translate +2.1 %, cli +0.8 %, front +0.8 %, drt 0.0 %, features −1.7 %, smt −2.1 %, tsir −2.1 %, tests −2.8 %. None is above the coordinator's 3 %.
- **The goal of 40 % is not reached.** The nearest is derived-class-constructor, 5.90 → 3.60 s (−39 %). One `verify`: the tracer took 4.65 s at a2f630e64 and takes 2.4 s now.
- **The files as a whole did not get cheaper in these pairs.** What it brings a landing is not shown. The nine files of the last criterion were not measured one by one, and the clock says nothing at this load.

**Same keys:** all but four of the 21 files. switch-clause-exits, string-bound and fraction-order have random names of temporary folders in what they look at. analyze-type-valid has the `cat` of a helper's watch, which runs only at some moments: one new run had it, another not.

**The checking build** looks again at every call that it would skip. It ran over 348 of the 1,216 test files, in the order of the coordinator: by kind of program.
- **How the kinds are counted.** A kind is the exact set of programs that a file starts, read from the list of its latest record, and from its source for workers and servers. 535 files start something, in 66 different sets. At least two files of every set are through, or its only one, and at least three of each package's files that start nothing.
- **Result: no skipped call had anything new to say, and no mounts were other than the kept ones.**
- **Red for another reason:** four files were red once. heavy-queue and fetch-nightly-report ran out of a time limit at a load of about 90, and helper-ends had an unexpected name for the holder of a lock; all three were green in a second run with the checking build. analyze-lean-replay had three rows red whose stand-in lake was out of date on this base; T-P6-701 has repaired them on main. It was not run again with the checking build on the new base.
- **Not run with the checking build:** 868 files. 362 start programs, all of them of a set of which others are through; 506 start nothing. They run on beside the review. One skipped call with something new takes this handoff back. The seven files of the mutation tests, which the settings leave out (D-21), are not among the 1,216 and are not run.

**Checks of PROTOCOL §7 on 9ba80adc3:** static-steps, source-readers, both changed test files with `test-record.mjs run`, check-gate-readers: all green.
**Not run:** the 14 planted mistakes, which need the user's own yes; a whole gate; `pnpm check`; mutation tests.

**2026-12-30, a091-successor-2: review → dropped, by the coordinator's decision.** The goal of 40 % was set before and is not met (33 %; cli 37 %), and the pairs show no gain for a landing (529.6 s before, 529.3 s after). For that the part that decides which tests may be skipped would change.
- **Why a tracer a third cheaper does not show in the whole:** it is only 8 % of these files' processor time (41.8 of 529.6 s), so a third of it is 13.6 s, 2.6 %. In the same 30 pairs everything else took 13.3 s more with the new one. By the spread of the pairs the chance error of such a sum is about 8 to 9 s, so whether that is chance or a real cost of the new tracer is not known.
- **The numbers and the way the kinds were counted** are in the entry above. Its remaining run of the checking build was ended by the coordinator's order after 5 more files, nothing new among them; the run of analyze-lean-replay on the new base was ended too, without a result.
- **The review was stopped** without a verdict: a868d9042a7000864 had read about a third of the tracer.
- **No gap was found** in what main's tracer records.
- **Not on main, and not about speed:** instruction 6, the reason without a key that names the old compiled file, which T-P6-713 left to this task. It is in `scripts/lib/test-record.mjs` on the branch.
- **The planted mistakes** are not needed any more; none was planted.
- **The branches stay:** `tsl/T-P6-712` (d1e33bc6f, on 39f576652) and `tsl/T-P6-712-land` (9ba80adc3, on abc366207).
