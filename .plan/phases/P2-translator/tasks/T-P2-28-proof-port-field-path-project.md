---
id: T-P2-28
title: "Proof port follow-up: FieldPathProject project / projectRec once open records over unknown are extracted"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P2-11m]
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
> **Depends on:** [T-P2-11m](T-P2-11m-proof-port-m.md); in practice also T-P2-25 (`Record<string, unknown>` model; filed by T-P2-11l, kept out of `depends_on` so this branch's `check-plan` does not depend on merge order: a claimer must check T-P2-25 is `done` first)

## Goal

In `apps/field-path-project.ts`, `isPlainObject` (type predicate to `Record<string, unknown>`, TSL-E101), `projectRec` and `project` (TSL-E106) are refused; T-P2-11m proved the two extracted helpers (`grantsWhole`, and the mutation-dropping `groupByHead`) but the single legacy theorem `project_empty_specs` (`project (Json.obj [("a", Json.str "x")]) [] = Json.obj []`) has nothing to be stated over. When the open-record model of T-P2-25 (and the `Object.entries` / `Object.fromEntries` rows) extracts them, state `project_empty_specs` over the emitted `project` (a `JsResult`; `specs = []` gives `Object.fromEntries([])`), plus the structural facts the differential tests leave open: the branch order `childTails === undefined` -> `grantsWhole` -> non-object -> recurse. If T-P2-23 makes `groupByHead` faithful first, `projectRec` becomes provable through it; until then any theorem through `groupByHead` is about the empty map (T-P2-11m `groupByHead_ok_empty`), and this task must not claim a projection result that depends on it.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [ ] `project_empty_specs` (and each further legacy/new theorem) listed in `.plan/reports/P2-proof-port/T-P2-28.md`; or the task closed `dropped` if the module stays refused by design

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
