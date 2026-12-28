---
id: T-P6-485
title: "Half of the questions to the checker are asked again within one extraction"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-481]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-485 — Questions that are asked again

> **Filed 2026-12-28T08:12Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
It is known what the repeated questions cost, and a question whose answer is proved to be the same is asked once, if that is worth it.

## Why
Over 201 fixture projects of the front end, 1,008,128 requests went to the checker process, and 520,513 of them had been asked before in the same extraction, word for word. 25,020 of those got another answer in some byte. The ones that were looked at differ in `objectFlags`, which the checker fills in late, and in the id of a symbol that is made on demand. So an answer may not simply be kept. Without a repeated request that differs were, among others, `getPropertiesOfType`, `getSignaturesOfType`, `isTupleType`, `isArrayType`, `isTypeAssignableTo`, `getAliasedSymbol` and `typeToString`; that they did not differ there is no proof that they cannot.

## Instructions
1. FIRST the measurement, after T-P6-481 is on main: the processor time of the repeated requests by kind, on both sides of the pipe, as a share of an extraction. Small programs, a large one, and one with injected panics.
2. Under about 5 % of an extraction: close the task with the number.
3. Else a memo only for the kinds whose answer is PROVED equal, from the source of the checker and by a comparison over the recorded programs. It lives as long as one opening of a project.
4. The probe of the injected panics (`probeNativeReads`) still sees every read, also one that the memo answers: the sweeps fault reads by their place.

## Acceptance criteria
- [ ] The table of instruction 1
- [ ] Closed with the number; or: for each kind with a memo the proof, equal TSIR over the recorded programs, the same reads for the probe, and the processor time before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
