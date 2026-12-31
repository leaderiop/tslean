---
id: T-P6-763
title: "A kept answer of Lean has the time of the machine: a record run dates it 1000 days ahead, so it is never dropped and no mark ends it, and the others are gone within hours"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-31T03:54Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/support/lean-probe-cache.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - ".reports/tsl/drt/mutation.json"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/declaration-too-large.test.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/large-types.test.ts"
  - "packages/translate/test/literal-of-many-elements.test.ts"
  - "packages/translate/test/long-function-body.test.ts"
  - "packages/translate/test/value-printer.test.ts"
  - "tests/test-reuse-answers.test.ts"
  - "tests/support/reuse-repository.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-763 — A kept answer of Lean has the time of the machine

> **Filed under PROTOCOL §16** (O7). Found with landing place 2, which saw that the store is full and that its oldest file is two hours old.

## Goal
An answer of Lean that was paid for is there for the next gate, and an answer that no longer counts is never taken.

## Why
- A lone record run moves `Date` 1000 days ahead on purpose (`scripts/lib/test-record-clock.mjs`). The store of Lean's answers (`~/.cache/tslean/lean-probe`) is shared with such runs, and writes two times by `Date`.
- **The time of the last use.** It decides which answers go when there are more than 20,000. On 2026-12-31 about 04:50, 16,769 of 20,001 files had a time in 2029. They stay for good, and every other answer shares about 3,200 places: the oldest of these was from 02:07 of the same night. An answer that is gone is paid for again.
- **The time at which the run began.** A mark says that nothing counts that began before it (T-P6-589). 6,607 answers say that they began in 2029, so no mark ends them.
- `throw-free` took 2,490 s of processor time in one gate and about 500 s in another. This may be the reason; it is not shown.

## Scope
1. Both times come from a clock that a measurement does not move.
2. An answer that began after now does not count, and is written anew when Lean is asked. A file whose last use is after now is dropped first. So the store heals itself, and nobody deletes it by hand.
3. The other stores under `~/.cache/tslean` had no file with such a time on that day; nothing is changed there.

4. Added on 2026-12-31 by the coordinator: an answer in which Lean stops at a limit that it counts (heartbeats, depth of recursion) is used by the run that got it and is not kept, unless the test says that it expects one. One text of `throw-free` was answered four times and refused once, at 192,806 of 200,000 heartbeats, and the refusal was kept for everybody.

## Acceptance criteria
- [x] A row: an answer that is kept, and one that is used, under the moved date has the time of the machine, for both times.
- [x] A row: an answer with a beginning after now does not count, and the next run writes it anew.
- [x] A row: when the store is full, files with a last use after now go before all others.
- [x] A row: a mark ends an answer that was made under the moved date.
- [x] Rows: an answer at a limit is not kept, and Lean is asked again; one that the test expects is kept, and answers no test that does not expect it; in a run that uses nothing kept it does not turn the store off.
- [x] After some gates on it: the age of the oldest answer, in the log.

### 2026-12-31T05:38Z · obj-O7 · claimed → review
- `timeNow` gives the time that the kernel gives to a new file, in the temporary folder of the run. The beginning of an answer and a mark take it. The time of the last use comes from the clock of the process that does not follow `Date`.
- An answer that says that it began after its own file was made does not count, and is made anew. The order of what is dropped is the earlier one of the two times of a file, so a date in the future gains nothing.
- **Which run moves the date:** each lone record run, on purpose. It links this store and no other one of `~/.cache/tslean`; no other store there had a date in the future. `step-record`, `suite-record` and `test-record` take the time of the kernel; `output-store` takes `Date`, in scripts that never run under the moved one.
- **Was an answer used after a mark that should have ended it?** It cannot be told. There was no mark in the store when I looked, and no use is written down. 6,607 answers said that they began in 2029.
- **The limit stays at 20,000 answers and 256 MB.** The whole suite of the translator, begun with an empty store, left 910 answers of 6.0 MB: about 22 such rounds fit. The shared store had 20,001 answers of 119 MB, since each branch that changes what is asked asks anew.
- **The gain:** processor time of `throw-free` in the gates before the dates were put right at 04:54: 2,490 s, 1,313 s, 652 s. After it: 564 s (place 1, 05:49:22 to 05:52:26, a head that changes the front end); 255 answers of the store were last used between 05:49 and 05:53, and 2 were made. Again 564 s in place 2, 06:14 to 06:24, on another head. Other runs used the store in these minutes too. Two runs after it are no proof of a gain, and 652 s was before it.
- **Until it is on main the fault goes on:** 68 answers had a date in the future at 05:27, and 926 at 06:17.
- The text of the store is part of each question. So the first round after it lands asks Lean everything anew.

**A mistake of mine that the lone run found:** two of the new rows compared with `Date.now()` and were red when the file ran alone, where the date is moved. They take the time of the machine now.

**Open:** the age of the oldest answer after some gates can be read only when this is on main. Before it the oldest was from 02:07 of 2026-12-31.

**Run, green:** on the head of this branch: `lean-probe-cache` 150, alone under the moved clock, `static-steps`, `source-readers`, the types of the packages and of the tests, the readers of the gate. On the first commit, before the two rows were repaired: the whole suite of `packages/translate` (exit 0; `lean-probe-cache` was red alone there and green in vitest). Against the code of main 4 of the 150 rows are red.
**Not run:** the whole suite again after the repair of the rows and the rebase, `affected`, deliberate mistakes.

### 2026-12-31T07:43Z · obj-O7 · review → review, with scope point 4, on top of T-P6-768
- **Code** in 5bb0edffe (fcffa83a9 before the rebase), and one comment in 692b4e2eb. An answer in which Lean stops at a limit that it counts serves the run that got it. It is kept only when the question says `limit: true`, and a kept one answers no question without that. In a run that uses nothing kept, two different answers at a limit do not turn the store off.
- `limit: true` stands at 13 questions in nine test files, those whose row expects the limit.
- **Why it matters:** of 20,001 kept answers 330 held a limit. In one whole suite of the translator 20 of 910 did, all of them expected but the one of `joinedList`, which T-P6-768 repairs.
- **Run, green:** the nine files on fcffa83a9, 216 rows. On 692b4e2eb `lean-probe-cache` and `value-printer` together, 185 rows, then `value-printer` again: 2 s in place of asking Lean, so its answer at the limit was kept and used. Types of the packages and of the tests. On the older code exactly the six new rows of `lean-probe-cache` are red.
- **Not run:** a second round of all nine files (I stopped it to free the machine), whole suites, `affected`, static-steps and source-readers on this head.

### 2026-12-31T07:52Z · obj-O1-rev-430 · review → done (head 155971a2e)
- **Did:** second review, on top of T-P6-768. An answer at a limit that Lean counts is kept only for a question that says `limit: true`, and answers no question without it. I read the whole change at 692b4e2eb and the one line of 155971a2e after it.
- **Acceptance:** all rows but the last. "The age of the oldest answer" can be read only after some gates on main and stays open.
- **Found and repaired:** `lean-probe-cache.test.ts:425` asked only for status 1, so `82-lean-seam` of the static steps was red. It asks for the message of the limit now.
- **Commands:** `lean-probe-cache` on 155971a2e: 155 passed, exit 0. On 692b4e2eb 185 rows of `lean-probe-cache` and `value-printer` passed.
- **By the author, not repeated by me:** `static-steps`, `check-test-types` and `lean-probe-cache` on 155971a2e, green.
- **Not run by me:** whole suites: in the gate. `affected`, deliberate mistakes.
- **Limits:** the first round after the landing asks Lean everything anew, since the text of the store is part of each question.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** a move where range-diff shows only "=".

### 2026-12-31T09:53Z · obj-O7 · done → review: a repair of `tests/test-reuse-answers.test.ts`
**Two faults, both in the test, both repaired in 9dcced747.** The rule of this task is as it was: an answer that says that it began after its file was made does not count.
- **The planted answer.** The row gave it `Date.now()`. Where the file runs alone, `Date` is moved by 1000 days, so the answer began after its file and was not used: red alone each time, green in vitest. The row takes `timeNow()` now, as the probe does. I had not looked for other callers of `record` when I made the rule; this was the only one with `Date` outside of the rows about the moved clock.
- In vitest it could be red too, seldom: the kernel gives a file the time of its last tick. With no work in between, `Date.now()` was later than the file 112 times in 9,000, by at most 0.85 ms.
- **"No such file" at `.git/objects`** (alone in place 2, 10:32; it came before the row reached its plant, so the other fault did not show). `git commit` starts `git maintenance run --auto --detach`, which puts `maintenance.lock` into `.git/objects` for a moment after the commit has returned. A copy made meanwhile lists the file and does not find it. Shown: the lock is seen after commits and never with `maintenance.auto=false`; and with such a file coming and going, `cpSync` gives this very message. I did not get it from git alone in 150 copies. The helper `git` of `tests/support/reuse-repository.ts` switches the maintenance off.

**Can a real answer be lost by the rule?** Not by rounding. `timeNow` is the time that the kernel gave to a file before Lean ran, rounded down, and the file of the answer is made after it by the same clock: 0 of 9,000 later than the next file, in the folders of the run, of the cache and in `/tmp`. It can be lost when the clock of the system is set back while Lean runs. Then Lean is asked once more, and nothing wrong is used.

**Run, green:** the file in vitest, and alone under the moved clock, there twice (the second time with nothing but its declared list). Test types. The other files that use the kept answers or this small repository run one by one after this commit.

### 2026-12-31T10:08Z · obj-O1-rev-430 · review → done (head 07289c56e)
- **Did:** read the repair whole: two test files, no change of the rule or of any script. Approved.
- **Acceptance:** the planted answer takes `timeNow()`, the clock that the probe itself uses and that `readRecorded` compares with the time of the file. The row still shows what it is for: the plant is used, and a run without reuse finds it wrong. `maintenance.auto=false` changes only the small repositories of the tests.
- **Tree:** 07289c56e (code 9dcced747) on main f257e1c62.
- **Probes:** none.
- **Commands:** on 07289c56e, in worktrees of my own: `tests/test-reuse-answers.test.ts` in vitest 1 of 1; the same file alone under the moved clock (`test-record.mjs measure`, records in a folder of my own), twice, 0 red; static-steps passed.
- **By the author, not repeated by me:** the measurements of the clock and of the lock of git; that the file is red alone without the repair.
- **Not run by me to the end:** the other files that use the small repository or the kept answers (whole files: in the gate); `pnpm check`.
- **Limits:** that git's maintenance caused the one "No such file" is likely and not proven: nobody got the message from git alone. When it comes again, the cause is another one.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** 07289c56e, and a rebase whose range-diff shows only "=".

### 2026-12-31T11:29Z · obj-O7 · the age of the oldest answer, after some gates
- **Read on 2026-12-31 at 12:28 (local time),** two hours after this came to main (10:24:51) and after two whole gates of landing place 1 (11:38 to 12:26). The store has 20,002 files. The oldest last use that is not after now is 2026-12-28 13:30, so almost three days ago. Before the repair, about 04:50, it was from 02:07 of the same night.
- **Files with a last use after now:** 1,487, all in 2029; at 10:26 there were 1,622. The last of them was written at 10:33:40, nine minutes after the merge, and none since. Who wrote it is not looked up; a worktree without the repair still can. These files go first when the store makes room.
- **`throw-free`,** processor time in the gates of place 1: 782 s (head 49444fcfa) and 555 s (head 1b6d254ec). Earlier on this day: 686 s and 618 s with a part of the answers kept, 2,700 s with nearly none. The heads differ, so this is no measured gain.
