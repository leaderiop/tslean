---
id: T-TRK-21
title: "Pin the checkCcr shape boundaries: a two-digit and a five-digit CCR are rejected as malformed"
phase: TRK
lane: process
status: in-progress
owner: wf129-impl-T-TRK-21
claimed_at: 2026-12-22T21:15:52Z
size: S
priority: normal
depends_on: [T-TRK-18, T-TRK-10]
human_gate: null
touches:
  - "tests/check-plan.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T18]
fulfils: []
relates: [T-TRK-18, T-TRK-17]
---

# T-TRK-21 — Pin the checkCcr shape boundaries

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-18 review (a surviving shape-regex mutation).

## Goal
The `CCR-EL-NNN` shape rule is pinned on both sides of the three-digit window: `CCR-EL-99` and a five-digit number are rejected as malformed.

## Why
The T-TRK-18 test covers `CCR-EL-1234` and the boundary `CCR-EL-999`, and the rejection `it.each` covers `CCR-7`. The mutation `\d{3}` -> `\d{2,3}` in `checkCcr` accepts a two-digit `CCR-EL-99` and survives. A five-digit row pins the upper side (`\d{3,}`-style loosening).

## Findings addressed
- T18: the shape rule's remaining untested branches.

## Decision
- D-01 (no new decision).

## Read first
- `scripts/check-plan.mjs#checkCcr`; `tests/check-plan.test.ts` rejection `it.each` (about line 245-260) and the boundary test (about line 336).

## Deliverables
- `tests/check-plan.test.ts`: add to the rejection `it.each` the rows `["ccr with two digits", { ccr: "CCR-EL-99" }, 'invalid ccr "CCR-EL-99"']` and `["ccr with five digits", { ccr: "CCR-EL-12345" }, 'invalid ccr "CCR-EL-12345"']`.
- If a row shows `checkCcr` is wrong, fix `scripts/check-plan.mjs` with the row as its regression (add it to `touches` in the claim commit and order by V8).

## Acceptance criteria
- [ ] `pnpm vitest run tests/check-plan.test.ts` passes; the mutations `\d{3}` -> `\d{2,3}` and `\d{3}` -> `\d{3,5}` each fail it (recorded in the handoff)
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge
- [ ] `pnpm check` exits 0 (three known failures only)

## Out of scope
- Any change to the CCR rule, the register format or `spec/scripts/check-ccr.mjs`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
