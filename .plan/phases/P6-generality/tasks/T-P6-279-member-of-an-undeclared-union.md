---
id: T-P6-279
title: "A member of a union that no alias of the module declares (written in place, or imported) has one record before the union is first read and another after: Lean rejects the module"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-27
size: S
priority: normal
depends_on: [T-P6-208, T-P6-212]
human_gate: null
touches:
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/model-run/places.ts"
  - "packages/front/test/member-of-an-undeclared-union.test.ts"
  - "packages/front/test/support/extracted-types.ts"
  - "packages/front/test/generic-union-mapped-once.test.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/type-parameters-in-bodies.test.ts"
  - "packages/translate/test/member-of-an-undeclared-union.test.ts"
  - "packages/translate/test/fixtures/member-of-an-undeclared-union/**"
  - "packages/translate/test/support/runs-as-node.ts"
  - "packages/translate/test/alias-variant-order.test.ts"
  - "packages/translate/test/record-claimed-as-text.test.ts"
  - "packages/translate/test/unnamed-union-across-modules.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/no-union.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/tags.ts"
  - "packages/translate/test/mutation-emit-types.test.ts"
  - "packages/translate/test/constants-of-a-type.test.ts"
  - "packages/translate/test/fixtures/constants-of-a-type/**"
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/src/lower/expr/union-key.ts"
  - "packages/front/src/lower/expr/wider-record.ts"
  - "packages/cli/test/drt-literal-tag-unions.test.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/test/fixtures/literal-tag-unions/input.ts"
  - "packages/front/test/generic-recursive-interfaces.test.ts"
  - "packages/front/test/literal-tag-unions.test.ts"
  - "packages/front/test/schema-union-text-mapper.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/untagged-record-union.test.ts"
  - "packages/translate/src/effect-types.ts"
  - "packages/translate/src/expr/declared-types.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - "packages/translate/test/claimed-rest-parameter.test.ts"
  - "packages/translate/test/constant-false-tag-cast.test.ts"
  - "packages/translate/test/fixtures/constant-false-tag-cast/input.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/fixtures/field-added-by-predicate/input.ts"
  - "packages/translate/test/json-parse-of-a-tag.test.ts"
  - "packages/translate/test/fixtures/json-parse-of-a-tag/**"
  - "packages/translate/test/literal-tag-unions.test.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/fixtures/narrowed-nilable-variant/refused.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/schema-nested-record.test.ts"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/input.ts"
  - "spec/components/005-tsir-v0.md"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/drt/pr.json"
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/checker-string-fidelity.test.ts"
  - "packages/front/test/fixtures/call-flows/input.ts"
  - "packages/front/test/fixtures/effect-adapter/rows.ts"
  - "packages/front/test/fixtures/literal-union-keyed-record-access/refused/input.ts"
  - "packages/front/test/fixtures/untagged-presence-test/input.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/front/test/optional-tag-is-no-variant.test.ts"
  - "packages/front/test/optional-undefined-marker.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/spread-with-an-empty-array.test.ts"
  - "packages/front/test/synthesized-names.test.ts"
  - "packages/front/test/type-decl-spans.test.ts"
  - "packages/front/test/type-map-checkpoint.test.ts"
  - "packages/front/test/untagged-presence-test.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/effect-type-alias.test.ts"
  - "packages/translate/test/fixtures/effect-type-alias/input.ts"
  - "packages/translate/test/fixtures/literal-union-keyed-record-access/input.ts"
  - "packages/translate/test/fixtures/narrowed-constant/input.ts"
  - "packages/translate/test/literal-union-keyed-record-access.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/support/conversion-rows.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/record-constants.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/version.test.ts"
  - "spec/components/011-effect-adapter.md"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "lean/TsLeanCorpus/Apps/LedgerService.lean"
  - "lean/TsLeanCorpus/Apps/LedgerService.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/MatcherUnion.lean"
  - "lean/TsLeanCorpus/Apps/MatcherUnion.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/PaymentService.lean"
  - "lean/TsLeanCorpus/Apps/PaymentService.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/RulePolicyMutual.lean"
  - "lean/TsLeanCorpus/Apps/RulePolicyMutual.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/SchemaUnionWidening.lean"
  - "lean/TsLeanCorpus/Apps/SchemaUnionWidening.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/SimplifyPolicy.lean"
  - "lean/TsLeanCorpus/Apps/SimplifyPolicy.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/TaggedDataUnion.lean"
  - "lean/TsLeanCorpus/Apps/TaggedDataUnion.sourcemap.json"
  - "lean/TsLeanCorpus/Apps/WorkflowEffectRows.lean"
  - "lean/TsLeanCorpus/Apps/WorkflowEffectRows.sourcemap.json"
  - "packages/cli/test/drt-thrown-constants.test.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/flow-relations-below.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode.test.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/fixtures/external-lossy-arguments/input.ts"
  - "packages/translate/test/fixtures/throw-values/input.ts"
  - "packages/translate/test/held-types-compared-once.test.ts"
  - "packages/translate/test/mutation-convert-codec.test.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - ".reports/tsl/census/generality/census.json"
  - "packages/front/test/receiver-mutation.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-425
---

# T-P6-279 — a member of a union that no alias declares

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf180-impl-T-P6-208, from its probes. Loud: the whole module fails in Lean.

## Goal
A type is at one record in a module, also when it is a member of a union the module does not declare.

## Why
```ts
type A = { readonly k: "a"; readonly n: number }
export function mk(n: number): A { return { k: "a", n } }
export function before(x: A): number { return x.n }
export function f(n: number): A | { readonly k: "b" } { return mk(n) }
export function after(x: A): number { return x.n }
```
`mk` and `before` are at the record that holds the tag (`RecordKN-…`), and `after` is at the variant of the union of `f` (`RecordA-…`): "Application type mismatch" in `f`. A union of a type literal's field (`type H = { u: A | B }`) is mapped by the collection, so there both are the variant. The same happens in a module that imports `UA` and `UU` from another: `function mine(n: number): UA` is at `RecordKN-…`, and `function asUnion(n: number): UU { return mine(n) }` at the variant.

T-P6-208 decides the record of a member from the unions the module declares, and settles a type matched by its fields by a second pass of the collection. Neither knows a union that the lowering meets first.

## Read first
- `packages/front/src/types/map-type.ts`: `declaredVariantOf`; `packages/front/src/types/structural.ts`: `unsettledRecords`
- `packages/front/src/types/collect.ts`: `collectTypeDecls`, the loop
- `packages/front/src/lower/module.ts`: which types a module's signatures and bodies name

## Instructions
1. Red first: the functions above in both orders, a union in a parameter, a body, a constant and a call's result; an imported member with its union, and without it.
2. The record must not depend on the order of the functions. Find what the module's unions are before its first function is lowered, or settle the module as the collection is settled. Do not add a conversion that hides two records of one type.
3. List every golden that changes, with the reason.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/member-of-an-undeclared-union.test.ts packages/translate/test/member-of-an-undeclared-union.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A union an alias of the module declares (T-P6-208).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:57Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `touches` −= `packages/front/test/lower-panic.test.ts`, `packages/front/test/panic-survivors.test.ts`, `packages/front/test/support/lower-panic-sweep.ts` for now, so that the split T-P6-361 can claim: 33 tasks wait for it. The owner goes on working on these files in its own worktree. When T-P6-361 is claimed, it adds the files it really changed back, shared by this decision: the split only renames the paths of the sites, this task changes other lines. Who merges second rebases.

### 2026-12-27T02:50Z · obj-O1-277 · plan amendment (PROTOCOL §6.3)
- `touches` −= `packages/front/src/types/map-type.ts`, `packages/front/src/types/naming.ts`, `packages/front/src/types/structural.ts`, `packages/front/test/support/lower-panic-sweep.ts` for now, by a decision of the orchestrator: T-P6-277 goes first and this task rebases over it. `obj-O5` goes on in its own worktree and adds the files back as shared after the claim of T-P6-277.

### 2026-12-27T04:10Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- One branch, `tsl/O5-one-type-of-a-union`, and one handoff, in T-P6-279, for T-P6-279, T-P6-305, T-P6-349, T-P6-398 and T-P6-341 (decision of the orchestrator after the review of slice 1).
- The rule: an object type that no declaration names leaves every required property whose type is one string or boolean literal out of its record, and says it. The type alone decides; no list of the unions of the program (`program-unions.ts` goes).
- `types/map-type.ts`, `types/naming.ts`, `types/structural.ts` come back as shared: T-P6-277 is claimed and goes first, this branch rebases over it (message of the orchestrator, 2026-12-27). T-P6-277 changes `recordKey` (the marker of an optional field); this task changes what the key says of the tag.
- `lower/expr.ts` is split by T-P6-361, which goes first: four functions change here (`kindsOf`, `keptUnion`, `variantsForRecord`, `recordElementKey`), carried to their new modules at the rebase. `expr/type-relations.ts` and `held-types.ts` are shared with T-P6-262, other functions.

### 2026-12-27T10:20Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the modules of the old front `expr.ts` that this task edits (T-P6-361); the files that look up a field of a record by its name and must see its constants too (`call-flows.ts`, `claimed-results.ts`, `adapters/effect.ts`, `effect-types.ts`); the tests whose expectation follows the rule of the constants of a type.

### 2026-12-27T13:08Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the second review asks that no text of the program goes raw into a name and that the text grows with the constants, so a record says its constants in TSIR (`tsir/0.20`): the schema, its reader, the goldens, the DRT pin, the verify report and its digest, and the tests that pin a name or a version. T-P6-382 and T-P6-302 hold some of these files too; the later one regenerates.

### 2026-12-27T13:43Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: findings B3, B4 and N2 of the review ask that every reader of a record's fields sees its constants: the operands of the library calls, the encoder of a thrown value, the SMT encoder, and their tests. The encoder changes eight modules of the Lean corpus, and a record name in the emitted loops of the proofs. The DRT mutation report is made once, on the tree with T-P6-352. T-P6-352 is built on this branch and shares `value.ts` and EL-COMP-009.
