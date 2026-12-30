---
id: T-P6-458
title: "A recursive type that two modules declare alike is two Lean types: which calls are refused TSL-E512 depends on the order of the imports"
phase: P6
lane: translate
status: claimed
owner: obj-O5
claimed_at: 2026-12-28T02:39Z
size: M
priority: normal
depends_on: [T-P6-413]
human_gate: null
touches:
  - ".reports/tsl/drt/mutation.json"
  - "packages/translate/src/index.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "spec/components/013-tsl-report.md"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/components.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/same-calls.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/lean-key.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/front/src/types/other-modules.ts"
  - "packages/translate/test/equal-recursive-types.test.ts"
  - "packages/translate/test/fixtures/equal-recursive-types/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/alias-lens.test.ts"
  - "packages/translate/test/claimed-tags-once.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/mutation-type-decls-audit.test.ts"
  - "packages/translate/test/recursive-type-of-another-module.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "packages/translate/test/random-recursive-types.test.ts"
  - "packages/translate/test/shapes.test.ts"
  - "packages/translate/test/fixtures/recursive-type-of-another-module/**"
  - "packages/translate/test/fixtures/field-added-by-predicate/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/ChainSafety.lean"
  - "proof/TsLeanProofs/DecisionFold.lean"
  - "proof/TsLeanProofs/IterativeRoleNames.lean"
  - "proof/TsLeanProofs/MatcherEval.lean"
  - "proof/TsLeanProofs/MatcherRefs.lean"
  - "proof/TsLeanProofs/MatcherUnion.lean"
  - "proof/TsLeanProofs/PredicateAgreement.lean"
  - "proof/TsLeanProofs/PredicateTree.lean"
  - "proof/TsLeanProofs/RolePermissions.lean"
  - "proof/TsLeanProofs/RulePolicyMutual.lean"
  - "docs/getting-started.md"
  - ".plan/reports/T-P6-458/**"
  - "packages/front/test/recursive-type-of-another-module.test.ts"
  - "packages/translate/test/alias-groups.test.ts"
  - "packages/translate/test/block-lambda.test.ts"
  - "packages/translate/test/core-name-guard.test.ts"
  - "packages/translate/test/derived-field-names.test.ts"
  - "packages/translate/test/callback-recursion.test.ts"
  - "packages/translate/test/permission-provenance.test.ts"
  - "packages/cli/test/analyze-class-objects.test.ts"
  - "packages/translate/test/generic-nil-alias.test.ts"
  - "packages/translate/test/mutation-type-decls.test.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "packages/translate/test/shared-types.test.ts"
  - "spec/changes/CCR-EL-484.md"
  - "tests/import-layers-translate.test.ts"
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/lean/judge-built.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-484
---

# T-P6-458 — Two equal declarations are one Lean type, also where they hold themselves

> **Filed 2026-12-28T02:39Z under PROTOCOL §16** by obj-O5, on the coordinator's order. Found by the third review of T-P6-413.

## Goal
Two declarations that TypeScript takes for one type are one Lean type, whatever their names, their modules and the order of the imports, also where the type is recursive. Each name stays readable in the module that declares it.

## Why
```ts
// base.ts
export interface Lit { readonly k: "l"; readonly n: number }
export interface Neg { readonly k: "g"; readonly of: Lit | Neg }
// m.ts                          // o.ts
export type E = Lit | Neg        export type F = Neg | Lit
```
A third module that gives an `F` to a function of `E` is refused `TSL-E512` (`F → E has no conversion`), and with the imports the other way round the other calls are. A declaration that reaches itself has no canonical shape, so Lean compares it by its name.

## Read first
- `packages/translate/src/shapes.ts` (the canonical shape of a declaration) and `lean-key.ts` (when two types are one Lean type)
- T-P6-413 for the types that stay in their module

## Instructions
1. One rule for every declaration, not for unions alone: records, tagged unions and unions told apart by `typeof`.
2. Equal is what TypeScript compares, also where one is unrolled once more than the other.
3. The text of a module does not depend on a module it does not import (T-P6-119). So every recursive declaration has its shape in `Shapes.lean`, also one that is alone. *(Amended 2026-12-28 with the coordinator: it said that a program without two equal ones keeps its text, which breaks this.)*
4. The name that the front end gives an equal union of two other modules does not depend on the order of the imports.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/equal-recursive-types.test.ts` → exit 0, red before the change
- [ ] Functions equal Node in real Lean: both orders of the imports, three modules, a union that is equal but for one literal, generic types, a union that holds itself, records that hold themselves, a type unrolled once more
- [ ] Both names are readable in the emitted text, and a proof can use them
- [ ] compare-outputs: no program without a recursive declaration changes
- [ ] No theorem of the proof library says anything else: the statements before and after, printed with the names of the fields, are the same
- [ ] A line in the docs and in the change history: build a generated record by its field names, never by position
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Modules whose types name each other (T-P6-445).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
