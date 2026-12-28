---
id: T-P6-516
title: "CI is red in every run: Lake is started through GNU's `timeout`, the runner is Ubuntu 26.04 with another one, and the tests that came since then were never green there"
phase: P6
lane: process
status: done
owner: obj-O3-a091
claimed_at: 2026-12-28T14:10Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/start.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/tsir/test/built-ins-that-cannot-throw.test.ts"
  - "packages/drt/test/compile-cache.test.ts"
  - "tests/vitest-projects.test.ts"
  - "packages/smt/test/solver-memory.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-516 — The check is green on the runner

> **Filed 2026-12-28T14:10Z under PROTOCOL §16** by a091-successor, on the coordinator's order, a slice of O3.

## Goal
`check` on GitHub is red only when something is wrong, on a plain Ubuntu 26.04 and on the pinned Node.

## Why
The last green run is 52002241770 (2026-12-26), on the same image. Since then:
1. **From run 52266612130 on, the run ends in `89-unsound-programs`** with "ended by signal 15 (exit code 143)". `LEAD` in `packages/cli/src/lean/start.ts` sends TERM to its whole process group when lake has ended, and `timeout` leads that group. GNU's `timeout` still answers with lake's code. The one of Ubuntu 26.04 (uutils 0.10.0) answers 143: 60 of 60 starts in a container, with dash and with bash. T-P6-415 made a code above 128 an error.
2. **Behind it the test phase is red**, 17 or 18 rows in each of the six runs compared:
   - `test-record`, `test-reuse`, `test-reuse-changes` (12 rows): there `cat` and `mkdir` load `libselinux`, which asks about `/selinux`, and the tracer reads that as "asks how full a disk is"; `rm`, `chown` and `chgrp` are other files. Repaired in T-P6-479, which ends every record anyway.
   - `built-ins-that-cannot-throw` and `compile-cache` (a row each): the runner has the pinned Node 22.22.0 (H-8), the machine of the owner 26.13.0. Both are red here under 22.22.0.
   - `vitest-projects`: the time limit of 30 s; the file took 28 s in the last green run.
   - `solver-memory` (2 rows): 1,053 to 1,473 MB there, at most 293 MB here. Not explained.

## Instructions
1. The shell keeps the limit itself, with `sleep`; no `timeout`. The limit ends the whole tree also when that shell was ended from outside, and no `sleep` is left behind.
2. The two rows are right on Node 22.22.0 and on 26. Where the versions behave differently and a row states it, the row names the version.
3. `vitest-projects`: faster if there is waste, else a limit that fits.
4. `solver-memory`: the trial on the runner measures first. No guess.
5. Our tools work on a plain Ubuntu: CI does not install the GNU ones.

## Proposal, not built here: who runs the pinned Node before a push
Nobody does: each local check runs on the Node of the machine, so a row that is wrong on 22.22.0 is first seen on the runner, after the push. `check` on GitHub runs every test on the pinned version, so nothing stays unseen, it is only seen late; a nightly run would see it later still, and would need a list of "files that depend on the version", which nobody can write beforehand: neither of the two rows here looked like one.

Proposed: before its push the sentinel runs, under the pinned Node, the test files that were added or changed since the last pushed commit, and nothing else. Both rows would have been found so if they came with a new or changed file, as `compile-cache.test.ts` did (T-P6-405). The four files of this task took 38 s under 22.22.0 in a container, with two workers. What it does not see: a change of the sources that breaks an old test only on 22.22.0; that stays with `check`. Not proposed: the whole local check on 22.22.0, because the results that are kept from runs on 26 could perhaps not be used for it (not checked).

## Acceptance criteria
- [x] Rows, red before: a `timeout` that answers 143 stands first in the PATH, and lake's code arrives; the shell is killed, and the limit still ends lake and what it started; no `sleep` is left after a normal end
- [x] `built-ins-that-cannot-throw` and `compile-cache` are green on 22.22.0 and on 26
- [x] The trial run on GitHub is green in `89-unsound-programs`, in these files and in `vitest-projects`, and says what the solver takes there
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The red nightly runs: T-P6-500, T-P6-501, T-P6-502.
- The wall in CI: T-P6-472.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T14:17Z · a091-successor · claimed, ready for a first reading
- Did: `start.ts`: `setpriv` starts the shell, which leads the group and keeps the limit with a second shell and `sleep`; no `timeout`. Three rows in `helper-ends`. `built-ins-that-cannot-throw`: `Math.f16round` is not run on Node 22, and a row says that it is missing there and only there. `compile-cache`: Node 26 keeps the program text in its entries, 22.22.0 does not; there one byte in the middle of each entry is changed. `vitest-projects`: plain names are looked up, only patterns are matched.
- Acceptance: the three rows are red on main's `start.ts` (143; no `sleep`; lake goes on without a limit) and green on this one. Ubuntu 26.04 in a container, uutils 0.10.0, dash, Node 22.22.0: 200 of 200 starts give lake's code, no `sleep` left; the four test files 164 of 164. Here, Node 26.13.0 and 22.22.0: `vitest-projects`, `compile-cache` and `built-ins` 118 of 118 each, before the row about the missing member was added. `vitest-projects` (b)+(c): 8,467 ms before, 35 ms after. `tsc -p packages/tsconfig.json` clean.
- Not run: `89-unsound-programs` on this head (stopped for the timed run of T-P6-493), any gate, the trial on GitHub. After the last run the row about the `sleep` was changed so that its fake lake is also ended when the row fails.
- Open: `solver-memory`, which the trial measures.

### 2026-12-28T14:26Z · a091-successor · the trial on GitHub, and solver-memory
- Trial: run 52313487788 of e91c0e909, on 2346ea521: `89-unsound-programs` 22 of 22, the four test files 164 of 164, `solver-memory` alone 10 of 10. The solver takes 187 MB after 1 check and 285 MB after 300, the same without huge pages. Red as expected until T-P6-479: 12 rows of `test-record`, 1 of `test-reuse-changes`.
- Cause of `solver-memory`, by reading: the rows took `maxRSS`, which survives `exec` (getrusage(2); `exec_mm_put_old` in the kernel). Node starts a child with `fork`, so the child begins with the size of the process that runs the tests, and in a whole run that is one process for all files. Both rows said nearly the same number (1,153 and 1,161 MB in run 52265070259), although one does far less. They now read `VmHWM`, which starts anew with each program, and print the parts of the memory when they are red.
- Also changed: the row about the killed shell gives the parent 5 s instead of 1 s (review of a6787355dd8cca3ec).
- Not run after these changes: `tsc`, `solver-memory`, `helper-ends`. That a big parent makes the old reading red and leaves the new one green is still to be shown.

### 2026-12-28T14:38Z · a091-successor · the run on the final head
- On 2fd582eb4, Node 26.13.0; after it only this entry and the boxes were changed. `tsc -p packages/tsconfig.json` exit 0. `helper-ends` and `solver-memory`, both whole: 55 of 55. `89-unsound-programs`: ok, 190 s.
- The cause of `solver-memory` is shown: one and the same child, which does nothing, of a parent with 1,154 MB: `maxRSS` 1,079 MB (over the limit of 600), `VmHWM` 45 MB. With a small parent 44 and 45.
- Open: the memory rows inside a whole run on GitHub, to be seen first on main; the tracer rows (T-P6-479); the full check (sentinel).

### 2026-12-28T14:38Z · obj-O2 · review → done
- Verdict: APPROVED, code 2fd582eb4. It holds for a rebase with the same content.
- By reading, `start.ts`: the second shell starts before the first one ignores SIGTERM, so the group's SIGTERM ends it and its `sleep`; the lock of a build is taken below it, so it does not hold that; it holds none of the caller's pipes. The row with the false `timeout` takes the guarded start, because `setpriv` is also looked for in `/usr/bin`.
- Repaired on request: the row about the killed shell had one second to stop the parent, too little for a loaded runner.
- Accepted: if only the first shell is killed and the caller then dies, lake goes on until the limit (before, it had none). A lake that ended before the second shell had reset its inherited trap could make the call fail loudly, never answer wrongly; 200 of 200 starts did not show it.
- `solver-memory`: the numbers of one and the same child, 1,079 MB by `maxRSS` and 45 MB by `VmHWM`, show the cause.
- **I ran nothing myself**; the runs are the author's, in the entries above, and the trial's. Open: the memory rows inside a whole run on GitHub, the tracer rows (T-P6-479), and `pnpm check`, deferred to the sentinel (PROTOCOL §9.2).
