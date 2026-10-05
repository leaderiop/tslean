---
id: T-TRK-18
title: "Pin checkCcr: a 4-digit CCR is rejected and a duplicate register row is rejected"
phase: TRK
lane: process
status: claimed
owner: impl-T-TRK-18
claimed_at: 2026-10-05T09:58Z
size: S
priority: normal
depends_on: [T-TRK-17]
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
relates: [T-TRK-17]
---

# T-TRK-18 — Pin `checkCcr`: a 4-digit CCR and a duplicate register row

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-17 reviewer's surviving mutations. T-TRK-17 is `done`, so its test file is not reopened.

## Goal
Two T-TRK-17 mutation survivors are killed by tests in `tests/check-plan.test.ts`, with no change of behaviour of `checkCcr` (`scripts/check-plan.mjs`) unless a test proves a defect.

## Why
The T-TRK-17 reviewer's own mutations left two non-blocking survivors:
- **4+-digit CCR accepted.** Loosening the shape regex to accept `CCR-EL-1234` survived: the invalid-shape test only covers `CCR-7`.
- **Last-wins owner for a duplicated register row.** Taking the last instead of the first owner when `spec/README.md` registers the same `CCR-EL-NNN` twice survived: no test has a duplicate register row.

## Findings addressed
- T18: the rule's remaining untested branches.

## Decision
- D-01 (no new decision).

## Read first
- `scripts/check-plan.mjs#checkCcr` and the register-entry parser it uses; the out-of-order scenarios T-TRK-17 added to `tests/check-plan.test.ts`.

## Deliverables
- `tests/check-plan.test.ts`: (1) a reservation `CCR-EL-1234` (four digits) is rejected as malformed, and the three-digit boundary `CCR-EL-999` stays accepted; (2) a register with two rows for the same number naming different tasks is rejected, and the error names the first row's owner (pins first-wins).
- If either test shows `checkCcr` is wrong, fix `scripts/check-plan.mjs` in the same change with the test as its regression (add it to `touches` in the claim commit and order it by `depends_on` per V8).
- Mutation proof in the handoff: widen the shape regex to `\d{3,}`, and switch first-wins to last-wins; each fails the new tests.

## Acceptance criteria
- [ ] `pnpm vitest run tests/check-plan.test.ts` passes; the two mutations above fail it
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge
- [ ] `pnpm check` exits 0 (three known failures only)

## Out of scope
- Any change to the CCR rule itself, the register format or `spec/scripts/check-ccr.mjs`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
