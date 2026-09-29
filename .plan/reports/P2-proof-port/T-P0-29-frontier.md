# T-P0-29 frontier: recursive and mutually recursive named types map and emit

> Measured by omp-front-29 on branch `tsl/T-P0-29-recursive-named-types` (based on `main` `5accb44` plus the claim commit), Lean v4.34.0.
> Commands: `node scripts/gen-tsir-goldens.mjs`, `node scripts/gen-corpus-lean.mjs`, one `lake build TsLeanCorpus.Apps.<M>` per module (47), `lake build TsLeanCorpus`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`.
> "Before" numbers are the committed goldens of `main` `5accb44`; "after" are the regenerated ones.

## What was wrong, and what the recorded blocker turned out to be

1. `lower/module.ts` lowered every function before it collected the module's named types, and `typeContext` starts with `ids: new Map()`: a self-referential interface expanded until the depth bound (TSL-E118), and the mutual union (`Policy`) failed the union mapper (TSL-E103). Fix: `collectTypeDecls(context.types, [file])` runs first (two phases inside it: register every name, then map the bodies).
2. **The recorded blocker does not reproduce.** T-P1-19/T-P1-20 could not land collect-before-lower because "collection degrades the tsgo server's checker state for later callers" (primitives become `TSL-E100`). On `main` 5accb44 the same ordering was measured with: the full front battery (232 tests; only tests that pinned the old refusals changed, listed below), the census over the 47 corpus modules (no `TSL-E100` anywhere in the refusal-code histogram), the mono pre-pass (which already collects per file before lowering) and the whole-corpus `lake build`. The state degradation is not observable there; no runner isolation was needed or built.
3. With the ordering in place more than the target moved. The census changes were followed until every function that newly extracts builds in Lean and, for the recursive ones, evaluates correctly (`#guard`, `packages/translate/test/recursive.test.ts`).

## Before / after (fixtures/apps, 47 modules)

| Measure | Before (`5accb44`) | After |
|---|---:|---:|
| function declarations extracted | 70 | 92 |
| function declarations refused (`v:`) | 89 | 67 |
| type declarations refused (`t:`) | 36 | 29 |
| front refusals in the manifest (`refused`) | 125 | 96 |
| record declarations in goldens | 98 | 85 |
| union declarations in goldens | 0 | 2 (`Policy` in rule-policy-mutual and in simplify-policy) |
| enum declarations in goldens | 26 | 28 |
| type declarations in goldens (all kinds) | 124 | 115 |
| `errorDiagnostics` in the manifest | 250 | 106 |
| `partial_fixpoint` functions in the corpus | 0 | 10 |
| per-module `lake build TsLeanCorpus.Apps.<M>` green | 47 / 47 | 47 / 47 |
| `lake build TsLeanCorpus` | ok | ok |
| `check-lean-axioms TsLeanCorpus` | 50 files, 1324 declarations, clean | 50 files, 1779 declarations, clean |

Records fall 98 to 85 because 13 anonymous records that were structural expansions of a NAMED interface (`RecordIdName` for `User`, `RecordActionResource` for `Permission`, ...) are now the named interface's `ref`; nothing was dropped (the total field-by-field accounting test is green and extended). `errorDiagnostics` falls because an identical diagnostic (code, message, span) used to be listed once per reference site of a refused named type (`Rule` at line 24 appeared four times); it is now listed once.

### The 11 declarations of the task, all extracted

`role-permissions#flattenPermissions`, `#roleNames`; `policy-trees#evalChain`; `rule-policy-mutual#hasRole`, `#not`, `#allOf`, `#rules`, `#makeRule`, `#ruleEffect`, `#isRules`, `#ruleCount`.

### Other declarations that moved (22 functions newly extracted in total: the 11 above and)

`decision-fold#evalNode`, `matcher-eval#evaluateMExpr`, `matcher-refs#referencesTag`, `predicate-tree#evalTree`, `#evalTreeDirect`, `#explainTree`, `simplify-policy#flattenAllOf`, `#flattenAnyOf`, `#flattenOneAllOf`, `#flattenOneAnyOf`, `#simplify` (an 8-variant `Policy` union, `partial_fixpoint` over `TsLean.Array.mapM`).

Type declarations no longer refused (7): `Rule`, `Policy` (rule-policy-mutual), `PolicyRule`, `Policy` (simplify-policy), and three aliases that T-P0-28 refused with TSL-E109 by mistake: `authorization-service#Grants`, `combining-algorithms#Rules`, `ledger-service#Accounts` are all `ReadonlyArray<Record>`; the old alias-level check (`collectionHoldsRef`) treated an array of a record as recursion through a Map/Set position although nothing recursed. It is replaced by a positivity check over strongly connected groups (only a reference that closes a cycle through a Map/Set value or a function type is refused). This corrects a T-P0-28 false refusal; it does not weaken anything: the `MapTree`/`Thunk` fixtures still refuse, and every function over the three aliases (`applyCredit` among them) keeps extracting.

Codes that changed on declarations that stay refused (attribution only): `matcher-union#Matcher` E103 to E101, `tagged-data-union#Decision` and `#EvaluationError` E103 to E111, plus their functions. A union whose member field cannot map is now refused with THAT field's code and a message naming union, member and field; it used to say "no common string-literal tag property" although the union is discriminated.

## Proof files touched (coupling found by `pnpm check`)

The generated names the merged proofs mention changed with the named signatures: `SecurityLabel.lean` (`Record_RecordCompartmentsLevel` to `Record_SecurityLabel`, 6 lines) and `CombiningAlgorithms.lean` (`Record_RecordAppliesEffect` to `Record_Rule`, 15 lines) got a MECHANICAL rename; no statement or proof changed. `SecurityLabel.lean` is being edited by the concurrent T-P2-21 agent: the rename must be re-applied when the branches meet (both names denote the same `Shape_compartments_level_629e5a32`). `lake build TsLeanProofs` is green.

## Design decisions

### Front-end

* **Two phases in `collectTypeDecls`**: names first (interfaces, enums, and the set of the module's non-generic alias names, `ctx.namedAliases`), bodies second. A union type whose alias symbol is a collected alias maps under that NAME: registered (finished, or in flight up the stack) means `ref`; otherwise `mapUnion` with the alias name as hint, which pre-registers before member fields map. So a mutual interface/union group closes by reference whichever member a signature meets first. TSIR has no new field; a recursive group is the strongly connected component of the reference graph (`packages/tsir/src/groups.ts`, `declarationGroups`), derived, so the tsir/0 question reduces to the spec text (EL-COMP-005 revision 1.4, §3 and §8): the schema, hence every decoder, is unchanged, and an older consumer can only fail where it emits a name it has not declared.
* **Transactional union mapping**: a union that fails to map rolls back everything registered while it was in flight (ids and decls), so no half-built group member keeps a ref to it. Before this only the union's own pre-registration was undone.
* **Named resolution of structurally equal shapes**: a union with exactly the variants of one named union, or a subset (control-flow narrowing), is that union; an object with a variant's tag literal and exactly the variant's other fields is the variant's record; an anonymous object with exactly one collected interface's fields is that interface (two interfaces of one shape are ambiguous and stay to the F4 shapes). `readonly` is ignored in these comparisons (TypeScript ignores it for assignability; the carrier is `List` either way).
* **Positivity** over groups: an edge through a `map`/`set` value, a `fn` or a `lib` argument that lands in the edge's own group refuses the declaration with TSL-E109. Measured on Lean 4.34.0 in scratch files: `structure R where m : JsMap R` and `m : Option (JsMap R)` are ACCEPTED by Lean (the Map/Set refusal is the ADR-EL-012 policy, kept), `f : Nat -> R` is accepted, `x : JsResult Unit R` is REJECTED (`(kernel) arg #1 of 'R.mk' contains a non valid occurrence of the datatypes being declared`: `JsResult` is a definition, not an inductive), `List R`, `Option R`, `R x R`, `Array R` are accepted.
* **Generic or anonymous recursive type**: `mapObject` keeps an in-flight set of the checker type ids it is expanding; re-entering one refuses at once with TSL-E118 (`recursive type Role<string> has no non-generic declaration to refer to`) instead of exploring to the depth bound. The depth bound is untouched.
* **TSL-E217** (new, registered): a function or constant that uses a declaration that is not in the program is refused, to a fixpoint over the call graph across modules, and the externals only it used are dropped. Before T-P0-29 this never fired (a caller of a refused function was refused for its own signature); `permission-provenance#permissionProvenance` is the one corpus case.
* Array methods: `ReadonlyArray`/`Array` `map`, `filter`, `find`, `some`, `every`, `flat` are registered (`ReadonlyArray` owners were missing, so `xs.map(f)` on a read-only array was an opaque external). **The `ReadonlyArray` forms are interpreted only inside a directly recursive function** (its own name occurs in its body: `LowerContext.recursiveDecl`); elsewhere the opaque external stays. Reason: the merged proofs (`SecurityLabel`, `EvaluatorKernels`, `CombiningAlgorithms`, `LabelLattice`) mention 27 `ext_es_ReadonlyArray_*` constants, and interpreting every call broke them (measured). The rule keeps them building and gives the recursive functions the monotone facade they need. Consequence: a MUTUALLY recursive function that recurses only through a callback keeps the opaque external and fails `partial_fixpoint` monotonicity loudly (none in the corpus); non-recursive helpers such as `simplify-policy#flattenAllOf` stay opaque, so `simplify` type-checks but cannot be `#guard`-evaluated. Follow-up **T-P2-22** (re-base the proofs on the facade, then drop the rule). A call shape the facade does not model (`thisArg`, a callback that takes the index or the array, `flat(depth)`) stays the opaque external as before; it is never lowered as the one-argument form.
* Identical diagnostics are listed once in `program.diagnostics`.

### Translator

* **Unions are real `inductive`s** (`packages/translate/src/unions.ts`): one constructor per variant carrying the variant's record, which has no tag field (the tag IS the constructor); `Union_X.tsTag`, and `Union_X.tsAs_<Tag> : Union_X -> Option <record>` after the type. Before, a union was `abbrev ... := TslValue` and no function over a union had ever been extracted.
* **Recursive families are emitted at once** (`emit.ts`): the strongly connected component of the declaration graph; a single self-recursive record is a plain recursive `structure`; anything larger is one `mutual ... end` block mixing `structure` and `inductive`. Everything a group mentions from outside is emitted before it. Measured: Lean 4.34 accepts a `mutual` block with `structure` and `inductive` members and nested occurrences through `List`/`Option`/`x`/`Array`.
* **Nominal, not shapes** (the F4 interplay): the shared `Shape_*` structures stay for records without recursion and without unions. A record that mentions a union, or is recursive, is a per-module nominal `structure` (`shapes.ts` throws `NotCanonical` for a union); a variant record that mentions neither (`PolicyHasRole` with one `role` field) is still a shared shape. The identity caveat of the F4 report therefore does not grow: a proof must never rely on a record's Lean TYPE for its tag, and a union's tag is now a constructor, not a field. Two modules that declare the same recursive interface get two Lean types (the TypeScript types are structurally the same); nothing in the corpus crosses a module boundary with one.
* **No `deriving` for a recursive family**: Lean 4.34 CAN derive `BEq`/`Repr` for nested recursive structures and for mutual blocks (the legacy note that it fails is out of date; recorded by a Lean control in `recursive.test.ts`), but `===` on two objects is identity in JavaScript (T-M0-08) and a derived `BEq` would make it structural, so no equality instance is requested and an `===` on such objects fails to elaborate, loudly.
* **Expressions**: `coerceTo` (with the declarations) wraps a variant record in its constructor where the union is expected, also under `Option` and element-wise under `List`, and rebuilds a record field by field where a differently declared record of the same fields is expected (a record with a required field into one whose field is optional; a target optional field the source lacks becomes `none`), at returns, arguments, `let`s, object fields and both branches of a conditional; a union local read at one variant is narrowed with `tsAs_<Tag> ... |>.getDM failModel` (a wrong narrowing is a model failure, never a wrong value); `x._tag` is `tsTag x`; `tagEq` compares it with the literal (a value already narrowed to a variant is statically `true`/`false`; a plain record with a `_tag` field is an ordinary string comparison).
* **Unreachable end**: a value-returning body whose end control flow can reach (an exhaustive `if`/`switch` chain over a union has no final `else`; TypeScript accepted the program) closes with `TsLean.failModel .unsupported`. Not emitted for void/undefined-carrying results or bodies that always `return`/`throw`.
* **Facade rows**: `TsLean.Array.mapM`, `filterM`, `someM`, `everyM`, `findM` (callback first, receiver last, monadic) and `TsLean.Array.flat` (pure). The library already proves `partial_fixpoint` monotonicity for the monadic ones (`monotone_mapM` ...), which is what lets `flattenPermissions` stay a `partial_fixpoint` over `xs.map(recurse)`. Before, the recursive call sat inside an opaque external and Lean rejected it (`Could not prove 'flattenPermissions' to be monotone in its recursive calls`).

## The first corpus `partial_fixpoint` functions (10)

`decision-fold#evalNode`, `matcher-refs#referencesTag`, `matcher-eval#evaluateMExpr`, `policy-trees#evalChain`, `predicate-tree#evalTree`/`#evalTreeDirect`/`#explainTree`, `role-permissions#flattenPermissions`/`#roleNames`, `simplify-policy#simplify`. They build in the corpus; `packages/translate/test/recursive.test.ts` compiles the emitted `role-permissions`, `policy-trees`, `rule-policy-mutual` and `simplify-policy` with the real compiler and `#guard`s their results on hand-built values: a three-level `RNode` flattens to `[r, w, x, y]` and `roleNames` puts parents first; `evalChain` grants at `Gte 3`/`Lt 10` for 5 and denies for an exhausted chain; `ruleCount` of a `Rules` policy is its length and 0 otherwise; `simplify` type-checks (its flatten helpers map over an opaque external, see above). The divergences from the legacy proofs stay as recorded by T-P2-11e (D1: the emitted function is `partial_fixpoint` over `JsResult`, and cyclic `RNode` graphs are not Lean values).

## Tests that pinned the old behaviour (updated, each with the reason)

| Test | Old expectation | New expectation |
|---|---|---|
| `hardening.test.ts` class 1 | module extracts only `useFoo` | also `usePlan` and the `pickStep` instance at the recursive `Plan` |
| `hardening.test.ts` class 2 | `pickStep<Plan>` refuses TSL-E122 (unifier depth bound) | the instance forms by declaration reference, no TSL-E122 (the unifier bound stays covered by `mono.test.ts`) |
| `record-field-accounting.test.ts` (T-P0-28 refusal) | one TSL-E101 at the interface line | still one: identical diagnostics are deduplicated |
| `types.test.ts` E109 | `SelfMap = Map<string, SelfRef>` is refused | `MapTree`/`FnChain` (cycles through a Map value / a function type) are refused, `SelfMap` maps |
| `corpus-accounting.test.ts` cond | `{}` and `{ fields }` share one anonymous record | the declared result is the collected `OptFields`; the required-field literal is a different record, converted by the translator |
| `lower-expr.test.ts` T-P0-23 | `find` on a read-only array is an extCall | unchanged for a non-recursive function (receiver kept); the index-callback case is added |
| `origin.test.ts` | 29 registry entries, no `flat` | 36, `flat` and the `ReadonlyArray` methods registered |
| `sourcemap.test.ts` totals | 70 functions, 124 types (50 spanned), 125 front refusals | 92 functions, 115 types (54 spanned), 96 front refusals |

## New capability tests (failing first: 9 of 10 front tests and 13 of 19 translator tests fail on `main` 5accb44)

* `packages/front/test/recursive-types.test.ts` + fixture `fixtures/recursive/input.ts`: self recursion through an array, a nullable self-link, a mutual interface pair, two interface/union groups (union met first, interface met first), no anonymous twin of a named type, a variant literal is the variant's record; STILL REFUSED: recursion through a Map value and a function type (TSL-E109), a generic recursive type (TSL-E118 at the first re-entry), a caller of a refused function (TSL-E217, transitively) with no dangling call; determinism.
* `packages/front/test/record-field-accounting.test.ts`: the T-P0-28 total accounting still passes over all interfaces of `fixtures/apps`, and a new block accounts for every recursive interface and union of the corpus field by field (exact field lists, recursive occurrences are `ref`s, union variants equal the source members minus the tag) and for the eleven target declarations.
* `packages/translate/test/recursive.test.ts`: declaration forms (plain recursive structure, mutual block, union/record group with helpers, acyclic union, nominal-vs-shape, ordering), expression forms, the unreachable end, the facade rows, a check that every corpus `libCall` has a row, and the real-Lean tests (type-check + `#guard`s) with controls: the same group without its `mutual` block is rejected, Lean rejects a record recursing through a `JsResult` function field, Lean 4.34 does derive `BEq` for a nested recursive structure.
* `packages/tsir/test/groups.test.ts`: the group derivation (self, mutual, union/interface in either order, blocked edges, determinism).

## Residual: every declaration of `fixtures/apps` still refused (96)

Causes that remain, none of them a recursive type the mapper could close:

* **`unknown`-typed fields** (`Schema.Unknown`, `Record<string, unknown>`, Effect-typed service methods): TSL-E101/E103/E106. Standing limitation until the P2 opaque/JSON model. This includes `matcher-union#Matcher` and `ValueRef` (the header of `matcher-union.ts` claims `Matcher` extracts; it refuses because `ValueRef`'s `LiteralRef` carries `Schema.Unknown`, and the message now says so).
* **Classes with heritage / Effect service tags**: TSL-E121, TSL-E213 (T-P5 adapters).
* **Generic declarations**: TSL-E122 (`Role<TName>`, `Permission<...>`, `PermissionKey<...>`); `iterative-role-names#flattenPermissions`, `#flattenAll`, `#roleNames` are the RECURSIVE-generic case, TSL-E118 at the first re-entry. Follow-up **T-P0-31**.
* **`permission-provenance#visit`** (TSL-E214, block-bodied lambda inside `reduce`) and its caller `#permissionProvenance` (TSL-E217, new). Follow-up **T-P0-30**.
* Regular expressions (E208), mapped types (E106), intersections with a non-object member (E108), other unsupported constructs (E110, E107), Effect unions with class members (E111).

Full list (`t:` are type declarations, `v:` functions and constants; reasons are the located diagnostics of `program.diagnostics`; an empty reason means the diagnostic sits on a nested span the row does not show, the code is authoritative):

### Types (29)

| Declaration | Code | Reason |
| --- | --- | --- |
| `t:class-service-port.ts#DirectoryShape` | TSL-E101 | A value typed `unknown` cannot be verified in v0: `unknown` |
| `t:class-service-port.ts#Directory` | TSL-E121 | class Directory has heritage — v0 supports only standalone record classes |
| `t:cross-module-tagged-error.ts#AccessFailure` | TSL-E121 | class AccessFailure has heritage — v0 supports only standalone record classes |
| `t:iterative-role-names.ts#Role` | TSL-E122 | Role is generic — monomorphization lands in T-P0-19 |
| `t:matcher-union.ts#Matcher` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `t:matcher-union.ts#ValueRef` | TSL-E103 | Schema.Union without literal _tag members |
| `t:payment-port.ts#GatewayService` | TSL-E101 | A value typed `unknown` cannot be verified in v0: `unknown` |
| `t:permission-support.ts#PermissionKey` | TSL-E122 | PermissionKey is generic — monomorphization lands in T-P0-19 |
| `t:permission-support.ts#Permission` | TSL-E122 | Permission is generic — monomorphization lands in T-P0-19 |
| `t:record-unknown-widening.ts#Resource` | TSL-E106 | unresolved mapped type |
| `t:record-unknown-widening.ts#Stamped` | TSL-E106 | This mapped type does not resolve to a supported shape: unresolved mapped type |
| `t:schema-alias-widening.ts#RoleName` | TSL-E108 | intersection with a non-object member |
| `t:schema-alias-widening.ts#SubjectId` | TSL-E108 | intersection with a non-object member |
| `t:schema-struct-widening.ts#Obligation` | TSL-E106 | unresolved mapped type |
| `t:schema-struct-widening.ts#Signature` | TSL-E108 | intersection with a non-object member |
| `t:schema-union-widening.ts#ValueRef` | TSL-E103 | Schema.Union without literal _tag members |
| `t:service-port.ts#AuditService` | TSL-E101 | A value typed `unknown` cannot be verified in v0: `unknown` |
| `t:service-port.ts#DatabaseService` | TSL-E101 | A value typed `unknown` cannot be verified in v0: `unknown` |
| `t:signature-history.ts#SignatureHistoryShape` | TSL-E101 | A value typed `unknown` cannot be verified in v0: `unknown` |
| `t:signature-history.ts#SignatureHistory` | TSL-E121 | class SignatureHistory has heritage — v0 supports only standalone record classes |
| `t:tagged-data-union.ts#Allow` | TSL-E121 | class Allow has heritage — v0 supports only standalone record classes |
| `t:tagged-data-union.ts#CircularRoleInheritance` | TSL-E121 | class CircularRoleInheritance has heritage — v0 supports only standalone record classes |
| `t:tagged-data-union.ts#Decision` | TSL-E111 | This type parameter is not instantiated: unresolved substitution or type parameter |
| `t:tagged-data-union.ts#Deny` | TSL-E121 | class Deny has heritage — v0 supports only standalone record classes |
| `t:tagged-data-union.ts#EvaluationError` | TSL-E111 | This type parameter is not instantiated: unresolved substitution or type parameter |
| `t:tagged-data-union.ts#InvalidBoundedPermits` | TSL-E121 | class InvalidBoundedPermits has heritage — v0 supports only standalone record classes |
| `t:tagged-data-union.ts#MissingResource` | TSL-E121 | class MissingResource has heritage — v0 supports only standalone record classes |
| `t:tagged-data-union.ts#QadiError` | TSL-E103 | EvaluationError \| InvalidBoundedPermits |
| `t:tagged-data-union.ts#Stamp` | TSL-E121 | class Stamp has heritage — v0 supports only standalone record classes |

### Functions and constants (67)

| Declaration | Code | Reason |
| --- | --- | --- |
| `v:authorization-service.ts#authorize` | TSL-E101 | `unknown` |
| `v:class-service-port.ts#lookupName` | TSL-E213 | callee does not resolve to a local or a collected declaration |
| `v:cross-module-tagged-error.ts#failureSubjectId` | TSL-E111 | unresolved substitution or type parameter |
| `v:decisions-fail-closed.ts#resolveAttribute` | TSL-E101 | `unknown` |
| `v:field-path-project.ts#isPlainObject` | TSL-E101 | `unknown` |
| `v:field-path-project.ts#projectRec` | TSL-E106 | unresolved mapped type |
| `v:field-path-project.ts#project` | TSL-E106 | unresolved mapped type |
| `v:iterative-json-depth-guard.ts#exceedsJsonDepth` | TSL-E101 | `unknown` |
| `v:iterative-json-depth-guard.ts#isPlainObject` | TSL-E101 | `unknown` |
| `v:iterative-role-names.ts#flattenAll` | TSL-E118 | recursive type Role<string> has no non-generic declaration to refer to |
| `v:iterative-role-names.ts#flattenPermissions` | TSL-E118 | recursive type Role<string> has no non-generic declaration to refer to |
| `v:iterative-role-names.ts#roleNames` | TSL-E118 | recursive type Role<string> has no non-generic declaration to refer to |
| `v:json-depth-guard.ts#exceedsJsonDepthRec` | TSL-E101 | `unknown` |
| `v:json-depth-guard.ts#exceedsJsonDepth` | TSL-E101 | `unknown` |
| `v:json-get-by-path.ts#getByPathAt` | TSL-E101 | `unknown` |
| `v:json-get-by-path.ts#getByPath` | TSL-E101 | `unknown` |
| `v:json-get-by-path.ts#isPlainObject` | TSL-E101 | `unknown` |
| `v:json-predicates.ts#containsValue` | TSL-E101 | `unknown` |
| `v:json-predicates.ts#isObject` | TSL-E101 | `unknown` |
| `v:json-predicates.ts#isPlainObject` | TSL-E101 | `unknown` |
| `v:json-predicates.ts#lengthOf` | TSL-E101 | `unknown` |
| `v:ledger-service.ts#transfer` | TSL-E101 | `unknown` |
| `v:matcher-union.ts#eq` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#everyMatch` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#exists` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#fieldMatchField` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#fieldMatch` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#gte` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#isLeafMatcher` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#lt` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#matcherDepth` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#matcherKind` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#neq` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#someMatch` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:matcher-union.ts#valueRefKind` | TSL-E101 | union UnionSubjectRefSubjectIdRefResourceRefActionRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:payment-port.ts#Gateway` | TSL-E101 | `unknown` |
| `v:payment-port.ts#checkout` | TSL-E213 | callee does not resolve to a local or a collected declaration |
| `v:payment-service.ts#processPayment` | TSL-E101 | `unknown` |
| `v:permission-provenance.ts#permissionProvenance` | TSL-E217 | permissionProvenance uses v:apps/permission-provenance.ts#visit, and it is refused (TSL-E214) |
| `v:permission-provenance.ts#visit` | TSL-E214 | block-bodied lambda lowers at statement level (P0-07) |
| `v:permission-support.ts#permissionKey__str_str` | TSL-E110 | template literal type |
| `v:policy-relationship-signature.ts#hasCustom` | TSL-E101 | `unknown` |
| `v:record-unknown-widening.ts#resourceIdentity` | TSL-E106 | unresolved mapped type |
| `v:record-unknown-widening.ts#stamp` | TSL-E106 | unresolved mapped type |
| `v:schema-alias-widening.ts#RoleName` | TSL-E107 | constructor signatures are outside v0 |
| `v:schema-alias-widening.ts#describeRole` | TSL-E108 | intersection with a non-object member |
| `v:schema-alias-widening.ts#segmentBrand` | TSL-E208 | regular expression literal |
| `v:schema-struct-widening.ts#describeObligation` | TSL-E106 | unresolved mapped type |
| `v:schema-struct-widening.ts#describeSignature` | TSL-E108 | intersection with a non-object member |
| `v:schema-struct-widening.ts#segmentBrand` | TSL-E208 | regular expression literal |
| `v:schema-union-widening.ts#action` | TSL-E101 | union UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:schema-union-widening.ts#isPathRef` | TSL-E101 | union UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:schema-union-widening.ts#literal` | TSL-E101 | `unknown` |
| `v:schema-union-widening.ts#refText` | TSL-E101 | union UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:schema-union-widening.ts#resource` | TSL-E101 | union UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:schema-union-widening.ts#subjectId` | TSL-E101 | union UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:schema-union-widening.ts#subject` | TSL-E101 | union UnionSubjectIdRefActionRefSubjectRefResourceRefLiteralRef is refused, member LiteralRef, field value: A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:service-port.ts#Audit` | TSL-E101 | `unknown` |
| `v:service-port.ts#Database` | TSL-E101 | `unknown` |
| `v:service-port.ts#activate` | TSL-E213 | callee does not resolve to a local or a collected declaration |
| `v:signature-history.ts#SignatureHistoryNone` | TSL-E213 | identifier SignatureHistory does not resolve to a local or a collected declaration |
| `v:signature-history.ts#signatureCount` | TSL-E213 | callee does not resolve to a local or a collected declaration |
| `v:signature-history.ts#signatureHistoryFromSignatures` | TSL-E213 | identifier SignatureHistory does not resolve to a local or a collected declaration |
| `v:tagged-data-union.ts#errorCode` | TSL-E101 | A value typed `unknown` cannot be verified in v0: `unknown` |
| `v:tagged-data-union.ts#isAllow` | TSL-E111 | This type parameter is not instantiated: unresolved substitution or type parameter |
| `v:tagged-data-union.ts#missingAttribute` | TSL-E111 | unresolved substitution or type parameter |
| `v:tagged-data-union.ts#stampSubjectId` | TSL-E111 | unresolved substitution or type parameter |

## Follow-ups (task files, ids checked against every worktree and `tsl/*` branch)

| Task | Content |
|---|---|
| **T-P0-30** (front + translate, M) | block-bodied lambdas in expression position; `reduce`/`slice`/`concat`/`includes`/... facade rows or an opaque-external fallback so no `libCall` is emitted as an unknown name (a latent gap, none in the corpus today); `permission-provenance#visit`/`permissionProvenance` |
| **T-P2-22** (translate/proof, M) | re-base the proofs that mention `ext_es_ReadonlyArray_*` on the monadic facade, then interpret read-only array callbacks everywhere |
| **T-P0-31** (front, M) | generic recursive interfaces by named instantiation (`Role<TName>`); polymorphic recursion still refuses |

## Not verified here

* The 21 legacy theorems (T-P2-19) are not ported; this task made their functions exist and evaluate. The statements that survive are those recorded in the T-P2-11e report (D1..D3), now restatable over `partial_fixpoint` functions and nominal unions.
* External-backed functions (`ext_*` opaque) stay uninterpreted: 11 modules, as in the P2 frontier report.
* Lean equality on nominal unions is not provided (no `BEq`): a TypeScript `===` between two union values would not elaborate, which is the intended loud failure (identity semantics, T-M0-08).
