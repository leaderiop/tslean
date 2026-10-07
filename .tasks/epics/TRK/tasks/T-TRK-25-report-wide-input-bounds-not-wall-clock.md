---
id: T-TRK-25
title: "The report wide-input tests (F6 seeded sweep and recorded()) prove boundedness by operation count or a same-process ratio, not by absolute wall-clock bounds, and still fail on a quadratic or unbounded walk"
phase: TRK
lane: evidence
status: claimed
owner: impl-T-TRK-25
claimed_at: 2026-10-07T13:27Z
size: S
priority: normal
depends_on: [T-TRK-06, T-RUN-05]
human_gate: null
touches:
  - "packages/cli/test/report.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T25]
fulfils: []
relates: [T-TRK-22, T-TRK-23, T-TRK-24, T-CLAIM-05, T-CLAIM-08]
---

# T-TRK-25 — Boundedness of the report's wide-input tests without wall-clock bounds

> **Filed 2026-10-07 under PROTOCOL §6.5**, a sibling of T-TRK-22 and T-TRK-24 (other files, same class: a bound on the machine, not on the code). **Checked first:** T-TRK-22 covers only `packages/smt/test/replay-inputs.test.ts`, T-TRK-24 only `packages/drt/test/tsrunner.test.ts`, T-TRK-23 (done) only `probe.test.ts`, T-TRK-06 (done) only the `gherkin` vitest timeouts; no TRK task touches `packages/cli/test/report.test.ts`, so this is a new task, not an amendment. **Open tasks touching that file:** T-CLAIM-09 and T-CLAIM-10 (CLAIM). T-CLAIM-09 gets `depends_on: [T-TRK-25]` in the filing commit (T-CLAIM-10 already depends on T-CLAIM-09, so the three are ordered, V8); T-CLAIM-05 and T-CLAIM-08 (done) are the authors of the tests. `depends_on: [T-RUN-05]` is kept only as an order against the done task; drop it at claim time if `check-plan` is valid without it.

## Goal
`pnpm vitest run packages/cli/test/report.test.ts` passes at a 1-minute load average of 200 or more, and the F6 wide-input tests still fail when the code under test walks a wide document in quadratic time or does not stop at its bound.

## Why
Two assertions in the F6 group compare elapsed wall-clock time against absolute limits:
- `packages/cli/test/report.test.ts:640`, "seeded wide sweep: 150k-300k elements at every array path ...": `expect(Date.now() - t0, ...).toBeLessThan(10_000)` over about 40 wide mutations.
- `packages/cli/test/report.test.ts:648`, "recorded() is bounded: a 1,000,000-key object is named in a short text, quickly ...": `expect(Date.now() - t0).toBeLessThan(500)`.

Observed failing only under machine load, passing alone (56 passed): "40 wide mutations: expected 18156 to be less than 10000", 12.9 s for the same bound, and 756 to 1080 ms against 500 ms, at load 120 to 300. They flake the full `pnpm check` gate and have already blocked or delayed the merges of T-BLT-09, T-OUT-03 and T-RUN-05 (T-RUN-05 handoff, Review and Gaps). The regression they exist to catch is real (C08.8 family: `recorded` walking a 1,000,000-key value instead of stopping at `MAX_RECORDED_CHARS`; the combiner and the gate being quadratic in array width, T-CLAIM-05 R-wide findings), so the fix is to measure the quantity that regresses (work), not the machine.

## Findings addressed
- T25 (new): closed in full (both assertions).

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result (T-TRK-02's pitfall, restated by T-TRK-22 and T-TRK-24). No new decision.

## Read first
- `packages/cli/test/report.test.ts` F6 group (about :470-660: `kinds`, `set`, `WIDE`, the sweep at :610-640, the `recorded()` test at :643), `packages/cli/src/claims.ts` (`recorded` at :391, `RecordedStop`, `MAX_RECORDED_CHARS`, `MAX_DOCUMENT_ARRAY`, `combineClaims`, `claimInvariants`), `scripts/check-report-claims.mjs` (`checkClaims`).
- T-TRK-22 / T-TRK-24 (event-driven or scaled fixes over window widening); T-RUN-05 handoff, Review and Gaps (the three failure readings).

## Deliverables
- `packages/cli/test/report.test.ts`: remove both absolute `Date.now()` bounds. Replace each with a check that cannot move with machine load, chosen per test from, in order of preference:
  1. an **operation count**: wrap the wide value in a counting `Proxy` (or a counting getter) and assert the number of element or key reads is at most a stated constant (for `recorded` of the 1,000,000-key object: reads bounded by `MAX_RECORDED_CHARS`, not by the key count; for the sweep: reads per wide array bounded by `MAX_DOCUMENT_ARRAY` plus a small constant, or no more than a constant multiple of the width), or
  2. a **same-process ratio**: time the same operation on width N and on 4N (or against a trivial baseline walk of the same value in the same process, taking the median of 3 to 5 runs after one warm-up) and assert the ratio is below a bound well under the quadratic ratio and well above linear noise (state the numbers and why in a comment), or
  3. only if neither fits a case: a bound scaled by a calibration loop run at the start of the test (a fixed amount of busy work timed in the same process, the limit being a stated multiple of it) and never below the old absolute value.
  A bare widening of 10_000 or 500 is not accepted: it moves the flake to a higher load.
- The functional assertions stay as they are (`n > 20`, text length at most `MAX_RECORDED_CHARS` plus the marker, ends with the truncation marker, the unchanged short-value cases, the gate's `...[truncated]` check).
- The handoff lists each assertion changed, the chosen technique and the constants with their justification, and the idle and loaded measurements.

## Interface
Test-only; no `packages/cli/src` and no `scripts/` change (if a counting hook needs a source seam, stop and amend under PROTOCOL §6.3 instead of adding one; a test-only seam is forbidden by the `test-seam` hygiene rule).

## Instructions
1. Run `pnpm vitest run packages/cli/test/report.test.ts` 3 times at idle; record `uptime` and the elapsed time of the two assertions (temporarily log them, do not commit the log).
2. Apply the change; run the file 5 times at idle.
3. **Mutation (must fail the matching test; revert after each):** (a) in `claims.ts` `recorded`, remove the early stop (`put` never throws `RecordedStop`) so the walk covers all 1,000,000 keys; (b) make a combiner or gate pass over a wide array quadratic (for example call `arr.indexOf(x)` or `includes` per element, or re-walk the array per element) at the width the sweep uses. Each mutation must turn the affected test red under the new check, at idle. Cite the failing test names and messages. If a mutation passes, the check is too loose: tighten it.
4. **Load run:** induce load with busy-loop children YOU start (for example `node -e 'for(;;);'`, a few per core, until the 1-minute load average is at least 100 if the machine allows; kill them by pid, never `pkill`, never by pattern) and run the file 3 times; all must pass with the new checks. Re-run the two mutations once under load and show they still fail.

## Tests replaced (deleted / moved)
- **New:** none (the two cases are rewritten in place). **Deleted:** none. **Kept:** every other case of the file and every functional assertion of the two cases, unchanged.

## Acceptance criteria
- [ ] `pnpm vitest run packages/cli/test/report.test.ts` exit 0 at idle, 5 of 5 (cite `uptime` and the pass count).
- [ ] The same command exits 0, 3 of 3, at a 1-minute load average of at least 100 (cite `uptime` before and after; if the machine cannot reach it, say so and cite the highest reached).
- [ ] `rg -n "Date.now\(\) - t0" packages/cli/test/report.test.ts` shows no absolute `toBeLessThan(10_000)` or `toBeLessThan(500)` (a ratio or calibrated bound may remain, justified in a comment).
- [ ] Mutation (a) and mutation (b) each exit non-zero on the F6 cases, at idle and under load (cite names).
- [ ] `node scripts/check-plan.mjs` exit 0.

## Pitfalls
- A ratio of two timings is itself noisy at very small durations: warm up, take medians, and keep the operation large enough (the 1,000,000-key and 150k to 300k-element sizes) that the baseline is not sub-millisecond.
- A counting `Proxy` around a 1,000,000-key object must not itself allocate per key beyond what the test needs; build the object once and count only traps.
- `report.test.ts` is in `SPAWNING_TESTS` (`vitest.config.ts:46`); do not move it.
- Do not kill by pattern; kill only the pids the test run started.

## Out of scope
- `packages/cli/src/claims.ts` behaviour and `MAX_*` constants, other test files (list any other wall-clock assertion found by `rg -n "toBeLessThan\(" packages/*/test` that failed under load in the handoff and file it), the vitest per-test timeouts.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
