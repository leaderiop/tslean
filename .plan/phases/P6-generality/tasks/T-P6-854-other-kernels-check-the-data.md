---
id: T-P6-854
title: "A second kernel can check what `verify` checked"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-474]
human_gate: null
touches:
  - "lean/TsLeanCarry/**"
  - "packages/cli/src/lean/**"
  - "packages/cli/test/**"
  - "docs/cli.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-854 — A second kernel

> **Filed 2027-01-01** by obj-O9 on the order of the coordinator, without urgency: a later step of T-P6-474. Objective O9.

## Goal
Who wants to can have the declarations that `verify` checked also checked by a kernel that is not Lean's.

## Why
A theorem is PROVEN when Lean's kernel takes it, so an error in that kernel is an error of every report. Since T-P6-474 the declarations of a proof library are there as plain data. Other programs check such data: the form of `lean4export` is read by kernels of other people.

## Instructions
1. Study first: which other kernels read which form for the pinned Lean, under which licence, what they do not check, and how long they take for our corpus.
2. The data has to hold all that the proof rests on: TsLean, the generated library and the part of Lean's own library that they use.
3. What the other kernel says is a line of its own in the report. It makes no claim better, and a refusal makes the run fail.

## Acceptance criteria
- [ ] The study is in the handoff log, with the numbers for the corpus
- [ ] A row where the other kernel refuses a declaration, and the run fails
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- To run it in each `verify`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
