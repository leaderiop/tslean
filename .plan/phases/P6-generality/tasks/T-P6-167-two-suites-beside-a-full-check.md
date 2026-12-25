---
id: T-P6-167
title: "The heavy-run queue admits two suites beside a live full check"
phase: P6
lane: process
status: done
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
- [x] `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts` → exit 0
- [x] Hand-applied mutants `suiteBesideFull: 1` and `suiteBesideFull: 3` are each killed by a named row
- [x] One reading of `node scripts/heavy.mjs --status` on the live queue with a full check and two suites live, quoted in the handoff. If that state does not occur during the task, say so and quote the process test instead
- [x] `grep -rn "one suite beside\|one beside a live full check\|at most one suite is live" scripts .plan/PROTOCOL.md` finds no text that still states the old limit
- [x] `node scripts/check-plan.mjs` and `npx vitest run tests/check-plan.test.ts` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- Any selection of test files, any list of files left out of the pre-merge suites, and any change to PROTOCOL §9.2.
- The rules for load flakes, the worker counts, and which commands may take a suite slot.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T01:02Z · wf155-impl-T-P6-167 · in-progress → review
- Did: `RUN_LIMITS.suiteBesideFull` 1 → 2 in `scripts/lib/check-slots.mjs` (the only code change; `nextInQueue` uses it for both directions). The limit texts in the header of `scripts/heavy.mjs`, "Limits" of `scripts/check-steps/README.md` and PROTOCOL §14. The README also has the measurement (copied from this task file, not measured again), the rule for going back and the note on older copies. Rows of `tests/heavy-queue.test.ts` updated. `tests/check-slots.test.ts` states no limit and is unchanged.
- Acceptance:
  - `npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts tests/check-plan.test.ts --maxWorkers=3` → exit 0, 3 files, 337 passed (1-minute load 39)
  - mutants `suiteBesideFull: 1` and `suiteBesideFull: 3` → killed, 7 failed rows each (see Probes)
  - live queue: the state "a full check and two suites live" did not occur during the task. In 5 readings of `--status` between 00:56Z and 01:02Z the head was held by `no place beside the live runs (full: 1, suite: 1)`; the waiting runs use copies from before this change. The process test stands instead: "beside a live full check two suites run and a third waits; …" reads `--status` with 3 slots taken and expects `no place beside the live runs (full: 1, suite: 2)`
  - `grep -rn "one suite beside\|one beside a live full check\|at most one suite is live" scripts .plan/PROTOCOL.md` → exit 1, no hit
  - `node scripts/check-plan.mjs` → exit 0; `tests/check-plan.test.ts` → exit 0 (in the run above)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-167` → 0 (6 paths, all inside); the ten static steps of §9.2 rule 3 → exit 3 (its pass). No generator reads a changed file; no package, spec or Lean file changed
- Tree: 910b59bd7ba5c2c6dd011dc99bdf653607a76b72 at d50163814 (code commit; this entry follows); base dce316f58
- Baseline-only: no full check run
- Probes: 4 mutants, 4 killed, 0 survivors
  - `suiteBesideFull: 1` → "one full check, three suites, two suites beside a live full check", "a full check starts beside two live suites and waits beside three" and 5 more
  - `suiteBesideFull: 3` → the same 7 rows
  - a waiting full check no longer holds back the suites behind it → "suites do not pass a full check that waits for suites, …"
  - a suite passes a waiting train → "a suite passes a second full check while the first one runs, and never a waiting train" and the process test
- Regenerated artifacts: none
- Flakes: none
- Evidence: this entry; branch tsl/T-P6-167-two-suites-beside-full
- Deviations: (1) with the limits 3 and 2 a full check that does not fit means three live suites, so a suite behind it has no place either, and the hold-back rule cannot be seen with the real limits. Its row therefore also calls `nextInQueue` with a suite limit of 4. (2) Two rows outside the listed ones changed: the gate test needs three live suites to block a full check, and the worker test now counts a full check and two suites (16 of 24 workers; worker counts unchanged)
- Open: none
- Next: the orchestrator watches the first 6 sentinel runs after the merge (README, "Going back"). Runs that already wait keep the old limit until they end, so the effect starts with rebased branches

### 2026-12-25T01:32Z · wf155-rev-T-P6-167 · review → done
- Verdict: approved, after one test row the reviewer repaired (§9.2 rule 2). No defect in the code
- Did: `tests/suite-record.test.ts`, "a run that waited looks again when it is admitted". The row needed the old limit to keep the second of two equal suites waiting, and the implementer did not run this file. With the limit 2 it failed in 5 of 6 whole-file runs and in 6 of 8 runs alone; with the limit set back to 1, in 0 of 8. One suite place is now taken by a slot of the test itself. The file was added to `touches` on `main` first (f0a41aefa, §6 step 3)
- Acceptance (final tree):
  - `npx vitest run tests/{heavy-queue,check-slots,suite-record,check-plan,load-flakes,run-check-known-failures,run-check,step-record,test-time-budget,check-step-10-adapter,check-step-10-plan-lint}.test.ts --maxWorkers=4` → exit 0, 11 files, 701 passed (load 39)
  - mutants `suiteBesideFull: 1` and `: 3` → 7 failed rows each in `tests/heavy-queue.test.ts`
  - live queue: read again at 01:03Z and 01:11Z, still "(full: 1, suite: 1)" at the head (the waiting runs use older copies); the process test stands for it
  - the `grep` for the old texts → exit 1, no hit
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-167` → exit 0, 7 paths
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Pre-merge gate (§9.2 rule 3): no package touched, so no package suite; the ten static steps → exit 3 (its pass); the 8 named test files of the wave → exit 0, 312 passed; `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0
- Tree: 622076ffa7aa9b761aa77af0a8f08ae49948de73 at 129b47697 (this entry follows); base 3ff1565f4
- Baseline-only: no full check run
- Probes: 12 mutants of `RUN_LIMITS` and `nextInQueue` (the limit 1 and 3; a full check starts beside fewer, up to 3 or any number of suites; suite bound off by one; suite limit always 3, always 2; no hold-back by a waiting full check; a train that can be passed; a second full check that cannot be passed; two full checks), 12 killed by "which run is next". Repaired row: "admission does not look for a record again" and the limit 1 → killed; the limit 3 can pass it and is killed by the rows above. Reviewer sampled 50 (policy 2026-11-30) of the repaired row: 50 passed at load 50
- Regenerated artifacts: none
- Flakes: "many waiters that find the same free place never admit more than the limit" (row not changed by this task): in 50 runs, 8 at a time, 9 failed on the branch and 10 with the limit of `main`, at load 60 to 90, always with a peak of 2 where 3 is expected, never above the limit. It passed in every run of the whole file. The other rows of "limits and order" and "the admission gate": 50 of 50
- Deviations: (1) to (2) of the implementer accepted: the row with a suite limit of 4 is the only one that shows the hold-back rule (its mutant is killed there), and the two extra rows follow from the limit
- Open: the flake above is older than this task; its `toBe(3)` needs three starts to overlap within 0.15 s
- Next: whoever sets the constant back to 1 (README, "Going back") also reverts the rows of `tests/heavy-queue.test.ts` and the taken slot in `tests/suite-record.test.ts`

### 2026-12-25T06:38Z · orchestrator · the limit goes back to 1 (README, "Going back")
- 2 of the first 5 sentinel runs with the new limit were red from load alone: 164b6bb4e (check-step 71) and 5c89d7143 (check-step 14); each step passed alone on the same commit.
- Did: 94a7c75fd and 2f8ebc6a5 reverted in code, tests and texts; the README records the trial. Both causes were repaired on main (62bd1a1b7, 407ba9733).
