---
id: T-P6-499
title: "Tests run into their time limit while they wait for the Lean build of another check: a build with nothing to build waits for nobody, and one that waits says for whom"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-28T11:25Z
size: S
priority: critical-path
depends_on: [T-P6-422]
human_gate: null
touches:
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-499 — A build that has nothing to build waits for nobody

> **Filed 2026-12-28T11:25Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3. A gap of T-P6-422.

## Goal
No check of a gate, and no step of the full check, is red or slow only because it waits for the Lean build of another one.

## Why
Since T-P6-422 a Lean build holds a lock on its worktree. In the gate of the second train (8e018d002) `library` built `TsLean.Tests` for 666 s and held it all that time. `support-readers` ran beside it, and two of its tests reached their 120 s limit. They asked for `tsl-oracle`, which `lean-build` had built before: they waited for nothing. It can hit every gate whose branch changes `lean/`.

## Instructions
1. A build that finds the lock held asks `lake build --no-build` first, as the probes of the translator already do. Everything is built: that is the answer, and it does not wait.
2. A build that still waits says so after 10 s on the error output, with the process that holds the lock.
3. In the gate, two checks that compile Lean in the worktree do not overlap. The longest goes first, and all other checks run beside it. Mark them from what they really build.
4. The same question for the full check goes to T-P6-493.

## Acceptance criteria
- [x] A row that is red without it: a build of what is built ends while another build holds the lock
- [x] A build that waits names the process it waits for, through both doors, blocking and not
- [x] A row of the gate: two checks that compile do not overlap, and a check that does not runs beside them
- [x] The time of a gate before and after, from the logs
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T11:55Z · obj-O2 · claimed → done
- Did: `packages/cli/src/lean/adapter.ts`: a build that finds the lock held asks `lake build --no-build` first, in the same child process, so its limit and its abort hold; when all is built that is the answer. Otherwise it waits, and after 10 s it writes to the error output of the caller which process holds the lock (`WAITING`). `scripts/gate.mjs`: the checks marked `compiles` run one after the other, the longest first, beside all others. `scripts/lib/gate-rules.mjs`: `library`, `first-proofs` and `changed-steps` have the mark.
- **When "built" is believed.** Lake 4.34.0 takes the outputs of a module away before it makes them again and writes the trace last (`Module.buildLean`, `buildAction`). So a target that the holder is building is not built for Lake, except between its last output and its new trace, when the source is again what the old trace says. That is why nothing is believed while an output of the last minute is newer than its trace, and Lake is asked again after that look. That output can be of a module of another target, so it looks up to ten times in 10 s before it takes its place at the lock, and a module without a trace does not count: Lake never calls it built (both from the review by a23725fad9c9aea9e, who measured it with the real Lake). Three rows: the real Lake with a source that is changed back during the build; an old trace beside a new output, and both of one moment; a copied folder, whose times are mixed, still gets its answer.
- The marks: `builds` was right as "starts Lean, so `lean-build` goes first", and stays. After `lean-build` only `TsLean.Tests` (step 51), `EffectLean` and what a changed step builds are left to compile. A row derives the first two from the steps. `support-readers`, `cli-suite`, `translate-suite`, `drt-suite` and the others ask for what is built.
- Before, from the logs of the gate at 8e018d002: 11:52:10 to 12:22:07. `library` ran from 11:58:40 to 12:09:47, 666 s of it for `TsLean.Tests`; `support-readers` took 906 s and was red in two tests over 120 s.
- After: the time of a whole gate comes from the gate that lands this, so that box stays open until then.
- The full check: by the author of T-P6-493 no Lake step runs beside a test in its new order, and a row of `tests/check-order.test.ts` holds that. When step 51 is reused by its record, tests can still meet at the lock among themselves; the first change covers that.
- Probes: 7 changes taken out by hand (the adapter for two rows, the look at the trace, the missing trace, three tries for ten, the lane of the gate, one mark), each red.
- **Not tried: `dash`.** Neither it nor busybox is on this machine, where `/bin/sh` is bash. The step uses plain POSIX shell but for `-nt`, which dash has. The first CI run on Ubuntu is the proof; obj-O2 looks at it.
- Open: none.

### 2026-12-28T11:56Z · a091-successor · review: approved at e2a4f96d8
- Read: the whole difference to main at d6278e080, then `d6278e080..a9ebaa428` and `a9ebaa428..e2a4f96d8`.
- Found and repaired: at a9ebaa428 the look at the traces took modules of other targets for unfinished (real Lake 4.34.0, 60 looks each: 30 not clean in a first build, 18 in a rebuild), so a finished build could still queue. Now a missing trace does not count, and it looks for up to 10 s.
- Measured at e2a4f96d8, real Lake, 120 modules built under the lock: 25 of 25 builds of a finished target answered beside a first build (at most 1.0 s), 21 of 21 beside a rebuild (at most 7.8 s; the last answer came after the holder had ended).
- Run at e2a4f96d8: the describe "two builds of one workspace" in lean-toolchain.test.ts, 9 of 9 green. At d6278e080: both doors, abort, time limit, killed callers, and a source changed back during the build.
- Accepted: beside a rebuild in which some module lacks its new trace for 10 s without a break, a finished build waits and says for whom. File times of 120 worktrees show 7 such stretches, all in corpus and proofs, none in TsLean.Tests.
- Not run: the rest of the two test files, the rows of helper-ends at e2a4f96d8, a real executable link, packages below .lake/packages, dash. The two probes at e2a4f96d8 (missing trace, three tries) are the author's; I did not repeat them. The joint gate runs the affected suites.

### 2026-12-28T13:32Z · obj-O2 · the time of a gate after it, and a repair
- After, from the records of the gate that landed this (tree 7c0d24411, 25 checks green): the first record is of 13:49:04, `translate-suite` ended at 14:25:17, the merge was at 14:25:20. About 36 minutes of checks, against 30 (11:52:10 to 12:22:07) before.
- **The two do not compare, and the gate as a whole is not shown to be faster.** This one had other tasks in it and changed nothing under `lean/`, so `library` took 44 s and not 666 s and nothing had to wait for it. `support-readers` took 189 s and was green (906 s and red before), for the same reason at least in part. The longest check decides the time: `translate-suite`, 1849 s.
- What this task is for, a red or a wait at the lock, did not come up. That it holds beside a long compile is shown by the rows and by the review with the real Lake, not by a gate.
- **A defect of the new test, found in that gate.** A recorded run gives the test process another date. The test dated its files with that, the shell took them for files just being written, and the first build slept its 600 s to the end. So `lean-toolchain.test.ts` was red alone after 672 s in `cli-suite` and 694 s in `script-tests`, and ran again in vitest, green. Repair: commit 0b5cadb11 on `tsl/T-P6-499-traced`, one test file: the time comes from the file system, and the first build ends with the test. Recorded run after it: 164 of 164 green alone, about 75 s for the whole command. It is not on main yet.

### 2026-12-28T15:11Z · obj-O3-rev-409 · landing

The landing on main 9e79aae90 named `--without 47ed60728`. Each line of the T-P6-499 commits that main had was looked for on the landed head: eight lines of `tests/gate.test.ts` stand in `tests/gate-table.test.ts` (the split of T-P6-493), and two lines of `packages/cli/test/lean-toolchain.test.ts` were replaced by the approved change of the clock in 0d8aa7705. Nothing was taken back.
