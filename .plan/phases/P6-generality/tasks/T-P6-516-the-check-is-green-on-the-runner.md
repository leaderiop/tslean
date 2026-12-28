---
id: T-P6-516
title: "CI is red in every run: Lake is started through GNU's `timeout`, the runner is Ubuntu 26.04 with another one, and the tests that came since then were never green there"
phase: P6
lane: process
status: claimed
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
Nobody does: each local check runs on the Node of the machine, so a row that is wrong on 22.22.0 is first seen on the runner, after the push. `check` itself runs on the pinned version, so the gap is one of time, not of cover. To be written with the numbers of this task.

## Acceptance criteria
- [ ] Rows, red before: a `timeout` that answers 143 stands first in the PATH, and lake's code arrives; the shell is killed, and the limit still ends lake and what it started; no `sleep` is left after a normal end
- [ ] `built-ins-that-cannot-throw` and `compile-cache` are green on 22.22.0 and on 26
- [ ] The trial run on GitHub is green in `89-unsound-programs`, in these files and in `vitest-projects`, and says what the solver takes there
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The red nightly runs: T-P6-500, T-P6-501, T-P6-502.
- The wall in CI: T-P6-472.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
