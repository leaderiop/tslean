---
id: T-BLT-11
title: "Admit modelled-form constructors: `new Map()`/`new Set(xs)` are no throw site, an opaque `new X()` is a fresh temporary"
phase: BLT
lane: front
status: in-progress
owner: impl-T-BLT-11
claimed_at: 2026-10-07T15:39Z
size: S
priority: normal
depends_on: [T-BLT-02, T-SRC-04]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.1]
fulfils: []
relates: [T-BLT-02, T-SRC-04]
---

# T-BLT-11 — Admit modelled-form constructors

## Goal
Two acceptance widenings that T-BLT-02 found and deliberately did NOT make (it is behaviour-preserving):
1. `externalMayThrow` (`ownership/params.ts`): an ES `libCall` the registry does not know (today only `lib:es/Map#constructor`, `lib:es/Set#constructor`) is a throw site. `libCallThrows` (the selected call form) says `new Map()`, `new Set()` and `new Set(array)` never throw. Use it, so a function that mutates a parameter and then builds a `Set` is no longer TSL-E307.
2. `isFreshTemporary` (`lower/receiver-mutation.ts`): an `extCall` whose row has `placement: "constructor"` is not proven fresh (the old code only proved a `libCall` constructor). The front lowers only `new Map`/`new Set` (a `libCall`) today, so this matters once T-BLT-08 admits more constructors.

## Why
Found by T-BLT-02's old-vs-new differential: the 5 `Set#constructor` libCalls of the goldens are the only reachable difference. Each is a soundness-bearing loosening, so it gets its own probe and review.

## Instructions
Probe first (a corpus of functions mutating a parameter then constructing a collection; Node agrees nothing throws), then switch the two sites, replace the tests that pin the conservative answer, and record the verdict changes in the handoff.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/ownership-params.test.ts packages/front/test/receiver-mutation.test.ts` passes with the new cases.
- [ ] Goldens, corpus and digest: `--check` exit 0 (or each change justified).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
