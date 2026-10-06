---
id: T-TRK-23
title: "The probe test for an unsolicited oracle line awaits an explicit event instead of a time window, and a real regression still fails it"
phase: TRK
lane: drt
status: done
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
- [x] `pnpm vitest run packages/drt/test/probe.test.ts` exit 0, and 30 consecutive runs of the case exit 0
- [x] `rg -n "setTimeout|sleep" packages/drt/test/probe.test.ts` shows no timing window in the case
- [x] Three mutations killed
- [x] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Do not raise a timeout to hide the flake (T-TRK-02/T-TRK-22). A new process-spawning test goes in SPAWNING_TESTS; this one uses the fake oracle and should not need it.

## Out of scope
- The smt replay-inputs solver timeout (T-TRK-22).


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-06T04:20Z · impl-T-TRK-23 · claimed → review
- Did: `packages/drt/test/probe.test.ts` only. Root cause: the fake oracle wrote the answer and the unsolicited line as two `write` calls; under load the probe could read them as two chunks, resolve the run on the first, and count the stray line on the NEXT run (expected 1, got 0). The fake now writes all lines of one reply in a single `write` (one chunk, read by the probe's single `data` handler before the run resolves). The case itself is unchanged: no timer, no sleep, no raised timeout; a hang is bounded by the per-test vitest timeout only.
- Acceptance: `pnpm vitest run packages/drt/test/probe.test.ts` exit 0 (25 passed); 30 consecutive `-t "no request pending"` runs all exit 0 (load 60 to 65); `rg -n "setTimeout|sleep" packages/drt/test/probe.test.ts` matches only lines 28-35, the fixture functions of OTHER cases (leakyTimer, lateTimer, ...); none in the case or the fake oracle; three mutations killed; `node scripts/check-plan.mjs` exit 0; typecheck:packages 0; check-front-hygiene 0; gen-corpus-lean, gen-tsir-goldens, gen-loop-examples, gen-lean-grids, gen-lean-tokens `--check` all 0; `pnpm vitest run packages/drt` 0 (260), `packages/smt` 0 (229), `packages/cli` 0 (561). Full `pnpm check` not run: the diff touches no gate-triggering path.
- Tree: see `git rev-parse HEAD^{tree}` of the review commit; base 6a81b582.
- Baseline-only: no
- Probes: in packages/drt/src/probe.ts (reverted): not counted (strays * 0) killed (expected 0 to be 1); counted twice (2 *) killed (expected 2 to be 1); attributed to the next run (one-run lag) killed (expected 0 to be 1). Survivors: none.
- Regenerated artifacts: unchanged (no DRT report moved; nothing regenerated).
- Flakes: the old flake did not reproduce: 20 runs of the case before the change and 30 after, at load 60 to 68, all passed. The mechanism is argued from run.ts (answer then stray line handled per `data` chunk) and probe.ts (`strays` read when the run resolves), not observed.
- Evidence: commit on branch tsl/T-TRK-23-probe-unsolicited-deterministic.
- Deviations: 1. The task suggests a promise/barrier or a following request; the single-write ordering guarantee is used instead, since the probe exposes no hook for a test-side barrier and a following request would legitimately attribute a late line to that next run. Accepted by the implementer; reviewer to confirm.
- Open: none
- Next: none

### 2026-10-06T04:30Z · reviewer-T-TRK-23 · review → done
- Verdict: approved. Diff is one test file plus task file; main unchanged since the claim (6a81b582), no rebase needed.
- Mechanism confirmed real: on the old two-write shape (answer, then the stray line from a setTimeout of 400 ms or 3000 ms) the unchanged test body fails `expected +0 to be 1`; with 0 ms (setImmediate-like) or 30 ms it still passes, because the TS side takes longer than that to settle (the run resolves on Promise.all of both sides). The branch's single write passes. Guarantee: one write(2) of a few dozen bytes is atomic (below PIPE_BUF) and arrives in one `data` chunk; OracleProcess handles all lines of a chunk synchronously (stray counted before any promise continuation of the answer), so the stray is counted on the run that read it. A reply larger than PIPE_BUF could in principle split; the fixture is far below. Spec: probe.ts documents late lines as reported by the next run (T-RUN-03), so the test asserts exactly the same-chunk property the implementation guarantees; late attribution stays legitimate and is not asserted.
- Acceptance re-run: case 30/30 pass (load 32 to 33); mutations in probe.ts: not counted, counted twice, one-run lag all killed, no survivors; `rg setTimeout|sleep` matches only other cases' fixtures (lines 28 to 35); drt 260, smt 229, cli 561 pass; five gen-*.mjs --check, typecheck:packages, check-front-hygiene, check-plan exit 0. Full pnpm check not run (no gate-triggering path).
- Gap (not filed): no test where the stray line is genuinely late; the delayed-write reproduction depends on a >=400 ms delay and was not added.
