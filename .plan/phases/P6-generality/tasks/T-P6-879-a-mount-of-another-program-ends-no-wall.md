---
id: T-P6-879
title: "A mount that another program makes and takes away ends no wall: `verify` does not stop because docker starts"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P6-474]
human_gate: null
touches:
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "packages/cli/test/lean-wall-trial.test.ts"
  - "packages/cli/test/lean-wall-reach.test.ts"
  - "packages/cli/test/premises-on-the-screen.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-879 — A mount that another program makes and takes away ends no wall

> **Filed 2027-01-02 under PROTOCOL §16** (O9) by obj-O9, by order of the coordinator. A bug. It comes right after T-P6-861.

## Goal
The wall around the build of a proof library starts also while another program mounts and unmounts something. What the build sees and may do stays exactly as it is.

## Why
In a landing run of 2027-01-02 (abe7ffbc7) 9 of 14 rows of `own-keys.test.ts` were red: `bwrap: Can't bind mount / on /: Unable to apply mount flags: remount "/newroot/tmp/containerd-mount1781807603": Invalid argument`. Docker made and ended about ten such mounts under `/tmp` in that minute. `verify` then says "Nothing was built" and advises `--trust-proof-build`. A user with docker can meet this. There is no wrong verdict, but the advice is the wrong step.

`START` in `wall.ts` starts an outer `bwrap` with `--ro-bind / /`, which remounts every mount of the machine. Only its user and its process namespace are entered afterwards. This was read in the code and is not tried yet.

`premises-on-the-screen.test.ts` was red once in the same run: one error in the step `build`, 56 of 64 rows. The test did not print the error, and the journal shows no such mount at that time. Its cause is open.

## Instructions
1. First, since it is small: `premises-on-the-screen.test.ts` prints the error of the step `build`. This can go with the next free round alone.
2. Find out whether the inner `bwrap` gets its view from the outer one in any place. If it does, say so to the coordinator before going on.
3. Give the outer `bwrap` only what it needs to hold its namespaces: the folders of the system and the shell. No second try.
4. Where the wall is disturbed by something that is not its own fault, the message says what happened and to run `verify` again, and never recommends to trust the build.

## Acceptance criteria
- [ ] The red test names the error of the build step
- [ ] The wall before and after, compared from inside: the same mounts, user, process numbers, namespaces and network, and the same folders and rights
- [ ] A row in which a mount comes and goes while the wall is started, in a namespace of its own, without docker and without anything of other programs. Without step 3 it fails every time
- [ ] The rows of the wall are unchanged and green, in Fedora and in the Ubuntu box
- [ ] A row for the message of step 4
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- No weakened form of the wall is run, and no damaged proof file is made. If a safety check stops the work, it stops, and the coordinator is told.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
