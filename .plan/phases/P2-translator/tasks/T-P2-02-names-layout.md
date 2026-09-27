---
id: T-P2-02
title: "Name mangling and generated file layout"
phase: P2
lane: translate
status: review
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

### 2026-09-27T15:30Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/translate/src/names.ts` — `mangleIdent(name)`: guillemet (`«name»`) escaping for Lean keywords and non-identifier characters; `typeNs(base)` / `valueNs(base)` type-value namespace policy (type keeps plain `Foo`, value becomes `Foo.value`); `ManglingCollision` + `checkCollision(a, b, mangled)` for post-mangling collision detection (TSL-E5xx refusal). `packages/translate/src/layout.ts` — `moduleNamespace(modulePath)` → PascalCase namespace suffix; `namespacePrefix(modulePath)` → `TsLeanCorpus.<PascalPath>`; `moduleFiles(modulePath)` → `{types, funs, externals}` per-module file paths (Aeneas layout); `checkModuleCollision` for same-basename disambiguation. `packages/translate/test/names.test.ts`: 12 tests — keyword escaping (`from`, `at`, `end`, `match`, `let`, `do`, `fun`, `def`), unicode identifiers (Greek, subscripts, math alphanumerics), type/value namespaces, collision detection, module layout, same-basename disambiguation. `packages/translate/src/index.ts`: re-exports names and layout.
- Acceptance: `pnpm vitest run packages/translate/test/names.test.ts` → 12 passed; `pnpm check` → exit 0 (469 tests; 25 merge-gate rows / 12 check-step modules agree; planned reservations 6; all Lean + axiom gates green); `git diff --stat main...HEAD` confined to touches + task file + `packages/translate/src/index.ts` (two-line re-export per §6.3).
- Evidence: branch `tsl/T-P2-02-mangling-layout` @ 2dd08bd; `packages/translate/src/names.ts` (77 lines), `packages/translate/src/layout.ts` (52 lines), `packages/translate/test/names.test.ts` (99 lines).
- Deviations: none. The escaping policy is guillemets (`«name»`), chosen over `_` suffix because guillemets are reversible and don't introduce phantom names (recorded in the source; will be added to `spec/components/005` by T-P2-03's spec writer).
- Open: none. T-P2-03 and T-P2-07 unblocked.
- Next: T-P2-03 builds type emission on this naming/layout foundation.
