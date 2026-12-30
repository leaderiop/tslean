---
id: T-P6-333
title: "An invariant test: one TypeScript type has one Lean type in the whole project (D8)"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-30T14:34Z
size: M
priority: critical-path
depends_on: [T-P6-208, T-P6-279, T-P6-283, T-P6-295, T-P6-349]
human_gate: null
touches:
  - "packages/translate/test/one-lean-type.test.ts"
  - "packages/translate/test/fixtures/one-lean-type/**"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/009-discriminated-unions.md"
  - "packages/translate/test/alias-groups.test.ts"
  - "packages/translate/test/alias-lens.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "packages/translate/test/recursive-type-of-another-module.test.ts"
  - "packages/translate/test/fixtures/recursive-type-of-another-module/**"
  - "proof/TsLeanProofs/ChainSafety.lean"
  - "proof/TsLeanProofs/DecisionFold.lean"
  - "proof/TsLeanProofs/IterativeRoleNames.lean"
  - "proof/TsLeanProofs/MatcherEval.lean"
  - "proof/TsLeanProofs/MatcherRefs.lean"
  - "proof/TsLeanProofs/MatcherUnion.lean"
  - "proof/TsLeanProofs/PredicateTree.lean"
  - "proof/TsLeanProofs/RolePermissions.lean"
  - "proof/TsLeanProofs/SimplifyPolicy.lean"
  - "vitest.config.ts"
  - "spec/changes/CCR-EL-691.md"
  - "lean/TsLeanCorpus/Shapes.lean"
  - "lean/TsLeanCorpus/Apps/DecisionFold.lean"
  - "lean/TsLeanCorpus/Apps/DecisionFold.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/IterativeRoleNames.lean"
  - "lean/TsLeanCorpus/Apps/IterativeRoleNames.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/MatcherEval.lean"
  - "lean/TsLeanCorpus/Apps/MatcherEval.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/MatcherRefs.lean"
  - "lean/TsLeanCorpus/Apps/MatcherRefs.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/MatcherUnion.lean"
  - "lean/TsLeanCorpus/Apps/MatcherUnion.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/PermissionProvenance.lean"
  - "lean/TsLeanCorpus/Apps/PermissionProvenance.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/PolicyTrees.lean"
  - "lean/TsLeanCorpus/Apps/PolicyTrees.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/PredicateTree.lean"
  - "lean/TsLeanCorpus/Apps/PredicateTree.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/RolePermissions.lean"
  - "lean/TsLeanCorpus/Apps/RolePermissions.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/RulePolicyMutual.lean"
  - "lean/TsLeanCorpus/Apps/RulePolicyMutual.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/SimplifyPolicy.lean"
  - "lean/TsLeanCorpus/Apps/SimplifyPolicy.sourcemap.json"
  - "spec/components/005-tsir-v0.md"
  - "fixtures/README.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-024]
evidence: []
ccr: CCR-EL-691                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-333 — An invariant test: one TypeScript type has one Lean type in the whole project (D8)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Every generated project has at most one Lean type for each TypeScript type, named or not, and a test says so.

## Why
D8 binds all later type work: each copy is multiplied by it. T-P6-295, 279, 208 and 283 each close one way to get a copy; T-P6-295 may also close it by a conversion at the border, which D8 does not allow as the final state.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.1 D8 and 2.2
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/translate/src/program.ts`
- `packages/translate/src/convert.ts`

## Instructions
1. Compute the identity of a type from its structure and its declarations, once for the project. List every generated type with its identity.
2. The test runs over the corpus, the three libraries and a fixture with unnamed, imported, generic and variant types: no identity has two Lean types.
3. Where T-P6-295 left a conversion between two copies, replace it by one type, or show why the two are different TypeScript types.

## Acceptance criteria
- [ ] a second copy that is added by hand makes the test fail
- [ ] the hand rewrite of std-semver builds
- [ ] `npx vitest run packages/translate/test/one-lean-type.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T14:34Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- Measured first. Records and unions have one Lean type since T-P6-295 and T-P6-279. The copies that are left all reach a recursive declaration: two recursive types of one structure, and also `{ readonly tree: Tree }` and `Tree | string` in two modules, have a Lean type each, with a conversion between them, or a refusal where none exists.
- So the change is in `shapes.ts` and `type-decls.ts`: a cycle of declarations gets one canonical declaration in `Shapes.lean`. `program.ts` and `convert.ts` do not change. The corpus modules with a recursive type change their declarations.

### 2026-12-30T15:10Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` gets the tests that pinned a recursive type in its own module, the nine proof files that build a record of one by position (its fields are sorted by name now; the statements are the same), `vitest.config.ts` for the new test that runs Lean, and spec 009, which holds the rule, in place of 004.
