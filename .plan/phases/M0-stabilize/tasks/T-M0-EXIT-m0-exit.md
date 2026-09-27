---
id: T-M0-EXIT
title: "M0 exit: baseline KPIs, report, ADR-EL-001 Accepted"
phase: M0
lane: process
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-27T07:02:54Z
size: S
priority: normal
depends_on: [T-M0-03, T-M0-05, T-M0-06, T-M0-07, T-M0-08, T-M0-09, T-M0-10c, T-M0-12, T-M0-14, T-M0-15, T-M0-16, T-M0-11]
human_gate: null
touches:
  - ".plan/reports/M0-exit.md"
  - "spec/decisions/001-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: [TSL-S1, TSL-S6, TSL-C1, TSL-M1, TSL-M2, TSL-M3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-115
---

# T-M0-EXIT — M0 exit: baseline KPIs, report, ADR-EL-001 Accepted

> **Status:** `review` · **Size:** S · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-03](T-M0-03-license.md), [T-M0-05](T-M0-05-fix-ill-typed-fixtures.md), [T-M0-06](T-M0-06-declare-number-assumption.md), [T-M0-07](T-M0-07-fix-utf16-sort.md), [T-M0-08](T-M0-08-audit-object-identity.md), [T-M0-09](T-M0-09-determinism-gate.md), [T-M0-10c](T-M0-10c-adrs-batch-c.md), [T-M0-12](T-M0-12-plan-lint.md), [T-M0-14](T-M0-14-ci-alignment.md), [T-M0-15](T-M0-15-idiom-freeze-ratchet.md), [T-M0-16](T-M0-16-planned-gates.md), [T-M0-11](T-M0-11-workspace-skeleton.md)
> **Unblocks:** [T-P0-EXIT](../../P0-front-end/tasks/T-P0-EXIT-p0-exit.md), [T-P1-EXIT](../../P1-lean-core/tasks/T-P1-EXIT-p1-exit.md), [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

The M0 gate is measured and passed, `reports/M0-exit.md` is written, and ADR-EL-001 (the idiom freeze) is **Accepted**.

## Why

Phase exits are the only place ADR statuses flip (PROTOCOL §13). The baseline numbers here are what later phases are measured against.

## Read first

- [KPI-GATES › Baseline and M0 exit](../../../KPI-GATES.md)
- [templates/PHASE-EXIT-REPORT.md](../../../templates/PHASE-EXIT-REPORT.md)

## Deliverables

- `reports/M0-exit.md` with every gate row measured (command + value + SHA)
- ADR-EL-001 status → Accepted in the file and in `index.yaml`
- a CCR row

## Instructions

1. Re-measure every baseline KPI at the current `main` SHA (census, fixture typecheck report, determinism, M3/M2 greps).
2. Fill in the report. If any hard row fails, don't flip the ADR; open follow-up tasks instead.

## Acceptance criteria

- [x] every hard row in KPI-GATES › M0 exit is ✅ in the report
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- ADR-EL-001 is a process decision. Accept it as `Accepted — process decision; enforced by the idiom-freeze ratchet (T-M0-15)` (template T-5 qualified status), because there's no behaviour or scenario to land (review I6).

## Out of scope

- P0 work

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T07:12Z · omp-proc-m0-06 · in-progress → review
- Did: measured every M0 gate row at ONE commit SHA `5c32c0f` (main tip; qadi at its pinned `dd4d247`) and wrote `.plan/reports/M0-exit.md` from the template. All six hard rows ✅: (1) fixture typecheck `0 diagnostics in 0 files; baseline matches` (empty baseline, 47/47 type-valid; step 12); (2) determinism `47 fixtures passed two-process byte comparison` + qadi census deterministic (step 14); (3) T-M0-06/07/08 all `done` (soundness gaps closed, CCR-EL-110/111/112); (4) workspace: Vitest 60 files/340 tests + package typecheck clean inside `pnpm check` exit 0; (5) all 17 ADRs authored, `check-registries` 5 OK / `check-links` 148 OK / `check-ccr` 114→115 cited; (6) plan lint exit 0 with byte-identical double `--write` regeneration. ADR-EL-001 flipped to the qualified `Accepted — process decision; enforced by the idiom-freeze ratchet (T-M0-15, check-step 13)` in the file and `spec/decisions/index.yaml` — every hard row passed, so the flip is sanctioned; enforcement evidence: ratchet baseline `scripts/idiom-freeze-baseline.json` (abe2d6f per H-2; T-M0-08's E027 growth = the one sanctioned adjustment) green since T-M0-15. Baseline re-measurement deltas recorded in the report: TSL-S1 37/47 → 47/47; TSL-C1 226/554 (40.79 %) → 223/554 (40.3 %) — the −3 declarations/+4 E027 refusals are entirely the sanctioned soundness fix, whole-module TSL-C2 8/42 unchanged; TSL-M1 idiom rounds 0 since abe2d6f (ratchet-enforced); TSL-M2/M3 legacy values frozen until P7; TSL-M4 tsgoparse bridge remains by design (T-P0-15 owns removal); TSL-P1/P2 bench scripts are P0 deliverables, research values stand. CCR-EL-115 registered (spec/README Revision → 1.120 — also repairing the Revision line's own drift, it still read 1.117 with 1.119 rows above), cited in the ADR file. Follow-up task filed per the soft-row rule: T-M0-19 (S, legacy, todo) settles the dashboard/qadi-census `generatedAt`-in-committed-JSON tension flagged at T-M0-08 — schema fix recommended over stop-tracking.
- Acceptance: hard rows all ✅ in `.plan/reports/M0-exit.md` with command + value + SHA per row; `node spec/scripts/check-registries.mjs` → exit 0, `node spec/scripts/check-ccr.mjs` → exit 0 (`115 registered, 115 cited, coverage OK`); `pnpm check` → exit 0 on the branch (determinism double-run, all legs PROVEN, ratchet within baseline 129/129-5108/5108-32/32, dashboard 32/32 + 36/36 0 misfires, Vitest 60/60 files 340/340 tests, TsLean 24 files/642 declarations + Examples 51 axiom-clean, package typecheck); `node scripts/check-plan.mjs` → exit 0 (149 tasks with T-M0-19); `git diff --stat main...HEAD` → 6 files: the four touch-paths (report, ADR-EL-001 file, decisions index, spec/README) + the T-M0-19 task file (the exit's sanctioned follow-up) + this task file.
- Evidence: branch `tsl/T-M0-EXIT-m0-exit` at the review flip; worktree `../tsl-T-M0-EXIT`; `.plan/reports/M0-exit.md`; CCR-EL-115 at spec/README revision 1.120.
- Deviations: (1) the initial ADR-EL-001 status edit landed in the PRIMARY checkout by relative-path resolution — caught by check-ccr failing (citation invisible from the worktree), reverted there, re-applied via the worktree path; primary left clean. (2) The fresh qadi census / dashboard runs were restored, not committed (outside this task's touches; generatedAt tension owns the disposition) — the measured numbers live in the report.
- Open: reviewer assignment — I (omp-proc-m0-06) do not anticipate fixes, so Main may review; if a fix falls out of review and Main implements it, a different reviewer must approve per PROTOCOL §9.
- Next: reviewer re-runs the six gate commands + `pnpm check` from a clean checkout, verifies the ADR flip against §13 and the report against the template, then merges (main-side `check-plan --write` picks up T-M0-19's TRACKER row) — M0 closes and P0-EXIT/P1-EXIT unblock.
