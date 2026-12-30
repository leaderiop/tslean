---
id: T-P6-701
title: "Two builds that write into one library run one after the other, also when they start in different folders"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-30T13:46Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "packages/cli/test/verify-interrupt.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/build-lock.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "scripts/check-lean-seam.mjs"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - "scripts/lean-scenarios.mjs"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/lean/recording.ts"
  - "docs/cli.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-701 — One library, one builder

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. Found by a7951d5ea849e3dc6 with `lean-scenarios.mjs --check`.

## Goal
Two `ts-lean verify` at the same time, of two projects that use one library which is not built yet, both say of their project what each would say alone.

## Why
`lake` has no lock. The one of T-P6-422 and T-P6-499 (`oneAtATime` in `adapter.ts`) belongs to the folder where `lake` runs. A build also writes into the packages that it requires by path. Two builds in two folders then hold two locks and make the same modules of one library at once.

**A user meets it.** Tried with the product on 546f3183d: two copies of a good project with eight proven theorems, `verify` on both at once, `TSL_BUILD_STORE=off`, the library not built. In the first round one of the two ended with exit code 1:
```
verify: build: fail — lake build TsLeanProject P (the code of the proofs ran behind a wall): 2 error(s); 3 of 3 generated modules built
  TsLean.Lib.Clock was not built: no such file or directory (error code: 2) (no TS declaration located)
  TsLean.Logic was not built: no such file or directory (error code: 2) (no TS declaration located)
  something that the build needs was not there. […] put a file that Lean reads during the build (include_str) into that folder […]
```
The other one said 8 PROVEN. So a good project is refused, and the advice is about something else. Seen during that round: two `lean` processes of the two builds that wrote `TsLean/Loop` and `TsLean/Lib/Effect` at the same time.

- With the store of builds and a wall, the usual case, the modules of the repository are built in the repository's own folder first (`oursBuilt` in `pipeline/verify.ts`), and there the lock holds. That is by reading; the trial of it goes into the log.
- Without a wall, the same as with `TSL_BUILD_STORE=off`, by reading.
- `lean-scenarios.mjs --check`: twelve workspaces, one library. Ten cold starts, one red. Four plain `lake build` at once: 2 of 6 rounds had a failure.

## Instructions
1. A build takes a lock on every folder that it can write to: the workspace where it runs, and each package that it requires by path, also through another one. Each folder by its real path, with symbolic links resolved, and each once.
2. The locks are taken in one fixed order, the same for every build, so that two builds never wait for each other.
3. What T-P6-499 gave stays: a build of what is built does not wait; who waits says for whom after 10 s; the locks end with the last process of the build, however it ends.
4. Where a folder cannot be locked, the build starts as today. Where the required packages cannot be read, it does not start more loosely than today.
5. A build that failed because of something outside the project never reads like a refused proof, and the advice about `include_str` stands only where it can be the cause.
6. `lean-scenarios.mjs --check` builds through the same lock. A library that is not built is never reported as a difference to a recording.

## Acceptance criteria
- [x] The trial above, with the product, repeated at least ten times with the store off and ten times with it: no round differs from a run alone
- [x] A row: two builds in two folders that require one package run one after the other; two that share nothing run beside each other
- [x] A row: the same package reached by a symbolic link is the same lock
- [x] A row: two builds that require the same two packages in the opposite order both end
- [x] A row: a build of what is built does not wait for a lock on a required package
- [x] A row: a killed build gives all its locks back
- [x] A row for the message of instruction 5
- [x] Ten cold starts of `lean-scenarios.mjs --check`, all green

## Handoff log

**2026-12-30, a091-successor-2.** The lock is in `packages/cli/src/lean/build-lock.ts`, for every build that starts in `callsOver`.
- **Which folders.** The workspace and each package that its lakefiles require by path, by real path, each once, taken in the order of the paths.
- **When.** Holding the lock of a library for a whole build would make every two projects that share it wait for each other. So a build first asks Lake, under the lock of its workspace, what is missing (`lake build --no-build` names each module that has to be made and whose imports are there). Are these all of the workspace, it goes on under that one lock. Otherwise it takes all the locks, asks again, and builds.
- **Cost.** 0.17 s for a build in a workspace that requires this repository, all of it built (0.15 s before, 0.32 s now, three times each).
- **`lean-scenarios.mjs --check`** builds through the same call, so it has the locks. That was not enough: three scenarios read `TsLeanCorpus`, which their own build does not make, so a cold start alone was red there. It now builds `TsLean` and `TsLeanCorpus` first, and where that fails it says so and compares nothing.
- **The message.** A compiled file that was gone is named with its folder, with the likely cause, and that it says nothing about the project. The advice about `include_str` is not added to it.
- **Trial with the product**, two `verify` at once, library not built. Before: 1 of 4 rounds without the store refused a good project, none of 2 with the store. After: 10 rounds without and 10 with it, all 40 runs green.
- **Rows.** Four of the five new rows with the real Lake are red on the old `adapter.ts`. The fifth, that nobody waits who need not, is green on both.
- **The shell text** also ran under dash 0.5.13, by hand.
- **What it does not cover.** A `lake build` that somebody starts by hand takes no lock. If the sources of a library change between the question and the build, two builds can still make it at once. And a file in the workspace's own source folder that has the name of a module of the package (a stray `L.lean`) makes that missing module look like the workspace's own: the build then takes only its own lock, as before (found by the reviewer, by reading).
- **Checked:** 34 test files that start Lean or read the scripts: 32 green, and two were red in 14 rows that list the files of a door. The lists are repaired; those two and six more files were then run again, 452 of 452. Types of tests and packages, `static-steps`, `guards`, `source-readers` and `source-rows` are green.
- **Ten cold starts of `lean-scenarios.mjs --check`** on 9703f26ce: ten of ten green, 12 scenarios each.
- **Not run:** a whole gate, `pnpm check`, mutation tests, any planted mistake.

### 2026-12-30T14:49Z · obj-O1-rev-430 · review → done (head c7a7b81d0)
- **Did:** review of 4d011120d, 1670a123a, 9703f26ce and the task file on aa634e2f1, approved. a16a6959638695214 had read it before me and tried `ready` in the real Lake; that reading is not repeated here.
- **No two builds wait for each other:** the lock of the workspace alone is given back before all the locks are taken, and those are taken in the order of the paths, by every build.
- **A build that is killed is no refused proof:** a shell stands before `lake` now, so a signal arrives as an exit code above 128. The adapter calls each of those a failure of the tool, and I saw it with a `lake` that I killed.
- **Acceptance:** all criteria hold; the twenty rounds with the product and the ten cold starts are the author's. Whole suites: in the gate.
- **Tree:** c7a7b81d0, worktree /home/yopu/Project/Perso/tsl-O1-rev-430. My runs were on 2839c576a, which differs in the task file only.
- **Probes, of my own, with the real Lake:** five packages, one reached only through another one and two of them also through links.
  - Four rounds of seven builds at once, two of them in the folders of the packages themselves; one path with spaces, quotes, `$` and `#`, one with `;`, `&` and `*`. 28 of 28 green, and every module made exactly once.
  - A `lake` killed with SIGKILL while it held the locks of the package: the next build went on and ended green.
- **Commands:** `lean-toolchain`, `module-isolation`, `lean-scenarios`, `vitest-projects`: 236 passed.
- **By the author, not repeated by me:** 34 test files, types, static steps, guards, the run under dash.
- **Not run by me:** `pnpm check`, whole suites, any planted mistake.
- **Limits:** the author's three: a `lake build` by hand, sources that change during the question, and a stray file with the name of a module of the package. The first build of a library holds its lock until its own proofs are built too, and the time that another one waits counts for that one's limit.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** c7a7b81d0, and a move of it whose `git range-diff` shows only equal patches.

### 2026-12-30T20:07Z · obj-landing-1 · done → done
- **Landed again** as d038954d3, with eight other tasks. The gate was green on 1303b8d84 (20:47:56 to 21:02:33); its merge step then said that the landing before, 0f7959f19, would be lost in part, and I answered with `--without 0f7959f19`.
- **Reason:** 0f7959f19 is in `main` and in the branch, so nothing of it is taken back. What differs is wanted by other tasks of the round: `packages/front/src/extract.ts` by T-P6-697, `packages/translate/test/initialiser-reach.test.ts` by T-P6-708.
- **Checked by me:** both are ancestors of `main` and of the judged head, and the code of `main` after the merge equals the judged head.

### 2026-12-30T20:20Z · obj-landing-1 · done → done
- **Landed again** with T-P6-724, as 8402a5d78: a verify under a bound of 1 s is tried again with a longer one (`packages/cli/test/verify-interrupt.test.ts`). The gate was green on cc9fd9f04 (21:07:59 to 21:18:54); I answered its merge step with `--without 0f7959f19`.
- **Reason:** the landing 0f7959f19 and every commit that the refusal named are in `main`, and the branch changed none of the files it named. The differences came with later landings: T-P6-697, 682, 679, 556 and 708.
