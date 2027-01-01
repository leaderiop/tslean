---
id: T-P6-797
title: "A worktree is a btrfs subvolume of its own, so that it does not wait for the locks of all the others"
phase: P6
lane: process
status: claimed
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

- [ ] Each place that crossed the border between a worktree and another folder has a row that fails without its repair
- [ ] A test shows that the script makes a subvolume where it can and an ordinary folder where it cannot, and that it installs from the common store
- [ ] The quick checks and the tests of the scripts are green in such a worktree, and records made there count in an ordinary one and the other way round
- [ ] The handoff compares the rounds of place 1 before and after

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
