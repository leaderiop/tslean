---
id: T-P0-08
title: "Lowering: functions, modules, constants and externals"
phase: P0
lane: front
status: review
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

> **Status:** `review` · **Size:** M · **Lane:** front · **Priority:** critical-path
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

- [x] `pnpm vitest run packages/front/test/lower-module.test.ts` passes
- [x] running `extractProgram` on `fixtures/tsconfig.json` produces a TsirProgram that validates against `@ts-lean/tsir`
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Generic declarations: monomorphization is T-P0-19. Until it lands, refuse unresolved generics at declaration level (E122).

## Out of scope

- Generators/Effect.gen (T-P0-09)
- Effect summary (T-P0-10)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T18:04Z · omp-proc-m0-06 · in-progress → review
- Did: `packages/front/src/lower/module.ts` — `extractProgram(tsconfig, { repoRoot }) → { program: TsirProgram, outcomes }`: walks every project-owned source file (sorted by path), pre-collects program-wide `declNames` (`v:<relpath>#<name>`, first-wins) so cross-file calls resolve to `call` with DeclIds, and lowers per top-level declaration with all-or-nothing semantics — a refused declaration is omitted from the module while ALL its diagnostics are kept in the program-level sink. Function declarations and arrow/function-expression consts lower through `lowerFunctionLike` (params typed via `typeAt`, result from the annotation or the checker, `EffectSummary` DERIVED from the emitted statements: throws, param mutation from `assign` Place roots, mutatesCaptures for non-param roots, libEffects from libCall models); `T-P0-07`'s `lowerFunctionBody` is consumed directly and block-bodied lambdas still refuse E214 for T-P0-08's lambda lift (they can lower now). Classes v0: no heritage, readonly fields + methods → `TsirTypeDecl` record + `Name.method` functions with an explicit `self` param typed as the record ref; heritage/generics/initialized-or-non-readonly members refuse E121 (generics E122). Top-level `let`/`var` refuse E231 (mutable module state); interfaces/type aliases/enums → typeOnly outcomes (generics → E122). Externals: package/lib callees that miss the registry mint `extCall` with `x:<origin>` ids and a module-level `TsirExternal` (origin + signature params/result via `getResolvedSignature`, with opaque fallback for unresolvable types). Outcomes per declaration: `{ decl, status: extracted|refused|reexport|typeOnly, codes }`. Modules sorted by path; functions sorted by name; program carries ProjectInfo (tsconfig, serializable compiler options, TS 7.0.2) and a content hash via `withContentHash`. `packages/front/src/extract.ts` re-exports `extractProgram`; `index.ts` exports the public surface. Registry: TSL-E121/E122 rows appended to EL-COMP-008 (new module block, CCR-EL-121); texts added to `packages/front/src/diagnostics.ts` CODES (the registered home, §6.3 pattern).
- Acceptance: `pnpm vitest run packages/front/test/lower-module.test.ts` → exit 0, 8/8 (cross-file import resolves to `v:…a.ts#formatPrice` DeclId inside b.ts's renderInvoice body; `broken` (eval, TSL-E209) refused while `makeInvoice` extracted; taxRate const + export flags; Invoice typeOnly with type decls present; ReceiptBook → record + `ReceiptBook.priceFor(self, …)`; firstIdentity generic refused TSL-E122); `extractProgram("fixtures/tsconfig.json")` → program validates via `decodeTsirProgram` without throwing (all 47 app modules; Effect.gen-era declarations refuse per-declaration and the census keeps the refusals); `pnpm check` → exit 0 on the branch (determinism 47/47, ratchet within baseline, dashboard 32/32 + 36/36 0 misfires, Vitest 65 files green, TsLean axiom audits clean, package typecheck); spec gates: check-subset-rules 0, check-registries 0, check-links 0, check-ccr 0 (121/121); `node scripts/check-plan.mjs` → exit 0 (150 tasks); `git diff --stat main...HEAD` → 13 files: the five touch-paths + `packages/front/src/diagnostics.ts` (E121/E122 texts' home, §6.3 pattern) + this task file.
- Evidence: branch `tsl/T-P0-08-functions-modules` at the review flip; worktree `../tsl-T-P0-08`; CCR-EL-121 at spec/README revision 1.126, cited in EL-COMP-008 revision 1.5; fixtures `packages/front/test/fixtures/module/`.
- Deviations: (1) `packages/front/src/diagnostics.ts` and `packages/front/src/lower/expr.ts` are effective-touches additions beyond the listed five: the former is the registered home of the new E121/E122 texts (T-P0-02/P0-06/P0-07 pattern), the latter fixes a P0-06 latent bug the new corpus-validation acceptance exposed — the bare-name `LIB_CONSTS` model ids (`lib:es/NaN`, `lib:es/undefined`) failed `LibModelId`'s `^(?:lib|pkg):[^/]+\/.+#[^#]+$` pattern, so they now carry `#value` (the two P0-06 test assertions were updated accordingly). (2) Declaration ids use the `v:` prefix mandated by the TSIR schema, not the task's illustrative `m:` prefix (the schema's `DeclId` validator rejects `m:`). (3) `this` inside class methods still refuses TSL-E211 at the expression level — the v0 class shape lowers methods with a `self` parameter, but mapping `this` → `self` needs a LowerContext self-slot and is recorded as a T-P0-09/10 follow-up; class methods that avoid `this` extract cleanly (tested).
- Open: none.
- Next: T-P0-09 (generators) and T-P0-10 (effects trust) can consume `extractProgram`'s per-declaration outcomes and the externals list; T-P0-11's serializer should hash the same canonical form `withContentHash` produces.
