# M0 baseline

> Measured 2026-09-26 for T-M0-01. All commands ran from the repository checkout unless the command says otherwise.

## Repository baseline

The baseline commit is `52c6a5b99b97926a523f567f312a6a37620f9c04`.

```console
$ git status --short
```

The command produced no output: `main` was clean when measured.

```console
$ git rev-parse HEAD
52c6a5b99b97926a523f567f312a6a37620f9c04
```

```console
$ git log -1 --format=fuller
commit 52c6a5b99b97926a523f567f312a6a37620f9c04
Author:     leaderiop <leaderiop@gmail.com>
AuthorDate: Sat Sep 26 09:03:27 2026 +0200
Commit:     leaderiop <leaderiop@gmail.com>
CommitDate: Sat Sep 26 09:03:27 2026 +0200

    plan(claim): T-M0-01 Record the baseline (SHA, CCR mark, corpus, qadi SHA) [codex-a]
```

The CCR high-water mark is `CCR-EL-090`.

```console
$ grep -o 'CCR-EL-[0-9]*' spec/README.md | sort -V | tail -1
CCR-EL-090
```

## Legacy corpus inventory

The legacy application corpus contains 47 fixture files.

```console
$ ls fixtures/apps | wc -l
      47
```

Files (`ls -1 fixtures/apps`):

```text
authorization-service.ts
class-service-port.ts
combining-algorithms.ts
cross-module-tagged-error.ts
decision-fold.ts
decisions-fail-closed.ts
evaluator-kernels.ts
field-path-project.ts
field-path-shape.ts
group-by-head.ts
identity-schema.ts
inline-object-param.ts
iterative-json-depth-guard.ts
iterative-role-names.ts
json-depth-guard.ts
json-get-by-path.ts
json-predicates.ts
label-lattice.ts
ledger-service.ts
matcher-eval.ts
matcher-refs.ts
matcher-union.ts
number-guard-erasure.ts
payment-port.ts
payment-service.ts
permission-key.ts
permission-provenance.ts
permission-support.ts
policy-field-options.ts
policy-history-options.ts
policy-relationship-signature.ts
policy-trees.ts
predicate-agreement.ts
predicate-tree.ts
record-unknown-widening.ts
role-permissions.ts
rule-policy-mutual.ts
schema-alias-widening.ts
schema-struct-widening.ts
schema-union-widening.ts
security-label.ts
service-port.ts
signature-history.ts
simplify-policy.ts
tagged-data-union.ts
visible-fields.ts
void-and-return-record.ts
```

The legacy proof corpus contains 46 proof files.

```console
$ ls proof/Proof | wc -l
      46
```

Files (`ls -1 proof/Proof`):

```text
AuthorizationSafety.lean
ChainSafety.lean
ClassServicePort.lean
CombiningAlgorithms.lean
CrossModuleTaggedError.lean
DecisionFold.lean
DecisionsFailClosed.lean
EvaluatorKernels.lean
FieldPathProject.lean
FieldPathShape.lean
GroupByHead.lean
InlineObjectParam.lean
IterativeJsonDepthGuard.lean
IterativeRoleNames.lean
JsonDepthGuard.lean
JsonGetByPath.lean
JsonPredicates.lean
LabelLattice.lean
LedgerAccounting.lean
MatcherEval.lean
MatcherRefs.lean
MatcherUnion.lean
NumberGuardErasure.lean
PaymentIdempotency.lean
PaymentPort.lean
PermissionKey.lean
PermissionProvenance.lean
PolicyFieldOptions.lean
PolicyHistoryOptions.lean
PolicyRelationshipSignature.lean
PredicateAgreement.lean
PredicateTree.lean
RecordUnknownWidening.lean
RolePermissions.lean
RulePolicyMutual.lean
SchemaAliasWidening.lean
SchemaStructWidening.lean
SchemaUnionWidening.lean
SecurityLabel.lean
ServicePort.lean
SignatureHistory.lean
SimplifyPolicy.lean
TaggedDataUnion.lean
TransferSafety.lean
VisibleFields.lean
VoidAndReturnRecord.lean
```

## qadi baseline

The qadi checkout is pinned at `dd4d247987903b4fb1fb49d13e8a30df9fef646d`.

```console
$ git -C ../qadi rev-parse HEAD
dd4d247987903b4fb1fb49d13e8a30df9fef646d
```

The recorded legacy census is `.reports/pilot/qadi-census.json`, format `el-census/0`, generated at `2026-09-25T08:45:27.111Z` from `../qadi/packages/core/src`.

```console
$ jq '.summary | {modules, declaredTotal, extractedTotal, refusedTotal, reexportsTotal, wiringTotal, extractionRate}' .reports/pilot/qadi-census.json
{
  "modules": 42,
  "declaredTotal": 554,
  "extractedTotal": 226,
  "refusedTotal": 221,
  "reexportsTotal": 39,
  "wiringTotal": 68,
  "extractionRate": 0.4079
}
```

Headline: 226 of 554 declarations extracted, an extraction rate of 40.79%.

## H-2 decision

The human owner resolved H-2 on 2026-09-26: the in-flight round landed as commit `abe2d6f` with `CCR-EL-089/090` after a green `pnpm check`, and the idiom freeze defined by ADR-EL-001 was approved from that commit.

Source: `.plan/DECISIONS-NEEDED.md`, H-2 resolution log.
