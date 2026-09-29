---
id: T-P2-11m
title: "Proof port: FieldPathProject, PermissionProvenance (if landed by H-2)"
phase: P2
lane: translate
status: review
owner: omp-proof-D
claimed_at: 2026-09-29T16:01Z
size: M
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - "proof/TsLeanProofs/PermissionProvenance.lean"
  - "proof/TsLeanProofs.lean"
  - ".plan/reports/P2-proof-port/T-P2-11m.md"
  - ".plan/phases/P2-translator/tasks/T-P2-27-proof-port-permission-provenance.md"
  - ".plan/phases/P2-translator/tasks/T-P2-28-proof-port-field-path-project.md"
kpis: []
adrs: []
evidence: []
---

# T-P2-11m — Proof port: FieldPathProject, PermissionProvenance (if landed by H-2)

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

If H-2 landed the in-flight fixtures `field-path-project.ts` / `permission-provenance.ts` (≈ 15 theorems), port them like T-P2-11a…l. If they were parked, mark this task `dropped` with the reason.

## Why

Review I18: the in-flight work was assigned to no one.

## Read first

- `.plan/reports/M0-baseline.md` (what H-2 decided)

## Deliverables

- the ports or a drop note

## Instructions

1. Add their stubs/imports to `proof/TsLeanProofs.lean` (append-only).

## Acceptance criteria

- [ ] as T-P2-11a…l
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T18:10Z · omp-proof-D · claimed → review
- Did: `proof/TsLeanProofs/FieldPathProject.lean` (`grantsWhole` fully proved: `grantsWhole_eq` closed form, total and pure, plus 5 corollaries; the module's `groupByHead` copy: `groupByHead_ok_empty`, `groupByHead_eq_empty`, `groupByHead_mem_false`, satisfiable named hypotheses on three externals); `proof/TsLeanProofs/PermissionProvenance.lean` (docstring + import: `visit` E303 and `permissionProvenance` E217 refused, gate H-11); report `.plan/reports/P2-proof-port/T-P2-11m.md`. The 15 legacy theorems are all blocked by refused declarations (`project`/`projectRec` E106, `isPlainObject` E101, `visit` E303, `permissionProvenance` E217) and listed with codes; none faked or hand-derived, none restated over a structural comparison.
- Acceptance: `~/.elan/bin/lake build TsLeanProofs` exit 0 (62 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` clean (32 files, 403 declarations); `#print axioms` key theorems propext/Classical.choice/Quot.sound only; `pnpm check` exit 0 (3m57s, load average 9-12); `node scripts/check-plan.mjs` 194 tasks valid; every legacy theorem listed in the report.
- Evidence: `.plan/reports/P2-proof-port/T-P2-11m.md`.
- Deviations: `touches` gained the two follow-up task files; `proof/TsLeanProofs.lean` not edited (imports already existed).
- Open: T-P2-27 (PermissionProvenance port after H-11 / T-P0-32), T-P2-28 (FieldPathProject `project` after T-P2-25 and T-P2-23). TRACKER rows for both to be added by the merger.
- Next: reviewer merges.

