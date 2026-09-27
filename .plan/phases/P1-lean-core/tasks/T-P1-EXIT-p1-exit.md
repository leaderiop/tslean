---
id: T-P1-EXIT
title: "P1 exit: gates, report, ADRs Accepted"
phase: P1
lane: lean
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-27T07:24Z
size: S
priority: normal
depends_on: [T-P1-05, T-P1-06, T-P1-08, T-P1-10, T-P1-11, T-P1-12, T-M0-EXIT]
human_gate: null
touches:
  - ".plan/reports/P1-exit.md"
  - "spec/decisions/007-*.md"
  - "spec/decisions/008-*.md"
  - "spec/decisions/009-*.md"
  - "spec/decisions/011-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-S5, TSL-S7, TSL-E4]
adrs: [ADR-EL-007, ADR-EL-008, ADR-EL-009, ADR-EL-011]
evidence: []
ccr: CCR-EL-117
---

# T-P1-EXIT — P1 exit: gates, report, ADRs Accepted

> **Status:** `todo` · **Size:** S · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-05](T-P1-05-number-justification.md), [T-P1-06](T-P1-06-jsstring.md), [T-P1-08](T-P1-08-map-set-math-object.md), [T-P1-10](T-P1-10-fixpoint-reasoning.md), [T-P1-11](T-P1-11-lean-canary.md), [T-P1-12](T-P1-12-p1-normative.md), [T-M0-EXIT](../../M0-stabilize/tasks/T-M0-EXIT-m0-exit.md)
> **Unblocks:** [T-P2-EXIT](../../P2-translator/tasks/T-P2-EXIT-p2-exit.md), [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

P1 gates are measured and pass, and ADR-EL-007/007/008/010 are Accepted.

## Why

PROTOCOL §13.

## Read first

- [KPI-GATES › P1 exit](../../../KPI-GATES.md)

## Deliverables

- `reports/P1-exit.md`
- ADR flips + a CCR row

## Instructions

1. Include the list of experimental Lean features used (TSL-E4) and the grid sizes.

## Acceptance criteria

- [x] every hard P1 row ✅ (rows 1–5 green at `515400c`; soft row 3b recorded; soft row 6 missed → T-P1-13)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- ADR-EL-010 (loops) flips at P2, not here.

## Out of scope

- P2

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T07:30Z · omp-lean-p1-06 · in-progress -> review
- Did: measured every P1 gate row at one SHA (`515400c`): row 1 `lake build TsLean TsLean.Tests`
  green (23 jobs; steps 50–51), row 2 grids `--check` exit 0 with 11269 guards (Num 6364,
  String 4015, NumBoundary 363, Collections 267, Array 260) + `boundary-grid.json` up to date and
  `TsLean.Tests` green (100 % Node agreement), row 3 `check-lean-axioms.mjs TsLean` clean
  (26 files, 661 declarations), row 4 `lake build TsLean.Examples` green with 5 modules /
  78 declarations clean and ≥ 3 facade theorems (Loop/EarlyReturn/Throw; the `partial_fixpoint`
  while-loop demonstrated by `Examples/While.lean` via the T-P1-10 measure pattern), row 5
  TSL-E4: `mvcgen` occurs only inside `TsLean.Spec` (10 occurrences) with check-step 52 banning
  it in examples. Soft row 3b (baselines) recorded in the report; soft row 6 (canary) measured
  honestly as missed: the script runs (`deprecation warnings 0`) but its RC build fails on
  `invalid toolchain name: 'leanprover/lean4'` — remediation task **T-P1-13** created
  (`.plan/phases/P1-lean-core/tasks/T-P1-13-lean-canary-toolchain.md`, todo, S) and registered in
  TRACKER. Flipped ADR-EL-007/008/009/011 Proposed → Accepted (status headers, decision registry,
  each citing CCR-EL-117 in its Change header); ADR-EL-010 stays Proposed for T-P2-EXIT per the
  catalogue and the task pitfall. Registered CCR-EL-117 at `spec/README.md` revision 1.121
  (Change History prepend, Narrative: gates at one SHA, ADR flips on the T-P1-12 normative
  binding + T-P1-04/05/06/08/09/10 deliverables, the canary residual). Wrote
  `.plan/reports/P1-exit.md` per the PHASE-EXIT-REPORT template (gate table, ADR table, tasks,
  evidence, risks update for R-1/R-6, honest residuals, CCR headline).
- Acceptance:
  - "every hard P1 row ✅": rows 1–5 measured green at `515400c`, commands and outputs in
    `.plan/reports/P1-exit.md` §1; `pnpm check` exit 0 on the branch (final state).
  - "`pnpm check` exits 0 on the branch, PROTOCOL §7 DoD": `pnpm check` exit 0;
    `node scripts/check-registries.mjs` → "5 registries OK", `node spec/scripts/check-links.mjs`
    → "148 active links OK", `node spec/scripts/check-ccr.mjs` → "116 registered, 116 cited,
    coverage OK" (all exit 0); `node scripts/check-plan.mjs` exit 0; ADR flip evidence per the
    catalogue's normative-layer rule (T-P1-12 landed); new behaviour (exit report) is a document,
    the gates themselves re-run as its evidence; no files outside `touches` + the two protocol
    sanctioned additions (the created T-P1-13 task file, the TRACKER row); deterministic outputs:
    grids `--check` exit 0 (byte-identical regeneration) at the measurement SHA.
- Evidence: branch `tsl/T-P1-EXIT-p1-exit`; measurement SHA `515400c`; commits `883968e`
  (ADRs + report + T-P1-13 + TRACKER) and the review flip; `.plan/reports/P1-exit.md`.
- Deviations: Main's note suggested revision 1.120 for the CCR row, but 1.120 was already
  consumed by the merged T-M0-EXIT (CCR-EL-115); registered at the next free revision 1.121.
  Gate row 4's parenthetical coverage (a `partial_fixpoint` while-loop example through the WP
  facade) is not fully met — recorded as a residual with the P2 follow-on point; the hard target
  (≥ 3 facade theorems) passes.
- Open: T-P1-13 (canary RC build fix, soft row 6); the facade while-example point rides T-P2-05.
- Next: reviewer (Main) re-runs the gate commands from a clean checkout of the branch; on
  approval merge with §9.3 and close P1.
