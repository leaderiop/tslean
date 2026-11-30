---
id: T-CHK-45
title: "Lowering is linear in the number of declarations of a module: containFailure's whole-mapper checkpoint becomes a journal"
phase: CHK
lane: front
status: in-progress
owner: wf12-impl-T-CHK-45
claimed_at: 2026-11-30T06:40:45Z
size: M
priority: normal
depends_on: [T-CHK-14, T-CHK-16, T-CHK-25, T-CHK-26, T-CHK-29, T-CHK-30, T-CHK-37, T-CHK-38, T-CHK-39, T-CHK-42, T-OUT-16, T-BLT-24, T-BLT-31, T-FLOW-23, T-P5-05, T-P0-53]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/front/test/type-map-checkpoint.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.48]
fulfils: []
relates: [T-CHK-16, T-CHK-14, T-CHK-02]
---

# T-CHK-45 — Lowering is linear in the declarations of a module

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-CHK-16 size sweep (`[impl-chk16]`).

## Goal
`extractProgram` on a module of N interfaces and M functions takes time linear in N + M, not N x M: a module of 20,000 `interface` declarations extracts in seconds, not in about 50 s.

## Why
`containFailure` (`packages/front/src/lower/module.ts`, around :603) takes `checkpointTypeMap(ctx.types)` before EVERY top-level declaration, and `TypeMapCaches.checkpoint()` (`packages/front/src/types.ts` :91) copies `decls`, `ids`, `aliases` and the three sets in full. With N registered declarations and M top-level declarations that is N x M entry copies. Measured on `main` (cold, loaded machine, the T-CHK-16 generator `manyTypes`): 5,000 interfaces 3.7 s, 10,000 13.6 s, 20,000 49.7 s; the CPU profile puts 10.3 of 12.8 s in `checkpoint`. Two smaller scans of the same kind in `lower/expr.ts` `plainObject`: `record.fields.some(...)` per key of an object literal (quadratic in the literal's width; 0.35 s at 20,000 keys) and the walk of every declaration per object literal to find a union's tag field.

## Findings addressed
- C09.48: closed.

## Decision
- D-09: the mapper owns what its state is (T-CHK-02); a checkpoint is a mapper concern, not a copy the caller pays for.

## Read first
- `packages/front/src/types.ts` (`TypeMapCaches.checkpoint`, `rollback`, every writer of `decls` / `ids` / `aliases`), `containFailure` and the other `checkpointTypeMap` callers in `lower/module.ts`.

## Deliverables
- `checkpoint()` records a position in an undo journal the mapper's writers append to (`decls`, `ids`, `aliases` as journaled maps, the sets likewise), `rollback()` undoes back to it; nested checkpoints and a rollback after a later checkpoint behave as the copy did (pin with a test that interleaves them).
- `plainObject` indexes the record's slot names once per literal and the tag fields once per program.
- Sweep cases: 20,000 interfaces in one module extract within a stated budget, and the `type-map-checkpoint.test.ts` rollback semantics are unchanged (the existing tests pass untouched).

## Acceptance criteria
- [ ] a module of 20,000 interfaces extracts in under 20 s on a loaded machine (`scale-sweep.test.ts`); the mutation "copy the maps again" fails it
- [ ] every existing test of `types.ts` and `lower/module.ts` passes untouched
- [ ] goldens, corpus and digest regenerate byte-identical (no output changes)
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Out of scope
- The native checker's own superlinear cost on a deeply nested type or a function of 20,000 locals (not ours; T-CHK-16 bounds the nesting that triggers the worst of it).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
