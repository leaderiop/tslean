# Finding register

> Atomic findings from the architecture review of 2026-09-30 (`architecture-review-20260930-231838.html`), the three walk reports behind it, and the decision records D-01 … D-11. Every finding is closed by at least one task (`findings:` in the task's front matter). The tracker (`node .tasks/tracker.mjs`) fails if a finding is uncovered, and shows each finding's state in `.tasks/TRACKER.md` §5.
>
> **Ids are permanent.** `T<n>` = tracking, `B<n>` = confirmed bug, `C<cc>.<n>` = report candidate `cc`, finding `n`. A finding discovered later (by a decision or an implementer) is appended to its candidate's section with the next free number and a `Source` note. It is never renumbered. A finding that turns out wrong is marked **withdrawn** in the Finding cell and is still closed by the task that proved it wrong.
>
> Line numbers are as of `main` @ 87316129.

## Tracking

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| T1 | The `.tasks` root is validated by a stand-alone script outside `pnpm check`; `.plan` agents cannot see `.tasks` claims, and no `.plan` task can depend on a `.tasks` task (cross-root edges are illegal in `check-plan.mjs`). | D-01 §2; `scripts/check-plan.mjs:68` loads `.plan/phases` only | TRK |
| T2 | Phase exits would accept ADRs (EL-012, EL-014, EL-015) while the code violates them; nothing orders those exits after the epics that restore compliance. | D-01 §3 "Phase-exit edges" | TRK |
| T3 | `pnpm check` cannot run to the end: 3 tests of `tests/differential/evaluate-decision.differential.test.ts` fail on `main` (the sibling `../qadi` resolves `effect@4.0.0`, this repo `rc.117`), and `run-check` exits at the vitest step, so check-steps 49–82 never run. 23 of 23 reviews read ran them by hand; PROTOCOL §7 and §9.4 are waived silently. The owner decided not to touch `../qadi`. | `scripts/run-check.mjs:224`; PERF-process §0.2 | TRK |
| T4 | `pnpm check` is slow and oversubscribes the machine: vitest is more than 80% of the chain (952 s serial, `fileParallelism: false`), with duplicated gates (`verify --gate` twice, `TsLean` audited twice), fixed 20 s oracle waits, sequential 5 s kill-timeouts, no load cap, and vitest temp dirs left in the shared temp dir (31 GB once, one ENOSPC). | `vitest.config.ts:11`; `packages/cli/test/verify.test.ts:66-76`; `packages/translate/test/oracle.test.ts:322,366,451`; `scripts/gen-loop-examples.mjs:154-190`; PERF-vitest, PERF-steps | TRK |
| T5 | Full `pnpm check` is flaky because a test writes inside the tree another test walks: `packages/front/test/specs.test.ts` creates `packages/front/test/fixtures/specs/__specs_<fn>.ts` and rewrites `fixtures/specs/tsconfig.json` during a run, while `front-hygiene.test.ts > the committed tree passes` (`checkFrontHygiene` walking `packages/`) reads every file; vitest files run in parallel, so the walk can hit ENOENT. Observed once by the T-TRK-02 round-3 reviewer (load 33–45; passes alone). | `packages/front/test/specs.test.ts:47-48,108-109`; `scripts/check-front-hygiene.mjs` (`filesBelow`, `readFileSync`); `packages/front/test/front-hygiene.test.ts:47` | TRK |
| T6 | `main` went red when two merges crossed: `tests/check-translate-imports.test.ts` (T-OUT-02, 736ece6c) imports `execFileSync` and was reviewed against the old runner, while T-TRK-02's rule (d) in `tests/vitest-projects.test.ts` requires every child-process-reaching test to be in `SPAWNING_TESTS`; it was not, so rule (d) fails. | `vitest.config.ts` (`SPAWNING_TESTS`); `tests/vitest-projects.test.ts` rule (d); `tests/check-translate-imports.test.ts` | TRK |

## Confirmed bugs

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| B1 | `ts-lean analyze` crashes (exit 1, no report) on `f(x: number, u: bigint)` with an `ensures`. The unused `u` is defaulted to `0n` by replay, and `runTs` calls `encodeValue` on the post-state outside any `try` after settling, so the throw escapes. A direct `runTs` call never resolves. | `drt/src/tsrunner.ts:141-160`; `smt/src/reify.ts:267`; reproduced in the walk | BUG |
| B2 | `ts-lean analyze` extracts with `extractProgram` and skips `extractTypeValid`, so an ill-typed sibling declaration is analysed: `extract` exits 2 with TSL-E001, `analyze` exits 0 and reports REFUTED. This drifts from ADR-EL-006. | `cli/src/commands/analyze.ts:3,537`; `cli/src/corpus.ts:78`; reproduced | BUG |
| B3 | tsl-value/0 does not round-trip strings spelled `"NaN"`, `"+Inf"` or `"-Inf"`: `toJson` writes them as bare strings, which `fromJson` reads back as the numbers. | `tsir/src/value.ts:319` → `:212`; `.plan` T-P4-12 | BUG |
| B4 | The translator matches callees by bare name. A local lambda sharing a module declaration's name makes its caller a thrower (ε silently becomes `TslValue`), gives it `partial_fixpoint`, or gets it refused with TSL-E507. | `translate/src/funs.ts:72` `collectCallees`, `:233` `declUses`, `:49` `throwingFunctions`; probes in the walk and in D-05 (the E507 case is still live on the T-P2-55 branch) | BUG |

## C01: flow positions (D-02)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C01.1 | Flow positions (where a value of type S meets a declared type T) are enumerated by five hand-kept lists: the translator's `coerceTo` sites, `wideningFlows`, `structuralFlows`, `libraryFlows` and `call-flows.ts`. Each review round of T-P3-14 and T-P3-15 found positions the lists had missed. | `front/src/ownership/exact.ts:600,828,879`; `front/src/lower/call-flows.ts:278`; `translate/src/expr.ts:648,649,769,842,893,1313`; `stmt.ts:312,348,385` | FLOW |
| C01.2 | `wideningFlows` and `lambdaResults` copy by hand the translator's `resultType`/`thrownType` inheritance, so the two can drift apart silently. | `exact.ts:575-651` | FLOW |
| C01.3 | `tsir-walk.ts` makes traversal total, but classifies fields only as `child` or `data`. Nothing records a field's flow role, so a new node kind or field that carries a flow compiles silently in `exact.ts`. | `front/src/tsir-walk.ts:55ff` | FLOW |
| C01.4 | Argument-to-parameter flows are checked in two places depending on the callee: same-program calls in `exact.ts:630-633` over TSIR, library calls during lowering with the checker. `libraryFlows` and `call-flows.ts` overlap on array callbacks. | `exact.ts:630,828`; `call-flows.ts:37,278` | FLOW |
| C01.5 | The lists are tied together only by `translate/test/widening-flows.test.ts`. It is a cross-package black-box test that spots conversions by searching the emitted Lean for `note := none`, and would miss a second rebuild helper. | `translate/test/widening-flows.test.ts`; T-P3-14 handoff | FLOW |
| C01.6 | Record flows the translator neither converts nor refuses emit ill-typed Lean: callback type arguments, function values, variant injection, the field read after a non-null assertion. | `.plan` T-P2-57 | FLOW |
| C01.7 | `call-flows.ts` rebuilds TS assignability one type constructor at a time (`flowInto`, `signatureFlow`, `indexFlow`, `elementFlow`, `suppliedElements`). Each review round added a constructor, and the residual case in spec 007 §6 is still open-ended. | `call-flows.ts:76-259` | FLOW |
| C01.8 | `libraryCallFlowRefusal` is wired into `lowerCall` by hand at two sites, so a new library-call lowering path can skip it. | `front/src/lower/expr.ts:411,439-442` | FLOW |
| C01.9 | Suspected, not yet reproduced: `structuralFlows` checks assignment only to a whole local, so a non-record value assigned into a record-typed field or index slot (`o.f = xs`, `a[i] = xs`) is not checked. Source: D-02. | `exact.ts:879-949`; D-02 | FLOW |
| C01.10 | **Miscompile (non-elaboration).** The non-null assertion `x!` lowers to `assumeCast` whose emission is a comment, so `a[xs[0]!]` leaves an `Option JsNum` in an index position and Lean reports a type error (the unwrap exists only where the recorded types differ). Total behaviour per spec 016 (`NonNullExpression` is modelled as `assumeCast` with a recorded ASSUMED nonNull id): the value is unwrapped, and `none` is a model failure. Found by the T-BLT-10 reviewer, pre-existing on `main`. | `translate/src/expr.ts` (`case "assumeCast"`); `front/src/lower/expr.ts#lowerNonNull`; `emitIndex` | FLOW |

## C02: declaration reference graph (D-05)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C02.1 | "Who references which declaration" is recomputed by six untyped JSON walkers, each with its own rules for call vs var, local vs module, and bare name vs id. | `funs.ts:72,233`; `emit.ts:253`; `oracle.ts:352`; `externals.ts:151`; `fresh-names.ts:97` | REF |
| C02.2 | `moduleDependencies` counts only `call` nodes, so a module read only through a `var` reference is never imported (half of T-P2-55). | `emit.ts:253-270` | REF |
| C02.3 | Throwers and TSL-E507 refusal reach are closed per module, so a call to another module's throwing or refused function is emitted and then fails to elaborate. | `funs.ts:49`; `.plan` T-P2-34 | REF |
| C02.4 | `externalReach` misses functions passed as values. | walk report (translator §1) | REF |
| C02.5 | Each declaration is emitted up to three times (module emission, `oracle.ts#translatorRefusals` re-emission, corpus assembly), each with its own context copy. | D-05; `oracle.ts:393`; `emit.ts:231`; `cli/src/corpus.ts:325` | REF |

## C03: built-in model rows (D-03)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C03.1 | Facts about built-ins sit in about 19 tables across front-end lowering, four ownership passes and the translator (`LIB_CALL_TABLE`, `INDEX_CALLBACK_ROWS`, `LIB_CALL_FACADE_NAMES`, `DEFAULT_SORT_ROWS`, `SLOT_DUPLICATING`, `LIVE_VIEW_*`, `NON_RETAINING_*`, `THROWING_READS`, `NEEDS_INITIAL`, `ELEMENT_TO_STRING`, `OWN_KEY_READERS`, `ELEMENT_CALLBACKS`, `FOLD_CALLBACKS`, `MEMBERSHIP`, `ELEMENT_CONTAINERS`, …). | D-03 inventory; `local.ts:151-216`; `params.ts:244-277`; `exact.ts:128,818`; `integrate.ts:101`; `call-flows.ts:37`; `translate/src/expr.ts:73-211` | BLT |
| C03.2 | At least six places parse model id strings by hand: regexes such as `(?:Readonly)?Array#prototype…`, `owner.includes("Object")`, the `MEMBERSHIP` regex and the `externalRetainsArgs` regex. | `exact.ts:149-151`; `integrate.ts:101`; `local.ts:216`; `lower/expr.ts:574-715` | BLT |
| C03.3 | Owner aliases (Array/ReadonlyArray, Set/ReadonlySet, Map/ReadonlyMap, Object/ObjectConstructor) are handled again in each table. | D-03 inventory | BLT |
| C03.4 | `ELEMENT_CALLBACKS` and `FOLD_CALLBACKS` match on the member name only and ignore the owner. | `exact.ts:818-830` | BLT |
| C03.5 | Constructors sit outside the registry. `lib:es/Map#constructor` is created in `lower/expr.ts:446-455`, and the row test exempts constructors, so `new Map(m)` becomes `JsMap.empty m`, which does not elaborate (T-P2-59). | `lower/expr.ts:446-455`; `translate/test/libcall-rows.test.ts:23`; `.plan` T-P2-59 | BLT |
| C03.6 | The front end's shape checks (`unmodelledCallShape`, `typedShapeRejection`) and the translator's `libRow` arity and element-type checks repeat the same conditions. Six models reshape their arguments in special cases inside `libCall`. Argument order is checked only by end-to-end Node-vs-Lean fixtures. | `lower/expr.ts:574,652`; `translate/src/expr.ts:195-211,711-751`; `libcall-rows.test.ts` | BLT |
| C03.7 | Adding one built-in touches two packages, the Lean library and the grids, across several commits (T-P2-30: ff09f81b, 20d72576). | `git show --stat ff09f81b 20d72576` | BLT |
| C03.8 | Dead registry data: `LibraryModelEntry.arity` is never read, and six rows (`lib:es/Number#isInteger\|isFinite\|isNaN`, `lib:es/Object#keys\|entries\|hasOwn`) never match, because the resolved ids name `NumberConstructor`/`ObjectConstructor` (the goldens hold `x:es/NumberConstructor#isInteger` ×4). The comment at `exact.ts:137` is stale. Source: D-03. | `front/src/registry/es.ts`; `front/src/origin.ts` `esOrigin`; D-03 inventory | BLT |
| C03.9 | **Soundness (R-Exact, ADR-EL-012).** `Object.hasOwn(p, "x")` and `Reflect.has(p, "x")` on a non-exact `p` extract with no TSL-E305, while `Object.keys(p)` is refused. The other reflective reads (`hasOwnProperty`, `propertyIsEnumerable`, `getOwnPropertyDescriptor(s)`, `getOwnPropertySymbols`, `Reflect.get/ownKeys/getOwnPropertyDescriptor`, `structuredClone`) are unclassified too. An excess key is observed at run time, but the model's external is a function of the key-erased value. Source: D-03 probe. | `front/src/ownership/exact.ts:128-151`; D-03 probe table | BLT |
| C03.10 | **Soundness (realm assumptions, spec 007 §10).** TSL-E310 is never enforced. `reflectedOperationRefusal` (`realm.ts:67`) and `accessorRefusal` have no caller, and the realm table is keyed by callee text (ADR-EL-005). `Reflect.has` extracts, and so do a getter on a user interface and `Object.defineProperty` with an accessor on a fresh literal (`.plan` T-P3-12). Source: D-03, T-P3-12. | `front/src/ownership/realm.ts:67,75`; `.plan` T-P3-12 | BLT |
| C03.11 | `new Set(s)` with a set argument and `new Set("ab")` with a string argument extract and emit Lean that does not elaborate (`List.map key` over a `JsSet` or a string term): unfiled siblings of T-P2-59. Source: D-03 probe. | D-03 probe table | BLT |
| C03.12 | **Soundness (ASSUMED register).** `module.externals` leaves out opaque `extCall`s whose id is registered (`x:es/String#prototype.slice`, `xs.map(f, thisArg)`), because `collectExternals` keys on "registered" instead of "lowered to an extCall". A report therefore omits real trust points. Source: D-03 probe. | `front/src/lower/module.ts:1253-1266` | BLT |
| C03.13 | `.length` under an optional chain bypasses the built-in length rows. `xs[0]?.length ?? 0` (`xs: number[][]`) extracts but emits `Option.map (fun o => o.length)`, a `Nat` where `JsNum` is expected, and Lean fails with `Type mismatch`; the continuation `o?.a.length` emits `(Option.map … o).length` and fails with `Invalid field length` on `Option`. Loud (Lean build error), never a wrong value. Found by the T-CHK-10 reviewer, unfiled. | `translate/src/expr.ts` (`case "field"`, the `optionalChain` branch before the `length` rows) | BLT |
| C03.14 | Method calls on an optional-chain receiver (`o?.a.map(f)`, `o?.s.toUpperCase()`, `o?.m.get(k)`, and `extCall`s) were emitted as non-elaborating Lean (the row applied to an `Option`); T-BLT-10 refuses them `TSL-E500` as a stop-gap. They must be lowered (map the row over the option, bind for monadic rows, arguments evaluated only when the chain is present). Found by the T-BLT-10 implementer. | `translate/src/expr.ts` (`libCall` and `extCall` cases, the `receiver.type.k === "option"` refusals) | BLT |
| C03.15 | **Soundness (silent wrong answer).** The bracket `index` node lowers to `TsLean.Array.atIndex` / `TsLean.JsString.atIdx`, the `.at()` models, so `xs[-1]` and `o?.a[-1]` return the LAST element where JavaScript yields `undefined` (a negative number is a property lookup of `"-1"`); `NaN` reads element 0 and a fractional index fails `nonIntegral` where JavaScript yields `undefined`. The correct bracket functions `TsLean.Array.getIndex` and `TsLean.JsString.get` exist, with grid rows and spec text (014 §3, 012 §4), and the translator never calls them; the SMT encoder already treats a negative index as out of bounds. The `.at()` call itself has no lowering row (`at` is only an `ELEMENT_READERS` fact). Found by the T-BLT-10 reviewer, pre-existing on `main`. | `translate/src/expr.ts#emitIndex` (the `fn` selection); `lean/TsLean/Array.lean:47,55`; `lean/TsLean/String.lean:375,385`; `smt/src/encode.ts:1099` | BLT |
| C03.16 | Nested option. For `xs: (W \| undefined)[]` the read `xs[i]` is emitted as `Option (Option W)` (the `index` read keeps its option when the recorded type is an option), so `xs[i]?.a` maps over a nested option and Lean fails to elaborate; element-reader rows (`find`, `findLast`, `pop`, `shift`, `at`, `Map#get`) are exposed to the same nesting. JavaScript has one `undefined`, so element-`undefined` and absent must both be `none`: flatten or refuse loudly. Found by the T-BLT-10 reviewer, pre-existing on `main`. | `translate/src/expr.ts#emitIndex`, the `field` case's `optionalChain` branch; `catalogue.ts` `ELEMENT_READERS` | BLT |

## C04: tsl-value/0 codec (D-04)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C04.1 | Because of B3, three consumers each patch around the codec: DRT's `unambiguousJson`, `analyze`'s `unambiguous`, and the comparator's `retype` plus an ambiguity guard. | `drt/src/run.ts:511-531`; `cli/src/commands/analyze.ts:232-250`; `drt/src/compare.ts:197-250,299` | VAL |
| C04.2 | "Is type T encodable, and how?" has three owners that disagree: the oracle's `codec()`; `stmt.ts#tslValueEncoder`, which refuses tuples the oracle encodes (TSL-E509); and `drt/arbitrary.ts#encodingInhabits`, which had to be aligned "at 9 edges" (T-P4-10). | `translate/src/oracle.ts:180`; `translate/src/stmt.ts:392`; `drt/src/arbitrary.ts:613` | VAL |
| C04.3 | Alias resolution is implemented five times (`compare.resolveType`, `reify.recordOf`, `encode.sortFor`, `arbitrary.encodingInhabitsVia`, `tsir.resolveDecl`). The tsir copy does not follow aliases, so encoding an alias-to-record type falls back to structural encoding. | D-04 | VAL |
| C04.4 | Converting a string to UTF-16 units is re-implemented five times. | `compare.ts:152`; `arbitrary.ts:549`; `value.ts:324`; `analyze.ts:242`; `run.ts:521` | VAL |
| C04.5 | `oracle.ts#numLiteral` duplicates `expr.ts#numLit`, and `oracle.ts#leanStr` is a second Lean string writer beside `print.ts`. | `oracle.ts:62,170`; `expr.ts:317`; `print.ts:135,147` | VAL |
| C04.6 | The TS codec and the generated Lean oracle decoders agree only as far as real-Lean tests check. Nothing derives both sides from one encoding rule. | `translate/test/oracle.test.ts:593`; D-04 | VAL |
| C04.7 | Latent codec defects confirmed by probe, none of which changes a corpus result today: a Map or Set value encodes as `{rec:[]}`; an option of a union decodes to the wrong shape; alias-typed records lose their field order. | D-04 probes | VAL |

## C05: Lean spelling of a reference (D-05)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C05.1 | A `var` reference to another module's declaration is printed unqualified through `refLeanName`, while a `call` is qualified through `qualifiedCallee`. The result is a silently wrong constant when the bare name is in scope (T-P2-55). | `translate/src/expr.ts:487-498,697-710,1284-1300` | NAME |
| C05.2 | `layout.ts` holds a module-global `leanRoot` that `namespacePrefix`, `isEmitterVocabulary`, `externalNamespace`, `shapesNamespace` and `oracleNamespace` read implicitly. | `translate/src/layout.ts:65` | NAME |
| C05.3 | Callers re-spell qualified names by hand (`oracle.ts:448,470`; `sourcemap.ts:145,154`). `cli/corpus.ts#leanModuleSuffix` duplicates `layout#moduleNamespace`. About six places re-parse `v:` id strings with regexes. | as cited; `cli/src/corpus.ts:269` | NAME |
| C05.4 | Callers must keep a naming call order (`withEmissionNames` → `declarationNames` on the renamed function → `reservingFresh`), and `stmt.ts#scoped()` must save and restore `ctx.locals`. One prime rule (1877a66f) touched five modules; T-P2-55 lists 20 files. | `funs.ts:147,169,338`; `stmt.ts:194` | NAME |
| C05.5 | `types.leanName` is a pure pass-through to `mangleIdent`, and `declName` has its own `ᵤXXXX` escaping. | `translate/src/types.ts` | NAME |
| C05.6 | `backward.ts` is a dormant second emitter with a third naming scheme (unmangled `def ${fn.name}`, non-injective `Thrown_` names) and no production caller. | `translate/src/backward.ts`; D-05 | NAME |

## C06: real-TS runner and replay (D-06)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C06.1 | Two TypeScript runners behave differently. `runTs` starts a fresh worker per call; `ModuleWorker` has its own `WORKER_SOURCE` and handles bigint, symbols and class instances. SMT replay uses the weaker one. | `drt/src/tsrunner.ts:117-176`; `drt/src/run.ts:256-470` | RUN |
| C06.2 | Replay turns JS values into tsl-value and back into JS through a second decoder, `tslToJs`, beside tsir's `decodeValue`. | `smt/src/reify.ts:725` | RUN |
| C06.3 | Replay never asks the Lean oracle, although ADR-EL-015 says counterexamples are "replayed on the real TypeScript and Lean oracle". | `reify.ts:682`; ADR-EL-015 | RUN |
| C06.4 | `@ts-lean/smt` imports the DRT runner, although ARCHITECTURE §3 and ADR-EL-002 limit smt to `tsir` and `z3-solver`. | `smt/src/reify.ts` imports; D-06 | RUN |
| C06.5 | A stack overflow in the real TS confirms a counterexample; it should count as out of model. | D-06 | RUN |
| C06.6 | The encoder and `reify` share a wire contract that no module owns. `__result` is spelled in four places, parameters are bound under both id and name, and `evalExpr` falls back to bare names (the pattern T-PS-16 removed from model lookup). No live bug: TSL-E263 refuses a parameter named `__result`. | `front/src/tsir-scope.ts:41`; `smt/src/encode.ts:78`; `reify.ts:352-360,458,667-669` | RUN |
| C06.7 | The DRT oracle protocol has no post-state channel. The Lean oracle answers only a declaration's result, so a declaration whose effect summary declares a mutated parameter is not run and is counted as a harness failure (T-P4-05 review fix). The backward functions T-OUT-03 rebuilds (ADR-EL-012) therefore cannot be validated on result **and** post-state, as ADR-EL-014 requires. Source: REF/NAME/OUT writer. | `.plan` T-P4-05 handoff (review fix 1); `drt/src/run.ts`; `drt/src/compare.ts`; generated `Oracle.lean`; spec 009 §7–§8 | RUN |

## C07: CLI pipeline and Lean toolchain seam (D-07)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C07.1 | Pipeline steps (extract, translate, build, audit) are wired separately in each command. Nothing stops a command from skipping type-valid extraction, and B2 is exactly that. | `cli/src/commands/{extract,verify,analyze,drt}.ts` | PIPE |
| C07.2 | The Lean toolchain path is hard-coded: 24 `…/.elan/bin/lake` spellings in 24 files, plus 2 `…/.elan/bin/lean` (D-12). There is no toolchain seam, so verify's behaviour can only be tested by spawning lake. | `verify.ts:208`; `drt.ts:189`; D-07 count, corrected by D-12 | PIPE |
| C07.3 | `verify` spawns `node scripts/check-lean-axioms.mjs` and regex-parses its stdout, although the audit's core (`kernelAuditProgram`, `parseKernelAudit`) is TypeScript in the same package. | `verify.ts:856-935,896`; `cli/src/kernel-audit.ts` | PIPE |
| C07.4 | The lakefile is parsed in three places. | `verify.ts:235` `lakeSrcDir`, `:1001` `repositoryPackage`; `scripts/check-lean-axioms.mjs:60` | PIPE |
| C07.5 | Corpus conventions (`fixtures`, `apps/`, goldens paths) are restated in four places. | `verify.ts:45-54`; `analyze.ts:529,547`; `drt.ts:205,221`; `corpus.ts:323` | PIPE |
| C07.6 | `verifyCorpus` and `verifyProject` duplicate the extract and translate step bodies and the refusal mapping. | `verify.ts:1041-1228` | PIPE |
| C07.7 | `corpusFunctions` lives in a CLI command, yet drt's `run.test.ts` imports it. | `cli/src/commands/drt.ts`; `drt/test/run.test.ts:7-8` | PIPE |
| C07.8 | `verify --project` reuses a workspace whose `lake-manifest.json` pins another checkout, so the build fails or runs against another `TsLean` (T-P2-58). | `.plan` T-P2-58 | PIPE |
| C07.9 | `analyze` derives the project root from the tsconfig path with a regex, so a tsconfig not named `tsconfig.json` gets the wrong root. Source: D-07. | `cli/src/commands/analyze.ts:531-532` | PIPE |
| C07.10 | **Soundness (PROVEN evidence).** The kernel audit trusts "the running `lean`'s `lib/lean`", but nothing compares `lean --version` with the workspace's `lean-toolchain`. A non-elan `lake` on `PATH` ignores `lean-toolchain` and silently audits against another toolchain. Source: D-07. | `cli/src/kernel-audit.ts` header; D-07 | PIPE |
| C07.11 | Type-valid extraction is not the only extraction. Outside `packages/cli/src` (which T-PIPE-04 closed) and `packages/front`, `scripts/tsl-census.mjs`, `check-determinism.mjs`, `check-assumptions.mjs`, `gen-loop-examples.mjs`, `tests/differential/for-of-head.differential.test.ts`, `packages/cli/test/smt-differential.test.ts` and 23 `packages/translate/test` files call the front's `extractProgram` with no `project.errors` check, and nothing fails when a new caller appears. Found by the T-PIPE-04 reviewer (R1), unfiled. | `rg extractProgram scripts packages tests` @ `bc1fc88c`; T-PIPE-04 handoff | PIPE |
| C07.12 | Two behaviours of `runVerifyPipeline` have no test: `relativeTo` (dropping it leaves absolute workspace, project and repository paths in the report) and the failures of the second corpus build (ignoring them lets a non-building proof library pass the build step). Both are code moved unchanged from `verify.ts`; both survived the T-PIPE-04 reviewer's mutation run (R2), on `main` too. | `packages/cli/src/pipeline/verify.ts:39-42,72-75`; `target.ts:128-131`; T-PIPE-04 handoff | PIPE |

## C08: claim-level judgement (D-08)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C08.1 | The PROVEN rule (kernel replay passes and every axiom is allowed) is written four times. | `verify.ts:529,750,920,922` | CLAIM |
| C08.2 | `ALLOWED_AXIOMS` is re-declared in `verify.ts` instead of imported from `kernel-audit.ts`, the list the Lean audit program itself uses. | `verify.ts:39`; `kernel-audit.ts:48,276` | CLAIM |
| C08.3 | The SMT verdict ladder is split over three modules: `solveOne` (query tiers), `replayOnce` (REFUTED or unconfirmed) and `aggregateVerdict` (per function). | `smt/src/solve.ts`; `reify.ts`; `analyze.ts:365,395` | CLAIM |
| C08.4 | No component produces TESTED(K, seed), although ADR-EL-015 and ARCHITECTURE §6 define it. | `rg TESTED packages/*/src` → none | CLAIM |
| C08.5 | No component produces ASSUMED, although the front end records an assumption register in TSIR. | `rg ASSUMED packages/*/src` → none | CLAIM |
| C08.6 | No report combines PROVEN, BOUNDED, TESTED, REFUTED and ASSUMED per property; the rule "never PROVEN on BOUNDED/TESTED evidence" has no single enforcement point (T-PS-07). | ARCHITECTURE §6; `.plan` T-PS-07 | CLAIM |
| C08.7 | Evidence documents (`tsl-report/0`, `smt-analyze/2`, the DRT report) do not record which TSIR each module had. Evidence about a changed module cannot be detected as stale, and a combined report could join PROVEN for today's code with TESTED for yesterday's. Source: D-08. | D-08 | CLAIM |

## C09: checker adapter (D-09)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C09.1 | `tsapi.ts` only re-exports. About 113 checker calls are spread over 11 front files: `types.ts` about 42, `lower/expr.ts` about 23, `adapters/effect.ts` about 18. | `front/src/tsapi.ts`; D-09 count | CHK |
| C09.2 | Checker API shapes are adapted outside the adapter: `as unknown as` casts (`call-flows.ts:130,263`; `types.ts:453,467,477`) and hand-coded flag bits (the rest-parameter bit at `lower/expr.ts:559-567`; tuple `ElementFlags` read with the wrong bits, T-P0-67). | as cited; `.plan` T-P0-67 | CHK |
| C09.3 | `call-flows.ts#withScratch` snapshots and rolls back the type mapper's private caches from outside. It misses `refusedEnums` and `expanding`, and `types.ts` separately saves and restores ids at 1180 and 1193. "Map a type without registering declarations" does not exist as a mapper operation. | `call-flows.ts:57-72`; `types.ts:31-67,1180,1193` | CHK |
| C09.4 | No test imports `call-flows.ts`. It runs only through full extraction of `fixtures/ownership-exact`, because it needs a live `LowerContext` and checker. | `packages/front/test` | CHK |
| C09.5 | Checker panic containment (`try { … } catch { return undefined }`) is re-implemented around `getTypeArguments` (`types.ts:458`, `call-flows.ts:117`) and `getSignaturesOfType` (`call-flows.ts:132`). A new caller must remember it, or a native panic escapes. Source: D-09. | as cited | CHK |
| C09.6 | `collectExternals` never records an external's parameter types: it reads `getText` off `parameter.declarations[0]`, which is a lazy `NodeHandle` that never has `getText`, so `params` is always `[]` (spec 005 §2 says each external carries its checker-resolved signature; the translator's corpus externals derive the signature from the call site and note "the goldens' `externals[].params` are empty"). Found by the T-CHK-01 migration, which preserved the behaviour for byte-identity. | `front/src/lower/module.ts#collectExternals`; `translate/src/externals.ts:63` | CHK |
| C09.7 | `lower/stmt.ts#lowerDeclarationList` lowers `await using x = …` inside a function body as a `const`: the old test `flags & 2` also matches the `Const` bit that `await using` carries (`Using | Const`). Module level refuses it (TSL-E242); plain `using` in a body is refused. The disposal the model does not run is silently dropped. Found by the T-CHK-01 migration (`bindingKind` now names the case), preserved for byte-identity. | `front/src/lower/stmt.ts:232-241` | CHK |
| C09.8 | `lower/stmt.ts#lowerForOf` reads the `for…of` head's declaration list without decoding its binding kind. `for (var x of xs)` is refused only by accident (TSL-E213 at the later read of `x`, `var` does not hoist in the model), never as `var` (TSL-E231), and a mutable `for (let x of xs)` head whose body assigns `x` is extracted although the IR's `forOf` binding has no mutability. Found while fixing C09.7 (T-CHK-09 refuses `using` heads through `bindingKind`). | `front/src/lower/stmt.ts` (`lowerForOf`) | CHK |
| C09.9 | **Soundness (record identity).** Anonymous object types are named and keyed by their sorted field names only (`synthesizedName("Record", names)`, `declIdFor`, then `decls.set`), so `{ readonly a: number[] }` and `{ readonly a: string[] }` in one module become one `Record_RecordA` with `a : List JsString`; the first wins and the declared Lean parameter type of the other is wrong. It surfaces only as a Lean error when a literal or call mismatches (a miscompile risk in principle). `namedRecordOf` and `variantRecordOf` match by field-name set and need the same audit. Found by the T-BLT-10 implementer. | `front/src/types.ts` (every `synthesizedName("Record"` site, `namedRecordOf`) | CHK |

## C10: per-declaration translator outcomes (D-05)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C10.1 | `translateProgram` is close to a pass-through, and its three-file layout is not what ships. `cli/corpus.ts` builds a fake one-module program with a hard-coded `contentHash`, concatenates the three files, writes the import header, and deep-imports `oracle.ts`. | `cli/src/corpus.ts:325-368` | OUT |
| C10.2 | `sourcemap.ts` re-parses refusal comments and `def` lines out of the emitted Lean text. | `translate/src/sourcemap.ts:105-160` | OUT |
| C10.3 | `oracle.ts#translatorRefusals` re-runs the whole emission with a copied context to learn which declarations were refused. | `translate/src/oracle.ts:393` | OUT |
| C10.4 | `EmitContext` has 13 fields, 12 of them optional, and is built by hand in 9 places. Leaving a field out changes behaviour silently: without `modulePath`, every callee is treated as local and left unqualified. | `translate/src/expr.ts:235`; `emit.ts:231`; `oracle.ts:393`; `test/support/lean-probe.ts`; 6 test sites | OUT |
| C10.5 | Translator unit tests pass `{fresh}` only and assert substrings; about 20 test files spawn `lake` to compare with Node. | `translate/test/{expr,stmt}.test.ts` | OUT |
| C10.6 | Packages and scripts deep-import `packages/translate/src/*`: `cli/corpus.ts`, `cli/commands/drt.ts`, `scripts/check-corpus-sourcemaps.mjs` and `scripts/gen-loop-examples.mjs`. The translator's interface is whatever those files happen to reach. Source: D-05. | as cited | OUT |

## C11: value sources (D-09)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| C11.1 | Four ownership helpers decide differently which subexpressions pass a value through: `isAllocation` (literals and constructors), `isFreshTemporary` (casts and conditional arms, not logic operands), `isFreshAllocation` (literals holding no shared value), `flowExact` (conditional arms and logic operands, not casts). `effects.ts#valueFlow`, `contentsOf` and `scanExpr` make three more. | `local.ts:142,285,563`; `receiver-mutation.ts:48`; `params.ts:94`; `exact.ts:291`; `effects.ts` (D-09) | SRC |
| C11.2 | The set of primitive type kinds is declared four times. | `effects.ts:97`; `local.ts:126`; `exact.ts:211`; `params.ts:279` | SRC |
| C11.3 | TSIR alias, record and field lookups are duplicated: `exact.ts` (`unaliased`, `recordOf`, `fieldValueType`) against `call-flows.ts` (`resolveDecl`, `recordsOf`, `fieldValue`), plus copies in `tsir/src/value.ts:120` and `translate/src/oracle.ts:157`. | as cited | SRC |
| C11.4 | The helpers disagree, so programs are refused more often than needed. Example: `const t = c ? [] : []; t.push(1)` is not treated as a fresh allocation. D-09 checked every call site and found only over-refusal, no silent unsoundness. | walk report (front §4); D-09 | SRC |
