---
id: T-P6-378
title: "Measure the development speed again, and decide the number of agents"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-29T11:06Z
size: S
priority: normal
depends_on: [T-P6-360, T-P6-361, T-P6-362, T-P6-364, T-P6-365, T-P6-366, T-P6-367, T-P6-368, T-P6-369, T-P6-375, T-P6-376]
human_gate: null
touches:
  - ".plan/reports/P6-speed-measure.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-378 — Measure the development speed again, and decide the number of agents

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
The numbers of the speed study before and after, and a decision on more agents.

## Why
The study expects one task about 1.3 times faster and about twice the finished work with 24 agents. Both are estimates.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Repeat the measurements of D-33 over 48 hours.
2. The limit of 16 agents is the owner's. Propose a new one only from measured idle processor and memory.

## Acceptance criteria
- [ ] Every number of D-33 has its value of today beside it
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T20:33Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- Compare with the table "Target: ten times" of D-33. For each row that is missed: the largest remaining cause, with its share, filed as a task.

### 2026-12-29T11:06Z · obj-O3-375 · todo → claimed
- On the coordinator's word: the full check of 214a9c092, with gate B in it, is green. The 48 hours are 2026-12-27 12:00 to 2026-12-29 12:00, local time. Branch `tsl/T-P6-378`.
