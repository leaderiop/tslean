# P0 parity — legacy pipeline vs `@ts-lean/front` extraction (T-P0-14)

> **Status:** Generated 2026-09-28 from `fixtures/golden/tsir/manifest.json`
> (regenerate the table with `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --report`).
> Strangler-fig safety net per ARCHITECTURE §5: a legacy-accepted fixture may
> only lose declarations to the new pipeline with a recorded justification.

## Justification legend

| Category | Meaning |
| --- | --- |
| `ill-typed` | The fixture does not type-check under `fixtures/tsconfig.json`; the legacy pipeline never verified it either (type baseline is empty since CCR-EL-102, so today this category is always empty). |
| `nat-semantics` | The legacy model's unsound Nat arithmetic (ADR-EL-008 §Consequences) accepted what the checked safe-integer model refuses. |
| `deferred:<task-id>` | The construct is outside the v0 subset **by design** (EL-COMP-008/EL-COMP-016); the governing register is T-P0-21's construct-coverage table, which owns every per-construct modelled/refused decision. |
| `bug:<task-id>` | A genuine regression; a follow-up task MUST exist. None today. |

## Reconciliation with the legacy dashboard

`.reports/data/extraction-dashboard.json` snapshots 32 positive files
(all extracted) and 36 negative files (all correct rejections) with 0
misfires. Since that snapshot, more fixtures were born (CCR-EL-041/042 and
later): `fixtures/apps/` now holds 47 modules. All 47 are legacy-accepted;
the table below is the per-fixture new-pipeline result for every one of
them. The 36 negative fixtures are refusal-corpus members — the new
pipeline refuses them by design and their refusals live in the negative
gate, not in this table.

## Per-fixture parity

| Fixture | Legacy | New extraction | Refused (codes) | Justification |
| --- | --- | --- | --- | --- |
| `apps/authorization-service.ts` | accepted | 1 declaration(s) refused | TSL-E101×1 | `deferred:T-P0-21` |
| `apps/class-service-port.ts` | accepted | 2 declaration(s) refused | TSL-E121×1 TSL-E213×1 | `deferred:T-P0-21` |
| `apps/combining-algorithms.ts` | accepted | all declarations extracted | — | — |
| `apps/cross-module-tagged-error.ts` | accepted | 2 declaration(s) refused | TSL-E121×1 TSL-E111×1 | `deferred:T-P0-21` |
| `apps/decision-fold.ts` | accepted | 1 declaration(s) refused | TSL-E118×1 | `deferred:T-P0-21` |
| `apps/decisions-fail-closed.ts` | accepted | 1 declaration(s) refused | TSL-E101×1 | `deferred:T-P0-21` |
| `apps/evaluator-kernels.ts` | accepted | all declarations extracted | — | — |
| `apps/field-path-project.ts` | accepted | 3 declaration(s) refused | TSL-E106×2 TSL-E101×1 | `deferred:T-P0-21` |
| `apps/field-path-shape.ts` | accepted | all declarations extracted | — | — |
| `apps/group-by-head.ts` | accepted | all declarations extracted | — | — |
| `apps/identity-schema.ts` | accepted | 1 declaration(s) refused | TSL-E107×1 | `deferred:T-P0-21` |
| `apps/inline-object-param.ts` | accepted | all declarations extracted | — | — |
| `apps/iterative-json-depth-guard.ts` | accepted | 2 declaration(s) refused | TSL-E101×2 | `deferred:T-P0-21` |
| `apps/iterative-role-names.ts` | accepted | 4 declaration(s) refused | TSL-E118×3 TSL-E122×1 | `deferred:T-P0-21` |
| `apps/json-depth-guard.ts` | accepted | 2 declaration(s) refused | TSL-E101×2 | `deferred:T-P0-21` |
| `apps/json-get-by-path.ts` | accepted | 3 declaration(s) refused | TSL-E101×3 | `deferred:T-P0-21` |
| `apps/json-predicates.ts` | accepted | 4 declaration(s) refused | TSL-E101×4 | `deferred:T-P0-21` |
| `apps/label-lattice.ts` | accepted | all declarations extracted | — | — |
| `apps/ledger-service.ts` | accepted | 1 declaration(s) refused | TSL-E101×1 | `deferred:T-P0-21` |
| `apps/matcher-eval.ts` | accepted | 1 declaration(s) refused | TSL-E118×1 | `deferred:T-P0-21` |
| `apps/matcher-refs.ts` | accepted | 1 declaration(s) refused | TSL-E118×1 | `deferred:T-P0-21` |
| `apps/matcher-union.ts` | accepted | 19 declaration(s) refused | TSL-E103×13 TSL-E213×3 TSL-E214×2 TSL-E107×1 | `deferred:T-P0-21` |
| `apps/number-guard-erasure.ts` | accepted | all declarations extracted | — | — |
| `apps/payment-port.ts` | accepted | 2 declaration(s) refused | TSL-E101×1 TSL-E213×1 | `deferred:T-P0-21` |
| `apps/payment-service.ts` | accepted | 2 declaration(s) refused | TSL-E214×1 TSL-E101×1 | `deferred:T-P0-21` |
| `apps/permission-key.ts` | accepted | 1 declaration(s) refused | TSL-E122×1 | `deferred:T-P0-21` |
| `apps/permission-provenance.ts` | accepted | 2 declaration(s) refused | TSL-E118×2 | `deferred:T-P0-21` |
| `apps/permission-support.ts` | accepted | 3 declaration(s) refused | TSL-E122×2 TSL-E110×1 | `deferred:T-P0-21` |
| `apps/policy-field-options.ts` | accepted | 1 declaration(s) refused | TSL-E214×1 | `deferred:T-P0-21` |
| `apps/policy-history-options.ts` | accepted | 1 declaration(s) refused | TSL-E214×1 | `deferred:T-P0-21` |
| `apps/policy-relationship-signature.ts` | accepted | 4 declaration(s) refused | TSL-E214×3 TSL-E101×1 | `deferred:T-P0-21` |
| `apps/policy-trees.ts` | accepted | 1 declaration(s) refused | TSL-E118×1 | `deferred:T-P0-21` |
| `apps/predicate-agreement.ts` | accepted | all declarations extracted | — | — |
| `apps/predicate-tree.ts` | accepted | 3 declaration(s) refused | TSL-E118×3 | `deferred:T-P0-21` |
| `apps/record-unknown-widening.ts` | accepted | 2 declaration(s) refused | TSL-E106×2 | `deferred:T-P0-21` |
| `apps/role-permissions.ts` | accepted | 2 declaration(s) refused | TSL-E118×2 | `deferred:T-P0-21` |
| `apps/rule-policy-mutual.ts` | accepted | 8 declaration(s) refused | TSL-E103×8 | `deferred:T-P0-21` |
| `apps/schema-alias-widening.ts` | accepted | 4 declaration(s) refused | TSL-E107×3 TSL-E108×1 | `deferred:T-P0-21` |
| `apps/schema-struct-widening.ts` | accepted | 5 declaration(s) refused | TSL-E213×2 TSL-E107×1 TSL-E106×1 TSL-E108×1 | `deferred:T-P0-21` |
| `apps/schema-union-widening.ts` | accepted | 13 declaration(s) refused | TSL-E103×6 TSL-E213×3 TSL-E214×2 TSL-E107×1 TSL-E101×1 | `deferred:T-P0-21` |
| `apps/security-label.ts` | accepted | 2 declaration(s) refused | TSL-E213×2 | `deferred:T-P0-21` |
| `apps/service-port.ts` | accepted | 3 declaration(s) refused | TSL-E101×2 TSL-E213×1 | `deferred:T-P0-21` |
| `apps/signature-history.ts` | accepted | 4 declaration(s) refused | TSL-E213×3 TSL-E121×1 | `deferred:T-P0-21` |
| `apps/simplify-policy.ts` | accepted | 5 declaration(s) refused | TSL-E103×5 | `deferred:T-P0-21` |
| `apps/tagged-data-union.ts` | accepted | 10 declaration(s) refused | TSL-E121×6 TSL-E111×2 TSL-E103×2 | `deferred:T-P0-21` |
| `apps/visible-fields.ts` | accepted | all declarations extracted | — | — |
| `apps/void-and-return-record.ts` | accepted | 1 declaration(s) refused | TSL-E214×1 | `deferred:T-P0-21` |

## Totals

- 47/47 app modules covered by TSIR goldens (`fixtures/golden/tsir/`).
- Refused declarations across the corpus: see `manifest.json` → `refused`
  (127 at generation time); every one carries its registered TSL-E code and
  the `deferred:T-P0-21` justification — the v0 construct boundary, not a
  regression. 0 `bug:` rows; no fixture-specific front-end code was added
  (ADR-EL-001).
- Goldens exclude advisory diagnostics (review I4): the manifest records
  error-category diagnostics only.
