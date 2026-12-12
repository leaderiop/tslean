# FLOW exit report

> **Task:** T-FLOW-EXIT · **Measured:** 2026-12-12 on branch `tsl/T-FLOW-EXIT-flow-exit` (base `main` `a3915789`; `main` has since moved to `c27e8c3e` by plan-only commits, no change under `packages/`, `scripts/`, `lean/` or `fixtures/`) · **Author:** wf55-impl-T-FLOW-EXIT
> **Verdict:** the D-02 exit gate holds. All 37 FLOW tasks and `.plan` T-P2-57 are `done`, C01.1 to C01.30 are `closed`. Both compile-time totality mutations fail `tsc`. The per-field sweep reaches every `flow` field under every host exactly once. The conversion-point and opaque-call guards are green. The behaviour suite, the TSIR goldens, the Lean corpus and `drt --profile pr` (0 divergences) all pass. The deletion check leaves only named history comments, guard-test name lists and the private `libraryCallFlowRefusal` helper inside `lowerOpaqueCall`. Hand-kept flow lists: 5 → 0. Places where a new flow is registered: 5 → 1. No residual risk needs a new task.

Every command was run from the worktree `../tsl-T-FLOW-EXIT` with `TMPDIR=$PWD/.tmp`, exit codes unpiped, at a 1-minute load of 8 to 12. The branch diff is this report, five glossary rows and the task file; the code is `main`'s.

## 1. Every FLOW task done (D-02 §"Consequences", D-10 §10)

```text
$ node .tasks/tracker.mjs                 (primary checkout, main 96f94f79, read-only)
tracker: 258 tasks, 267 findings, 15 decisions valid                    exit=0
$ node scripts/check-plan.mjs             (same tree)                    exit=0  675 tasks valid
```

- `.tasks/TRACKER.md` on `main`: `| [FLOW] | 0 | 1 | 0 | 0 | 0 | 0 | 37 | 0 | 38 | 99 % |`. The 37 FLOW tasks T-FLOW-01 to T-FLOW-37 are `done`. The one open task is T-FLOW-EXIT itself, which was `claimed` at measurement time. FLOW reads 100 % once this task merges (the merge snippet's `--write`).
- T-P2-57 is `done` in the fulfils ledger (`| T-P2-57 | done | T-FLOW-06 | done |`). Its handoff entry `2026-10-05T15:10Z · impl-T-FLOW-06 · claimed → review (fulfilled by T-FLOW-06)` points to T-FLOW-06.
- On a task branch, `node .tasks/tracker.mjs` exits 1 only because `.tasks/TRACKER.md` is stale there by design (PROTOCOL §2, §5): the branch flips this task's own status. The strict form passes on `main` after the merge's `--write`, and the reviewer re-runs it on the merge result.

### Findings closure

All 30 C01 rows of `.tasks/TRACKER.md` (`grep "^| C01\." | grep -vc "| closed |$"` → 0):

| Finding | Closing tasks (all `done`) |
|---|---|
| C01.1 five hand-kept lists | T-FLOW-03, -04, -05, -09, -12, -13, -14 |
| C01.2 `wideningFlows`/`lambdaResults` copy the translator | T-FLOW-03, -04 |
| C01.3 walker classifies only child/data | T-FLOW-01, -02 |
| C01.4 argument flows checked in two places | T-FLOW-04, -06 |
| C01.5 lists tied only by `widening-flows.test.ts` | T-FLOW-07, -19, -20 |
| C01.6 unconverted record flows (T-P2-57) | T-FLOW-05, -06 |
| C01.7 `call-flows.ts` rebuilds assignability | T-FLOW-11 |
| C01.8 `libraryCallFlowRefusal` wired by hand | T-FLOW-08 |
| C01.9 field/index place flows unchecked | T-FLOW-04 |
| C01.10 to C01.30 (found during the epic) | T-FLOW-05, -15, -16, -17, -18, -21, -22, -23, -24, -25, -26, -27, -28, -29, -30, -31, -32, -33, -34, -35, -36 (one each, per the tracker) |

The FLOW parts of other epics' findings are closed too: **C03.1**'s `ELEMENT_CONTAINERS` part (T-FLOW-11; `rg -n ELEMENT_CONTAINERS packages` finds nothing, §4) and **C11.1**'s `flowExact` part (T-FLOW-10: `flowExact` reads `identitySources(expr, { acrossRetyping: false })`, `exact.ts:264-281`). Both findings are `closed` in the tracker.

## 2. D-02 Verification

### 2.1 Compile-time totality

Mutations were applied in this worktree and reverted with `git checkout -- <file>`; `git status --short` was empty afterwards. (The task asks for a scratch worktree. The code is identical to `main`, so this worktree served as one.)

```text
(a) delete the FIELD_ROLES entry  expr.not  (packages/tsir/src/flows.ts:110)
$ pnpm tsc -p packages/tsconfig.json                                     exit=1
packages/tsir/src/flows.ts(96,3): error TS2741: Property 'not' is missing in type '{ ... }' but required in type 'KindRoles<TsirExpr>'.
packages/tsir/src/flows.ts(254,5): error TS2353: Object literal may only specify known properties, and 'not' does not exist in type ...
packages/tsir/test/flows.test.ts(863,36): error TS2339: Property 'not' does not exist on type ...

(b) add a dummy field to the TsirExpr kind  not  (packages/tsir/src/schema.ts:146: readonly dummy: number)
$ pnpm tsc -p packages/tsconfig.json                                     exit=1, 11 errors, among them
packages/tsir/src/flows.ts(110,5): error TS2741: Property 'dummy' is missing in type '{ readonly type: "data"; readonly span: "data"; readonly arg: "operand"; }' but required in type 'Roles<{ readonly k: "not"; readonly dummy: number; readonly arg: TsirExpr; } & ExprMeta>'.
(the other 10 are construction sites in front/src/lower/expr.ts and tests, which lack the required field)

(b') the same field made optional (readonly dummy?: number), so that no construction site fails
$ pnpm tsc -p packages/tsconfig.json                                     exit=1, exactly 1 error
packages/tsir/src/flows.ts(110,5): error TS2741: Property 'dummy' is missing in type ... but required in type 'Roles<{ readonly k: "not"; readonly dummy?: number; ... }>'.
```

Unmutated baseline: `pnpm tsc -p packages/tsconfig.json` → exit 0. (b') shows that the role table alone rejects a new field, even one that changes no construction site. **PASS.**

### 2.2 Enumeration totality

```text
$ pnpm vitest run packages/tsir/test/flows.test.ts packages/tsir/test/flows-roles.test.ts
Test Files 2 passed (2)   Tests 1103 passed (1103)                      exit=0
  flows-roles.test.ts     8   (FIELD_ROLES, T-FLOW-02)
  flows.test.ts        1095   of which "the per-field sweep (D-02 Decision 8a)": 1041
```

The sweep has 1041 cases: 61 role-field paths × 17 hosts = 1037 placement cases, plus 4 structural tests. The hosts are the function body, 14 block hosts and the `fn`-typed and non-`fn` lambda block bodies. The 16 `flow` fields of `FIELD_ROLES` are `stmt.let.init`, `assign.value`, `return.value`, `throw.value`, `expr.call.args`, `libCall.args`, `extCall.args`, `logic.l`, `logic.r`, `cond.then`, `cond.else`, `lambda.body`, `assumeCast.arg`, `item.item.value`, `item.spread.value` and `exprField.value`. The test "covers every flow field of every kind under every host" asserts `sweptFlowCases.length === flowEntryCount × HOSTS.length` (16 × 17 = 272) with no duplicate, so the sweep count equals the number of `flow` fields × hosts. Each flow case asserts "enumerated exactly once". Each operand case asserts no site, no opaque site and no `targetOf`. **PASS.**

T-FLOW-07's recorded mutations (handoff, lines 141-144), all KILLED:
- **M1:** `assumeCast` entry deleted → `tsc` TS2741 `Property 'assumeCast' is missing ... 'KindRoles<TsirExpr>'`.
- **M2:** `exprField.value` reclassified as `operand` → `flows.test.ts` 76 failed.
- **M3:** a record rebuild added in `stmt.ts` → `conversion-point-guard` `R1 record-rebuild form outside convert.ts`. M3b, a second `conversion(` caller → R2.
- **M4:** the separate-declaration variant injection dropped → `convert.test.ts` 3 failed. The `flow-conversions.test.ts` probe is then *refused* with located `TSL-E512`, not ill-typed.

### 2.3 No drift

```text
$ pnpm vitest run packages/translate/test/conversion-point-guard.test.ts packages/front/test/opaque-call-guard.test.ts
Test Files 2 passed (2)   Tests 39 passed (39)                          exit=0
$ rg -n "conversion\(|applyConversion\(" packages/translate/src            exit=0
packages/translate/src/expr.ts:448:  const converted = conversion(expr.type, override.to ?? site.to, at, ctx)
packages/translate/src/expr.ts:450:  return applyConversion(emitted, converted, ctx)
packages/translate/src/convert.ts:19,588,641,650,655,664,666,686   (doc comment, the definitions, and convert.ts's own uses)
```

Outside `convert.ts`, the only caller is `emitExpr` (`expr.ts:438`), which calls `conversion` once and applies the answer with `applyConversion`. The other hits are all inside `convert.ts`: the definitions (`:588`, `:641`), `applyConversion`'s recursion over a chained conversion (`:650`, `:655`), and two exported helpers that ask the same function for a kept-option index (`keptIndexConversion`, `:663`) and a spread slot (`spreadReadAt`, `:677`). `coerceValue`/`coerceTo` are gone (§4). **PASS.**

### 2.4 Behaviour

```text
$ pnpm vitest run packages/front/test/ownership-exact.test.ts packages/front/test/call-flows.test.ts \
    packages/translate/test/convert.test.ts packages/translate/test/flow-conversions.test.ts \
    packages/translate/test/library-callback-flows.test.ts packages/smt/test/encode-flows.test.ts
Test Files 6 passed (6)   Tests 1078 passed (1078)                      exit=0   (45 s)
  ownership-exact 569 · call-flows 349 · convert 106 · flow-conversions 27 · library-callback-flows 5 · encode-flows 22
$ node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check   exit=0   52 goldens byte-identical
$ node --experimental-strip-types scripts/gen-corpus-lean.mjs --check    exit=0   146 corpus files byte-identical
$ node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out "$(mktemp -d)"     exit=0
drt: 116 functions, 22404 cases: agree 20165 (ok 19979, throw 186), outside the model 2239, divergences 0, flaky 0, harness 0
drt: PASS (seed 1592606800)
```

The D-02 behaviour items, with the evidence the FLOW handoffs recorded:

| D-02 item | Result | Where recorded |
|---|---|---|
| T-P3-11, T-P3-14, T-P3-15 fixture probes give the same outcomes | the same outcomes; the T-P3-15 probes are regression rows in `ownership-exact.test.ts` and `call-flows.test.ts` (`fromCallback`, `arrayOf`, `fill`, `mapSet`, `fromString`, `fromMapCallback`, `mapFromMap`, `values`, `replaceCallback`), found before and after | T-FLOW-04 review; T-FLOW-11 handoff (l. 195) |
| T-P2-57 probes convert and build, or are refused with a located code | `qTag`, `qNonNull` and the T-P3-11 `assign`/`spreadMerge` shapes convert (T-FLOW-05, `flow-conversions.test.ts`, Node vs real Lean); `pMapTyped`, `pFnValue`, `qReduce` convert and agree with Node (T-FLOW-06, `library-callback-flows.test.ts`); a no-conversion shape is `TSL-E512` | T-FLOW-05, T-FLOW-06 handoffs |
| Field/index place probe red then green (C01.9) | red on `main` before T-FLOW-04: zero `TSL-E305` for `fpFieldNonRecord`, `fpIndexNonRecord`, `fpNestedNonRecord`, `fpOptionPlaceNonRecord`, `fpFieldWiden`, `fpIndexWiden`, `fpAssignWiden`, `fpLogicWiden`, `fpVariantInject`; green after: exactly one each, the three controls none | T-FLOW-04 review entry |
| `fixtures/apps` / qadi census byte-identical, or each change justified | byte-identical | T-FLOW-04: `qadi.json` byte-identical clean `main` vs branch (31/560 extract, no TSL-E305 on either side). T-FLOW-11: `cmp` vs a clean base worktree exit 0, delta EMPTY (qadi @ c75220e86f3a). T-FLOW-05, -06, -15, -30: census `cmp` identical |
| TSIR goldens byte-identical (schema unchanged) | byte-identical through T-FLOW-04, -05, -06, -11 (48 then); 52 today, all from goldens other tasks added, `--check` exit 0 above | handoffs; this run |
| Corpus Lean differs only by explicit `some …` where Lean's coercion was relied on | T-FLOW-05: **one class**, 4 lines in 3 files (`lean/TsLeanCorpus/Apps/{PolicyFieldOptions,PolicyHistoryOptions,PolicyRelationshipSignature}.lean`): `({ fields := x.fields } : Record_FieldOptions)` → `({ fields := (some x.fields) } : …)`, and `depth` likewise; digest unchanged. T-FLOW-06: **no diff** (goldens, corpus, digest, census unchanged; claims part empty) | T-FLOW-05 handoff l. 280; T-FLOW-06 handoff l. 257 |
| `ts-lean drt --profile pr` 0 divergences | 0 divergences, 116 functions, 22404 cases | this run |

**Census deltas** (T-FLOW-04, T-FLOW-11): both are empty. T-FLOW-04's library-rule comparison (30 probes, old `libraryFlows` against the interim provider) left extraction outcomes and non-record findings identical. Its only differences were new widening findings at library callbacks and arguments, which is D-02's intent, and they occur nowhere in the census. **Corpus diff classes** (T-FLOW-05, T-FLOW-06): one class (an explicit `some` replacing a relied-on coercion) in T-FLOW-05, none in T-FLOW-06. **PASS.**

## 3. Metric

Hand-kept flow lists go from **5 to 0**. The places where a new flow must be registered go from **5 to 1**: its `FIELD_ROLES` row, plus a rule in `flows.ts` only when the flow needs a new `FlowRule`.

| # | Former list (D-02 §Context) | Where it went |
|---|---|---|
| 1 | the translator's `coerceTo` call sites (`expr.ts` ×6, `stmt.ts` ×3) | `translate/src/convert.ts` (`conversion`/`applyConversion`), called once by `emitExpr` at `scope.flows`' target; `coerceTo`/`coerceValue` deleted (T-FLOW-05), guarded by `conversion-point-guard.test.ts` (T-FLOW-07) |
| 2 | `exact.ts#wideningFlows` + `lambdaResults` | `programFlows` sites (`flows.ts`), read by `exact.ts` at every site (T-FLOW-03, T-FLOW-04); context inheritance is computed only in `flows.ts` |
| 3 | `exact.ts#structuralFlows` | the same sites, `nonRecordFlow` run at each (T-FLOW-04) |
| 4 | `exact.ts#libraryFlows` (with `ELEMENT_CALLBACKS`/`FOLD_CALLBACKS`) | `LibraryFlowFacts`, production `BUILTIN_FLOW_FACTS` (`tsir/src/builtins/flow-facts.ts`, catalogue-backed, T-FLOW-06); the interim provider was deleted |
| 5 | `lower/call-flows.ts#libraryCallFlowRefusal`, wired by hand into `lowerCall` | `lowerOpaqueCall`, the only constructor of `libCall`/`extCall` nodes (T-FLOW-08), relating every argument through `relateArgument` (T-FLOW-11); the refusal helper is private to it |

The enumeration has three readers: front exactness (`ownership/exact.ts`), the translator (`translate/src/scope.ts` → `convert.ts`) and SMT (`smt/src/encode.ts`, T-FLOW-09). All three call `programFlows`/`functionFlows` (`rg -ln "programFlows|functionFlows" packages/*/src`).

## 4. Deletion check

```text
$ rg -n "\b(wideningFlows|lambdaResults|structuralFlows|libraryFlows|ELEMENT_CALLBACKS|FOLD_CALLBACKS|ELEMENT_CONTAINERS|interimLibraryFlowFacts|coerceTo|coerceValue|withScratch|libraryCallFlowRefusal)\b" packages
exit=0, hits classified below (no live definition or use of a deleted list)
$ rg -n "\b(STMT|EXPR|PLACE|SOURCE|ITEM|SWITCH_CASE|EXPR_FIELD)_FIELDS\b" packages
exit=1, no match
$ test ! -e packages/front/src/tsir-walk.ts && test ! -e packages/translate/test/widening-flows.test.ts
exit=0
```

Classification of every hit of the first command:

| Hit | Name | Class |
|---|---|---|
| `tsir/src/builtins/catalogue.ts:300`, `:329`; `tsir/src/builtins/es/array.ts:24`; `tsir/test/builtins-flow-facts.test.ts:11` | `interimLibraryFlowFacts` | history comments ("the rules of `exact.ts#interimLibraryFlowFacts` (T-FLOW-04), made owner-aware"; "deleted by this task") |
| `front/src/ownership/exact.ts:601`, `:694`; `translate/test/name-capture.test.ts:201` | `coerceValue` | history comments naming the old translator function a predicate mirrors |
| `translate/test/conversion-point-guard.test.ts:13`, `:132`, `:319`, `:324`, `:333` | `coerceValue`, `coerceTo` | the guard's banned-name list (`R2_BANNED_OUTSIDE`) and its non-vacuity fixtures: the guard that keeps them deleted |
| `front/src/lower/call-flows.ts:941` (definition), `:1008` (its one use) | `libraryCallFlowRefusal` | **a private helper inside `lowerOpaqueCall`**: a non-exported `function`, called only from `lowerOpaqueCall` (`:1006`). `opaque-call-guard.test.ts:258` ("`libraryCallFlowRefusal` is private to lower/call-flows.ts") enforces this. This is the case the task allows |
| `front/test/opaque-call-guard.test.ts:258-261` | `libraryCallFlowRefusal` | that guard |
| `front/test/call-flows.test.ts:17` + 45 call lines | `libraryCallFlowRefusal` | a test-local wrapper of the same name that calls the public `lowerOpaqueCall` (`/** The relation, through its one entry point (T-FLOW-08) */`); it is no use of the private helper |
| `front/test/lower-panic.test.ts:1080`; `front/test/fixtures/call-flows/input.ts:2` | `libraryCallFlowRefusal` | prose in a test row text and a fixture header comment |

`wideningFlows`, `lambdaResults`, `structuralFlows`, `libraryFlows`, `ELEMENT_CALLBACKS`, `FOLD_CALLBACKS`, `ELEMENT_CONTAINERS` and `withScratch` have **no hit**. **PASS** (history comments and the guard are named above).

## 5. Test replacement

```text
$ pnpm vitest run packages/tsir/test/{walk,walk-guard,flows-roles,flows,builtins-flow-facts}.test.ts \
    packages/translate/test/{convert,conversion-point-guard,flow-conversions,library-callback-flows}.test.ts \
    packages/front/test/{opaque-call-guard,call-flows}.test.ts packages/smt/test/encode-flows.test.ts
Test Files 12 passed (12)   Tests 1831 passed (1831)                    exit=0
```

| New interface test | Exists | Tests |
|---|---|---|
| `packages/tsir/test/walk.test.ts` | yes | 144 passed |
| `packages/tsir/test/walk-guard.test.ts` | yes | 4 passed |
| `packages/tsir/test/flows-roles.test.ts` | yes | 8 passed |
| `packages/tsir/test/flows.test.ts` | yes | 1095 passed |
| `packages/tsir/test/builtins-flow-facts.test.ts` | yes | 32 passed |
| `packages/translate/test/convert.test.ts` | yes | 106 passed |
| `packages/translate/test/conversion-point-guard.test.ts` | yes | 8 passed |
| `packages/translate/test/flow-conversions.test.ts` | yes | 27 passed |
| `packages/translate/test/library-callback-flows.test.ts` | yes | 5 passed |
| `packages/front/test/opaque-call-guard.test.ts` | yes | 31 passed |
| `packages/front/test/call-flows.test.ts` | yes | 349 passed |
| `packages/smt/test/encode-flows.test.ts` | yes | 22 passed |

| Old waste test | Gone |
|---|---|
| `packages/translate/test/widening-flows.test.ts` | yes (`test ! -e` exit 0) |
| `packages/front/test/tsir-walk-guard.test.ts` | yes, moved to `packages/tsir/test/walk-guard.test.ts` |
| `packages/front/test/support/tsir-positions.ts` | yes, moved to `packages/tsir/test/support/positions.ts` |

**PASS.**

## 6. Glossary

Five rows were inserted at their alphabetical places in `.plan/GLOSSARY.md` (append-only, D-01 §6): **Conversion point**, **Field role**, **Flow site**, **Library flow facts** and **Opaque site**.

```text
$ rg -n "^\| \*\*(Flow site|Field role|Opaque site|Conversion point|Library flow facts)\*\*" .plan/GLOSSARY.md
23 Conversion point · 37 Field role · 38 Flow site · 49 Library flow facts · 51 Opaque site      5 rows
```

## 7. Residual risks

No residual risk needs a new task. The open items the FLOW handoffs left for filing were checked on today's tree:

| Item (source) | State today |
|---|---|
| `Option`-typed callee emitted without unwrap (T-FLOW-15 Open (a)) | filed and closed: C01.13, T-FLOW-17 `done` |
| project file outside `repoRoot` throws (T-FLOW-15 Open (b)) | filed and closed: T-CHK-12 `done` |
| detached method `const p = xs.indexOf; p(1)` extracted (T-FLOW-15 Open) | closed: re-probed here, refused `TSL-E214` "`.indexOf` read as a value: a built-in method is bound to its receiver only at the call" |
| optional spread source not converted at the merged slot (T-FLOW-20 Open) | filed and closed: C01.20, T-FLOW-26 `done` |
| zero-parameter `map` callback emits Lean that does not elaborate (T-FLOW-30 review observation) | closed: re-probed here. `rs.map<Rule>(() => base)` extracts and translates (`fun () => do pure base` into `ext_es_ReadonlyArray_prototype_map_*`), and `lean` builds `Shapes`, `External` and the module against the repository's `LEAN_PATH` with exit 0 each |
| merge-order conflicts with T-P2-74/T-P2-75 (T-FLOW-37 Open) | both `done`; nothing open |
| precision gap: "nested always deep" survives in `exact.ts` (T-FLOW-04 review (b)) | over-refusal only (a precision gap, not soundness), accepted by the reviewer; no task |
| conservative residual of the opaque relation (T-FLOW-33 Open (a); D-02 "Opaque residual") | refuses, which is sound; in qadi it affects only declarations already refused by TSL-E107 (T-FLOW-33 handoff); D-09's adapter may narrow it |
| non-option `??` left whose type is not decided never-nullish keeps the `match` path (T-FLOW-25 Open) | T-FLOW-25 recorded it as unprobed and out of its scope, and this task did not probe it either. The `match`/`Logic.nullish` path it keeps is the one that existed before T-FLOW-25. Informational; no task filed. The reviewer may ask for a probe |
| assignment to a library/opaque property or a string index lands at an opaque target that nothing checks (T-FLOW-04 review note for T-P3-05; `flows.ts#placeType`) | not reached in this task's probes: each library value tried is refused before any write (`new Error("a")` TSL-E205, a regex literal TSL-E208; a mutating built-in on a non-fresh value is TSL-E313, an aliased interior write TSL-E314). `flows.ts:772-775` documents the opaque target. A future task that admits such a write must type or refuse that site. Informational; no task filed |
