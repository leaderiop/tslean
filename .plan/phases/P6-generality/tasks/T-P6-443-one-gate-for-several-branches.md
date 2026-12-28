---
id: T-P6-443
title: "Finished branches land one behind the other, and each landing makes the gates of the others run again: one gate judges several approved branches together and lands them together"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-27T22:07Z
size: M
priority: normal
depends_on: [T-P6-437]
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-paths.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-together.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-443 — One gate for several finished branches

> **Filed 2026-12-27T22:07Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
Branches that are finished at the same time cost one gate, not one each and again for every landing before them.

## Why
Replayed over 161 pairs of landings since 2026-12-24, 922 of 1,139 seconds of the table of checks are asked for again at the median when the other branch lands first (T-P6-437).

## Read first
- `scripts/gate.mjs`, `scripts/lib/gate-rules.mjs`, `scripts/lib/gate-rebase.mjs`, PROTOCOL §9.1 and §9.2, the handoff of T-P6-437.

## Instructions
1. Only branches whose tasks are `done`, stacked in an order that is printed, critical-path first. One judgement on the joined tree, over all their files.
2. Red: the branch at fault is named by the check and its inputs first, and only otherwise by halving. It is taken out and the rest is judged again; its reviewer is told. A red one holds the others for one round at most.
3. main receives exactly the tree that was judged. Each task keeps its own commits, next to each other, and can be reverted alone. Each rebase has the proof of T-P6-437.
4. A repair of a wrong result on main lands alone and at once when it is ready first.
5. PROTOCOL §9.2 says what changes for a reviewer.
6. (Amended 2026-12-28, on the coordinator's order, after five branches were stacked by hand and a golden that had moved cost one round.) The files that commands write are made again on the joined tree before it is judged. A line of them that no task explains stops the landing, and a branch whose own files do not have the lines goes out with them, unless a person says that they have been read.

## Acceptance criteria
- [ ] Rows in repositories of their own for 1 to 4 and 6; hand mutants
- [ ] The replay of the same 161 pairs: seconds asked for and time to land, before and after
- [ ] `tests/check-plan.test.ts` before and after the text of PROTOCOL
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
