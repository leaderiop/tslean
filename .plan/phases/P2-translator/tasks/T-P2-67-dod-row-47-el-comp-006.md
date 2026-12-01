---
id: T-P2-67
title: "DoD merge-gate 47 names EL-COMP-006 §4 as the fourth specification source of the built-in id gate"
phase: P2
lane: process
status: done
owner: wf29-impl-T-P2-67
claimed_at: "2026-12-01T10:30:12Z"
size: S
priority: normal
depends_on: [T-P2-26, T-P2-16, T-TRK-40]
human_gate: null
touches:
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-272
---

# T-P2-67 — DoD merge-gate 47 names EL-COMP-006 §4

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Found by:** the review of T-P2-26 (wf19-rev-T-P2-26, 2026-12-01), from the implementer's deviation note; filed by wf19-rev-T-P2-26.

## Goal

Row 47 of `spec/process/definitions-of-done.md` (the built-in id gate, `scripts/check-builtin-ids.mjs`, check-step 83) lists the specification sources of rule (b) `form-id` as EL-COMP-014 §6.3, EL-COMP-015 and EL-COMP-012 §6. Since T-P2-26 (CCR-EL-265) the gate also reads EL-COMP-006 §4 (the `Number.isInteger` / `isFinite` / `isNaN` call forms). Row 47 names all four sources, as `scripts/check-builtin-ids.mjs` `SPEC_SOURCES` and `.plan/CONVENTIONS.md` already do.

## Why

T-P2-26 could not edit the file: in-progress T-P2-16 and T-TRK-40 list it in their touches (PROTOCOL §3.4). A merge-gate row that names fewer sources than the gate reads misleads anyone who adds a call form.

## Read first
- `scripts/check-builtin-ids.mjs` (`SPEC_SOURCES`, the rule (b) doc comment)
- `spec/process/definitions-of-done.md` row 47
- `spec/README.md` Change History entry CCR-EL-265

## Deliverables
- `spec/process/definitions-of-done.md`: row 47 names EL-COMP-006 §4 beside the other three sources; Change History entry citing the new CCR.
- `spec/README.md`: the CCR entry (append-only Change History cell, PROTOCOL §8).

## Instructions
1. Reserve a CCR-EL number at claim (§8).
2. Edit row 47 (one clause) and the document's Change History; prepend the CCR entry to `spec/README.md`.

## Acceptance criteria
- [x] row 47 names EL-COMP-006 §4 — `grep -n '^| 47 ' spec/process/definitions-of-done.md` → the row names EL-COMP-014 §6.3, EL-COMP-015, EL-COMP-012 §6 and EL-COMP-006 §4
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] check-step 11-dod-table exits 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Row 47 is long: change only the source list, keep the rest of the row byte-identical.

## Out of scope
- Any change to `scripts/check-builtin-ids.mjs` or to the specifications it reads (T-P2-26 did that).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T10:45Z · wf29-impl-T-P2-67 · in-progress → review
- Did: `spec/process/definitions-of-done.md` row 47: the rule (b) source list now reads "EL-COMP-014 §6.3, EL-COMP-015, EL-COMP-012 §6 or EL-COMP-006 §4" (one clause; the rest of the row byte-identical, `git diff --word-diff` shows only that insertion); Revision 1.111 → 1.112 with a Change History entry citing CCR-EL-272. `spec/README.md`: Revision 1.268 → 1.269, CCR-EL-272 entry prepended to the Change History cell. CCR-EL-272 reserved in the claim commit 8f7509e9.
- Acceptance: `grep -n '^| 47 ' spec/process/definitions-of-done.md` → row names EL-COMP-014 §6.3, EL-COMP-015, EL-COMP-012 §6 and EL-COMP-006 §4 · `node spec/scripts/check-registries.mjs` exit 0 · `node spec/scripts/check-links.mjs` exit 0 · `node spec/scripts/check-ccr.mjs` exit 0 (265 registered, 265 cited) · check-step 11-dod-table (node -e import/run form) exit 0 ("45 merge-gate rows and 32 check-step modules agree") · `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches only spec/ and the task file).
- Cheap gates: `pnpm typecheck:packages` exit 0 · `node scripts/check-front-hygiene.mjs` exit 0 · `node scripts/check-plan.mjs` exit 0 (585 tasks valid, warnings only: active-touch overlaps on the append-only `spec/README.md` cell and 008 table) · `npx vitest run tests/check-dod-table.test.ts tests/spec-gate.test.ts tests/check-builtin-ids.test.ts` 3 files, 43 tests passed · check-step 83-builtin-ids exit 0 · no generator output can change (spec text only).
- Pre-review gate: no `packages/*` in the diff (no package suite); check-steps whose input changed: 11-dod-table exit 0, 83-builtin-ids exit 0 (it reads EL-COMP-006, not EL-PROC-02; run as a sanity check).
- Tree: see the branch head; base main e37503fc.
- Baseline-only: n/a (no full run by the implementer, §7).
- Probes: the diff adds no guard, branch, refusal or fallback (documentation only), so §7 implementer mutations are vacuous. Probe: CCR-EL-272 citation in EL-PROC-02's Change History replaced by `CCR-EL-XXX` → `check-ccr` prints `FAIL CCR-EL-272 registered but never cited`; restored. Note: no gate compares row 47's source list with `SPEC_SOURCES` (dropping EL-COMP-006 §4 from the row again would pass every gate); the task does not ask for one.
- Regenerated artifacts: unchanged (none touched).
- Flakes: none.
- Evidence: branch tsl/T-P2-67-dod-row-47-el-comp-006.
- Deviations: none.
- Open: none.
- Next: reviewer runs §9 step 5 (or the merge train §9.1) and ticks the `pnpm check` line.

### 2026-12-01T11:10Z · wf29-rev-T-P2-67 · review → review (approved (train))
- Diff (§9 step 1): `git diff --stat main...HEAD` = the task file, `spec/README.md`, `spec/process/definitions-of-done.md` (all within touches + own task file); tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Row 47: reproduced byte-identity independently (main's row with `EL-COMP-015 or EL-COMP-012 §6,` replaced by `EL-COMP-015, EL-COMP-012 §6 or EL-COMP-006 §4,` equals the branch row: True). Matches `SPEC_SOURCES` in `scripts/check-builtin-ids.mjs` (lines 82-87, four files, 006 §4 heading) and `.plan/CONVENTIONS.md` line 50. EL-PROC-02 rev 1.112 + Change History; `spec/README.md` rev 1.269 + CCR-EL-272 entry prepended. Deliverables met, Out of scope respected, Pitfall respected. Deviations: none claimed, none found.
- Acceptance (re-run, clean branch tree): `grep -n '^| 47 '` → row names all four sources · `check-registries` 0 · `check-links` 0 · `check-ccr` 0 (265 registered, 265 cited) · check-step 11-dod-table (node -e import/run form) 0 · check-step 83-builtin-ids 0 · `pnpm check` exits 0: left to the merge train (§9.1).
- Probes (independent): CCR-EL-272 → CCR-EL-27X in `spec/README.md` → check-ccr FAIL (cited but not registered) · same in EL-PROC-02 line 13 → check-ccr FAIL (registered but never cited) · row 47 source list reverted to three sources → every gate passes (survivor, confirms the implementer's note: no gate compares row 47 with `SPEC_SOURCES`; outside this task's scope, not a defect of the diff) · row number 47 → 147 → 11-dod-table still 0 (the DoD table gate does not key on this row's number; pre-existing, not this task's). All restored, `git status` clean.
- Cheap gates: `pnpm typecheck:packages` 0 · `node scripts/check-front-hygiene.mjs` 0 · `node scripts/check-plan.mjs` 0 · `npx vitest run tests/check-dod-table.test.ts tests/spec-gate.test.ts tests/check-builtin-ids.test.ts` 3 files, 43 passed.
- Pre-merge gate (§9 step 5, rebased tree = main e37503fc + 2 branch commits; rebase was a no-op): no `packages/*` in the diff (no package suite); check-steps whose input changed: 11-dod-table 0, 83-builtin-ids 0. R4: no regenerated artifact listed or changed.
- Solo exception: none (§7 (a)/(b) not matched, not an exit task, priority normal).
- Baseline-only: n/a (no full run by the reviewer; merge train).
- Verdict: approved (train)
train: ready

### 2026-12-01T12:05Z · wf29-train-1 · review → done
- Train: wf29-train-1 (PROTOCOL §9.1), carrying T-P2-67 alone; boarded on main 5a7ed394; cherry-picked cleanly (stack head 65034e78 = this branch before this entry). R4: no regenerated artifact listed or changed. Spec gates on the stack: check-registries, check-links 0, check-ccr 0 (265 registered, 265 cited).
- full gate: train wf29-train-1, `pnpm check` exit 1, baseline-only: yes. 93 steps, 92 ok; vitest 12467 tests, 4 failed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) and `packages/front/test/scale-sweep.test.ts > ... 10,000 interfaces ... within 20 s` (22276 ms vs 20000, a timing budget; load at the end of the run 27.31 28.69 24.59). §11 rule 10: re-run alone once (`npx vitest run packages/front/test/scale-sweep.test.ts -t "10,000 interfaces"`): passed, load 25.78 28.31 24.51. The diff is spec text only and touches no package, so this is a load flake, not caused by the train. Every check-step module, from 49 up included, passed in the same run.
- Main moved during the gate: no (main 5a7ed394 at boarding and at merge).
- Status: done; merged --ff-only by the train.
