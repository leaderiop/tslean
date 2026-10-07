---
id: T-TRK-22
title: "The smt replay-inputs NaN-counterexample test bounds its solver per test, so Z3 `unknown` at high load cannot flake it and a real `unknown` is still a failure"
phase: TRK
lane: smt
status: claimed
owner: T-TRK-22-impl
claimed_at: 2026-10-07T13:27:15Z
size: S
priority: normal
depends_on: [T-TRK-06, T-RUN-05]
human_gate: null
touches:
  - "packages/smt/test/replay-inputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T21]
fulfils: []
relates: [T-TRK-02, T-TRK-06, T-RUN-05]
---

# T-TRK-22 — The NaN-counterexample test's solver bound

> **Filed 2026-10-05 under PROTOCOL §6.5.** T-TRK-06 (done) fixed only the vitest per-test timeouts of the `gherkin` project; T-TRK-02 raised `unit` and `spawning`. Neither touches the solver's own `timeoutMs`. `depends_on: [T-RUN-05]` is the V8 order on `replay-inputs.test.ts`.

## Goal
`packages/smt/test/replay-inputs.test.ts` ("a * a + b * b + 1 with only ensures __result > 0: the NaN counterexample is REFUTED") passes at machine load of about 180, and still fails when the solver truly cannot decide.

## Why
`refute(...)` in that file solves with the default `timeoutMs` of 5000 ms (`packages/smt/src/solve.ts:206`; `reify.ts:620` for re-solves). At load about 180 Z3 returns `unknown` inside that bound, the verdict is not `REFUTED`, and the test fails, although the per-test vitest timeout is 60 s and is never reached. The failure passes when re-run alone: a load flake (T21).

## Findings addressed
- T21 (new): closed in full.

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result (T-TRK-02's pitfall stays). No new decision.

## Read first
- `packages/smt/test/replay-inputs.test.ts` (`refute` helper and the test at :94), `packages/smt/src/solve.ts` (`timeoutMs`), `packages/smt/src/reify.ts:620-660`.
- T-TRK-02's handoff on load-bound timeouts; T-RUN-05's text (it also edits this file).

## Deliverables
- `packages/smt/test/replay-inputs.test.ts`: the `refute` helper passes an explicit, generous `timeoutMs` (justified in a comment by the measured solve time at idle and the load at which 5000 ms failed; 30_000 unless the measurement says otherwise) for every test in the file, or this test only, and the vitest per-test timeout stays above it. No retry-on-`unknown` loop: an `unknown` that persists at the generous bound must still fail the test (the assertion on `evidence.verdict` stays; if a retry is chosen instead it retries ONCE with a larger bound and asserts that the second `unknown` fails).
- The handoff records: idle solve time (3 runs), the load average when it was measured, and one run at load of at least 100 if the machine allows (otherwise a stated simulation: the bound set to 1 ms must make the test fail with `unknown`, proving a real `unknown` is not masked).

## Interface
Test-only; no `packages/smt/src` change.

## Instructions
1. Time the test at idle; record `uptime`.
2. Add the explicit bound; run the file 5 times.
3. Mutation: set the bound to 1 ms (the test must fail with a non-REFUTED verdict, not pass); remove the bound (back to 5000 ms, behaviour unchanged at idle).

## Tests replaced (deleted / moved)
- **New:** none. **Deleted:** none. **Kept:** every assertion of the file, unchanged.

## Acceptance criteria
- [ ] `pnpm vitest run packages/smt/test/replay-inputs.test.ts` exit 0 (cite the exit code and `uptime`).
- [ ] With `timeoutMs: 1` the NaN test exits non-zero (a real `unknown` is not masked).
- [ ] `node scripts/check-plan.mjs` exit 0.

## Out of scope
- Changing the solver default in `packages/smt/src`; other smt test files (list any that show the same flake in the handoff and file them).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
