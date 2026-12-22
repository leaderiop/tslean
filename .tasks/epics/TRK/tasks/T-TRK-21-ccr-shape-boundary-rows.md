---
id: T-TRK-21
title: "Pin the checkCcr shape boundaries: a two-digit and a five-digit CCR are rejected as malformed"
phase: TRK
lane: process
status: done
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
- [x] `pnpm vitest run tests/check-plan.test.ts` passes; the mutations `\d{3}` -> `\d{2,3}` and `\d{3}` -> `\d{3,5}` each fail it (recorded in the handoff)
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge
- [x] `pnpm check` exits 0 (three known failures only)

## Out of scope
- Any change to the CCR rule, the register format or `spec/scripts/check-ccr.mjs`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T21:16Z · wf129-impl-T-TRK-21 · in-progress → review
- Did: `tests/check-plan.test.ts`: two rows in the V1 rejection `it.each`, `CCR-EL-99` and `CCR-EL-12345`. Both passed at once: `checkCcr` is right and `scripts/check-plan.mjs` is unchanged.
- Acceptance:
  - `npx vitest run tests/check-plan.test.ts` → exit 0, 235 passed
  - `node scripts/check-plan.mjs --check-trackers` on `main` after the merge → the merger's (it exited 0 after the claim commit 3c7187690)
  - `pnpm check` exits 0 → deferred to §9 step 5
- Gates (each exit 0): `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs` (769 tasks valid); `node scripts/check-plan.mjs --touches-diff T-TRK-21` (2 paths, all inside); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint`. No package is touched, so there is no package suite to run.
- Tree: 7b8af0cf82efbe8d381a3cc0f5aa65e9d9a38a16 (the test commit, before this entry); base 3c7187690
- Baseline-only: not measured (the implementer runs no full check; no §7 exception applies).
- Probes: 3 hand-applied mutants of the `checkCcr` regex, 3 killed, each reverted:
  - `\d{3}` → `\d{2,3}` → "ccr with two digits" (the only killer)
  - `\d{3}` → `\d{3,5}` → "ccr with five digits", plus the two existing four-digit tests
  - `\d{3}` → `\d{3}(\d{2})?` → "ccr with five digits" (the only killer; shows that the row adds something to the four-digit one)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this branch
- Deviations: 1. Claimed fresh: the task was `todo`, no worktree existed and there were no reviewer findings. 2. `.lake` was not copied into the worktree: nothing here runs Lean.
- Open: none
- Next: eligible for the train (§9.1): the diff matches neither §7 exception.

### 2026-12-22T21:19Z · wf129-rev-T-TRK-21 · review → review (approved, train)
- Verdict: approved (train)
- Did: reviewed the diff against the task: exactly the two rows of *Deliverables*; `scripts/check-plan.mjs` unchanged; both TRACKER files untouched. Rebased onto c9639a925 (a plan commit) without conflict.
- Acceptance:
  - `npx vitest run tests/check-plan.test.ts` → exit 0, 235 passed, before and after the rebase; both named mutations fail it (Probes)
  - `node scripts/check-plan.mjs --check-trackers` on `main` after the merge → the train's
  - `pnpm check` exits 0 → the train's full gate (§9.1); not run here
- Pre-merge gate on the rebased tree, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs` (769 tasks valid); `node scripts/check-plan.mjs --touches-diff T-TRK-21` (2 paths, all inside); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint`; the train-bounce guards (8 files, 312 passed). No package is touched.
- Tree: 60ed95af91efc0b3ba02d01bbeb1fdf818136849 (before this entry); base c9639a925
- Baseline-only: not measured (no full check; the train runs it).
- Probes: 9 hand-applied mutants, 8 killed, 1 survivor, all reverted.
  - `checkCcr` regex: `\d{2,3}` → only "ccr with two digits"; `\d{3}|\d{5}` → only "ccr with five digits"; `\d{3,5}`, `\d{3,}`, `\d+` and no `$` anchor → killed.
  - The message without its value → killed. The two-digit row given the valid `CCR-EL-099` → that row fails.
  - Survivor: no `^` anchor (`XCCR-EL-123` would be accepted). It was there before this task and is outside its digit-window deliverables, so it does not block.
- Regenerated artifacts: unchanged (none listed; R4 has nothing to run)
- Flakes: none
- Evidence: this branch
- Deviations: 1 and 2 accepted (`.lake` held only an empty config directory; nothing in this diff runs Lean).
- Open: the `^` anchor of the CCR shape rule has no killing test; one more row would pin it. Not filed.
- Next: the train ticks the last two acceptance lines.

train: ready

### 2026-12-22T22:13Z · wf129-train-1 · review → done (merge train, PROTOCOL §9.1)
- full gate: train wf129-train-1, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "run-check: all steps passed"; 17521 tests passed, 3 failed (the 3 known `evaluate-decision.differential` tests). Baseline-only: yes. The profile is the one PROTOCOL §14 requires: check-step 68 and the Stryker-starting test files did not run.
- Tree of the gate: ec1a6fa87 (T-TRK-21, T-TRK-20, in that order) on `main` c9639a925, applied without conflict; run once, 1-minute load 12.63 at the start. `main` did not move during the gate. After it, only the two task files changed (these entries). R4: no regenerated artifact listed.
- Flakes: none.
- Open: the `--check-trackers` acceptance line is left unticked because it can only be checked on `main` after the merge; the train runs it there under the lock.
