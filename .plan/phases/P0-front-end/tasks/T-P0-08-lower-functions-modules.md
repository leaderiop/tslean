---
id: T-P0-08
title: "Lowering: functions, modules, constants and externals"
phase: P0
lane: front
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-27T17:06:37Z
size: M
priority: critical-path
depends_on: [T-P0-07]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/index.ts"
  - "packages/front/test/lower-module.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-C1]
adrs: [ADR-EL-004]
evidence: []
ccr: CCR-EL-121
---

# T-P0-08 — Lowering: functions, modules, constants and externals

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-07](T-P0-07-lower-statements.md)
> **Unblocks:** [T-P0-09](T-P0-09-lower-generators.md), [T-P0-10](T-P0-10-effects-trust.md), [T-P0-11](T-P0-11-tsir-serialize-determinism.md), [T-PS-02](../../PS-smt/tasks/T-PS-02-spec-annotations.md), [T-P0-19](T-P0-19-monomorphization.md), [T-P0-21](T-P0-21-construct-coverage.md)

## Goal

`extractProgram(project) → TsirProgram` walks every project source file: function declarations and arrow-function consts become `TsirFunction`s, top-level literal/array/object consts become `TsirConst`s, opaque callees become `TsirExternal`s, re-export barrels are skipped, and each top-level declaration either lowers fully or is omitted with its refusal diagnostics.

## Why

This assembles the per-declaration census unit (TSL-C1 counts declarations). All-or-nothing per declaration keeps the IR sound: never a half-lowered function (TSIR design rule 4).

## Read first

- [TSIR outline › Top level/Declarations](../../../reference/TSIR-v0-outline.md)
- `src/extract.ts` `extractCensus` (the legacy census semantics to match for comparability)

## Deliverables

- `module.ts` + `extract.ts`: declaration ids `m:<relpath>#<name>`; export flags; parameters with types; results; functions sorted by name within a module and modules sorted by path
- per-declaration outcome records `{ decl, status: 'extracted'|'refused'|'reexport'|'typeOnly', codes: [] }` for the census
- class support v0: classes **without** heritage whose members are readonly fields plus methods → a record decl + functions with an explicit `self` param; anything else refused (E121)
- tests on a multi-file project: imports across files resolve to DeclIds; a refused function doesn't prevent a sibling from extracting

## Instructions

1. Type-only declarations (interfaces, aliases) produce type decls only (status `typeOnly`, not counted as refused).
2. A declaration that fails anywhere discards its partial IR, and all its diagnostics are kept.
3. Externals: every `extCall` gets a module-level `TsirExternal` with its origin and signature (from the resolved signature).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/lower-module.test.ts` passes
- [ ] running `extractProgram` on `fixtures/tsconfig.json` produces a TsirProgram that validates against `@ts-lean/tsir`
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Generic declarations: monomorphization is T-P0-19. Until it lands, refuse unresolved generics at declaration level (E122).

## Out of scope

- Generators/Effect.gen (T-P0-09)
- Effect summary (T-P0-10)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
