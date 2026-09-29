---
id: T-P0-29
title: "Recursive and mutually recursive named types map (RNode, PChain, Rule/Policy) and are emitted"
phase: P0
lane: front
status: done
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
  - "packages/tsir/src/groups.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/test/groups.test.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/registry/es.ts"
  - "packages/translate/src/unions.ts"
  - "proof/TsLeanProofs/SecurityLabel.lean"
  - "proof/TsLeanProofs/CombiningAlgorithms.lean"
  - "packages/front/src/lower/context.ts"
  - "spec/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-discriminated-unions.md"
  - ".plan/reports/P2-proof-port/T-P0-29-frontier.md"
  - ".plan/reports/P2-corpus-frontier.md"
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

- [x] the 11 declarations above are absent from `refused`
- [x] `~/.elan/bin/lake build TsLeanCorpus` and `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0
- [x] `pnpm check` exits 0

## Pitfalls

- Never widen the unification walk (exponential-class bug, T-P1-20).
- Do not raise the depth bound to hide the loop.
- The Lean type of a recursive record is nominal per module; a proof must not rely on it for tag/brand (T-P2-09-F4).
- Other agents may edit `packages/front` concurrently: check PROTOCOL §3.4.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29T13:10Z · omp-front-29 · in-progress → review
- Did: named types collected before any signature maps (front `types.ts`, `lower/module.ts`); unions as Lean `inductive`s, recursive families as recursive `structure` / one `mutual` block, coercions (variant to union, record to record), unreachable-end closing, array facade rows (translate); `TSL-E217`; positivity over derived groups (`packages/tsir/src/groups.ts`); CCR-EL-145 (specs 005 r1.4, 008 r1.10, 009 r1.4, README r1.147). Full account, before/after, every residual refusal: `.plan/reports/P2-proof-port/T-P0-29-frontier.md`.
- Acceptance: the 11 declarations extracted (record-field-accounting test + census); 92 functions extracted / 67 refused (70 / 89 before); 10 `partial_fixpoint` functions build; per-module `lake build TsLeanCorpus.Apps.<M>` 47/47; `lake build TsLeanCorpus` ok; `check-lean-axioms TsLeanCorpus` 50 files, 1779 declarations, clean; generators `--check` twice byte-identical; `pnpm check` exit 0 (log t29-check-3.log, load ~30-55, no timeout failures); `lake build TsLeanProofs` and `check-lean-axioms TsLeanProofs` (32 files, 186 declarations) clean; corpus axioms 50 files, 1788 declarations.
- Evidence: frontier report above; commits on `tsl/T-P0-29-recursive-named-types`.
- Deviations: the T-P1-19/T-P1-20 server-state blocker did not reproduce, so no runner isolation; the blanket alias-level Map/Set/array refusal of T-P0-28 (false on `ReadonlyArray<Record>`) was replaced by a group positivity check; `packages/tsir` and the registry/diagnostics files were added to `touches`.
- Open: mechanical rename in two proof files (SecurityLabel.lean is also edited by T-P2-21: re-apply when branches meet); read-only-array facade gated to recursive functions, T-P2-22 lifts it; T-P0-30 (block-bodied lambdas, remaining Array rows; `permission-provenance#visit`), T-P0-31 (generic recursive interfaces). Not merged, tracker untouched (reviewer adds the two rows).
- Next: T-P2-19 can restate the 21 theorems over `partial_fixpoint` functions and nominal unions (frontier report, "Not verified").

### 2026-09-29 · omp-reviewer · review → done
- Reviewed adversarially (diff of types.ts, lower/module.ts, groups.ts, translate emit/expr/stmt/unions, specs, tests, goldens). Rebased after T-P2-21; the `Record_RecordCompartmentsLevel` -> `Record_SecurityLabel` rename was re-applied by the reviewer to T-P2-21's six new theorems (12 lines, pure rename, statement diff empty modulo the name; commit `T-P0-29: re-apply ...`). Corpus axiom-audit count corrected 1779 -> 1788 in two reports (the handoff had 1788, the reports 1779).
- Soundness probes (all pass): distinct shapes stay distinct (`Opt {x?: number}` vs `Req {x: number | undefined}` vs `A {x: number}`; brand interfaces with literal `_brand` fields stay separate; two interfaces of one shape are ambiguous and fall to the F4 shape, `RecordA`); golden records vs checker property tables field by field (`record-field-accounting.test.ts`, optionality included) green; union failure rolls back; `&&`/`||`/`??` keep short-circuit around narrowing bindings; `unreachableEnd` only closes bodies that can complete normally, with `failModel`; `tsAs` narrowing is `getDM failModel`; no `deriving` for recursive families, unions never derivable; Lean 4.34 scratch files: `structure R where m : JsMap R` and `Option (JsMap R)` accepted, `f : Nat -> R` accepted, `JsNum -> JsResult Unit R` and `JsResult Unit R` fields rejected (kernel non valid occurrence): claims hold. `partial_fixpoint` functions `#eval`-checked by the reviewer against TS semantics: `flattenPermissions` of a 3-level tree = [r,w,y,x,z], `roleNames` = [g,m,h,t] (parents first), `evalChain` with Gte 3 / Lt 10 at 5, 2, 11 = true, true, true; Gte 3 / Eq 10 at 2, NaN, 10 = false, false, true. Cyclic RNode graphs are not Lean values (D1): divergence maps to `none` (`JsResult` is `ExceptT ε Option`), documented.
- Compat: main's decoder (`Schema.decodeUnknownSync(TsirModule)`) decodes all 47 old goldens and all 47 new goldens (recursive ones included); CCR-EL-145 unique (`check-ccr` 143 registered, 143 cited); E217 registered in spec 008 r1.10 and `diagnostics.ts`; groups.ts is textbook Tarjan (sorted visit, self-loops detected by `isRecursive`).
- Numbers re-measured from `fixtures/golden/tsir/manifest.json` and goldens on merged main: 92 functions extracted, 67 `v:` refused, 29 `t:` refused, 96 `refused` rows, 106 `errorDiagnostics`, records 85 / unions 2 / enums 28, 10 `partial_fixpoint`, 47/47 per-module `lake build TsLeanCorpus.Apps.<M>`, `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` exit 0, `check-lean-axioms` TsLean 1061 / TsLeanCorpus 1788 / TsLeanProofs 212 clean, generators `--check` twice byte-identical, `check-registries`/`check-links`/`check-ccr`/`check-dod-table` OK, `check-plan` OK; `pnpm check` exit 0 on the rebased branch (793 tests, 1 attempt, no timeouts, load 38-55 from unrelated processes).
- Decision: approved, merged ff-only.
- Findings (non-blocking, follow-ups): (1) a callback passed as an IDENTIFIER of a function type with two or more parameters (`xs.map(f)`, `f: (x, i) => ...`) inside a recursive function is lowered as the one-argument facade `TsLean.Array.mapM f xs`; JS passes `(value, index, array)`. Lean rejects it (type mismatch), so it is loud, not silent, but the front-end should refuse it like the literal case (`unmodelledCallShape` only checks function literals): belongs to T-P0-30. (2) A mutually recursive function that recurses only through a callback of a NON-recursive-by-name function keeps the opaque external and emits Lean that fails `partial_fixpoint` monotonicity (loud build failure instead of a refusal); none in the corpus; lifted by T-P2-22. (3) `recursiveDecl` is a textual regex on the body (`name(`), so a comment or string containing `name(` also enables the facade: harmless for soundness (the facade is the faithful model, and a proof about the opaque form mentions a different constant), but nondeterminism-free only because it is purely textual. (4) An alias member inside a recursive group throws an internal error in `emit.ts`; unreachable today (aliases are expanded before collection).
