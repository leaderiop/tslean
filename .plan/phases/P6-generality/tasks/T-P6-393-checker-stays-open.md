---
id: T-P6-393
title: "Tests that open the same program many times keep one checker open"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-389, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/open-checker.ts"
  - "packages/front/test/open-checker.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-393 — Tests that open the same program many times keep one checker open

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
The panic sweeps and other repeated extractions of one unchanged program start the checker once.

## Why
Opening the panic fixture again costs 105 to 113 ms of checker time in a new process and 6 to 7 ms in one that is still open (16 times each, measured twice). The panic tests use about 1,500 of 10,330 processor seconds of a full check. For different programs a shared checker saves only about 13 %, so this is for repeats only.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. First count: how many extractions of a full run open a project that the same worker opened before, unchanged, and what they cost. Stop and report if it is under 5 % of the test time.
2. The danger is history: a checker that has answered before can order types differently or keep an answer a fresh one would compute. Compare TSIR, outcomes and the list of checker questions, for every sweep target, warm against fresh. Any difference stops this design.
3. A changed file on disk is never answered from an old state: the key is the content of every file the program read.
4. It is a tool of the tests. The command line and `ts-lean verify` keep a fresh checker per run.
5. The daily check without reuse (T-P6-375) also runs without open checkers.

## Acceptance criteria
- [ ] The same tests, the same number of cases and the same kills as before
- [ ] Warm and fresh agree byte for byte on every target
- [ ] Processor seconds of the front suite before and after are in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
