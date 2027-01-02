# Traceability

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-RTM |
> | History | [the changes of the specification](CHANGES.md), and the rows before them |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Traceability Matrix |

---

The chain: requirement → spec statement → design decision → acceptance scenario → KPI → evidence, with audit closure back to the requirement. Full scheme and enforcement rules: [`.harness/10-cross-cutting/traceability.md`](../.harness/10-cross-cutting/traceability.md); the asymmetry rule (forward completeness **and** backward validity, build fails on asymmetry) is EL-COUNCIL-06 §10.

## §1 Behavior to source

| Behavior file | Range | Source module |
| --- | --- | --- |
| `spec/behaviors/001-tslean-foundation.md` | BEH-EL-001 | `lean/TsLean/Result.lean`; `partial_fixpoint` bodies across `lean/TsLean` |
| `spec/behaviors/001-tslean-foundation.md` | BEH-EL-002 | `lean/TsLean/Num.lean` |
| `spec/behaviors/001-tslean-foundation.md` | BEH-EL-003 | `lean/TsLean/String.lean` |
| `spec/behaviors/001-tslean-foundation.md` | BEH-EL-004 | `lean/TsLean/Spec.lean`, `lean/TsLean/Examples/` |
| `spec/behaviors/002-p0-extract-pipeline.md` | BEH-EL-005 | root `pnpm-workspace.yaml`; `packages/*/package.json`; `lakefile.toml` |
| `spec/behaviors/002-p0-extract-pipeline.md` | BEH-EL-006 | `packages/front/src/tsapi.ts` (the sole unstable-API surface) |
| `spec/behaviors/002-p0-extract-pipeline.md` | BEH-EL-007 | `packages/tsir/src/schema.ts`; `packages/front/src/write.ts`; `scripts/gen-tsir-goldens.mjs` |
| `spec/behaviors/002-p0-extract-pipeline.md` | BEH-EL-008 | `packages/front/src/origin.ts`; `packages/front/src/registry/index.ts` |
| `spec/behaviors/002-p0-extract-pipeline.md` | BEH-EL-009 | `packages/front/src/project.ts`; `fixtures/type-baseline.json`; `scripts/check-fixture-types.mjs` |
| `spec/behaviors/003-claim-levels.md` | BEH-EL-010 | `packages/cli/src/claims.ts` (the judges, `claimInvariants`); `packages/cli/src/commands/verify.ts`, `analyze.ts`, `report.ts` (refuse to write a document that fails it) |
| `spec/behaviors/003-claim-levels.md` | BEH-EL-011 | `packages/smt/src/reify.ts`, `packages/smt/src/replay-target.ts`; `packages/cli/src/commands/analyze.ts` (`queryEvidence`); `packages/cli/src/claims.ts` (`judgeSpec`) |
| `spec/behaviors/003-claim-levels.md` | BEH-EL-012 | `packages/cli/src/claims.ts` (`judgeTheorem`, `theoremBoundaries`); `packages/cli/src/lean/kernel-audit.ts` (the kernel replay) |
| `spec/behaviors/004-tier1-ownership.md` | BEH-EL-013 | `packages/front/src/lower/receiver-mutation.ts`; `packages/front/src/lower/expr/lambda.ts` (`TSL-E302`: `lateCapturedWrite`, `assignedIdentifiers`, `foreignWrite`); `packages/front/src/ownership/captures.ts`, `local.ts`, `params.ts`, `integrate.ts` (`ownershipFindings`); `packages/translate/src/backward-mode.ts` |
| `spec/behaviors/004-tier1-ownership.md` | BEH-EL-014 | `packages/front/src/ownership/identity.ts`; `packages/front/src/ownership/integrate.ts` (`identityKeyViolations`) |
| `spec/behaviors/004-tier1-ownership.md` | BEH-EL-015 | `packages/front/src/ownership/exact.ts` (`analyzeExactness`); `packages/front/src/specs.ts` (`collectExactBoundaries`) |
| `spec/behaviors/004-tier1-ownership.md` | BEH-EL-016 | `packages/front/src/extract.ts` (`realmAssumptions(span)` on every module); `packages/front/src/ownership/realm.ts`; `packages/front/src/lower/expr/to-string.ts` (`refuseImplicitToString`); `packages/front/src/adapters/async.ts` (`crossAwaitStateRefusal`); `packages/cli/src/commands/verify.ts` (the assumption register) |
| `spec/behaviors/005-p2-translation.md` | BEH-EL-017 | `packages/translate/src/stmt.ts` (`emitForOf`, `emitLoop`, `runLoop`); `packages/translate/src/expr.ts` (`iterableList`); `packages/translate/src/funs.ts` (`partial_fixpoint`); `lean/TsLean/Loop.lean` (`run`, `monotone_run`, `run_eq_none_of_invariant`) |
| `spec/behaviors/005-p2-translation.md` | BEH-EL-018 | `packages/translate/src/stmt.ts` (`jumpLines`, `dispatch`: `TSL-E504`, `TSL-E506`; `emitTry`, `carriedTry`, `iterationTag`: `TSL-E505`); `packages/front/src/ownership/local.ts` (`analyzeLocalMutation`: `TSL-E306`); `packages/translate/src/refusal.ts` |
| `spec/behaviors/005-p2-translation.md` | BEH-EL-019 | `packages/cli/src/corpus.ts` (`writeLeanTree`, `generatedShape`, `generatedRootShape`); `packages/cli/src/lean/workspace.ts` (`checkWorkspace`); `packages/cli/src/pipeline/target.ts`; `packages/cli/src/commands/translate.ts`; `scripts/gen-corpus-lean.mjs`; `packages/translate/src/externals.ts` (`External.lean`: one `opaque` per signature) |
| `spec/behaviors/005-p2-translation.md` | BEH-EL-020 | `scripts/check-lean-axioms.mjs`; `packages/cli/src/lean/kernel-audit.ts`, `packages/cli/src/lean/audit.ts` (`auditLibrary`); `packages/cli/src/claims.ts` (`judgeTheorem`) |
| `spec/behaviors/006-p4-drt.md` | BEH-EL-021 | `packages/drt/src/run.ts` (`runDrt`, `classifyCase`); `packages/drt/src/report.ts` (`finalizeReport`); `packages/drt/src/compare.ts` (`classify`); `packages/drt/src/tsrunner.ts`; `packages/drt/src/arbitrary.ts` (`argumentsArbitrary`); `packages/cli/src/commands/drt.ts`; `packages/cli/src/pipeline/drt-corpus.ts` (`corpusFunctions`, `buildOracle`); `scripts/check-steps/80-drt-pr.mjs`; `scripts/drt-mutation.mjs` |
| `spec/behaviors/006-p4-drt.md` | BEH-EL-022 | `packages/tsir/src/value.ts` (`toJson`, `fromJson`, `isCanonical`, `resolveShared`); `lean/TsLean/Value.lean` (`toJsonWith`, `decodeJson`); `packages/drt/src/compare.ts` (`compareValues`) |
| `spec/behaviors/006-p4-drt.md` | BEH-EL-023 | `packages/drt/src/run.ts` (the `outside` bucket and its reasons, the six-times re-run); `packages/drt/src/report.ts` (`outsideDrift`); `packages/cli/src/commands/drt.ts` (`--pin`, `pinLines`); `.reports/tsl/drt/pr.json` (the pin) |
| `spec/behaviors/006-p4-drt.md` | BEH-EL-024 | `packages/drt/src/run.ts` (`functionSeed`, `investigate`); `packages/drt/src/report.ts` (`mergeReports`, `BLIND_SPOTS`); `packages/cli/src/pipeline/drt-corpus.ts` (`profileCases`); `packages/cli/src/claims.ts` (`judgeFidelity`) |
| `spec/behaviors/007-p5-library-adapters.md` | BEH-EL-025 | `packages/tsir/src/schema.ts` (the node kinds, `genBlock.lib`); the adapter `packages/front/src/adapters/effect.ts`, `packages/front/src/adapters/effect-syntax.ts`, `packages/front/src/adapters/effect-types.ts`, `packages/front/src/adapters/effect-release.ts`, `packages/front/src/adapters/effect-brand.ts`, `packages/front/src/adapters/effect-match.ts`, `packages/front/src/adapters/effect-match-place.ts`, `packages/front/src/registry/effect.ts` (`EFFECT_ROWS`), `packages/translate/src/effect.ts`, `packages/translate/src/effect-types.ts`, `lean/TsLean/Lib/Effect.lean`, `packages/drt/src/effect.ts`, `packages/drt/src/effect-gate.ts`; the core seams (the closed list of BEH-EL-025 and INV-EL-021) `packages/front/src/lower/expr/call.ts`, `packages/front/src/lower/expr/field.ts`, `packages/front/src/lower/expr/index-read.ts`, `packages/front/src/lower/expr/union-key.ts`, `packages/front/src/lower/expr/var.ts`, `packages/front/src/lower/expr/wider-record.ts`, `packages/front/src/lower/expr/yield-star.ts`, `packages/front/src/lower/gen.ts`, `packages/front/src/lower/stmt.ts`, `packages/front/src/lower/module.ts`, `packages/front/src/lower/module-init.ts`, `packages/front/src/types/brand.ts`, `packages/front/src/types/classes.ts`, `packages/front/src/types/collect.ts`, `packages/front/src/types/structural.ts`, `packages/front/src/types/map-type.ts`, `packages/front/src/ownership/external.ts`, `packages/front/src/ownership/realm.ts`, `packages/front/src/no-prototype.ts`, `packages/front/src/predicate-uses.ts`, `packages/front/src/diagnostics.ts`, `packages/front/src/index.ts`, `packages/front/src/extract.ts`, `packages/translate/src/expr/call.ts`, `packages/translate/src/expr/emit.ts`, `packages/translate/src/expr/ext-call.ts`, `packages/translate/src/expr/lib-call.ts`, `packages/translate/src/stmt.ts`, `packages/translate/src/convert.ts`, `packages/translate/src/held-types.ts`, `packages/translate/src/types.ts`, `packages/translate/src/codec.ts`, `packages/translate/src/oracle.ts`, `packages/tsir/src/flows.ts`, `packages/drt/src/tsrunner.ts`, `packages/drt/src/run.ts`, `packages/cli/src/key-order.ts`, `packages/cli/src/commands/verify.ts`, `packages/cli/src/assumption-families.ts`, `packages/translate/src/operations.ts`; the precedents `packages/front/src/adapters/async.ts`, `packages/front/src/adapters/json.ts`, `packages/translate/src/adapters/json.ts`, `lean/TsLean/Lib/Json.lean` |
| `spec/behaviors/007-p5-library-adapters.md` | BEH-EL-026 | `packages/front/src/origin.ts` (`resolveOrigin`, `readPackage`); `packages/front/src/registry/index.ts` (`modelIdForOrigin`, `packageRange`); `packages/front/src/registry/effect.ts`; `packages/front/src/adapters/effect.ts` |
| `spec/behaviors/007-p5-library-adapters.md` | BEH-EL-027 | `packages/front/src/adapters/effect.ts` (the §10 encoding; `effectAssumptions`, the located sequential-only assumption `a:effect.sequential.<name>` of EL-COMP-011 §7, tested by `packages/front/test/t-p5-17-effect-sequential-assumption.test.ts`); `packages/translate/src/effect.ts` (`emitEffectCall`, `emitYieldStar`, `effectCallLift`); `lean/TsLean/Lib/Effect.lean` (`EffM`, `EffFault`, `liftJs`, `embed`); `packages/front/src/registry/effect.ts` (`EffectRow.contract`); `packages/front/src/lower/stmt.ts` (`TSL-E404`) |
| `spec/behaviors/007-p5-library-adapters.md` | BEH-EL-028 | `packages/front/src/adapters/effect.ts` (`TSL-E401`–`TSL-E405`); `packages/front/src/lower/module.ts` (the declaration forms, `TSL-E402`, `TSL-E403`); `packages/front/src/lower/stmt.ts` (`TSL-E404`) |

## §2 Invariant traceability

| Invariant | Description | Enforced by | Test |
| --- | --- | --- | --- |
| INV-EL-001 | Grid rows agree with Node | `pnpm check` steps 49 + 51 | `lean/TsLean/Tests/GridNum.lean`, `GridString.lean` |
| INV-EL-002 | Array/collections grid rows agree with Node | `pnpm check` steps 49 + 51 | `lean/TsLean/Tests/GridArray.lean`, `GridCollections.lean` |
| INV-EL-003 | Axiom hygiene of the Lean libraries | `pnpm check` step 51 | `scripts/check-lean-axioms.mjs TsLean` |
| INV-EL-004 | Fault channels are distinguishable | `pnpm check` step 51 | `lean/TsLean/Tests/Result.lean` |
| INV-EL-005 | Monadic combinators are monotone-registered | `pnpm check` steps 51 + 52 | `lean/TsLean/Tests/Array.lean`, `lean/TsLean/Examples/` |
| INV-EL-006 | Workspace boundaries hold | `pnpm check` steps 10 + 60 | `pnpm typecheck:packages` |
| INV-EL-007 | One TypeScript API import surface | `pnpm check` steps 70 + 60 | `scripts/check-front-hygiene.mjs`, `packages/front/src/tsapi.ts` |
| INV-EL-008 | TSIR artifacts validate and are deterministic | `pnpm check` steps 71 + 72 | `scripts/check-determinism.mjs --tsir`, `scripts/gen-tsir-goldens.mjs --check` |
| INV-EL-009 | Recognition flows only through origin | `pnpm check` step 70 | `scripts/check-front-hygiene.mjs`, `packages/front/test/origin.test.ts`, REQ-EL-011 BDD-S40 |
| INV-EL-010 | Extracted input is type-valid | `pnpm check` steps 12 + 72 | `scripts/check-fixture-types.mjs`, `fixtures/golden/tsir/manifest.json`, REQ-EL-011 BDD-S38/S39, REQ-EL-012 BDD-S44 |
| INV-EL-011 | Every recorded claim level is re-derivable from its evidence | `pnpm check` step 90 | `scripts/check-report-claims.mjs`, `packages/cli/test/claims.test.ts`, `packages/cli/test/verify.test.ts`, `packages/cli/test/report.test.ts`, REQ-EL-012 BDD-S41/S43/S45, REQ-EL-013 BDD-S51 |
| INV-EL-012 | A solver answer is never stronger than its replay and its bound | `pnpm check` step 90 | `packages/smt/test/replay-rules.test.ts`, `packages/cli/test/analyze.test.ts`, `packages/cli/test/claims.test.ts`, REQ-EL-013 BDD-S46..S50 |
| INV-EL-013 | No translated mutation is observable through another reference | `pnpm check` vitest phase | `packages/front/test/ownership-corpus.test.ts`, `ownership-local.test.ts`, `ownership-params.test.ts`, `ownership-integration.test.ts`, `receiver-mutation.test.ts`, `capture-read.test.ts`, `block-lambda.test.ts`, `packages/translate/test/backward-mode.test.ts`, REQ-EL-011 BDD-S52/S53 |
| INV-EL-014 | No object identity and no inexact reflection is modelled | `pnpm check` vitest phase | `packages/front/test/ownership-corpus.test.ts`, `ownership-identity.test.ts`, `ownership-exact.test.ts`, `reflective-reads.test.ts`, REQ-EL-011 BDD-S54/S55 |
| INV-EL-015 | Every extracted module states the realm it assumes | `pnpm check` step 72 + vitest phase | `packages/front/test/ownership-realm.test.ts`, `ownership-corpus.test.ts`, `adapter-async.test.ts`, `lower-expr.test.ts`, `packages/cli/test/verify.test.ts`, REQ-EL-011 BDD-S56 |
| INV-EL-016 | A translated loop keeps its JavaScript control flow, or is refused | `pnpm check` vitest phase + steps 53, 74, 75 | `packages/translate/test/loops.test.ts`, `stmt.test.ts`, `funs.test.ts`, `packages/front/test/ownership-local.test.ts`, `ownership-corpus.test.ts`, `scripts/gen-loop-examples.mjs --check`, REQ-EL-012 BDD-S57..S59 |
| INV-EL-017 | Regeneration never overwrites a hand-written file, and the generated tree is reproducible | `pnpm check` step 74 + vitest phase | `scripts/gen-corpus-lean.mjs`, `packages/cli/test/verify.test.ts`, `packages/cli/test/pipeline.test.ts`, REQ-EL-012 BDD-S60 |
| INV-EL-018 | A DRT case passes only when both sides agree through `tsl-value/0` | `pnpm check` step 80 + vitest phase | `scripts/check-steps/80-drt-pr.mjs`, `packages/drt/test/run.test.ts`, `compare.test.ts`, `arbitrary.test.ts`, `packages/cli/test/drt-gate.test.ts`, `drt-post-state.test.ts`, `scripts/drt-mutation.mjs`, REQ-EL-014 BDD-S62..S65 |
| INV-EL-019 | `tsl-value/0` has one canonical document per value, and both sides decode it alike | `pnpm check` step 51 + vitest phase | `packages/tsir/test/value.test.ts`, `value.property.test.ts`, `value.codec.test.ts`, `lean/TsLean/Tests/Value.lean`, `packages/drt/test/compare.test.ts`, REQ-EL-014 BDD-S63 |
| INV-EL-020 | DRT evidence is reproducible from its seed | `pnpm check` step 80 + vitest phase | `packages/cli/test/drt-gate.test.ts`, `packages/cli/test/drt.test.ts`, `packages/drt/test/run.test.ts`, REQ-EL-014 BDD-S62/S63 |
| INV-EL-021 | The core models no library; the Effect adapter is reached only at a closed list of core seams | `pnpm check` vitest phase + step 70 | `tests/t-p5-08-adapter-boundary.test.ts`, `scripts/check-front-hygiene.mjs` |
| INV-EL-022 | An Effect construct is lowered by an adapter row matched by origin, or refused, located | `pnpm check` vitest phase + step 72 | `packages/front/test/adapter-effect.test.ts`, `effect-adapter-golden.test.ts`, `origin.test.ts`, `fixtures/golden/tsir/manifest.json`, REQ-EL-011 BDD-S40/S66/S67 |
| INV-EL-023 | An exception raised while an Effect runs is a defect, never a typed failure | `pnpm check` steps 50 + 51 + vitest phase | `lean/TsLean/Lib/Effect.lean`, `lean/TsLean/Tests/Effect.lean`, `packages/translate/test/effect-gen-emission.test.ts`, `packages/front/test/adapter-effect.test.ts`, REQ-EL-011 BDD-S67 |

## §3 Decision traceability

| Decision | Title | Affected invariants |
| --- | --- | --- |
| ADR-EL-007 | Translated code lives in the `JsResult` carrier; recursion uses `partial_fixpoint` | INV-EL-004, INV-EL-005 |
| ADR-EL-008 | `JsNum`: checked safe-integer arithmetic with explicit model failures | INV-EL-001 |
| ADR-EL-009 | `JsString`: UTF-16 code units with first-class lone surrogates | INV-EL-001, INV-EL-002 |
| ADR-EL-011 | `TsLean.Spec` is the one stable proof surface | INV-EL-003, INV-EL-005 |
| ADR-EL-002 | The code base is a pnpm workspace of packages plus Lean libraries | INV-EL-006 |
| ADR-EL-003 | The front-end uses the TS7 checker API behind one adapter module | INV-EL-007 |
| ADR-EL-004 | TSIR is a versioned JSON contract defined with Effect Schema | INV-EL-008 |
| ADR-EL-005 | Library constructs are recognized by declaration origin, never name text | INV-EL-009 |
| ADR-EL-006 | Only type-valid input is verified; advisories are advisory; strict required | INV-EL-010 |
| ADR-EL-010 | `for…of` over finite collections becomes Lean `for`; other loops become the `partial_fixpoint` loop combinator; early exits are loop outcomes | INV-EL-016 |
| ADR-EL-012 | Tier-1 ownership: functional translation only under proven uniqueness; identity operations on primitives only; reflective operations require exactness; realm assumptions are declared | INV-EL-013, INV-EL-014, INV-EL-015 |
| ADR-EL-013 | Generated, External and Proof files are separate; regeneration never overwrites hand-written files; no `axiom` in generated or library code | INV-EL-017, INV-EL-003 |
| ADR-EL-014 | Differential random testing with the `tsl-value/0` encoding is the translation-validation gate | INV-EL-018, INV-EL-019, INV-EL-020 |
| ADR-EL-015 | Z3 is an untrusted analyzer; reports distinguish PROVEN, BOUNDED, TESTED, REFUTED and ASSUMED; kernel-checked SMT comes only through reconstructed proofs | INV-EL-011, INV-EL-012 |
| ADR-EL-016 | Effect is a library adapter, not part of the core | INV-EL-021, INV-EL-022, INV-EL-023, INV-EL-009 |

## §4 Test file map

| Test file | Covers |
| --- | --- |
| `lean/TsLean/Tests/Result.lean` | BEH-EL-001 (INV-EL-004) |
| `lean/TsLean/Tests/GridNum.lean` | BEH-EL-002 (INV-EL-001) |
| `lean/TsLean/Tests/GridNumBoundary.lean` | BEH-EL-002 (INV-EL-001) |
| `lean/TsLean/Tests/GridString.lean` | BEH-EL-003 (INV-EL-001) |
| `lean/TsLean/Tests/GridArray.lean` | BEH-EL-002/003 numeric-element semantics (INV-EL-002) |
| `lean/TsLean/Tests/GridCollections.lean` | Map/Set/Math/Object semantics (INV-EL-002) |
| `lean/TsLean/Tests/Array.lean` | BEH-EL-001 (INV-EL-005) |
| `lean/TsLean/Examples/` | BEH-EL-004 (INV-EL-003) |
| `packages/front/test/origin.test.ts` | BEH-EL-008 (INV-EL-009) |
| `packages/front/test/diagnostics.test.ts` | BEH-EL-009 (INV-EL-010) |
| `packages/front/test/write.test.ts` | BEH-EL-007 (INV-EL-008) |
| `packages/tsir/test/version.test.ts` | BEH-EL-007 (INV-EL-008) |
| `packages/cli/test/claims.test.ts` | BEH-EL-010, BEH-EL-011, BEH-EL-012 (INV-EL-011, INV-EL-012) |
| `packages/cli/test/report.test.ts` | BEH-EL-010 (INV-EL-011) |
| `packages/cli/test/analyze.test.ts` | BEH-EL-011 (INV-EL-012) |
| `packages/smt/test/replay-rules.test.ts` | BEH-EL-011 (INV-EL-012) |
| `packages/front/test/ownership-corpus.test.ts` | BEH-EL-013..016 (INV-EL-013, INV-EL-014, INV-EL-015) |
| `packages/front/test/ownership-local.test.ts`, `ownership-params.test.ts`, `ownership-integration.test.ts`, `receiver-mutation.test.ts`, `capture-read.test.ts`, `block-lambda.test.ts` | BEH-EL-013 (INV-EL-013) |
| `packages/translate/test/backward-mode.test.ts` | BEH-EL-013 (INV-EL-013) |
| `packages/front/test/ownership-identity.test.ts` | BEH-EL-014 (INV-EL-014) |
| `packages/front/test/ownership-exact.test.ts`, `reflective-reads.test.ts` | BEH-EL-015 (INV-EL-014) |
| `packages/front/test/ownership-realm.test.ts`, `adapter-async.test.ts` | BEH-EL-016 (INV-EL-015) |
| `packages/translate/test/loops.test.ts`, `stmt.test.ts`, `funs.test.ts` | BEH-EL-017, BEH-EL-018 (INV-EL-016) |
| `packages/cli/test/verify.test.ts` (translate beyond the corpus), `packages/cli/test/pipeline.test.ts` | BEH-EL-019 (INV-EL-017) |
| `packages/cli/test/axiom-audit.test.ts`, `lean-audit.test.ts` | BEH-EL-020 (INV-EL-003) |
| `packages/drt/test/run.test.ts`, `compare.test.ts`, `arbitrary.test.ts`, `packages/cli/test/drt-gate.test.ts`, `drt-post-state.test.ts`, `drt.test.ts` | BEH-EL-021, BEH-EL-023, BEH-EL-024 (INV-EL-018, INV-EL-020) |
| `packages/tsir/test/value.test.ts`, `value.property.test.ts`, `value.codec.test.ts`, `lean/TsLean/Tests/Value.lean` | BEH-EL-022 (INV-EL-019) |
| `tests/t-p5-08-adapter-boundary.test.ts` | BEH-EL-025 (INV-EL-021) |
| `packages/front/test/adapter-effect.test.ts`, `effect-adapter-golden.test.ts`, `effect-row-handoff.test.ts`, `origin.test.ts` | BEH-EL-026, BEH-EL-027, BEH-EL-028 (INV-EL-022, INV-EL-023) |
| `packages/translate/test/effect-gen-emission.test.ts`, `lean/TsLean/Tests/Effect.lean` | BEH-EL-027 (INV-EL-023) |
| `features/ts_lean_extract.feature`, run by `features/ts_lean_extract*.steps.test.ts` | BEH-EL-008, BEH-EL-009 (REQ-EL-011); BEH-EL-013..016 (REQ-EL-011 BDD-S52..S56, INV-EL-013..015); BEH-EL-026..028 (REQ-EL-011 BDD-S40, S66, S67, INV-EL-022, INV-EL-023) |
| `features/ts_lean_verify.feature`, run by `features/ts_lean_verify*.steps.test.ts` | BEH-EL-009 (REQ-EL-012 BDD-S44); the `tsl-report/1` claim levels of EL-COMP-013 (REQ-EL-012 BDD-S41..S43, S45); BEH-EL-017..020 (REQ-EL-012 BDD-S57..S61, INV-EL-016, INV-EL-017, INV-EL-003) |
| `features/ts_lean_analyze.feature`, run by `features/ts_lean_analyze*.steps.test.ts` | BEH-EL-011 (REQ-EL-013 BDD-S46..S50, INV-EL-012); the `ts-lean report` half of BEH-EL-010 (REQ-EL-013 BDD-S51, INV-EL-011) |
| `features/ts_lean_drt.feature`, run by `features/ts_lean_drt*.steps.test.ts` | BEH-EL-021..024 (REQ-EL-014 BDD-S62..S65, INV-EL-018, INV-EL-019, INV-EL-020) |
| `tests/tsl-census-e2e.test.ts` | TSL-C1 end to end: `scripts/tsl-census.mjs --translate` (lean-checked / lean-failed / lean-blocked attribution through the source maps) |

## §5 Acceptance scenario traceability

Seeded with the migrated feature files (CCR-EL-001). The Behavior column is intentionally empty — behaviors do not exist yet; populating it is DP-1 work, and `check-traceability` (DoD 5) will fail any `@REQ-EL` tag absent from this table.

| Tag | Feature file | Behavior |
| --- | ------------ | -------- |
| REQ-EL-001 | `features/idempotent_payment.feature` (UC-A) | — |
| REQ-EL-002 | `features/transfer_invariants.feature` (UC-B) | — |
| REQ-EL-003 | `features/authorization.feature` (UC-C) | — |
| REQ-EL-004 | `features/state_machine.feature` (UC-D) | — |
| REQ-EL-005 | `features/resource_lifecycle.feature` (UC-E) | — |
| REQ-EL-006 | `features/data_validation.feature` (UC-F) | — |
| REQ-EL-007 | `features/extraction_subset.feature` (UC-TOOL) | — |
| REQ-EL-008 | `features/determinism.feature` (UC-TOOL) | — |
| REQ-EL-009 | `features/diagnostics.feature` (UC-TOOL) | — |
| REQ-EL-010 | `features/ci_proof_gate.feature` (UC-TOOL) | — |
| REQ-EL-011 | `features/ts_lean_extract.feature` (UC-TOOL) | BEH-EL-008, BEH-EL-009, BEH-EL-013..016, BEH-EL-026..028 |
| REQ-EL-012 | `features/ts_lean_verify.feature` (UC-TOOL) | BEH-EL-009, BEH-EL-017..020 |
| REQ-EL-013 | `features/ts_lean_analyze.feature` (UC-TOOL) | BEH-EL-010, BEH-EL-011 |
| REQ-EL-014 | `features/ts_lean_drt.feature` (UC-TOOL) | BEH-EL-021..024 |

Scenario-level identity remains `BDD-Snn` per BDD-T1 (EL-COUNCIL-04-BDD §3); the 36-row scenario skeleton lives in artifact 04 §6 and migrates into §6 here as obligations land.

## §6 Coverage targets

Empty — targets are set per package as packages exist (trigger: first `src/` package, DP-1). Format: | Scope | Statements | Branches | Enforced by |
