---
id: T-P6-167
title: "The heavy-run queue admits two suites beside a live full check"
phase: P6
lane: process
status: in-progress
owner: wf155-impl-T-P6-167
claimed_at: 2026-12-25T00:57Z
size: S
priority: critical-path
depends_on: [T-P6-157]
human_gate: null
touches:
  - "scripts/lib/check-slots.mjs"
  - "scripts/heavy.mjs"
  - "scripts/check-steps/README.md"
  - "tests/heavy-queue.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/suite-record.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-167 — The heavy-run queue admits two suites beside a live full check

> **Filed 2026-12-25 by the orchestrator** from the decision of a design panel (three independent designs and a judge, wf_04989376-f67) on how to shorten the wait for package suites.

## Goal
While a full check is live, two package suites may run instead of one. Every other rule of the queue stays.

## Why
- The sentinel (PROTOCOL §9.2) runs a full check almost without a break, so the limit "one suite beside a live full check" is the normal case and package suites run one after the other.
- Measured on 2026-12-25 from about 01:49 to 01:56: in 17 of 17 readings of `node scripts/heavy.mjs --status` the head of the queue was a `packages/front` suite held by "no place beside the live runs (full: 1, suite: 1)". In 15 of them 28 to 66 % of the processor was idle (the guard asks for 25 %), and 27.9 to 39.9 GiB of memory were available (a suite needs 16). Up to three suites waited.
- Suite records since 2026-12-24 15:54Z: 72 runs in 535 min, mean 6.4 min; one suite live 63 % of the time, two or more 10 %.
- Mean wait of 33 suite starts found in logs: 8.4 min, 90th percentile 23.8 min (incomplete sample).
- Memory by the peaks in `scripts/check-steps/README.md`: 20.2 GiB for a full check and 4.2 to 6.4 GiB for each suite, about 33 GiB of 62.
- Selecting tests per diff was studied and rejected: a safe static selection still runs 98.8 % of today's test time, a recorded one 81 to 92 % before its own cost.

## Instructions
1. In `scripts/lib/check-slots.mjs` set `RUN_LIMITS.suiteBesideFull` to 2. `nextInQueue` uses the same constant for the start of a full check, so a full check now starts beside at most two live suites. That is intended; keep one constant.
2. Do not change `full: 1`, `suite: 3`, the order, `--train`, the idle guard (25 % over 20 s), the 40 s pause, the memory bounds or the worker counts.
3. Update the rows of `tests/heavy-queue.test.ts` that state the old limit: the unit rows under "which run is next" and the two process tests under "heavy.mjs: limits and order" (a full check beside live suites; suites beside a full check, including the expected status text `(full: 1, suite: 1)`). Keep a row for each of these:
   - with a full check and one suite live, a second suite starts;
   - with a full check and two suites live, a third suite waits;
   - a full check starts beside two live suites and waits beside three;
   - a waiting full check that does not fit still holds back the suites behind it;
   - nothing passes a waiting train.
   Change `tests/check-slots.test.ts` only if a row there states the limit.
4. Update the texts that state the limit: the header of `scripts/heavy.mjs`, "Limits" in `scripts/check-steps/README.md`, and the heavy-run queue paragraph of PROTOCOL §14.
5. In the README, beside "Limits", record the measurement above and the rule for going back: the orchestrator sets the constant back to 1 if, within the first 6 sentinel runs after the merge, 2 are red from load alone (the failing files pass alone on the same commit).
6. Note in the README that a worktree with an older copy of the script still applies the limit of 1 to its own runs, and that such a run at the head of the queue holds back the runs behind it. This ends when the branch is rebased; it never admits more than two suites beside a full check.

## Acceptance criteria
- [ ] `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts` → exit 0
- [ ] Hand-applied mutants `suiteBesideFull: 1` and `suiteBesideFull: 3` are each killed by a named row
- [ ] One reading of `node scripts/heavy.mjs --status` on the live queue with a full check and two suites live, quoted in the handoff. If that state does not occur during the task, say so and quote the process test instead
- [ ] `grep -rn "one suite beside\|one beside a live full check\|at most one suite is live" scripts .plan/PROTOCOL.md` finds no text that still states the old limit
- [ ] `node scripts/check-plan.mjs` and `npx vitest run tests/check-plan.test.ts` → exit 0
- [ ] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- Any selection of test files, any list of files left out of the pre-merge suites, and any change to PROTOCOL §9.2.
- The rules for load flakes, the worker counts, and which commands may take a suite slot.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
