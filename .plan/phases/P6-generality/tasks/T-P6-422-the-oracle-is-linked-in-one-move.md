---
id: T-P6-422
title: "Two checks at once can meet an oracle that is being linked: a drt run was red once while the oracle was linked again; the oracle appears whole or not at all"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-27T20:47Z
size: S
priority: normal
depends_on: [T-P6-415]
human_gate: null
touches:
  - "features/step-definitions/DrtSteps.ts"
  - "features/ts_lean_drt.steps.test.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/start.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/translate/test/support/lean-probe.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-422 — The oracle appears whole or not at all

> **Filed 2026-12-27T20:17Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A run that asks the oracle never meets a half written one, whoever builds it at the same time.

## Why
In a trial of T-P6-418 two runner files of drt were red once and green when tried again; `.lake/build/bin/tsl-oracle` was linked again during that trial, as the base had moved. That the link was the cause is a guess: it was not reproduced. Two checks in one worktree could meet the same.

Measured since: Lake removes the oracle and links it again. In 4 of 4 rounds it was not there for 1.4 to 1.8 s, and in no poll (one each ms or so) was it there and not whole. So a run can miss it, but nothing says it can meet a half written one. The red run is better explained by something else: the base had moved, so the first scenario had to build the whole corpus at a load near 90, with 30 s for a test. That was not reproduced either.

Reproduced since: of two `drt` runs that start at once and both find the oracle stale, one is red now and then, because lake has no lock and the two builds overwrite each other's files. The limit of 30 s is not the cause: a scenario that took 60.8 s with the build of the corpus passed.

## Read first
- `packages/cli/src/pipeline/oracle-build.ts`, `withProxy` in `features/step-definitions/DrtSteps.ts`, T-P6-418.

## Instructions
1. Reproduce it first: a loop that links the oracle again while drt starts. If it cannot be reproduced, say so and look for another cause; change nothing on a guess.
2. The oracle is linked under a temporary name and renamed into place, or read under the lock that the build holds.
3. A run that finds an oracle asks whether it is of the present sources, and not only whether it is there.

## Acceptance criteria
- [x] The loop is red before the repair and green after it, with the number of rounds
- [x] A row for a second build during a run
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:15Z — obj-O3-375 — claimed → review
- **Cause, reproduced:** lake has no lock. Two builds of one workspace that both find the oracle stale overwrite each other's files. Two whole `drt` runs started at 0 to 2.2 s from one another: 3 red runs in 38 rounds. Two of them failed in the build (one of these with `clang: error: no input files`), one ended with exit 1, whose text I did not keep; I take it that its oracle was linked again under it. Two plain `lake build tsl-oracle` at the same moment: 2 of 15 rounds red.
- **Not the cause:** a half written oracle (never seen in 4 rounds of polling), and the limit of 30 s. A first scenario that took 60.8 s with the build of the corpus passed.
- **Not proven:** that this race was the red run in the trial of T-P6-418. Its text is gone. It fits: two runner files started `drt` side by side while the oracle was stale.
- **Repair:** `packages/cli/src/lean/adapter.ts` starts every build under `flock --no-fork` on the folder of the workspace. No new file; the kernel ends the lock with the last process of the build. With it, 40 rounds of two `drt` runs had no red run among 80, and 15 rounds of two builds none.
- **Also:** `features/ts_lean_drt.steps.test.ts` builds the oracle of the present sources before the first scenario. No scenario pays for the build any more (2.9 s for the first one after a change of `lean/TsLean/Value.lean`), and S63 to S65 cannot meet an older oracle, for which `withProxy` only asked whether it was there.
- **Bounds:** the lock binds builds that come through the adapter, not a `lake build` typed by hand. Where `flock` is missing (no Linux) nothing changes. The wait counts for the limit of the build. A source that is edited while a `drt` runs can still have its oracle linked again by a second run.
- **Tests:** three rows in lean-toolchain (two were red before the repair); helper-ends now names every descriptor from 3 to 9 that lake gets, and only the lock may be there; exit 69 beside 126 and 127, as `flock` ends with it when it cannot start lake. 163 tests in 6 files green, typecheck, Lean seam and front hygiene green. Four mutants made by hand, all killed. The whole check was not run.
- **Landing:** on top of T-P6-415. It changes the adapter, so every test file that starts Lean runs once more.

### 2026-12-28T00:00Z — obj-O3-rev-409 — review → done
- **Approved, with three repairs in 5d7818b1f:**
  - A file system that refuses the lock (`flock: .: No locks available`, reproduced with a library in front of the system call) made every build fail with exit 71, where it worked before. The lock is now tried first; where it cannot be taken, also by an older `flock`, lake starts without it.
  - Builds that have nothing to do waited for one another: 16 at once took 3.9 s, without the lock 0.6 s, and one translate suite makes about 500. A build with `--no-build` takes no lock, and the probe of the translator's tests asks with it first: 16 at once take 0.4 s.
  - `check-lean-seam` was red: `helper-ends.test.ts` imported the adapter behind the door.
- **The points of the author:** the inherited descriptor is right, as the lock then ends with the last process of the build (mutant `fork` killed). Exit 69 is right: the row of a lake that ran and ended with it holds. The wait counts for the limit: accepted; after the repair only builds with work to do wait.
- **Checked:** the two test files, 91 rows, and the tests of the probe and its cache green (185 with them); 6 of 7 hand mutants killed, and the seventh (every call waits) makes its row time out; 12 rounds of 8 processes that check and build a changed source at once, 96 builds, none red; the DRT scenarios green on a trial merge with main be0e1fce1, whose DRT has new exit codes.
- **Not checked again:** the author's 40 rounds of two `drt` runs.
- **Landing:** after T-P6-415, on which it stands.
