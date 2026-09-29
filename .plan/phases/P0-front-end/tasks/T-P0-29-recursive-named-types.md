---
id: T-P0-29
title: "Recursive and mutually recursive named types map (RNode, PChain, Rule/Policy) and are emitted"
phase: P0
lane: front
status: claimed
owner: omp-front-29
claimed_at: 2026-09-29T09:52:52Z
size: L
priority: normal
depends_on: [T-P0-28]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/**"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-145
---

# T-P0-29 — Recursive and mutually recursive named types

> **Status:** `todo` · **Size:** L · **Lane:** front (+ translate) · **Priority:** normal
> **Depends on:** [T-P0-28](T-P0-28-record-field-refusal-dropped.md)
> **Unblocks:** [T-P2-19](../../P2-translator/tasks/T-P2-19-proof-port-e-rerun.md)

## Goal

Every declaration of `apps/role-permissions.ts` (`flattenPermissions`, `roleNames`), `apps/policy-trees.ts` (`evalChain`) and `apps/rule-policy-mutual.ts` (`hasRole`, `not`, `allOf`, `rules`, `makeRule`, `ruleEffect`, `isRules`, `ruleCount`) is extracted and emitted (Lean module builds), instead of refused: 11 declarations, `refused` in `fixtures/golden/tsir/manifest.json`: TSL-E118 for the three functions of role-permissions and policy-trees, TSL-E103 for the eight of rule-policy-mutual. Other fixtures declare recursive interfaces that are absent from their goldens' `types` (`PNode` in decision-fold and predicate-tree, `MExpr`, `MNode`); whether their functions are affected is for the implementer to measure.

## Why (measured 2026-09-29 by T-P2-11e on main `1b7e61b`)

- `lower/module.ts` lowers every function BEFORE it collects the module's type declarations (`typeDeclarations(context, file)` runs after `lowerModuleDeclarations`), and `typeContext(...)` starts with `ids: new Map()`. While function signatures are mapped, `ctx.ids` is empty: a named interface is therefore expanded structurally by `mapObject`. For a self-referential interface (`RNode.inherits: ReadonlyArray<RNode>`, `PChain.left: PChain | undefined`) the expansion never ends and stops at the depth bound: TSL-E118 `type nesting exceeded the mapper depth bound` at `mapType` depth 33 (debug trace: `mapType -> mapPropertyField -> mapObject -> mapType` repeated, `ids` empty). The declaration itself never appears in `module.types` (`types: []` for both modules).
- The collect-before-lower ordering is what T-P1-19/T-P1-20 built and could not land, because collection degrades the tsgo server's checker state for later callers (T-P1-20 handoff: "the runner server-isolation change (recorded, not built)"). This task is the consumer of that finding: either land the ordering with the isolation, or avoid the ordering by an in-flight cycle guard in `mapObject` (register the declaration name in `ids` before expanding its body; a reference met while expanding resolves to `{k: "ref"}`), which needs no extra checker queries.
- `Policy` / `Rule` (mutual, a tagged union through `ReadonlyArray<Rule>` and back) refuses TSL-E103 "no common string-literal tag property" at every function that mentions `Policy`: the union mapper cannot close the cycle inside a function-signature context.
- Translator side (unverified until the front-end emits these): no corpus module contains a recursive type or a recursive function (`grep -rn 'inductive\|partial_fixpoint' lean/TsLeanCorpus` is empty); `shapes.ts` leaves a recursive record nominal (unit test `shapes.test.ts:168`) but that path has never met the Lean type checker; recursive functions emit `partial_fixpoint` (a `mutual` block for SCCs), tested only as text (`funs.test.ts`). Expect to fix whatever the Lean type checker reports (positivity for a `List`-nested recursive structure, `deriving` for a recursive structure).

## Deliverables

- front-end: recursive and mutually recursive named interfaces/unions map to `ref`s; declarations present in `module.types`; unit tests for a self-recursive interface, a nullable self-link, a mutual interface/union pair.
- translator: emit them; `lake build TsLeanCorpus` green; a `partial_fixpoint` recursive function in the corpus (`flattenPermissions`, `evalChain`, `ruleCount` does not recurse) builds.
- regenerated goldens/corpus; census before/after recorded.

## Acceptance criteria

- [ ] the 11 declarations above are absent from `refused`
- [ ] `~/.elan/bin/lake build TsLeanCorpus` and `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0
- [ ] `pnpm check` exits 0

## Pitfalls

- Never widen the unification walk (exponential-class bug, T-P1-20).
- Do not raise the depth bound to hide the loop.
- The Lean type of a recursive record is nominal per module; a proof must not rely on it for tag/brand (T-P2-09-F4).
- Other agents may edit `packages/front` concurrently: check PROTOCOL §3.4.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
