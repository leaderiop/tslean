---
id: T-P6-857
title: "The programs and theorems of the study for gate 0 are in the repository, with one command that runs them and the answers that are expected"
phase: P6
lane: evidence
status: claimed
owner: obj-O1-gate0
claimed_at: 2027-01-01T19:40Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "tests/fixtures/gate0/**"
  - "tests/gate0-rows.test.ts"
  - "fixtures/provenance/tests_fixtures_gate0.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-857 — The programs and theorems of the study for gate 0 are in the repository

> **Filed 2027-01-01 under PROTOCOL §16** (O1) by obj-O1-gate0, the reader of T-P6-316 step 2, by order of the coordinator.

## Goal
The adversarial study that T-P6-316 asks for can be run again by anybody, on any commit, with one command that says what is red.

## Why
The study found eight ways (G0-1 to G0-8) in which a PROVEN theorem is false in Node with no word at the theorem. Each has its repair in a task of its own. Gate 0 has to see that each repair holds, and that nothing found right before has become wrong. Until now all of it was in a worktree.

## What it holds
- `programs*/`: sets of ordinary programs, each function compared with Node. `theorems/t*/`: small projects with theorems, and `node.test` with what Node answers. `real/`: theorems of functions of foreign packages, and drawn calls for each. `externals/`: a library call repeated, exact powers.
- `rows.mjs`: what is expected. `OPEN`: theorems that are false in Node and not named; each is **red until its repair is in**. `NAMED`: false in Node, and named at the theorem. `REFUSED`, `TURNED_DOWN`, `EXCEPTIONS`.
- `all.mjs`: runs all of it, or a part (`--part`, `--shard`); `--list` shows the units.

## Rules
1. It enters no check of `main` and no gate of a landing. T-P6-316 runs it. It took 1,596 s in one go.
2. Who repairs one of G0-1 to G0-8 runs its project with `--part` and sees the row green. When the repair says it in other words, the row's `words` change in the same branch, and the reviewer of that branch reads them.
3. One test keeps it loadable: `--list` works, and every row names a project, a theorem, a declaration and a set that exist.

## Acceptance criteria
- [ ] `tests/gate0-rows.test.ts` is green, and red when a row names what is not there
- [ ] a landing that changes only `tests/fixtures/gate0/**` starts that test and no run of the study
- [ ] on the head of this branch the study has no red line but those of `OPEN`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The repairs: T-P6-839, T-P6-840, T-P6-843, T-P6-844, T-P6-846, T-P6-847, T-P6-852, and the one for G0-6.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
