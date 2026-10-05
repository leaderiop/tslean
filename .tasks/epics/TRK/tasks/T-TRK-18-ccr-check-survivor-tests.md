---
id: T-TRK-18
title: "Pin checkCcr: a 4-digit CCR is rejected and a duplicate register row is rejected"
phase: TRK
lane: process
status: done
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

### 2026-10-05T12:05Z · impl-T-TRK-18 · claimed → review
- Did: `tests/check-plan.test.ts` only. (1) `it.each` row "ccr with four digits" (`CCR-EL-1234` rejected as `invalid ccr`); new test accepting the boundary `CCR-EL-999` with no CCR errors and rejecting `CCR-EL-1234` with exactly one error. (2) New test: register with two rows for `CCR-EL-199` (`T-CHK-12` first, `T-BLT-05` second), reservation by `T-TRK-03` is rejected as "already registered by T-CHK-12" and no error names `T-BLT-05`. No change to `scripts/check-plan.mjs` (no defect found).
- Acceptance: `pnpm vitest run tests/check-plan.test.ts` exit 0, 97 passed; `node scripts/check-plan.mjs` exit 0 (418 tasks valid); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-regeneration.mjs` exit 0; `--check-trackers` exit 0 on main after claim commit. Full `pnpm check` not run: diff touches only tests/check-plan.test.ts (cheap gate per brief).
- Tree: see commit; base c5a3f922 (claim commit).
- Baseline-only: no
- Probes: M1 shape regex `\d{3}` -> `\d{3,}` (killed, 2 tests); M2 first-wins -> last-wins register owner (killed, 1 test). Survivors: none. Script restored after each.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit on branch tsl/T-TRK-18-ccr-survivors
- Deviations: none
- Open: none
- Next: merge; the other two T-TRK-17 survivors (hyphen-tolerant register regex, equivalent) need no task.

### 2026-10-05T12:20Z · reviewer · review → done (approved)
- Did: re-ran acceptance (vitest tests/check-plan.test.ts 97 passed, check-plan, typecheck:packages, check-front-hygiene all exit 0) on the branch rebased onto main (c78d4106). Independent mutations of checkCcr: shape `\d{3,}` killed (2 tests); `\d{4}` killed (10); first-wins to last-wins killed (1); register check removed killed (2); self-owner exemption removed killed (2); high-water-style gate removed killed (2); cross-root duplicate check removed killed (3); ownership set after register check killed (3). Survivor: shape `\d{2,3}` (a two-digit CCR such as CCR-EL-99 is untested; only CCR-7 and four digits are). Tests are not tautological: each assertion is on exact errors against a synthetic root.
- Gaps to file: pin a two-digit `CCR-EL-99` rejection (and optionally a five-digit one).
- Full `pnpm check` not run: diff is tests only.
