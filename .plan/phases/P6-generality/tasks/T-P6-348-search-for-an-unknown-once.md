---
id: T-P6-348
title: "`holdsUnknown` walks a declaration again on every path to it: the extraction takes a time exponential in the depth of types that mention others twice"
phase: P6
lane: front
status: in-progress
owner: wf196-impl-T-P6-348
claimed_at: 2026-12-26T18:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/test/mutation-project-core-unknown-holders.test.ts"
  - "packages/front/test/unknown-search-once.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-348 — the search for an `unknown`, once per declaration

> **Filed 2026-12-26 by wf195-impl-T-P6-297**, found while measuring the walk of T-P6-297 (the same on `main` before it).

## Goal
Whether a type holds an `unknown` is found in a time linear in the number of declarations.

## Why
A chain of 10 tagged unions of 4 variants, each variant with two fields of the next union (`type A0 = { k: "v0"; n: number; left: A1 | undefined; right: A1 | undefined } | …`), and `export function f(x: A0): B0 { return x }` with `B0` a copy: the extraction takes 135 s on `main` (8 unions: 1.7 s; 7 unions: 0.3 s). 8 recursive unions of 16 variants, two fields each: 379 s. A syntax tree has this shape. The profile gives `holdsUnknown` nearly all of it: it takes a declaration off its set `visiting` when it leaves it, so a declaration that holds none is walked again on every path. With the declaration left in the set the same two programs take 0.2 s and 0.4 s (measured).
T-P6-335 is the same shape of walk in the translator.

## Read first
- `packages/front/src/unknown-holders.ts`
- T-P13-03 and T-P6-250 also touch this file

## Instructions
1. Red first: the chain above, with a bound on the number of declarations read, not on the time.
2. The walk only asks whether one is held, so a declaration that was met needs no second look: leave it in the set.
3. Look for the same shape (`visiting.delete`, a set copied at each step) in the other walks of `packages/front/src`; mend those with the same cause here, after a §6.3 amendment of the touches.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/mutation-project-core-unknown-holders.test.ts` → exit 0, the new case red before the fix
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What an `unknown` maps to.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
