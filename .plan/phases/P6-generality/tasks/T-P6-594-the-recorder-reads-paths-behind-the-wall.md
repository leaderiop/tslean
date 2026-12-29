---
id: T-P6-594
title: 'The recorder knows which file a program behind the wall read, so such a test can be taken from its record'
phase: P6
lane: process
status: claimed
owner: obj-O1
claimed_at: 2026-12-29T02:26Z
size: M
priority: critical-path
depends_on: [T-P6-472, T-P6-479]
human_gate: null
touches:
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record.mjs"
  - "tests/test-record.test.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "packages/cli/test/lean-wall-reach.test.ts"
  - "packages/cli/test/support/walled-library.ts"
  - "scripts/lib/gate-rules.mjs"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-594 — The recorder knows which file a program behind the wall read

> **Filed 2026-12-29T01:24Z under PROTOCOL §16** (O3) by obj-O1, on the coordinator's order, from the gate that was red on T-P6-472. Owner: obj-O1. Reviewer: af5dd0310fcfda82d. Before T-P6-520.

## Goal
A test that starts a program with mounts of its own (`bwrap`) has a key, and the key holds every file that the program read, by its place outside.

## Why
A mount anywhere in a test means today: no key. So kept-library, lean-wall, module-isolation, statement-assumptions and verify-shipped-build run in every check, about 900 s. The tracer also looks up a path of such a program as if it meant the same outside, so what stands on the list can be another file.

## Instructions
1. For a stopped program in another mount namespace than the tracer, its path is translated by the mounts of both sides to where it lies outside, at that call. A path must never be recorded as another file than the one that was read.
2. The file found inside, resolved within that root, and the one outside have the same device and inode. If not, or if anything cannot be read: no key.
3. Only a tmpfs made inside holds nothing of its own. A new `/proc` counts as the outer one does today.
4. T-P6-520 calls `loads(tid, real)` in `leave`: after the translation, also when it failed.

## Acceptance criteria
- [ ] A test behind the wall reads a file whose path there is another one than outside. The file changes: the test runs again
- [ ] The same with a file that is absent first and appears later. The nearest folder that exists passes the check of device and inode, and the absence is recorded at the outer path
- [ ] Rows: a bind of another folder on a known path, a read-only bind, a tmpfs over a real folder, a link inside the view, `/proc` and `/dev`, a mount made after the start
- [ ] A mount that is not understood gives no key; so does an overlay, and a mount in the tracer's own namespace
- [ ] A new `/proc` made inside counts as the outer `/proc` does: `/proc/sys`, `/proc/cpuinfo` and `/proc/self/mountinfo` show the machine and outer paths
- [ ] A path from an open folder or from the current folder (`openat`, `fchdir`) goes by the mount id in `/proc/<tid>/fdinfo`, not by `readlink`, which leaves the mount point out. What cannot be told gives no key
- [ ] Every link on the way is recorded, resolved within the inner root. An absolute link inside leads to the inner file
- [ ] On btrfs a translation holds: `mountinfo` is compared with `mountinfo` and `stat` with `stat`
- [ ] The mounts are read at each stopped call. The path of `execve`, the interpreter of a script and the loader are translated too
- [ ] The five tests, twice in a row: the second run takes all five from their records; after a change of `wall.ts` all five run
- [ ] The cost for a test that starts no such program is measured
- [ ] Hand-applied mutants of each new branch are killed, in the closed box where they end processes
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
