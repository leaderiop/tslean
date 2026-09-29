---
id: T-P2-11m
title: "Proof port: FieldPathProject, PermissionProvenance (if landed by H-2)"
phase: P2
lane: translate
status: done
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

### 2026-09-29T19:40Z · omp-reviewer · review → done
- Rebased onto `main` after T-P0-47 (CCR-EL-151) and T-P2-11k. The manifest now refuses `v:apps/field-path-project.ts#groupByHead` TSL-E313 and its four externs are gone from `lean/TsLeanCorpus/Apps/FieldPathProject.lean`, so the second-copy `groupByHead` theorems (10: `sliceSpec_satisfiable`, `mapGetSpec_satisfiable`, `mapSetSpec_satisfiable`, `specs_satisfiable`, `groupByHead_nil`, `groupByHead_cons_nil`, `groupByHead_ok_empty`, `forIn_unit_pure`, `groupByHead_eq_empty`, `groupByHead_mem_false`) and 4 defs (`SliceSpec`, `MapGetSpec`, `MapSetSpec`, `Specs`) were RETIRED; the analysis is kept in the report as historical evidence (superseded: fixed by refusal in T-P0-47). The `grantsWhole_*` theorems are KEPT: the emitted `grantsWhole` body is unchanged by T-P0-47 (diff of the corpus module checked), statements re-checked against it, closed form re-verified against Node on the fixture's own `grantsWhole` (24 493 inputs, 0 mismatches). Replaced a deprecated `if_false` by `ite_false` (build warning).
- Plan: T-P2-28 now depends on T-P2-25 (on main) and T-P2-31 (`projectRec` calls the refused `groupByHead`); its T-P2-23 reference repointed to T-P2-31; T-P2-31 depends on T-P2-11m; T-P2-27 and T-P2-28 added to `T-P2-EXIT.depends_on`. PermissionProvenance stays blocked on T-P0-32 / H-11 (not decided). Ids T-P2-27/28 were free on main.
- Verified on this tree (= main after the ff merge): `grep -c ^theorem` FieldPathProject 10 (report agrees), PermissionProvenance 0; `lake build TsLeanProofs` -> 78 jobs, exit 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` -> 113 jobs, exit 0; `check-lean-axioms` TsLean 1095 / TsLeanCorpus 1772 / TsLeanProofs 833 declarations, clean; environment audit (`Lean.collectAxioms` over every `TsLeanProofs.*` constant) -> 0 outside {propext, Classical.choice, Quot.sound}; no `sorry`/`admit`/`native_decide`/`axiom` in the diff; generators `gen-lean-grids`, `gen-tsir-goldens`, `gen-corpus-lean` `--check` twice -> exit 0; `check-registries`, `check-links`, `check-ccr`, `check-dod-table` exit 0; `pnpm tsc -p packages/tsconfig.json` exit 0; `check-plan` 210 valid; `pnpm check` -> exit 0 (392 s, 1824 tests, load average 24-36 from unrelated processes; a first run had one timeout-only failure, `ownership-local.test.ts` e2d 40 s vs 5 s, which passed alone, 285/285).
- Decision: `done` on the reviewer conditions (T-P2-11e precedent): Goal and acceptance amended to what was delivered; obligation carried by T-P2-27, T-P2-28 and T-P2-31, all in `T-P2-EXIT.depends_on`.
