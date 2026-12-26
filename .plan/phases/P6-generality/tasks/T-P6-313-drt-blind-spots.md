---
id: T-P6-313
title: "The differential test never creates aliases, key orders, fractions, -0, `undefined` keys, class members or callbacks that write"
phase: P6
lane: drt
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-277]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/blind-spots.test.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/**"
  - "spec/components/009-drt-encoding.md"
  - "fixtures/README.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-313 — The differential test never creates aliases, key orders, fractions, -0, `undefined` keys, class members or callbacks that write

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The generator creates each of the seven situations, and the gate finds the S families when their fix is undone.

## Why
27,604 cases, 0 differences, and S3, S6, S8 and S10 to S13 are all in situations the generator never makes. P9 accepts many more writes, so aliases must be generated before it starts.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 8, 4.11, 8.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/drt/src/arbitrary.ts`
- `packages/drt/src/compare.ts`

## Instructions
1. Generate: two arguments (or a field and an argument) that are one object; own keys in another order than the type; fractions, -0, subnormals and values near 2^53; an own key that holds `undefined` against an absent one, where the type allows both; calls of class members; callbacks that write an object they can reach, return a value for `void`, or read further arguments.
2. Split this into one commit per situation, each with a mutant or an undone fix that only the new cases find.
3. Count the cases outside the model per situation in the report, so that a new blind spot is seen.
4. The last nightly report is from 29 November: find why no newer one exists, start it again on the new generator, and let a check fail when the report is older than the limit KPI-GATES gives.
5. The reverse defect (measured by T-P6-277): an open record, the one a union of records with no tag maps to, is drawn field by field, so `{ readonly a: string } | { readonly b: string }` gets a value of no member (`{}`, 5 of 400 samples), which no typed caller passes. `"a" in x ? x.a : x.b` counts it as outside the model today; no false divergence was found. Draw one member, then its keys; the TSIR does not say which keys a member has, so read T-P6-298 first.

## Acceptance criteria
- [ ] for each situation, a seeded defect is found with the new generator and not with the old one
- [ ] the corpus gate still ends within its time budget
- [ ] `npx vitest run packages/drt/test/blind-spots.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
