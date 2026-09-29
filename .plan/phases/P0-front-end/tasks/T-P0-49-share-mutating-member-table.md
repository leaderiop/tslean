---
id: T-P0-49
title: "One receiver-mutating member table: `ownership/local.ts` `MUTATING_METHODS` forks `mutating-members.ts`; T-P0-40's `mutatesParams` must read the shared table"
phase: P0
lane: front
status: in-progress
owner: omp-front-own
claimed_at: 2026-09-29T17:17Z
size: S
priority: normal
depends_on: [T-P0-47]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/mutating-members.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/effects-trust.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-49 — Share the mutating-member table

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-47 · **Related:** T-P0-40 (`mutatesParams` blind spots), T-P0-44

## Goal

T-P0-47 added `packages/front/src/mutating-members.ts`, the ECMA-262 table of receiver-mutating members checked against the TypeScript lib (`mutating-members.test.ts`). `ownership/local.ts` still carries its own last-segment name set (`MUTATING_METHODS`: 13 names, owner-blind, missing `getOrInsert*`, typed arrays, `Date`, `Object.assign`-style statics whose mutated operand is the first argument), and T-P0-40's `effectSummary` fix would fork a third list.

## Deliverables

- `ownership/local.ts` (`isMutatingCall`, the E306 live-iteration attribution, `RETAINING_METHODS`) reads `mutatingMemberOf` / `MutatingMember.operand`, and a static's mutated operand is `args[0]`, not the receiver;
- T-P0-40's `mutatesParams` marks a parameter mutated from the same table (receiver root, or first-argument root for a static), instead of a new list;
- tests: every table member reaches the E306/E300 attribution; the existing ownership-local and effects tests unchanged.

## Acceptance criteria

- [ ] `grep -n "MUTATING_METHODS" packages/front/src` finds no second table
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
