---
id: T-P6-797
title: "A worktree is a btrfs subvolume of its own, so that it does not wait for the locks of all the others"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-31T22:05Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/new-worktree.mjs"
  - "scripts/lib/package-store.mjs"
  - "scripts/lib/output-baseline.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/same-installation.mjs"
  - "scripts/hand-mutants.mjs"
  - "tests/same-installation.test.ts"
  - "tests/script-limits.test.ts"
  - "tests/support/gate-world.ts"
  - "scripts/gate.mjs"
  - "tests/gate-main-moved.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/hand-mutants-file.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-797 — A worktree is a btrfs subvolume of its own, so that it does not wait for the locks of all the others

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order after the measurement of that evening.

## Goal

A worktree waits for the names and small files of no other worktree, and gives the same results as before.

## Why

All of /home is one btrfs subvolume, and one tree holds the names and small files of all worktrees. Measured on 2026-12-31 between 22:45 and 23:05 at a load of 85 to 101: 4,000 small files take 15 to 23 s in an ordinary folder and 0.1 to 0.2 s in a subvolume of its own on the same disk. A checkout of the repository took 157 and 195 s, and 1.1 s. Four rows of `tests/kept-results.test.ts` took 108 to 153 s, and 32 to 33 s, with the same processor time.

## Plan

1. Find each rename, hard link and clone between a worktree and `.git`, `~/.cache` or `/tmp`: they are refused between subvolumes (EXDEV). The repair is a temporary file beside its target, never a fallback that is not atomic.
2. One script makes a worktree: the subvolume, the branch, and the packages from the store that all others use. pnpm takes a store of its own for each device, and would fill the disk with a second one.
3. The overlay of `prove`, the records of tests and the build of Lean give the same keys and the same results there as in an ordinary folder.
4. Landing place 1 moves between two rounds, beside its old tree, which stays whole. After two good rounds place 2, the tree of main's check and each new worktree follow. The worktrees of today stay as they are.

No root, no mount option, no change of the file system itself.

## Acceptance

- [x] Each place that crossed the border between a worktree and another folder has a row that fails without its repair
- [x] A test shows that the script makes a subvolume where it can and an ordinary folder where it cannot, and that it installs from the common store
- [x] The quick checks and the tests of the scripts are green in such a worktree, and records made there count in an ordinary one and the other way round
- [ ] The handoff compares the rounds of place 1 before and after

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T23:59Z · a091-successor-2 · claimed → review (step 1; the comparison of the rounds follows after the move of place 1)
- Did:
  1. `scripts/new-worktree.mjs <folder> <what git worktree add takes>` makes the subvolume, the worktree in it and its packages. `git worktree remove` removes it like any other. Where no subvolume can be made it says so and makes an ordinary folder. It refuses when the store of the primary checkout is not known.
  2. In a subvolume pnpm would make a store of its own at the top. `scripts/lib/package-store.mjs` gives the name of the primary checkout's store when the two are on different devices, and nothing else changes in an ordinary worktree. `new-worktree.mjs`, `gate-together.mjs` and `output-baseline.mjs` use it. By hand: `node scripts/new-worktree.mjs --packages`, which installs from nothing; `same-installation.mjs` names that command now. A plain `pnpm install` in a subvolume stops without a terminal, unless `CI` is set: then it makes the second store, and `git status` shows it as `.pnpm-store`.
  3. `scripts/hand-mutants.mjs` keeps its record in `.git`, and linked and renamed between there and the worktree: in a subvolume it ended with EXDEV. Now the record holds a copy, and what goes into the worktree is made beside its target and renamed. The record names that file first, so the next run removes what a killed one left.
- Read, each rename, hard link, clone and copy in `scripts/` and `packages/*/src`: all others have both ends in one folder, or copy. The places that catch an error and go on (`test-record.mjs`, `made-record.mjs`, `shared-modules.mjs`, `declared-inputs.mjs`) read or remove, none moves a file. No key holds a device number: `step-record.mjs` uses it only within one process, and the tracer only to compare two files of the same run.
- Records count in both directions. In the subvolume six test files that list the root of the worktree were reused from records that ordinary worktrees made, and an ordinary worktree reused two that were made here (with the same environment: `TSL_PARTIAL_OK` is in the key). In the cli suite 114 of 123 files were reused from records of other worktrees. My first version put a link `.pnpm-store` into the root. That changed the listing, and 31 of 1,305 test files would have shared no record any more, so no name stands there now.
- Where threads wait for a lock of the file system, by the file they ask for (23:17, load 128, 80 s, 13.6 threads at any moment): 85 % in worktrees, over half of that in `.tmp`. `~/.cache/tslean` has 3 %, `.git` of the primary checkout 3 %, the queue of the check slots 2 %. These stay in the large tree, and most of its load leaves.
- No program for snapshots or backups is installed here, no timer of one runs, and there is no folder of snapshots. So nothing leaves a subvolume out. Whether /home is copied from outside I cannot see.
- Rows: `tests/same-installation.test.ts` ("a new worktree"), `tests/script-limits.test.ts` (each script that installs without the name of the store), and `tests/hand-mutants-file.test.ts` (`-t T-P6-797`; the record is on /dev/shm there, and the row is red with the old script).
- Runs, all in a subvolume: on dd6e79c20 all quick checks exit 0, the 22 test files that name a changed file 739 passed, `check-gate-readers.mjs --any` exit 0. The tests of the record machinery, the overlay and the tracer: 864 passed on 4f3e04ee7. The whole cli suite: 123 files, 3,044 passed, 9 of them run here and 114 reused. Without reuse, one after the other: `walled-build` 19, `walled-build-twice` 1, `build-store` 28, `kept-library` 11 passed. `build-beside`, `library-takes-no-part`, `proven-needs-extraction` and `verify-project` run while this is written; the reviewer gets their result by message
- The last acceptance point can only be met after the move, and by the coordinator's order the move waits for `done`. The comparison is added here by a commit on main then.
- Next: review. After the landing PROTOCOL §6 step 1 names the script.

### 2027-01-01T00:25Z · obj-O7-rev-421 · review → done (code 8eb7fe5e4)
- Read: the whole change, and again each rename, hard link and clone in `scripts/`, `packages/*/src` and `tools/`: both ends of every other one lie in one folder. Three acceptance points hold. The fourth, the rounds of place 1 before and after, can only be met after the move, which the coordinator lets wait for this verdict; the author adds it by a commit on main.
- Records: the keys of all 1,295 test files, made on 8eb7fe5e4 in an ordinary worktree and in a subvolume. The answer is the same for each file: 1,201 would be reused in both.
- `hand-mutants.mjs` killed with its guard after each of the 13 steps that touch a file, with the record on the same device and on another (26 runs): the file held its start version or the mutant each time, never half of one, and the next run put it back and left nothing beside it. With a planted fault (the original removed before the file is back) these runs are red.
- Runs in a subvolume on 8eb7fe5e4: the files of this change, `gate-main-moved`, `gate-stages` and those that name `output-baseline.mjs`, 190/190.
- Mutants by hand: 14, 9 killed. Left: "the original removed first" loses the start version when a run is killed in that moment; only my crash runs see it, a row for it is wished with the next change of that script. "The note after the file" leaves one file beside the target after a kill. "The note kept" and "the original kept" change nothing, since the record goes as a whole. "Clears also of the living" needs two that put back at once.
- Found and repaired during the review: when git stopped halfway, the script ended with a raw error of `rmdir` and did not say what was left; the message of `gate.mjs` named the plain `pnpm install`, which stops in a subvolume; the files of a subvolume had the SELinux type `unlabeled_t`.
