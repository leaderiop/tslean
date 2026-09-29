# T-P0-28 frontier: record fields are never dropped; unmappable records are refused

> Measured by omp-front-28 on branch `tsl/T-P0-28-record-field-refusal` (based on `main` `3b5eefe`), Lean v4.34.0.
> Commands: `node scripts/gen-tsir-goldens.mjs`, `node scripts/gen-corpus-lean.mjs`, one `lake build TsLeanCorpus.Apps.<M>` per module (47).

## What was wrong (three defects, one root)

1. `collectTypeDecls` dropped an interface field whose type failed to map (`continue`) and still registered the record; the diagnostic went to `ctx.diagnostics`, which `lowerModule` never read. `Rule` / `PolicyRule` lost `condition`; `DatabaseService` / `AuditService` (method-only interfaces returning `Effect`) were emitted with **zero** fields.
2. A `propType === undefined` and a Map/Set self-recursion did the same silent `continue`.
3. Found while fixing: the "Pass 4 (classes)" and "Pass 5 (interfaces)" blocks were **nested inside the alias loop** (a missing `}` since T-P0-05). Interface records were only collected in a module that declares at least one type alias, and re-collected once per alias. 33 interfaces never reached the golden at all: no record, no refusal, an outcome of `typeOnly`. The accounting test caught them as `vanished`.

## What changed

* a record with an unmappable field is refused as a whole: no decl, its name re-refuses at every reference site (`ctx.aliases` holds the refusal), the field's own code is kept (no new code, no CCR), message `interface X is refused, field f: ...`;
* refusal is transitive to a fixpoint over records, synthesized decls and aliases (root cause's code, message names the dependency);
* type-collection diagnostics are module diagnostics (`program.diagnostics`, manifest `errorDiagnostics`) and the `t:` outcome of the statement they sit on becomes `refused` with that code;
* generic interfaces are no longer registered or emitted as one default-constraint record (`Role<"a">` used to resolve to `Role<string>`); their outcome was already `refused` (TSL-E122);
* index-signature interfaces (TSL-E104) now surface their diagnostic too.

## Before / after (fixtures/apps, 47 modules)

| Measure | Before (`3b5eefe`) | After |
|---|---:|---:|
| function declarations lowered (extracted) | 68 | 68 |
| function declarations refused (`v:`) | 91 | 91 |
| record decls in goldens | 70 | 98 |
| enum decls in goldens | 25 | 26 |
| type declarations refused (`t:`) | 12 | 36 |
| `errorDiagnostics` in the manifest | 224 | 258 |
| per-module `lake build TsLeanCorpus.Apps.<M>` green | 47 / 47 (0 errors) | 47 / 47 (0 errors) |
| `lake build TsLeanCorpus` | ok | ok |
| `check-lean-axioms TsLeanCorpus` | 50 files, 1036 declarations | 50 files, 1320 declarations, clean |

No function changed status: the green count is not hiding a drop. The 24 newly refused declarations are all type declarations; the 4 records that no longer exist are the four that were emitted with a wrong shape.

### Records removed from the goldens (emitted with a wrong shape before)

`Rule` (rule-policy-mutual), `PolicyRule` (simplify-policy), `DatabaseService`, `AuditService` (service-port).

### Records added (they existed in TS, and were never emitted; 33 declarations = 32 records + 1 synthesized enum `payment-service#EnumChargedStored`; reviewer-corrected count)

`class-service-port#User`, `decision-fold#PNode`, `iterative-role-names#Permission`, `matcher-eval#MExpr`, `matcher-refs#MNode`, `payment-port#{Charge,GatewayResult,PaymentOutcome,PaymentState}`, `payment-service#{Charge,EnumChargedStored,PaymentOutcome,PaymentRecord,PaymentState}`, `permission-key#{Grant,Permission}`, `permission-provenance#{Permission,PermissionGrant,Role,WalkState}`, `policy-field-options#{FieldOptions,RolePolicy}`, `policy-history-options#{FieldOptions,HistoryOptions,HistoryPolicy}`, `policy-trees#PChain`, `predicate-tree#PNode`, `role-permissions#RNode`, `signature-history#{SignatureInput,SignatureQuery}`, `tagged-data-union#{StampInput,Trace}`, `void-and-return-record#Sink`.

### Type declarations newly refused (24)

| Declaration | Code | Line |
|---|---|---:|
| `t:apps/authorization-service.ts#Grants` | TSL-E109 | 19 |
| `t:apps/class-service-port.ts#DirectoryShape` | TSL-E101 | 21 |
| `t:apps/combining-algorithms.ts#Rules` | TSL-E109 | 33 |
| `t:apps/ledger-service.ts#Accounts` | TSL-E109 | 20 |
| `t:apps/matcher-union.ts#ValueRef` | TSL-E103 | 45 |
| `t:apps/matcher-union.ts#Matcher` | TSL-E103 | 47 |
| `t:apps/payment-port.ts#GatewayService` | TSL-E101 | 43 |
| `t:apps/record-unknown-widening.ts#Resource` | TSL-E106 | 23 |
| `t:apps/record-unknown-widening.ts#Stamped` | TSL-E106 | 25 |
| `t:apps/rule-policy-mutual.ts#Rule` | TSL-E103 | 24 |
| `t:apps/rule-policy-mutual.ts#Policy` | TSL-E103 | 29 |
| `t:apps/schema-alias-widening.ts#RoleName` | TSL-E108 | 39 |
| `t:apps/schema-alias-widening.ts#SubjectId` | TSL-E108 | 41 |
| `t:apps/schema-struct-widening.ts#Obligation` | TSL-E106 | 30 |
| `t:apps/schema-struct-widening.ts#Signature` | TSL-E108 | 40 |
| `t:apps/schema-union-widening.ts#ValueRef` | TSL-E103 | 28 |
| `t:apps/service-port.ts#DatabaseService` | TSL-E101 | 23 |
| `t:apps/service-port.ts#AuditService` | TSL-E101 | 28 |
| `t:apps/signature-history.ts#SignatureHistoryShape` | TSL-E101 | 29 |
| `t:apps/simplify-policy.ts#PolicyRule` | TSL-E103 | 33 |
| `t:apps/simplify-policy.ts#Policy` | TSL-E103 | 38 |
| `t:apps/tagged-data-union.ts#EvaluationError` | TSL-E103 | 47 |
| `t:apps/tagged-data-union.ts#QadiError` | TSL-E103 | 52 |
| `t:apps/tagged-data-union.ts#Decision` | TSL-E103 | 85 |
Notes on the codes: `Rule`, `PolicyRule`, `Policy` (E103) are the mutual recursion of T-P0-29 (the `Policy` union does not map, so `Rule.condition` cannot). `DatabaseService`, `AuditService`, `GatewayService`, `DirectoryShape`, `SignatureHistoryShape` (E101) are method/Effect-typed service ports whose `Effect` return does not map. `Matcher`, `ValueRef` (matcher-union, schema-union-widening), `Decision`, `EvaluationError`, `QadiError` (E103) are unions the mapper cannot discriminate; the header of `matcher-union.ts` claims `Matcher` extracts, but on `main` it has no golden decl and every function over it already refused E103: the alias refusal is now visible instead of `typeOnly`. `Grants`, `Rules`, `Accounts` (E109) are aliases with a ref inside a Map/Set. `Stamped`, `Resource`, `Obligation` (E106) hold `Readonly<Record<string, unknown>>`. `RoleName`, `SubjectId`, `Signature` (E108) are Schema aliases with an unmergeable intersection.

## Accounting gates

* `packages/front/test/record-field-accounting.test.ts`: every interface of `fixtures/apps` (property table read off the checker) is either a record with exactly its fields (name and optionality) or a refused `t:` outcome with an error diagnostic at its span, never both, never absent (fails on any silent drop: on the old code it reports about 40 findings); every `ref` in the program resolves (no dangling reference to a refused type); a fixture (`fixtures/record-refusal`) exercises direct, optional/array, two-level, alias and function-signature dependency.
