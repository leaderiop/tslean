---
id: T-P6-361
title: "Split `front/src/lower/expr.ts` (5,334 lines) into one module per kind of expression, without changing one byte of output"
phase: P6
lane: front
status: done
owner: wf198-impl-T-P6-361
claimed_at: 2026-12-27T01:23Z
size: L
priority: critical-path
depends_on: [T-P6-218, T-P6-263, T-P6-293]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/expr/absentable.ts"
  - "packages/front/src/lower/expr/arguments.ts"
  - "packages/front/src/lower/expr/array.ts"
  - "packages/front/src/lower/expr/assume-cast.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/lower/expr/call-claims.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/checker-types.ts"
  - "packages/front/src/lower/expr/class-members.ts"
  - "packages/front/src/lower/expr/compound-assignment.ts"
  - "packages/front/src/lower/expr/cond.ts"
  - "packages/front/src/lower/expr/constant-value.ts"
  - "packages/front/src/lower/expr/date-operand.ts"
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/front/src/lower/expr/eq.ts"
  - "packages/front/src/lower/expr/ext-call.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/from-entries.ts"
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/lib-const.ts"
  - "packages/front/src/lower/expr/lit.ts"
  - "packages/front/src/lower/expr/lower.ts"
  - "packages/front/src/lower/expr/lowered.ts"
  - "packages/front/src/lower/expr/math-call.ts"
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/src/lower/expr/member-symbols.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/open-record.ts"
  - "packages/front/src/lower/expr/origins.ts"
  - "packages/front/src/lower/expr/present.ts"
  - "packages/front/src/lower/expr/regex.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/src/lower/expr/str-concat.ts"
  - "packages/front/src/lower/expr/syntax.ts"
  - "packages/front/src/lower/expr/this.ts"
  - "packages/front/src/lower/expr/to-string.ts"
  - "packages/front/src/lower/expr/total-pure.ts"
  - "packages/front/src/lower/expr/type-facts.ts"
  - "packages/front/src/lower/expr/type-test.ts"
  - "packages/front/src/lower/expr/unary.ts"
  - "packages/front/src/lower/expr/union-key.ts"
  - "packages/front/src/lower/expr/unknown-elements.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/expr/wider-record.ts"
  - "packages/front/src/lower/expr/yield-star.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/test/lower-panic.test.ts"
  - "stryker.config.skip.json"
  - "tests/mutation-scope.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "tests/id-grammar-guard.test.ts"
  - "spec/README.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
hub_exclusive: ["packages/front/src/lower/expr.ts"]
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-428
---

# T-P6-361 — Split `front/src/lower/expr.ts` (5,334 lines) into one module per kind of expression, without changing one byte of output

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
`lowerExpr` is a table that names one small module per kind of expression, with the same names as the translator's modules where the kinds match.

## Why
5,334 lines, about 89,000 tokens to read once. 58 open tasks list it.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Write the move as a deterministic script in your scratchpad (statements to modules), not by hand. Prepare it before the claim and run it again on the newest `main` right after it, so that the file is held for a short time.
2. The old path stays as a thin entry with the same exported names, so no importer changes.
3. One instance of every cache and table. Shared helpers go to a leaf module; add no new import cycle.
4. Find every place that names the file: `rg -n "<file name>" scripts tests packages/*/test stryker*.json .plan/mutation-scope.json`. A new module inherits the mutation class of the file it came from (D-33).
5. Only moves and the smallest signature needed to pass the shared context. A bug you see is filed, not fixed here.
6. Read the handoff of T-P0-80 first: it did the same for `types.ts`, with the site-keyed panic tests and the stryker names to rewrite.
7. Seams: calls (`lowerCall`, 288 lines), lambdas, binary and logical operators, member and index reads, literals and objects, record flows, templates and spreads.

## Acceptance criteria
- [x] Output is byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0, and the emitted Lean text of every translator fixture is the same before and after (compare a hash per fixture, made by one script on both trees)
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [x] `pnpm typecheck:packages` exits 0
- [x] Every guard test and script that names the old file by path covers every new module: put a forbidden line in one new module and see the guard fail
- [x] No new file above about 1,000 lines and no function above about 150
- [x] The handoff has a table: old function → new module, for every exported name and every case. The orchestrator re-points the open tasks with it
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:57Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `lower-panic.test.ts`, `panic-survivors.test.ts` and `support/lower-panic-sweep.ts` are shared with T-P6-279 (obj-O5) and T-P6-383 (obj-O7) by a decision of the orchestrator. Claim as soon as T-P6-360 is `done` or releases `tests/t-p5-08-adapter-boundary.test.ts`; their later amendments that name these three files again do not block this task.

### 2026-12-27T02:07Z · wf198-impl-T-P6-361 · in-progress → review
- Did: `packages/front/src/lower/expr.ts` (5,462 lines) is 50 modules in `packages/front/src/lower/expr/`, written by a script that moves whole statements. The old path is an entry that exports the same 22 names, so no importer changes. The names are those of T-P6-360 where the kinds match.
  - Split by hand, because the functions were longer than 150 lines or sat in the dispatch: `lowerCall` (288 lines) is `lowerCall`, `lowerOriginCall`, `lowerProgramCall` (`call.ts`), `lowerLibCall` (`lib-call.ts`) and `lowerExtCall` (`ext-call.ts`), which share the record `CallSite` (`arguments.ts`); the cases of `typeof` and `yield` are `lowerTypeOf` and `lowerYield`. Every other line is where it was in its function. Four `// --- section ---` headings are gone; the first comment of each module says what they said. The one rename is the local `site` → `callSite` in `lowerLibCall`.
  - Longest function: `lowerLambda`, 147 lines. Longest module: `call.ts`, 316 lines.
  - Lists that named the old file: `.plan/mutation-scope.json` and `tests/mutation-scope.test.ts` (each module keeps front-rest), the closed list of Effect seams (`tests/t-p5-08-adapter-boundary.test.ts`, BEH-EL-025, INV-EL-021 and the traceability rows, CCR-EL-428: one seam is now seven), 31 site ids in `lower-panic.test.ts` and 2 in `stryker.config.skip.json`. All 137 sites of the old file map to one site each.
- Acceptance:
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0
  - Hash per program, both trees, one script: 1,828 of 1,828 the same in TSIR, outcomes, diagnostics and Lean text (each fixture tsconfig as it is, again with the two strict flags off, and each source directory; 1,822 with Lean text). `node scripts/compare-outputs.mjs` → exit 0, 0 of 615 programs changed
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `pnpm typecheck:packages` → exit 0
  - Planted lines in `expr/call.ts`, `expr/lit.ts` and a new `expr/brand-new.ts`: 13 of 13 guards red, then the files restored: id-grammar, builtin-facts, declaration-lens, opaque-call, walk, src-memo-order, the Effect seams, mutation-scope, the two "set by no production source" scans, the scan of `lower-panic`, `check-front-hygiene`, `check-builtin-ids`
  - 32 test files (every guard above, the panic sweeps, `lower-*`, the calls and the externals) → exit 0, 2,172 passed
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0; the static steps of §9.2 rule 3 → exit 3 (their pass); `check-registries`, `check-links`, `check-ccr`, `check-plan`, `--touches-diff T-P6-361` → exit 0
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Tree: e830e0aacb8c19b665def73c462876493e4b01b1 (where the 1,828 programs, the planted lines, the 32 files and the mutants ran); base fc16ca760
  - Rebased onto d0521a9d0: no source of a package, fixture or test of front or translate changed on `main` in between; the one conflict was the Change History of `spec/README.md`, both entries kept, this one renumbered 1.432. Run again there: the static steps (exit 3), typecheck, the spec checks, `check-plan`, `--touches-diff`, both generators (exit 0), 13 test files (622 passed), `compare-outputs.mjs` (0 of 615 changed). Tree e3d97394d.
- Baseline-only: no
- Probes: 6 mutants at the seams split by hand, 6 killed by `lower-expr`, `lower-gen`, `callee-identity`, `externals-from-lowered-calls`, `call-flows`, `externals-register`: the calls with an origin skipped, the receiver lost, the modelled form dropped, `isNew` lost, `typeof` as `instanceof`, a bare `yield` let through. The moved lines are covered by the comparison above.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry
- Deviations:
  1. The import cycle of the front end stays one cycle, as before, and holds more files (the modules call `lowerExpr`, which names them). No new cycle was added: every cycle among the modules goes through `expr/lower.ts`. T-P6-371 cuts it.
  2. `panic-survivors.test.ts` and `support/lower-panic-sweep.ts` left the touches at the claim: neither names a line of the file.
  3. The claim came after 5.5 hours of waiting for T-P6-218, T-P6-293 and T-P6-360, longer than the 3 hours of the wave prompt.
  4. `translate` does not end on `packages/front/test/fixtures/nil-key-at-open-union/recursive`, with or without this change, so its Lean text is not compared; its TSIR and outcomes are.
- Open: T-P6-388 filed (`claimsTag`, the cause of deviation 4). EL-COMP-008 still names `lower/expr.ts` in three places; the path exists and the sentences hold.
- Next: re-point the open tasks with the tables. A new kind of expression edits `expr/lower.ts` and its own module. `packages/front/src/lower/expr.ts` in the hub lists (§8.1, `scripts/check-plan.mjs`) now names an entry of re-exports only.

Exported name → module:

| Name | Module |
|---|---|
| `absentElementType` | `absentable.ts` |
| `unbuiltFields` | `class-members.ts` |
| `desugarCompoundAssignment` | `compound-assignment.ts` |
| `extCallReceiverNode` | `ext-call.ts` |
| `lowerPatternPropertyRead` | `field.ts` |
| `lowerPatternElementRead` | `index-read.ts` |
| `patternReceiver` | `index-read.ts` |
| `recordElementKey` | `index-read.ts` |
| `callShapeFacts` | `lib-call.ts` |
| `lowerExpr` | `lower.ts` |
| `Lowered` | `lowered.ts` |
| `typeResolverOf` | `lowered.ts` |
| `provenPresent` | `present.ts` |
| `regexSourceAt` | `regex.ts` |
| `qualifiedText` | `syntax.ts` |
| `ClassReceiver` | `this.ts` |
| `SELF_ID` | `this.ts` |
| `withClassReceiver` | `this.ts` |
| `refuseImplicitToString` | `to-string.ts` |
| `declaredHolder` | `type-facts.ts` |
| `primitiveDeclaration` | `type-facts.ts` |
| `widerRecordClassValue` | `wider-record.ts` |

Case of `lowerExpr` → function and module (every case stays in the switch of `lower.ts`):

| Case | Where |
|---|---|
| StringLiteral | `lit` in `lit.ts` |
| NumericLiteral | `lit` in `lit.ts` |
| BigIntLiteral | `bigintLit` in `lit.ts` |
| TrueKeyword | `lit` in `lit.ts` |
| FalseKeyword | `lit` in `lit.ts` |
| NullKeyword | `lit` in `lit.ts` |
| NoSubstitutionTemplateLiteral | `lit` in `lit.ts` |
| TemplateExpression | `lowerTemplate` in `str-concat.ts` |
| Identifier | `lowerIdentifier` in `var.ts` |
| PropertyAccessExpression | `lowerPropertyAccess` in `field.ts` |
| ElementAccessExpression | `lowerElementAccess` in `index-read.ts` |
| CallExpression, NewExpression | `lowerCall` in `call.ts` |
| BinaryExpression | `lowerBinary` in `binary.ts` |
| PrefixUnaryExpression | `lowerPrefixUnary` in `unary.ts` |
| PostfixUnaryExpression | refused in `lower.ts` |
| ConditionalExpression | `lowerConditional` in `cond.ts` |
| OBJECT_LITERAL_EXPRESSION | `lowerObjectLiteral` in `object.ts` |
| ArrayLiteralExpression | `lowerArrayLiteral` in `array.ts` |
| ArrowFunction, FunctionExpression | `asyncLambdaRefusal` in `adapters/async.ts`, as before, then `lowerLambda` in `lambda.ts` |
| AwaitExpression | `lowerAwait` in `adapters/async.ts`, as before |
| AsExpression, TypeAssertionExpression | `lowerAsCast` in `assume-cast.ts` |
| NonNullExpression | `lowerNonNull` in `assume-cast.ts` |
| SatisfiesExpression | `lowerExpr` in `lower.ts` |
| ParenthesizedExpression | `lowerExpr` in `lower.ts` |
| TypeOfExpression | `lowerTypeOf` in `type-test.ts` |
| 216, YieldExpression, TaggedTemplateExpression | `lowerYield` in `yield-star.ts` |
| TaggedTemplateExpression | refused in `lower.ts` |
| VoidExpression, 115 | refused in `lower.ts` |
| ThisKeyword | `lowerThis` in `this.ts` |
| SuperKeyword | refused in `lower.ts` |
| RegularExpressionLiteral | `lowerRegexLiteral` in `regex.ts` |

Module → every name it holds, in the order of the old file:

| Module | Names |
|---|---|
| `absentable.ts` | `uncheckedIndexReadType`, `admitsUndefined`, `elementDeclaredAbsent`, `ABSENT_FACTS`, `useTakesAbsent`, `assignableAt`, `absentElementType`, `refuseElementName`, `isScrutineeWithoutDefault`, `contextTakesAnyValue`, `mappedKind`, `isTested`, `testsElementOption`, `truthOf`, `negationTakesAbsent` |
| `arguments.ts` | `userCallType`, `RestCall`, `restCallOf`, `lowerRestArguments`, `GLOBAL_NAN`, `numberArgument`, `CallSite` |
| `array.ts` | `lowerArrayLiteral`, `literalListContext` |
| `assume-cast.ts` | `lowerAsCast`, `lowerNonNull` |
| `binary.ts` | `MATH_POW`, `NUMBER_HINT_OPERATORS`, `lowerBinary`, `relOperandRefusal` |
| `call-claims.ts` | `brokenClaim`, `definitionOf` |
| `call.ts` | `keyPresenceRefusal`, `optionalPropertyName`, `lowerCall`, `functionFieldCallee`, `shortCircuitOptionalCall`, `lowerOriginCall`, `lowerProgramCall` |
| `checker-types.ts` | `presentReceiver`, `receiverProperty`, `propertyType`, `arrayElementType`, `indexSignaturesOf` |
| `class-members.ts` | `lowerAccessorRead`, `freshInstanceOf`, `constructedRecordClass`, `unbuiltFields`, `lowerClassConstruction`, `lowerStaticMethodCall` |
| `compound-assignment.ts` | `desugarCompoundAssignment` |
| `cond.ts` | `lowerConditional`, `nilsAt`, `holdsOnlyNils` |
| `constant-value.ts` | `numberOfKey`, `literalUnionMembers`, `objectKey`, `literalKeyOf`, `NotConstant`, `KEY_DEPTH`, `constantKeyValue`, `valueDeclarationOf`, `valueOfSymbol`, `constantObjectLiteral`, `objectMemberInitializer`, `constInitializerOf` |
| `date-operand.ts` | `DATE_VALUE_OF`, `dateNumberHint` |
| `demanded-type.ts` | `isDiscarded`, `demandingSite`, `satisfiesItsPlace`, `isConstAssertion`, `checkerContextualType`, `contextualType`, `builtTypeAt` |
| `eq.ts` | `LOOSE_EQUALITY_REFUSAL`, `loosePrimitiveOf`, `sameTypeLooseEquality`, `typeTestFromComparison` |
| `ext-call.ts` | `extCallReceiverNode`, `lowerExtCall` |
| `field.ts` | `lowerPropertyAccess`, `lowerMemberRead`, `lowerFieldRead`, `refuseFunctionProperty`, `refusePlainObjectRead`, `detachedLibraryMethod`, `MATCH_ARRAY_PROPERTIES`, `refuseErrorValueRead`, `lowerKeyedMember`, `lowerSharedMemberRead`, `lowerPatternPropertyRead` |
| `from-entries.ts` | `fromEntriesLiteralType`, `emptyFromEntriesUnknownType`, `emptyFromEntriesTupleType` |
| `index-read.ts` | `refusePlainObjectKey`, `hasOwnKeys`, `holdsText`, `lowerLibraryIndex`, `lowerElementAccess`, `elementReadType`, `lowerSharedElementRead`, `patternReceiver`, `lowerPatternElementRead`, `recordElementKey`, `READ_KEY_ALSO`, `readsUnknownPlace` |
| `lambda.ts` | `lowerLambda`, `unknownLambdaType`, `bindingOf`, `consumedInPlace`, `foreignWrite`, `collectCaptures` |
| `landing.ts` | `landsAtUnknown`, `unknownPlaceOf`, `unknownListPlaceOf`, `valueUseOf`, `landsThere`, `landsUnread`, `LANDED`, `holdsLanded`, `landsIf`, `landedType`, `landedListType`, `unknownListType`, `landedFunctionType`, `returnedValues` |
| `lib-call.ts` | `callShapeFacts`, `formCallOf`, `matchAllCallType`, `FORM_SITES`, `unknownValuesType`, `dateRefusal`, `unserializedValue`, `refuseUnserialized`, `lowerLibCall` |
| `lib-const.ts` | `libConstOf`, `libConstByKey`, `libConst`, `LIBRARY_KEY`, `libConstUndefined` |
| `lit.ts` | `lit`, `bigintLit` |
| `lower.ts` | `lowerExpr`, `atUnknownPlace` |
| `lowered.ts` | `Lowered`, `isDiagnostic`, `TypeAt`, `typeAt`, `deferredType`, `refuseType`, `ctxSpan`, `typeResolverOf`, `typeAtHandle` |
| `math-call.ts` | `MATH_KEYED_CALL`, `lowerMathKeyedCall` |
| `member-sources.ts` | `MemberSources`, `UNDECLARED`, `mergedSources`, `hasOwn`, `LIBRARY`, `providerOf`, `homeOf`, `memberSources`, `sourcesOf`, `declaresField`, `refuseAddedMember` |
| `member-symbols.ts` | `memberRead`, `builtinRead`, `placeSymbol`, `memberSymbol`, `memberSymbols`, `carrierFieldDeclared` |
| `narrowing.ts` | `unknownReadType`, `plainObjectSlotRead`, `inspectionOperand`, `PRIMITIVE_FACTS`, `primitiveUnion`, `refuseUnionNarrowing`, `refuseTypedArrayNarrowing`, `declaredTypeOf`, `placeReadType`, `declaredFieldType`, `agreedRead`, `declaredElementType`, `declaredRead`, `withoutLostNils`, `admitsNil`, `NIL_UNDECIDED`, `declaredSymbolType` |
| `object-type.ts` | `literalRecordType`, `demandedRecord`, `writtenTag`, `givenKeys`, `writtenValues`, `updatedRecord`, `recordClassMemberProperty`, `ownKeysOf`, `literalPropertyNamed` |
| `object.ts` | `isRefusal`, `collectSources`, `spreadSources`, `lowerObjectLiteral`, `OBJECT_FROM_ENTRIES`, `stringKeyedLiteral`, `demandedPlainObject`, `plainObject`, `strayKey` |
| `open-record.ts` | `declaredOpenRecord`, `wholeAtOpenRecord`, `isSpread`, `atOpenRecord` |
| `origins.ts` | `esConstructorOrigin`, `errorClassConstructorOrigin`, `esGlobalName`, `esGlobalFunctionOrigin` |
| `present.ts` | `provenPresent`, `provesPresent`, `isNameRead`, `ABSENT`, `constantOperand`, `leaves` |
| `regex.ts` | `regexLiteralParts`, `lowerRegexLiteral`, `regexSourceOf`, `regexSourceAt` |
| `spread-merge.ts` | `checkMergeSource`, `optionalKeyIsAbsentOrValue`, `typeNodeMayBeUndefined`, `typeMayBeUndefined`, `spreadMayOverride` |
| `str-concat.ts` | `lowerTemplate` |
| `syntax.ts` | `stripParens`, `childOf`, `qualifiedText`, `shorthandOf`, `useOf`, `contextualTypeIsTheRead`, `isAssertion`, `isArgument`, `sameNode`, `isOptionalChainCall`, `VALUE_POSITION`, `PROPERTY_ASSIGNMENT`, `SHORTHAND_PROPERTY_ASSIGNMENT`, `SPREAD_ASSIGNMENT`, `OBJECT_LITERAL_EXPRESSION`, `holderOf`, `takesTheValue`, `isAssignment`, `isPartOfValue`, `stripValueWrappers`, `sourceFileOf` |
| `this.ts` | `SELF_ID`, `ClassReceiver`, `classReceivers`, `withClassReceiver`, `thisContainer`, `lowerThis` |
| `to-string.ts` | `TYPEOF_UNION_OPERAND`, `implicitToStringKind`, `structuralToStringKind`, `refuseImplicitToString`, `refuseExplicitConversion` |
| `total-pure.ts` | `isTotalPure` |
| `type-facts.ts` | `isNumType`, `isStrType`, `carrierField`, `heldMap`, `plainObjectReceiver`, `UNKNOWN_LIST_TYPE`, `orUndefined`, `declaredHolder`, `primitiveDeclaration`, `mayHoldDate`, `optionalTypeofUnion`, `TypeofUnionDecl`, `typeofUnionDeclOf`, `holdsTypeofUnion`, `isTypeDiagnostic`, `UNKNOWN_OBJECT_TYPE`, `presentType`, `optionPayload`, `holdsPrimitiveOnly` |
| `type-test.ts` | `REFLECT_HAS`, `isLocalRead`, `lowerInOfUnknown`, `lowerInOfUntagged`, `lowerInstanceofDate`, `lowerTypeOf` |
| `unary.ts` | `lowerPrefixUnary`, `NUMBER_ORIGIN`, `lowerToNumber`, `toNumberRefusal` |
| `union-key.ts` | `PROTOTYPE_KEYS`, `literalUnionKeyedRead`, `memberReadTypes`, `keptUnion`, `KindMember`, `undecidedAgainst`, `kindsOf`, `OBJECT_TYPES`, `kindOf`, `variantKind`, `objectLiteralStaticKeys` |
| `unknown-elements.ts` | `narrowedToAnyList`, `readsUnknownElement`, `tupleMemberType`, `keptUnknownsType`, `keepsElements`, `readsUnknownValue`, `yieldsUnknownElements`, `unknownCallbackParam` |
| `var.ts` | `lowerIdentifier`, `unresolvedDetail` |
| `wider-record.ts` | `WIDER_VALUE_KINDS`, `WiderRecordFlow`, `widerRecordClassValue`, `widerRecordClassFlows`, `DEFERRABLE_ARGUMENTS`, `PENDING_NARROWINGS`, `deferrableProgramCall`, `noteNarrowedArguments`, `ITERABLE_REFERENCES`, `elementwiseTarget`, `signatureParts`, `widerRecordFlow`, `droppedKey`, `UnionTypeDecl`, `variantsForRecord` |
| `yield-star.ts` | `lowerYield` |

### 2026-12-27T03:11Z · wf198-rev-T-P6-361 · review → done
- Verdict: approved. `pnpm check` exits 0: deferred to the sentinel (§9.2).
- The move, checked by my own parse of both trees: 322 of the 324 top-level statements are the same text; `lowerExpr` and `lowerCall` are the two that differ, and I read their parts against the old text: same order of checks, same arguments. 7 new names (`CallSite`, `lowerOriginCall`, `lowerProgramCall`, `lowerLibCall`, `lowerExtCall`, `lowerTypeOf`, `lowerYield`). Longest function 147 lines, longest module 316. No name in two modules. Each of the 51 files loads alone as the first import, so the cycle leaves no constant unread. The three repeated panic sites (`#2` to `#4`) point to the function they pointed to.
- Acceptance, run again: `gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → 0; `compare-outputs.mjs` → 0, 0 of 615 programs changed in outcome, TSIR and Lean (387ad2517 → this tree). The 1,828 programs of the implementer's own script were not run again. `tsl-census.mjs --corpus generality --check` → 0; `pnpm typecheck:packages` → 0. Lines planted in `expr/cond.ts`: red in the Effect seams, id-grammar, opaque-call, src-memo-order and `check-front-hygiene`; restored.
- Mutants of the parts split by hand: 8, 8 killed: a package call that falls through (78 tests), the callee's name lost (14), its text lost (2), the argument nodes lost (43), a tagged template read as `yield` (1), narrowed arguments not noted (1), a refusal of a library call passed over (35), the external's receiver dropped (50). No test row was missing.
- Pre-merge gate on the tree rebased onto 387ad2517: `heavy.mjs --parts` → 3, so the front suite ran whole: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → 0, 11,791 passed, record bfa746f56c6aae76. Static steps of rule 3 → 3 (their pass); steps 71-census-freshness, 71-tsir-determinism, 72, 73 → 0; every guard, the two tests of the state of the tasks, the wave's list, `check-plan` and the cli pins → 0, 967 passed; the digest of the corpus report → 0; `record-tsir.mjs --check` → 0, 401 recordings; `gen-corpus-lean`, `gen-loop-examples` with `--check` → 0; the three spec checks, `--touches-diff` → 0.
- Rebase: T-P6-372 took the revisions this task had, so mine are `spec/README.md` 1.433, EL-BEH-007 1.8, `spec/invariants.md` 1.25, `spec/traceability.md` 1.17; both entries are kept, and the BEH-EL-025 row holds both changes.
- Deviations judged: 1 and 3 are process; 2 holds (T-P6-371 cuts the cycle); 4 holds, T-P6-388; 5 holds, the path exists; 6 changed nothing.
- Regenerated artifacts: unchanged. Baseline-only: no (one failure of `main`, named below). Flakes: none.
- Next: re-point the open tasks with the tables above; `packages/front/src/lower/expr.ts` in the hub lists (§8.1, `scripts/check-plan.mjs`, `tests/check-plan.test.ts`) names an entry of re-exports only.
- `main` moved during the gate (T-P6-388, T-P6-274, plan commits): only `packages/translate` and its fixtures, nothing of the front end. Run again on the tree that is merged: the static steps → 3, typecheck, `record-tsir.mjs --check`, `gen-corpus-lean.mjs --check`, the spec checks, `check-plan` → 0, the guards, the tests of the state of the tasks, the Effect seams, the mutation scope and the two new translator tests → 377 of 378 pass. The one failure is red on `main` alone, so it is the sentinel's (§9.2 rule 5): `tests/vitest-projects.test.ts` (d), because `claimed-tags-once.test.ts` (T-P6-388) and `many-conditional-spreads.test.ts` (T-P6-274) are not in `SPAWNING_TESTS`. `vitest.config.ts` is outside this task.
