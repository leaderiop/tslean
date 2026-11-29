---
id: T-CLAIM-EXIT
title: "Close CLAIM: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: CLAIM
lane: process
status: in-progress
owner: wf4-impl-T-CLAIM-EXIT
claimed_at: 2026-11-29T18:42:16Z
size: S
priority: normal
depends_on: [T-CLAIM-01, T-CLAIM-02, T-CLAIM-03, T-CLAIM-04, T-CLAIM-05, T-CLAIM-06, T-CLAIM-07, T-CLAIM-08, T-CLAIM-09, T-CLAIM-10]
human_gate: null
touches:
  - ".tasks/reports/CLAIM-exit.md"
  - ".plan/GLOSSARY.md"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
decision: [D-08, D-10]
findings: []
fulfils: []
relates: [T-PS-07]
---

# T-CLAIM-EXIT — Close CLAIM: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every CLAIM task is `done`. `.tasks/reports/CLAIM-exit.md` records the measurement of D-08 §Verification, as re-homed by D-10 §8, together with the deletion check, the test-replacement check and the T-PS-07 fulfilment. The epic's terms are appended to `.plan/GLOSSARY.md`.

## Why
D-01 §6: each epic exit shows with commands that the judgement really has one owner and that the reports carry all five levels, rather than trusting the handoffs.

## Findings addressed
- None directly. This task re-verifies that C08.1–C08.7 are closed; every closing task must be `done` (`.tasks/TRACKER.md` §5).

## Decision
- D-01 §6; D-08 §Verification; D-10 §8 (the single `ALLOWED_AXIOMS`, one `smt-analyze/3` bump).

## Read first
- `.tasks/decisions/D-08-claim-levels.md` §Verification, and `.tasks/epics/CLAIM/README.md` "Exit gate".
- The handoff logs of T-CLAIM-01…05, and of T-PS-07 (closed as delivered by T-CLAIM-05).
- `.plan/GLOSSARY.md` (format), which already has PROVEN, BOUNDED(N), TESTED(K, seed), REFUTED and ASSUMED rows. Extend them; do not duplicate.

## Deliverables
- **`.tasks/reports/CLAIM-exit.md`:** one section per check below, each with its command, output (trimmed) and pass/fail.
- **`.plan/GLOSSARY.md`:**
  - **new rows:**
    - **Claim level judgement:** `claims.ts`, the only producer of level words.
    - **Combined claims report:** `tsl-claims/0`, `ts-lean report`.
    - **Stale evidence:** a module hash mismatch; never a claim.
    - **Contradiction:** REFUTED beside PROVEN or BOUNDED for one property.
    - **`fidelity-refuted`:** the boundary.
  - **edited rows:** TESTED(K, seed) gains "K = agreeing cases", and ASSUMED gains "each register entry".

## Instructions
1. **Confirm every task is done.** `node .tasks/tracker.mjs` (after T-TRK-01, `node scripts/check-plan.mjs`) shows T-CLAIM-01…05 `done` and C08.* closed; T-PS-07 is `done` in `.plan`, and T-PS-09 and T-P6-03a/b/c are unblocked.
2. **Run and record each check:**
   - **One list:** `rg -n '"Quot.sound"' packages/*/src` → exactly one TypeScript definition, in the toolchain module (`packages/cli/src/lean/kernel-audit.ts`; it stays there, since H-13 was rejected by D-12).
   - **Producers:** `rg -nE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` → nothing.
   - **One producer of level words:** `rg -nE '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src --glob '!claims.ts'` → nothing.
   - **Deletion check:**
     - `rg -n 'function aggregateVerdict|type Verdict =|ReplayVerdict|ALLOWED_AXIOMS: ReadonlySet|PROVEN with a disallowed axiom|t\.axioms\.every' packages/*/src` → nothing;
     - `rg -n 'tsl-report/0|smt-analyze/2|tsl-drt-report/0' packages/*/src` → only the refusal messages.
   - **Tests:**
     - `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/report.test.ts` → pass;
     - `claims.test.ts` covers every level and non-claim, and the T-PS-21 table;
     - `analyze.test.ts` has no `describe("aggregateVerdict")`.
   - **The gate:**
     - `node scripts/check-report-claims.mjs` → exit 0 on the corpus (time recorded);
     - a tampered copy (`sorryAx` in a PROVEN theorem) → exit 1;
     - a REFUTED without a replay record → exit 1;
     - step 90 is green in `pnpm check`.
   - **Corpus content:** `jq '.summary'` of the corpus's `tsl-claims/0` shows TESTED(K, seed) for every declaration DRT ran, a BOUNDED, REFUTED or unknown headline per analyzed function, PROVEN theorems and ASSUMED entries.
   - **T-PS-07:** its three acceptance lines re-run verbatim, with results.
3. **Add the glossary rows.**
4. **Write the report,** then run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** none (verification only).
- **Deleted:** none.
- **Kept unchanged (regression guards):** everything the CLAIM tasks left.

## Acceptance criteria
- [ ] `.tasks/reports/CLAIM-exit.md` exists, with every check of Instructions step 2 recorded as pass (command + output).
- [ ] `.plan/GLOSSARY.md` has the new and extended rows.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0, and every C08.* finding shows `closed`.

## Pitfalls
- **Fix nothing here.** A failing check reopens the owning task (PROTOCOL §9); record it and set this task `blocked`.

## Out of scope
- Any code change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-CLAIM-EXIT-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.
