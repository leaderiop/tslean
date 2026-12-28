---
id: T-P6-471
title: "One gate for several branches takes a branch that stands on another of them for a conflict as soon as main has moved, and then judges the rest for an hour"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T05:16Z
size: S
priority: critical-path
depends_on: [T-P6-443]
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "scripts/lib/gate-rebase.mjs"
  - "tests/gate-together.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate-together-stacked.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-471 — Branches that stand on each other land together

> **Filed 2026-12-28T05:16Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order; found by a1633c41cdf09db76 in the first real use.

## Goal
`scripts/gate-together.mjs` lands branches that stand on each other, whatever main has gained, and never spends a gate on a part of what was asked for unless told to.

## Why
T-P6-454, T-P6-429 on it and T-P6-439 on that were given on 2026-12-28. Main had moved. The tool rebased T-P6-454 and then merged T-P6-429, which still stood on the old copy, from the old main: 14 files in a false conflict (`git merge-tree --write-tree 2460cbbc2 a9098a243`; none with `--merge-base=1a0904e61`). T-P6-429 and T-P6-439 went out, and one gate of 56 minutes and 215 minutes of processor time judged T-P6-454 alone. Main gets a plan commit every few minutes.

## Read first
- `layer` and `stack` in `scripts/gate-together.mjs`, `rebaseOnto` in `scripts/lib/gate-rebase.mjs`, PROTOCOL §9.2.

## Instructions
1. A branch of the list that stands on another of the list is moved with its own commits only, from the old tip of the lower one to its new one. Each commit has its counterpart with the same change, otherwise it is refused.
2. When a branch goes out before anything has run, the command says so with the reason and stops. An option lets it go on with the others.
3. It holds as well when main moves while the branches are judged, and they are stacked again.

## Acceptance criteria
- [ ] Rows: a stack of three with a plan commit on main, given in the wrong order; main moves during the judgement; a branch that stands on one that is not given; a real conflict; the option
- [ ] Hand mutants of the changed lines are killed
- [ ] The three real branches stack without a conflict
- [ ] `tests/check-plan.test.ts` before and after the text of PROTOCOL
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
