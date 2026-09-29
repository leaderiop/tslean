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
  - ".plan/phases/P2-translator/tasks/T-P2-31-local-builder-rebinding.md"
  - ".plan/phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md"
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

> **Goal amendment (reviewer, omp-reviewer, 2026-09-29), same precedent as T-P2-11e/11g/11h/11k:** both fixtures landed; all 15 legacy theorems are about refused declarations (`project`/`projectRec` E106, `isPlainObject` E101, `visit` E303, `permissionProvenance` E217), so none is ported. Blocked is not obsolete: the obligation is carried by [T-P2-27](T-P2-27-proof-port-permission-provenance.md) (14 theorems, after T-P0-32 / H-11, which stays open) and [T-P2-28](T-P2-28-proof-port-field-path-project.md) (`project_empty_specs`, after T-P2-25 and T-P2-31); both gate T-P2-EXIT. What THIS task delivers: `grantsWhole` (the one extracted function) proved completely (10 theorems, closed form Node-checked), the 15-theorem table, an honest stub for PermissionProvenance, and the historical divergence evidence for the module's `groupByHead` copy, whose 10 theorems were retired at merge because T-P0-47 (CCR-EL-151) refused the declaration (TSL-E313; re-port in [T-P2-31](T-P2-31-local-builder-rebinding.md)).

## Why

Review I18: the in-flight work was assigned to no one.

## Read first

- `.plan/reports/M0-baseline.md` (what H-2 decided)

## Deliverables

- the ports or a drop note

## Instructions

1. Add their stubs/imports to `proof/TsLeanProofs.lean` (append-only).

## Acceptance criteria

Amended by the reviewer (see the Goal amendment); the counterpart criterion for the 15 legacy theorems moved to T-P2-27 and T-P2-28.

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0 and `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every legacy theorem of FieldPathProject, PermissionProvenance is listed in the report file with status and reason (15/15 BLOCKED), and the retired pre-T-P0-47 `groupByHead` theorems are listed as historical evidence
- [x] the extracted `grantsWhole` is proved over the emitted definition with no hypothesis, and the closed form agrees with Node on the fixture
- [x] the blocking evidence is reproduced against `main` and the follow-ups exist (T-P2-27, T-P2-28, T-P2-31) and T-P2-EXIT depends on them
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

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
- Open: T-P2-27 (PermissionProvenance port after H-11 / T-P0-32), T-P2-28 (FieldPathProject `project` after T-P2-25 and T-P2-31; the builder follow-up was referenced here as T-P2-23 on the branch, an id taken on `main` by the JSON re-run, repointed at merge). TRACKER rows for both to be added by the merger.
- Next: reviewer merges.

