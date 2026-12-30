---
id: T-P6-738
title: "A branch that changes the packages may stand in a shared gate, which installs them itself"
phase: P6
lane: process
status: done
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
- [x] Rows: such a branch lands with another one, installed once, before the first command; a second one goes out; the search installs for each tree and names the branch at fault; a failed installation, or packages that are not those of the lock file, stop it; main changes the packages meanwhile
- [x] One trial with the real pnpm and the lock file of T-P6-717
- [ ] `pnpm check` exits 0

## Handoff log
- 2026-12-30 (a091-successor-2, obj-O3): to review, code in the commit before this one.
  - `requirePackages` in `scripts/gate-together.mjs` is the one place that installs. It is asked before each maker, before the gate, before each tree of the search, and after the last question. The full form of the search was chosen: each tree has the packages of its own lock file.
  - The key of a maker's answer now holds the lock file of the tree, and no longer that of `node_modules`: these are the same by then.
  - When main changes the packages, before or during the command, they are installed. Before, the command refused.
  - An installation that did not end leaves a note without a value, and the next start installs again. Packages that a person put there and that are not those of the tree are replaced.
  - `--just-installed` compares with fresh installations only: old packages in another worktree are no doubt about a fresh one.
  - PROTOCOL §9.2, "What goes out before anything runs", says the new rule. A changed patch in `patches/` is seen by its hash in the lock file.
  - **The real pnpm:** the whole command with `--merge` on fake checks, with the lock files of main and of T-P6-717 and the real `same-installation.mjs`. Each check noted minimatch 11.0.25 or 11.0.10, always that of its tree's lock file. The search named the right branch; three installations of 1.4 to 3.1 s. An installation without scripts has the same key as the sentinel's and those of both landing places.
  - Run by me: static-steps, source-readers, the seven gate test files with same-installation (205 passed), `check-gate-readers.mjs --any --since 0`: green.
  - **No planted mistakes: they need the user's word, which this task does not have.** Not run: a whole gate with the real checks, a full check.

### 2026-12-30T22:05Z · obj-O1-rev-430 · review → done (head e807123fb37fb0f8e4ed4bd03185b106e1b5cd71)
  - **Did:** read the whole of `scripts/gate-together.mjs` and the change of `scripts/same-installation.mjs`, the tests and the text of PROTOCOL §9.2. Every place that runs something on a tree asks `requirePackages` first: the makers, each single check of the search, the gate itself, and the way back at the end. The one that does not, `takeLeft`, works on the tree that was just judged. The primary checkout is refused before anything is removed. An installation that was broken off leaves a note without a value, so the next command installs again.
  - **Acceptance:** both rows met. Whole suites: in the gate.
  - **Tree:** e807123fb, clean, packages installed offline.
  - **Probes:** the author's trial with the real pnpm, the real `same-installation.mjs` and the lock files of main and of T-P6-717, run again by me. The package branch was put first, the guilty branch went out by name, the two others landed. In each of the checks that ran, the installed `minimatch` was that of the lock file of its tree: 11.0.25 with the package branch, 11.0.10 on the one tree without it. A path below a plain file (`packages/tsconfig.json/node_modules`) is removed without an error.
  - **Commands:** gate-together, gate-together-made, same-installation: 86 passed. The static steps of the gate: passed. `check-gate-readers.mjs --any --since 0`: ok, 1,224 of 1,224 test files have a record.
  - **By the author, not repeated by me:** source-readers, the other four gate test files.
  - **Not run by me:** a whole gate with the real checks and two lock files; no planted mistakes.
  - **Limits:** a branch that changes the packages and stands on another branch of the same command goes out, and lands in a later one. An installation that takes more than 5 minutes stops the command, also when it is right.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none.
  - **Valid for:** e807123fb and a move of it that changes no line of these files. T-P6-718 meets it in one line of `make`: `await requirePackages()` stays, and behind it the line of T-P6-718.
