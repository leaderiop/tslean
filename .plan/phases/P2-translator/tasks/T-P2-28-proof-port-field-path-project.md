---
id: T-P2-28
title: "Proof port follow-up: FieldPathProject project / projectRec once open records over unknown are extracted"
phase: P2
lane: translate
status: claimed
owner: wf73-impl-T-P2-28
claimed_at: 2026-12-13T17:27:36Z
size: M
priority: normal
depends_on: [T-P2-11m, T-P2-25, T-P2-31]
human_gate: null
touches:
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - ".plan/reports/P2-proof-port/T-P2-28.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-28 — FieldPathProject: `project` over the emitted definitions

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11m](T-P2-11m-proof-port-m.md) (the blocked-theorem table), [T-P2-25](T-P2-25-record-unknown-widening-model.md) (`Record<string, unknown>` model: `isPlainObject`, `projectRec`, `project`), [T-P2-31](T-P2-31-local-builder-rebinding.md) (`groupByHead`, called by `projectRec`, is refused TSL-E313 until local builders extract as rebindings)

## Goal

In `apps/field-path-project.ts`, `isPlainObject` (type predicate to `Record<string, unknown>`, TSL-E101), `projectRec` and `project` (TSL-E106) and, since T-P0-47, `groupByHead` (TSL-E313) are refused; T-P2-11m proved the one extracted helper (`grantsWhole`, closed form) but the single legacy theorem `project_empty_specs` (`project (Json.obj [("a", Json.str "x")]) [] = Json.obj []`) has nothing to be stated over. When the open-record model of T-P2-25 (and the `Object.entries` / `Object.fromEntries` rows) and the local-builder rebinding of T-P2-31 extract them, state `project_empty_specs` over the emitted `project` (a `JsResult`; `specs = []` gives `Object.fromEntries([])`), plus the structural facts the differential tests leave open: the branch order `childTails === undefined` -> `grantsWhole` -> non-object -> recurse. `projectRec` goes through `groupByHead`: its grouping theorems are re-ported by T-P2-31 (the pre-T-P0-47 emission returned only the empty map, T-P2-11m historical evidence), and a projection result must be stated over the faithful emission only.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [ ] `project_empty_specs` (and each further legacy/new theorem) listed in `.plan/reports/P2-proof-port/T-P2-28.md`; or the task closed `dropped` if the module stays refused by design

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
