---
id: T-P6-425
title: '`(s as string | null) === null` of a `string | undefined` was proven `true`, and Node answers `false`'
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T20:44Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/other-absence.test.ts"
  - "packages/front/test/fixtures/other-absence/**"
  - "packages/translate/test/absence-routes.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-462
---

# T-P6-425 — One absence taken for the other

> **Filed 2026-12-27T20:44Z under PROTOCOL §16** by obj-O1, on the coordinator's order: found while the review of T-P6-298 was answered, and taken out of it to land alone.

## Goal
No value whose type admits `undefined` is read at a type that admits only `null`, nor the reverse.

## Why
The model holds `undefined` and `null` as one absent value wherever a type has only one of them. A cast (`s as string | null` of a `string | undefined`), and a literal that spreads a value of a type parameter (`{ ...x, b: null }` at `b?: string`), change the absence with no conversion. Then `=== null` and `=== undefined` answer for the wrong one: `true` in Lean and `false` in Node, with no assumption.

## Read first
- `nonRecordPart` in `packages/front/src/ownership/exact.ts`
- spec 007 §6

## Instructions
1. A flow, at any depth, of a value whose type admits an absence into a type that admits only the other one is refused `TSL-E305`.
2. The left operand of `??` and `||` is not asked: its absences choose the other operand.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/other-absence.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0, red before
- [ ] Hand-applied mutants of each branch are killed
- [ ] `node scripts/record-tsir.mjs --check` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A key claimed to have a value: T-P6-298.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
