---
id: T-TRK-23
title: "The probe test for an unsolicited oracle line awaits an explicit event instead of a time window, and a real regression still fails it"
phase: TRK
lane: drt
status: claimed
owner: impl-T-TRK-23
claimed_at: 2026-10-06T02:07Z
size: S
priority: normal
depends_on: [T-RUN-03]
human_gate: null
touches:
  - "packages/drt/test/probe.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T23]
fulfils: []
relates: [T-TRK-22, T-RUN-03]
---

# T-TRK-23 — The probe test for an unsolicited oracle line awaits an explicit event instead of a time window, and a real regression still fails it

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-CLAIM-04 review. T-RUN-03 introduced the file and is the V8 order.

## Goal
`packages/drt/test/probe.test.ts` "an oracle line with no request pending is counted on the run that read it, once" passes at any machine load and still fails when the probe stops counting, or counts twice, an unsolicited line.

## Why
The assertion failed once (expected 1, got 0) in a targeted run at load 6, and passed 3 of 3 alone and in two full checks: it observes the count after a time window, not after the unsolicited line was read (T23).

## Findings addressed
- T23: closed in full.

## Decision
- D-01: a bound or wait is on a hang, never a way to hide a wrong result (T-TRK-02's pitfall). No new decision.

## Read first
- `packages/drt/test/probe.test.ts` (the case and the fake oracle it uses); `packages/drt/src/probe.ts` (where an unsolicited line is read and counted).

## Deliverables
- `packages/drt/test/probe.test.ts`: the fake oracle emits the unsolicited line, then signals through an explicit event or barrier (a promise the fake resolves when the line has been written and the probe's reader has consumed it, e.g. by sending a following request whose reply is ordered after the line); the test awaits that, with no `setTimeout`/sleep window, then asserts the count is exactly 1 on the run that read it and 0 on the next run. A hang is bounded by the vitest per-test timeout only.

## Instructions
1. Reproduce the old flake if possible (run the case under `nice`-loaded parallel work; report what was seen). 2. Replace the wait. 3. Run the case 30 times in a row (`--repeat` or a loop) and report the exit codes. 4. Mutations in `probe.ts` (do not commit): do not count the line; count it twice; attribute it to the next run: each fails the case.

## Tests replaced (deleted / moved)
- **New:** none (one case rewritten). **Kept unchanged:** the other 15 probe cases.

## Acceptance criteria
- [ ] `pnpm vitest run packages/drt/test/probe.test.ts` exit 0, and 30 consecutive runs of the case exit 0
- [ ] `rg -n "setTimeout|sleep" packages/drt/test/probe.test.ts` shows no timing window in the case
- [ ] Three mutations killed
- [ ] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Do not raise a timeout to hide the flake (T-TRK-02/T-TRK-22). A new process-spawning test goes in SPAWNING_TESTS; this one uses the fake oracle and should not need it.

## Out of scope
- The smt replay-inputs solver timeout (T-TRK-22).


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
