---
id: T-P2-02
title: "Name mangling and generated file layout"
phase: P2
lane: translate
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T21:58:06Z
size: S
priority: critical-path
depends_on: [T-P2-01]
human_gate: null
touches:
  - "packages/translate/src/names.ts"
  - "packages/translate/src/layout.ts"
  - "packages/translate/test/names.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: [ADR-EL-013]
evidence: []
---

# T-P2-02 — Name mangling and generated file layout

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-01](T-P2-01-translator-skeleton.md)
> **Unblocks:** [T-P2-03](T-P2-03-emit-types.md), [T-P2-07](T-P2-07-externals-regeneration.md)

## Goal

Stable, collision-free Lean names for every TSIR id (module → namespace `TsLeanCorpus.<PascalPath>`, TS identifiers → Lean identifiers with keyword escaping, monomorphized types kept deterministic), and a per-module file layout: `<Module>/Types.lean`, `<Module>/Funs.lean`, `<Module>/FunsExternal_Template.lean` (Aeneas layout).

## Why

ADR-EL-013 (a generated/external/proof separation) and determinism. Lean keywords (`def`, `end`, `fun`, `match`, `at`, `from`…) are common TS identifiers.

## Read first

- Aeneas generated layout (Types/Funs/FunsExternal_Template), see `.research/07 §1`
- Lean keyword list (Lean 4 reference, identifiers)

## Deliverables

- `names.ts` (a keyword set; `«name»` escaping or a `_` suffix policy, chosen once and documented)
- a **type/value namespace policy**: TSIR keeps `t:` and `v:` ids apart (T-P0-01). In Lean, a type keeps the name `Foo`, and a value with the same TS name is emitted as `Foo.value` inside the type's namespace (recorded in the source map). Never refuse the 6 corpus cases (review B13)
- `layout.ts` (paths + namespace per module)
- tests including `from`, `at`, `end`, unicode identifiers, and two modules with the same basename

## Instructions

1. Collisions after mangling produce a `TSL-E5xx` refusal (never silent renaming).

## Acceptance criteria

- [ ] `pnpm vitest run packages/translate/test/names.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The legacy emitter used `from_` for `from`. Pick one policy for the new pipeline and record it in `spec/components/005` or a new translator doc.

## Out of scope

- Emission

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
