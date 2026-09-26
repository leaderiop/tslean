# P2 — Translator TSIR → Lean + non-Effect proof port

> **Goal:** `@ts-lean/translate` turns TSIR into Lean that imports `TsLean`: records, discriminated unions, functions in `JsResult`, checked `JsNum` arithmetic, UTF-16 strings, `for…of` as Lean `for`, other loops and all recursion as `partial_fixpoint`, externals as templates. The fixture corpus is generated into `lean/TsLeanCorpus`, and every **Effect-free** legacy theorem (29 proof files) is re-proved over the new model in `proof/TsLeanProofs`.
>
> **This phase closes the soundness gap:** the Nat model is gone from the new pipeline (TSL-S2 = 0), and idiom-specific code doesn't exist in it (TSL-M2 = 0 %).

## Entry criteria
P0 through T-P0-11 (TSIR writer) and T-P0-14 (corpus TSIR goldens); P1 through T-P1-09 (facade).

## Exit gate
[KPI-GATES › P2 exit](../../KPI-GATES.md#p2-exit-t-p2-exit-translator).

## Proof-port split (from the baseline commit)
- **P2 (Effect-free fixtures, 29 proof files):** CombiningAlgorithms, ChainSafety (policy-trees), DecisionFold, EvaluatorKernels, FieldPathShape, GroupByHead, InlineObjectParam, IterativeJsonDepthGuard, IterativeRoleNames, JsonDepthGuard, JsonGetByPath, JsonPredicates, LabelLattice, MatcherEval, MatcherRefs, NumberGuardErasure, PermissionKey, PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature, PredicateAgreement, PredicateTree, RecordUnknownWidening, RolePermissions, RulePolicyMutual, SecurityLabel, SimplifyPolicy, VisibleFields, VoidAndReturnRecord (+ any Effect-free fixtures landed after the baseline).
- **P5 (fixtures importing `effect`, 15 proof files):** AuthorizationSafety, ClassServicePort, CrossModuleTaggedError, DecisionsFailClosed, LedgerAccounting, TransferSafety, MatcherUnion, PaymentPort, PaymentIdempotency, SchemaAliasWidening, SchemaStructWidening, SchemaUnionWidening, ServicePort, SignatureHistory, TaggedDataUnion.

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P2-01](tasks/T-P2-01-translator-skeleton.md) | Translator skeleton: IR loader and the LeanDoc AST + printer | translate | M | critical-path | T-P0-11, T-P1-02 |
| [T-P2-02](tasks/T-P2-02-names-layout.md) | Name mangling and generated file layout | translate | S | critical-path | T-P2-01 |
| [T-P2-03](tasks/T-P2-03-emit-types.md) | Type emission | translate | M | critical-path | T-P2-02, T-P1-08 |
| [T-P2-04](tasks/T-P2-04-emit-expressions.md) | Expression emission | translate | L | critical-path | T-P2-03, T-P1-07 |
| [T-P2-05](tasks/T-P2-05-emit-statements-loops.md) | Statement and loop emission | translate | L | critical-path | T-P2-04 |
| [T-P2-06](tasks/T-P2-06-emit-functions.md) | Functions, recursion and pure-vs-monadic emission | translate | M | critical-path | T-P2-05, T-P0-18 |
| [T-P2-07](tasks/T-P2-07-externals-regeneration.md) | External templates and the regeneration guard | translate | M | normal | T-P2-02 |
| [T-P2-08](tasks/T-P2-08-source-maps.md) | Source maps: Lean declaration ↔ TS span | translate | S | normal | T-P2-06 |
| [T-P2-09](tasks/T-P2-09-corpus-lean.md) | Corpus Lean generation: `TsLeanCorpus` library and golden gate | translate | M | critical-path | T-P2-06, T-P2-07, T-P0-14 |
| [T-P2-10](tasks/T-P2-10-cli-verify-report.md) | `ts-lean translate` / `verify` commands and the tsl-report/0 skeleton | evidence | M | normal | T-P2-09, T-P2-08 |
| [T-P2-11a](tasks/T-P2-11a-proof-port-a.md) | Proof port: LabelLattice | translate | L | normal | T-P2-13, T-P1-10 |
| [T-P2-11b](tasks/T-P2-11b-proof-port-b.md) | Proof port: SecurityLabel, CombiningAlgorithms, EvaluatorKernels | translate | M | normal | T-P2-13, T-P1-10 |
| [T-P2-11c](tasks/T-P2-11c-proof-port-c.md) | Proof port: DecisionFold, PredicateAgreement | translate | L | normal | T-P2-13, T-P1-10 |
| [T-P2-11d](tasks/T-P2-11d-proof-port-d.md) | Proof port: PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature, PermissionKey | translate | M | normal | T-P2-13, T-P1-10 |
| [T-P2-11e](tasks/T-P2-11e-proof-port-e.md) | Proof port: RolePermissions, RulePolicyMutual, ChainSafety | translate | M | normal | T-P2-13, T-P1-10 |
| [T-P2-11f](tasks/T-P2-11f-proof-port-f.md) | Proof port: SimplifyPolicy, VisibleFields, VoidAndReturnRecord, InlineObjectParam | translate | M | normal | T-P2-13, T-P1-10 |
| [T-P2-11g](tasks/T-P2-11g-proof-port-g.md) | Proof port: JsonPredicates | translate | L | normal | T-P2-13, T-P1-10 |
| [T-P2-11h](tasks/T-P2-11h-proof-port-h.md) | Proof port: JsonGetByPath, JsonDepthGuard, IterativeJsonDepthGuard | translate | M | normal | T-P2-13, T-P1-10 |
| [T-P2-11i](tasks/T-P2-11i-proof-port-i.md) | Proof port: MatcherEval, MatcherRefs, FieldPathShape | translate | M | normal | T-P2-13, T-P1-10 |
| [T-P2-11j](tasks/T-P2-11j-proof-port-j.md) | Proof port: PredicateTree | translate | M | normal | T-P2-13, T-P1-10 |
| [T-P2-11k](tasks/T-P2-11k-proof-port-k.md) | Proof port: GroupByHead, IterativeRoleNames | translate | L | normal | T-P2-13, T-P1-10 |
| [T-P2-11l](tasks/T-P2-11l-proof-port-l.md) | Proof port: RecordUnknownWidening, NumberGuardErasure | translate | M | normal | T-P2-13, T-P1-10 |
| [T-P2-11m](tasks/T-P2-11m-proof-port-m.md) | Proof port: FieldPathProject, PermissionProvenance (if landed by H-2) | translate | M | normal | T-P2-13, T-P1-10 |
| [T-P2-12](tasks/T-P2-12-census-e2e-bdd.md) | End-to-end census and BDD scenarios for translate/verify | translate | M | normal | T-P2-10, T-P0-13 |
| [T-P2-13](tasks/T-P2-13-proofs-scaffold.md) | TsLeanProofs scaffold and proof gates | translate | M | normal | T-P2-09, T-P2-07 |
| [T-P2-14](tasks/T-P2-14-lean-determinism.md) | Lean output determinism gate | translate | S | normal | T-P2-09 |
| [T-P2-16](tasks/T-P2-16-mutation-gate.md) | Mutation-testing gate for tsir, front and translate | translate | M | normal | T-P2-06, T-M0-16 |
| [T-P2-17](tasks/T-P2-17-p217-normative.md) | Normative layer for P2 ADRs | translate | S | normal | T-P2-12 |
| [T-P2-EXIT](tasks/T-P2-EXIT-p2-exit.md) | P2 exit: gates, proof-port report, ADRs Accepted | translate | S | normal | T-P2-11a, T-P2-11b, T-P2-11c, T-P2-11d, T-P2-11e, T-P2-11f, T-P2-11g, T-P2-11h, T-P2-11i, T-P2-11j, T-P2-11k, T-P2-11l, T-P2-11m, T-P2-12, T-P2-14, T-P2-16, T-P2-17, T-P0-EXIT, T-P1-EXIT |
