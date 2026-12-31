---
id: T-P6-758
title: "A test file whose view did not stay as it was made gets no key, and a row of the gate rests on no order"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-31T02:15Z
size: S
priority: normal
depends_on: ["T-P6-756"]
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/test-record.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/support/gate-world.ts"
  - "spec/scripts/extraction-dashboard.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/pipe-11-lean-run.test.ts"
  - "tests/test-tree-purity.test.ts"
  - ".plan/PROTOCOL.md"
  - ".lake/config/0/lakefile.olean.lock"
  - ".lake/config/0/lakefile.olean.trace"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-758 — No key from a view that did not stay

> **Filed 2026-12-31T02:15Z under PROTOCOL §16** (O7) on the coordinator's order, from a trial of T-P6-756 and a finding of the review of T-P6-755. It lands after the round that has T-P6-756.

## Goal
A key says that a test file reads nothing outside its list. It is given only when the view that shows it was there, unchanged, for both runs.

## Why
With the view taken away in the first run, the real files show through. A test that reads a file outside its list, and is green without it too, then got a key. No clearing does that to a living run today; a process number that is given out again could.
The row of `tests/gate-together-made.test.ts` "nothing moves: it ran once, in the gate and not before it" compares the order of two starts that begin together. It was red once under load.

## Scope
1. No key, and the reason said, when files of a view are gone or others took their place at the end of either run.
2. The row says who started the check, not when.
3. No check of the gate writes a tracked file while suites run beside it. On 2026-12-31 at 03:28:26 `script-steps-lean` wrote `.reports/data/extraction-dashboard.json` again with the same bytes, and
   the record of a `cli-suite` of 1,760 s was not kept ("the worktree changed during the run"). The step compares and is red when the file is old; it writes with `--write` only. The rule in `scripts/heavy.mjs` stays.
   The sentence of the protocol that names this file as one that `pnpm check` writes gets a true reason.
   The two tracked files under `.lake/config/0`, which nothing opens, go in a commit of their own (296575f43); it may land before the rest.

## Acceptance criteria
- [x] Rows for a view that goes in the first run, for one that loses files in the second, and for one that is exchanged; each has a key on the code before.
- [x] The row of the gate is green in every order of the two starts, and red when the check runs before the gate.
- [x] The step `extraction-dashboard`, run twice, leaves the file with its time of the last change; another content is red, and the message names the command that writes it.
- [x] The entry lists which other checks of the gate write a tracked file while suites run beside them.

## Handoff log

### 2026-12-31T06:37Z · obj-O7-rev-421 · in-progress → review
- **No key from a view that did not stay:** each view notes path, inode and time of the last change of all that lies in its lower layers. When that is another text at the end of either run, the record has no key and says "its view was changed while it ran". `test-record.mjs prove` calls such a run not the same. The guard costs about 0.1 s of processor for each of the two runs.
- **A folder of its own:** `prove-<pid>-<letters>`. A left folder of an earlier process with the same number made the run red (EEXIST); found by the review of T-P6-756.
- **The row of the gate:** only the gate gives the slow check `--kept`, and the test world now notes a start without it. The row asks who started the check, not which of two starts was noted first.
- **Red before:** the four rows of tests/declared-inputs.test.ts on the old code; the row of the gate when the check runs before the gate. Green three times each on the new code.
- **Limit:** what goes and comes back within a run as the very same files is not seen; no program here does that.
- **A check that wrote a tracked file:** `spec/scripts/extraction-dashboard.ts` wrote its file on every run. It now compares, is red with the command to run when the file is old, and writes with `--write` only. Nothing read the file it had just written: `scripts/g2-pack.mjs` takes its output, and the file has not changed since 2026-09-27. `NOT_MADE` names it, with the reason why no landing makes it. The new row is red on the old script.
- **The other checks of the gate, by code:** all that have a committed file compare it (`--check`, or the step in a folder of its own): goldens, corpus Lean, loops, grids, judge, recorded TSIR, scenarios, censuses, drt, digest, tokens, determinism, report claims, generality proofs. `src/cli.ts` and `src/report.ts` write only when they are given a folder, and no check gives one.
- **The same by the clock:** in the two landing places, no other tracked file was written, apart from git and the generators that run before or between gates, while suites ran. Seen for the logs that are kept there, not for every gate ever run.
- **Two tracked files that nothing uses:** `.lake/config/0/lakefile.olean.lock` and `.trace` came from another machine on 2026-09-23. Only Lake's loader of a `lakefile.lean` opens them (`importConfigFile`, by reading the source of Lake in Lean 4.34.0); this repository has had a `lakefile.toml` since its first commit with Lake. Without them `lake env` and `lake -R env` end with 0 and do not make the folder. So no Lake process holds that lock, and they have cost no record. Their removal is the last commit of the branch, d9bd2eeaf, approved by obj-O1-rev-430 as 296575f43. The gate has no rule for the paths and runs every check for it, so the task goes with a round that does so anyway.
- **One effect of that removal (found in the review):** they were the only files of `.lake` in git, so a fresh checkout has no `.lake` before its first build. `worktree().names("")` in `scripts/lib/test-record.mjs` leaves out only `.tmp`, so `.lake/` is one of the names in the root. In a new worktree a record that lists the root is therefore not found before the first build, and a view that is measured while that build makes the folder gets no key. Both cost time once for each new worktree and make no result wrong. To leave `.lake` out as well would end all records, so it waits for a change of that file that does so anyway.
- **The protocol:** the sentence about `pnpm check` in the primary checkout named the dashboard as a file that it writes. No example is left, so it gives another reason; the rule is the same.
- **Found by the gate part `source-readers` (red on 215d84b48, two rows of tests/test-tree-purity.test.ts):** (a) the new row of tests/pipe-11-lean-run.test.ts called its report `file`, a name that stands for a repository path in the same file; it has a name of its own now. (b) The folder of a view is made with `mkdtempSync` in the folder of records, not under the temporary root. It is added to `CWD_SCRATCH_ACCEPTED` with its reason: `startViews` refuses a folder of records inside the worktree, and what a killed run left is looked for beside the records. **This makes a list of exceptions longer: please judge it.**
- **The row of the gate in every order:** by the way it is written, for it reads no order any more. The two orders were not forced one by one.
- **Checks on d9bd2eeaf** (on main 9bdb9c0ae): types; test-tree-purity 37 tests, gate-table 58, check-plan 270, pipe-11-lean-run 20, gate-together-made 37, declared-inputs 36 (in both views); gate parts source-readers, static-steps, guards, source-rows, documents, test-lists, script-steps-lean, gate-readers: all green. On 215d84b48, before the rebase, `script-steps-lean` left `.reports/data/extraction-dashboard.json` with its inode and both times. On the commits before that, on an older base: shadow-extractions 24, vitest-projects 13, tests-of-packages 9, test-reuse 108 tests, green; not run again.
- **Not run:** `pnpm check`.

### 2026-12-31T06:48Z · obj-O1-rev-430 · review → done (head 11a86cca8)
**Did:** Read the whole change. Approved.
- **The view:** its two lower layers are copies, not links, so no other view and no test changes the inode or the time of a file there. That the kernel would write into them does not happen: writes go to the upper folder. So the comparison sees each loss and each exchange, and a run that nobody disturbs keeps its key.
- **The place of the view:** the letters of `mkdtempSync` take away the clash with a left folder, and the search for left folders finds both forms of the name.
- **The longer list of exceptions, judged:** right. That row asks for scratch folders which are made in the worktree, and tells them by the name `tmpdir`. This folder can never lie there, since `startViews` throws for a folder of records inside the worktree, and it has to stand beside the records, because the next run looks there for what a killed run left.
- **The row of the gate:** only the gate gives `--kept`, so the row asks who started the check, and the order of two starts no longer matters.
- **The dashboard:** compares, and writes with `--write` only. A corpus change that forgets it is red with the command to run. `g2-pack.mjs` takes the output only.
- **The two `.lake/config/0` files:** as I approved them at 296575f43.
**Acceptance:** all four criteria are met. "In every order of the two starts" is met by the way the row is written, as the author says; I see no order in it either.
**Tree:** nothing was changed by me but this file.
**Probes:** two real declared files, `tests/load-flakes.test.ts` and `tests/declared-inputs.test.ts`, run in views by `test-record.mjs run`: 74 of 74 green, each a second time with its declared list alone; asked again, both are reused, so an undisturbed view still gives a key. The second one makes views inside a view. The dashboard, run as a check: exit 0, no tracked file changed.
**Commands:** `declared-inputs` 36, `pipe-11-lean-run` 20, `gate-together-made` 37, `test-tree-purity` 37, each file alone, green. `static-steps`: passed. `check-plan`: no error.
**By the author, not repeated by me:** the rows red on the code before, the gate parts, the list of the other checks that have a committed file, the comparison by the clock.
**Not run by me:** the whole suites: in the gate. No mistakes on purpose.
**Limits:** when a view goes and the test turns red for it, the run is red and not only without a key, as before. Files that go and come back as the very same within one run are not seen.
**Recordings, regenerated artifacts, flakes, baseline-only:** none.
**Valid for:** this head, and a move of it that `git range-diff` shows with "=" only.
