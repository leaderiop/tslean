# The development speed, measured again (T-P6-378)

The numbers of [D-33](../../.tasks/decisions/D-33-architecture-for-speed.md) of 26 December 2026, beside those of the 48 hours from 27 December 12:00 to 29 December 12:00. Times are local.

## Answer

The test part of the check of main fell from 27 to 15 minutes in the middle, and the test time that the check of main spends on each finished task from 4,440 to 1,930 seconds. More tasks end in a day. **The target of ten times is not reached in any of its three rows.** The limit of 16 agents stays: it was not what held the work back.

| Target of D-33 | 26 December | Target | Now | |
|---|---|---|---|---|
| Test part of the check of main, middle change | 27 min | 3 min | 15.3 min; 13.1 min in the 42 checks that could use records | missed |
| Processor seconds of tests per merged change | about 10,000 (no calculation of it was found) | 1,000 | two parts: | missed |
| — checks of main, for each finished task | 4,440 s (24 to 26 December, 145 tasks) | | 1,930 s (187 tasks) | |
| — gates, for each finished task | not measured; `gate.mjs` landed on 27 December at 16:54 | | about 3,800 s, rather too low | |
| First answer of a task's own tests | not measured | under 10 s | 12.2 s by vitest's own time for one file, 47 % under 10 s. From the call to the answer 18.8 s, 33 % under 10 s | missed |
| Finished tasks per day | 75 on the best day | measured, not promised | 113 on 28 December; 187 in the 48 h | above the best day |

## What holds each missed row back

| Row | Largest remaining cause | Share | Task |
|---|---|---|---|
| Test part | The longest test file. A file runs in one process, so the check cannot end before it. In 36 of 40 checks with records some file took over 3 min. | the longest file lasts 52 % of the test part, in the middle | [T-P6-614](../phases/P6-generality/tasks/T-P6-614-the-longest-test-files-repeat-less.md), in progress |
| Processor seconds | A gate runs a check that the same agent had run within six hours, mostly after a rebase and an edit. An agent lands several tasks in that time, so this is not all for one landing | 57 % of the gates; 35 % when the worktree has to be the same too | [T-P6-620](../phases/P6-generality/tasks/T-P6-620-a-landing-pays-its-gate-once.md), new |
| First answer | The tests' own time, not the start. Asking for one row does not help: 12.1 s against 12.4 s for a whole file | 97 % of vitest's time; the start is 1.3 s | [T-P6-621](../phases/P6-generality/tasks/T-P6-621-one-row-prepares-only-its-own-work.md), new |

**The repeats of the gates are not waste.** T-P6-620 looked at the test files that ran again, on 29 December: for 92 % of their time, something on the file's list of inputs had changed. For about 5 % that list is wider than it has to be: ten test files of our own tools count all of `scripts/`. Fewer seconds per landing have to come from shorter files and from fewer files behind each change (T-P6-614, 517, 580).

**T-P6-614 alone does not bring 3 minutes.** The files that ran in a middle check with records took 3,634 s together. With 8 at a time that is 7.6 min, even if they fill all places to the end. For 3 min it may be 1,440 s at most. What makes files run is a change of what they read. By share of the test time (one file can have several reasons, so this does not add up to 100 %): sources of `tsir` 27 %, of the front end 25 %, of `cli` 16 %, `scripts/lib` 15 %. T-P6-520 and T-P6-580 work on the second, T-P6-478 on a small part of the first.

**In 10 of the 52 checks nothing was used again**, and they took 48 % of all test seconds of the checks. Five ran before the records of single files counted. Four were the daily check without reuse, which is wanted; it is repeated when it is red. One ran while the reuse was switched off. Two more used 4 files each: the first one with records, and 214a9c092, where new versions of installed packages had landed and every test must run.

## Every number of D-33

| What | 26 December | Now |
|---|---|---|
| Agent time | 385 h of 202 agents in 24 h: thinking 52 %, tests and proofs 29 %, waiting for others 10 %, git and shell 10 % | 311 h of 29 agents in 48 h: thinking 28 %, tests and proofs 59 %, waiting for others 2 %, git and shell 11 % |
| The same, last 24 h only | | 112 h of 15 agents: 37 %, 50 %, 2 %, 12 % |
| Test part of a full check | median 26.9 min over 58 runs | median 15.3 min over 52 runs (a quarter under 9.1, a quarter over 30.9) |
| Its processor seconds | 8,863. That is one check (223c82d75), and elapsed seconds of its test files | elapsed seconds of the files that ran, in the middle: 10,569 then, 4,159 now, by the same count |
| Translator test files that import the front end | 241 of 330 | 27 of 404 |
| Tasks that changed `translate/src/expr.ts` | 68 in 14 days, 51 of them in one function | 1 in 48 h; the file has 19 lines now. The most changed file is `packages/cli/src/commands/verify.ts`: 17 of 169 tasks |
| Import cycle, front end | 19 files, 49 % of its lines | **68 files, 41 %** (18,942 of 45,680). The split files are still one cycle: T-P6-371 is open |
| Import cycle, translator | 7 files, 61 % | none |
| Claim to merge | median 1.3 h, 90th percentile 6.1 h | **median 6.1 h, 90th percentile 18.2 h**, over 180 tasks |
| Replay, per package | 99 % (168 tasks) | 97 % (103 tasks) |
| Replay, per test file | 58 % | 45 % |
| Replay, with recorded TSIR | 45 % | 44 % |
| Replay, stress tests in their own lane | 33 % | 40 % |
| Processor over ten minutes, 32 threads | 25.3 busy, 20.7 ours, 12 to 15 agents | 18.0 busy, 13.0 ours, about 8 agents, no check of main |
| — TypeScript checker | 8.8, about 13,500 starts | 2.1, about 11,100 starts |
| — agents' own scripts | 5.4 | 0.4, and 0.9 for scripts of the repository |
| — test runner | 5.3 | 3.9 |
| — Lean compiler | 0.7 | 3.5 |
| — check of main | 5.5 | none ran in these ten minutes |
| — package suites before a merge | 4.5 | 1.5 |
| A check that reuses nothing (29 December) | 43 min | the same run; 31 min for 214a9c092 later that day |

The ideas of D-33's processor table: T-P6-389, 390, 391, 392, 393, 363 and 375 are done. The gain of each was measured in its own task and not again here.

Three numbers got worse or need a word:

- **Claim to merge.** By today's count the 24 hours before D-33 have 1.5 h and 6.9 h, so the rise is real. The reviewer split it by the first and last commit of code (hours, middle / mean):

  | | 24 to 26 December | Now |
  |---|---|---|
  | Claim to main | 1.2 / 2.6 | 6.1 / 8.3 |
  | Claim to the first commit of code | 0.1 / 0.2 | 0.3 / 1.4 |
  | Last commit of code to main | 0.6 / 1.0 | 1.5 / 3.0 |
  | `done` to main | 0, it was written after the merge | 1.9 / 3.2, over all 180 tasks |

  Of all the hours between claim and main, 39 % are now waiting for the landing after `done`, and 17 % lie before the first commit. To claim several tasks at once is a part of the rise and not its main cause: 80 of 180 were claimed within 10 minutes of another by the same agent, with 7.8 h in the middle; those claimed alone have 4.9 h.
- **Waiting is smaller only by its place.** An agent now ends its turn while it waits. Beside the 311 h there are 355 h between turns: about 142 h until a test run of its own ended, about 113 h until a message came, the rest mostly after a final report. With these the waiting is larger than on 26 December, and tests are the largest part of an agent's day.
- **The replay with the stress lane** went from 33 % to 40 %. It has other tasks and other tests than the first study. It is a computation from imports, not a run. What really ran in a middle check with records is 3,634 s of about 12,100, 30 %.

## The number of agents

**Proposal: leave the owner's limit of 16 as it is.** Three facts:

- **It was not reached.** At most 9 agents wrote anything between 12:06 and 12:26 on 29 December, 5 to 8 of them in each five minutes. Over the 48 h, 6.5 agents were in a turn at the same time, on average.
- **The processor has room, but not for twice as many.** With those 5 to 8 agents it was 44 % idle over ten minutes, and 32 % over the next ten (17 % at the lowest), with no check of main in the first ten. On 26 December 12 to 15 agents left 21 % idle.
- **Memory has less room than it seems.** 48 to 65 GB of 93 GB were free, but 31 GB lay in swap.

More agents would mostly wait for their own tests. What brings more work out of this machine is shorter tests: T-P6-614, 517 and 580. The estimate of 26 December, twice the work with 24 agents, is neither shown nor refuted: 24 agents were never at work. These are twenty minutes of one noon; a new limit would need a longer measurement.

## How it was measured

- **Checks:** the `history` and logs of the sentinel. The time is that of the step `vitest`. "Seconds of the files" adds up the elapsed time of each test file that ran; it is no processor time, and grows when the machine is busy.
- **Gates:** the lines `gate: … s of processor time` in the agents' transcripts: 2,308 checks, 734,150 processor seconds; 716,538 when a line that two agents show counts once. That is divided by the 187 tasks that ended. Suites that were run by hand before `gate.mjs` landed are missing.
- **Two units:** gates are given in processor seconds, checks of main in elapsed seconds of the test files. In 49 kept logs of gates the two agree in sum.
- **Tasks:** `status: done` and `claimed_at` in the history of the task files on main.
- **Agent time:** the scripts of the first study, changed for agents that live for days: only what lies in the window, and the time between turns apart.
- **First answer:** the `Duration` that vitest prints, for calls in the transcripts that ran it once, on one named file: 360. The time from call to answer is the reviewer's count over 750 calls; such a call can hold other commands. The start: `npx vitest run` on a file with nothing to do, three times, 1.3 to 1.5 s.
- **Imports and replay:** the first study's script on today's sources, with the times of 214a9c092.
- **Which change made a file run:** the inputs in its newest record, against what had changed on main since the check before. For 33 % of the seconds no changed input was found. Nearly all of that is from the first hours of the reuse and from the first check after it was switched on again.
