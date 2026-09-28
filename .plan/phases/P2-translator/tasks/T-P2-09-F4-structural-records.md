---
id: T-P2-09-F4
title: "F4 structural record identity across corpus modules"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P2-09-F3, T-P2-09-F2, T-P0-24]
human_gate: null
touches:
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/wellformed.test.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "lean/TsLeanCorpus/**"
  - "scripts/check-steps/75-lake-corpus.mjs"
kpis: [TSL-S5]
adrs: [ADR-EL-013]
evidence: []
---

# T-P2-09-F4 — Structural record identity across corpus modules

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-09-F3](T-P2-09-F3-field-projection.md), [T-P2-09-F2](T-P2-09-F2-externals.md), [T-P0-24](../../P0-front-end/tasks/T-P0-24-object-shorthand-dropped.md) (the 47 / 47 gate needs them all; F1 is already on `main`)
> **Unblocks:** `apps/label-lattice.ts` (with T-P0-24) and the flip of check-step 75 to a real `lake build TsLeanCorpus`.

## Goal

TypeScript typing is structural: `{ level: number; compartments: readonly string[] }` declared in two modules is the same type. The translator declares one Lean `structure` per module and per declaration, so `LabelLattice.Record_RecordCompartmentsLevel` and `SecurityLabel.Record_RecordCompartmentsLevel` are different Lean types and the cross-module call `compareLabels a b` is rejected (`Application type mismatch`). Make a value of a structurally identical record type usable across modules.

## Why

Measured by T-P2-09-F2 (`.plan/reports/P2-corpus-frontier.md`, class 6): after T-P2-09-F1 and T-P0-24 this is the last error of `apps/label-lattice.ts`, hence the last one between the corpus and 47 / 47.

## Read first

- `.plan/reports/P2-corpus-frontier.md` (class 6)
- `packages/translate/src/emit.ts` (`emitTypeDecls`), `expr.ts` (`call`, `qualifiedCallee`, `moduleDependencies`)
- `scripts/gen-corpus-lean.mjs` (decodes one program per golden module: the callee's parameter types are not visible to the caller)

## Deliverables

One of (record the choice in the handoff log; the second is preferred because it also removes the duplicate declarations):

1. **Convert at the call boundary**: load all corpus modules into one program so `fnSigs` covers foreign callees, and for a record-typed argument whose declaration differs from the callee's parameter declaration emit the field-wise structure literal `({ f := a.f, … } : Foreign.Record_S)`; or
2. **Shared shape declarations**: canonicalise record declarations by shape (field names and canonical field types) into one `TsLeanCorpus/Shapes.lean` imported by every module, and name a `ref` by its shape.

## Acceptance criteria

- [ ] `lake build TsLeanCorpus.Apps.LabelLattice` reports no `Application type mismatch`
- [ ] a unit test: two modules declaring the same record shape; the cross-module call type-checks (`lake env lean` on the generated pair, or the emitted text shape for option 1)
- [ ] `node scripts/gen-corpus-lean.mjs --check` exits 0
- [ ] once F1, T-P0-24 and this task are merged: `~/.elan/bin/lake build TsLeanCorpus` exits 0 with 47 / 47 modules, `node scripts/check-lean-axioms.mjs TsLeanCorpus` exits 0, and `scripts/check-steps/75-lake-corpus.mjs` runs instead of skipping
- [ ] `pnpm check` exits 0

## Out of scope

- Effect adapters and `Union_*` interpretation (P5).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
