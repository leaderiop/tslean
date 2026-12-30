---
id: T-P6-738
title: "A branch that changes the packages may stand in a shared gate, which installs them itself"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T21:43Z
size: S
priority: critical-path
depends_on: [T-P6-729]
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "scripts/same-installation.mjs"
  - "tests/gate-together.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/same-installation.test.ts"
  - "tests/support/gate-world.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-738 — A branch that changes the packages may stand in a shared gate

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
A change of `pnpm-lock.yaml` lands with others in one gate. T-P6-717 closes a security notice so, and it ends every record, as the round of T-P6-718, 720, 723 and 737 does.

## Why
Alone it needs a gate that runs everything, and the round after it another one: about 20,000 s of processor time for nothing.

**The reason of the old rule** (T-P6-443, 8fe0da910): the command stacks branches and tries smaller trees in one worktree, and that has one `node_modules`. Nothing installed there. So a tree with another lock file was made and judged with the packages of another tree, green or red, and in the search for the branch at fault each tree could have the wrong ones.

**What guards it now:** nothing runs on a tree before the packages of that tree are installed, from nothing, and T-P6-729 says that they are. This holds for the commands that write files, for the gate, and for each tree that the search tries.

## Scope
1. Such a branch is the lowest layer. It is put there by the command; a second one, or one that stands on another branch, goes out as before.
2. Before a command runs on a tree with other package files than those installed, the command removes `node_modules` and `packages/*/node_modules` of its own worktree and runs `pnpm install --offline --frozen-lockfile --ignore-scripts`.
3. `scripts/same-installation.mjs --just-installed` then has to say that these are the packages of that lock file, and those of every other fresh installation of it. Else the command stops.
4. What is installed is noted beside the records of the gate, so a command that was ended and started again knows it.
5. When main changes the packages meanwhile, the command installs them too, and no longer stops for it.

## Acceptance
- [ ] Rows: such a branch lands with another one, installed once, before the first command; a second one goes out; the search installs for each tree and names the branch at fault; a failed installation, or packages that are not those of the lock file, stop it; main changes the packages meanwhile
- [ ] One trial with the real pnpm and the lock file of T-P6-717
- [ ] `pnpm check` exits 0
