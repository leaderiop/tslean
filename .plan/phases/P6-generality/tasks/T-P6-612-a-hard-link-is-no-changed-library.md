---
id: T-P6-612
title: "A Lake that fills its artifact cache beside `verify` does not make the audit red"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-29T08:21Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/test/verify.test.ts"
  - "lakefile.toml"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-612.md"
kpis: []
adrs: []
evidence: ["751d89d76", "e70de7e58"]
---

# T-P6-612 — A hard link is no changed library

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 (objective O7), out of the gate of T-P6-591.

## Goal
Two test files that run at the same time in one worktree do not make each other red through the compiled files of the repository. `verify` still sees every change of a compiled file, also one that was undone.

## Why
The gate of T-P6-591 (164a87e12, 2026-12-29, 08:24) was red in one row of `packages/cli/test/verify.test.ts`: "30 finding(s)", `.lake/build/lib/lean/TsLean/….olean was changed after the generated library was built`. No byte had changed.

- `verify` marks each compiled file with its hash, inode, size and the time of its last change (ctime), since T-P6-465.
- The row "`verify --project` does not use a changed entry of Lake's artifact cache either" of `verify-shipped-build.test.ts` (T-P6-515) starts Lake as a user does who has the cache on. That Lake puts the 30 compiled files of TsLean from the repository into the cache as hard links. A new link, and its removal, set the ctime.
- Seen in a run: `Array.olean` had 1 link, then 2, then 4, and the others lay in `cache/artifacts/` of that row.
- Tried by hand: the row of `verify.test.ts` alone is green. With a program beside it that makes and removes a hard link to `Array.olean` it is red with the same sentence, for that one file.

The result is wrong in the safe direction: `verify` refuses what is true, and claims nothing that is false. A user can meet it too, when a Lake with the cache on builds beside `verify`.

## Instructions
1. Find the smallest way by which the row of T-P6-515 no longer touches the compiled files of the repository, and still shows that a changed entry of the cache is not used. First ask Lake whether `enableArtifactCache = false` in the repository's own `lakefile.toml` keeps its files out of the cache of a workspace that requires it. That would help the user as well. It changes an input of nearly every kept result, so land it with something that does that anyway.
2. The mark keeps the ctime. Without it a change that is undone is not seen (T-P6-465).
3. If a user can still meet the red, the sentence says what may have happened, and what to do.
4. Mistakes planted in the marks or in the wall only in the closed box.

## Acceptance criteria
- [x] A row: after the row about the cache the compiled files of the repository have the ctime from before it.
- [x] The rows of T-P6-465 about a change that is undone stay as they are.
- [x] `verify.test.ts` and `verify-shipped-build.test.ts` started together in one worktree are green three times.
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T08:21Z — implementer → review [obj-O7]
- **Head:** e520eebbd on `tsl/T-P6-612-no-links`, two commits on top of T-P6-591 (3c3bc164f), worktree `/home/yopu/Project/Perso/tsl-O7-random`.
- **Did:** the repository's `lakefile.toml` says `enableArtifactCache = false`. Lake 4.34 asks a package's own setting first, then `LAKE_ARTIFACT_CACHE` and the package that is built (`Lake/Config/Monad.lean`). So no Lake puts our compiled files into a cache, also not one of a user. The mark of `verify` keeps the ctime.
- **Measured:** during the cache row `Array.olean` had 2 links and a new ctime without the line; with it 1 link and the old ctime, in two runs. The cache row passes both ways, so it still shows that a changed entry is not used.
- **Row:** the cache row compares inode, size and ctime of every compiled file of TsLean before and after. Red without the line, green with it.
- **What the collision did on 2026-12-29:** red once each in `verify.test.ts`, `verify-shipped-build.test.ts` and `lean-wall-reach.test.ts` with the known sentence. `lean-wall.test.ts:341` was red once with an output that was cut; the same line is red with the known sentence when a program beside it makes a hard link, and the file is green alone three times.
- **Ran:** type check of the packages; 317 tests in 7 files that read a lakefile; `check-ccr`, `check-links`, `spec-changes --check`.
- **Not done:** `verify.test.ts` and `verify-shipped-build.test.ts` together three times; the gate. `lakefile.toml` is an input of nearly every kept result, so the gate runs nearly everything.

### 2026-12-29T09:07Z — the gate is green, for the reviewer [obj-O7]
- **Head:** d6e3ece73 on `tsl/T-P6-612`, worktree `/home/yopu/Project/Perso/tsl-O7-591`: the same two commits, laid on main with T-P6-591.
- **Gate without a merge:** green, 34 checks on tree 788459576, among them the translate suite, the cli suite, `features` and both DRT checks.
- `verify.test.ts` and `verify-shipped-build.test.ts` together: three times green, 32 of 32 each.
- Next: a reviewer. Nothing is merged.

### 2026-12-29T09:57Z · obj-O3-375 · review, approved; review → done
- **Read:** d6e3ece73, laid on main without a change. Two code changes: one line in `lakefile.toml`, and the comparison in the cache row.
- **Ran, in a worktree of my own at d6e3ece73:** the cache row is green with the line and red without it (`expected [ …(145) ] to deeply equal [ …(145) ]`, the place and time of the files of TsLean). It still shows in both cases that a changed entry is not used.
- **By the author's word, not run again by me:** the gate (34 checks) and the two test files together three times. The rows of T-P6-465 are not in the diff.
- **Can a user still get the false refusal?** Not through Lake's cache. The audit asks only for the files of the generated library and of what it imports. Those lie in this repository, or in a workspace whose lakefile we write with the cache off; `--lake-root` builds copies of the user's packages, with the cache off too. Lake asks a package's own setting before the variable and before the package that is built (`Lake/Config/Monad.lean`, `isArtifactCacheWritable`).
- **What is left:** another program that links, moves or changes the rights of these files during a run, and the removal of a cache that was filled before this line. The bytes are the same and `verify` refuses, so it is the safe direction. Instruction 3: EL-COMP-013 says it now, with what to do (my sentence). The message of `verify` itself does not say it.
