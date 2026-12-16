---
id: T-P5-03b
title: "Translator Effect adapter and corpus regeneration"
phase: P5
lane: adapters
status: review
owner: wf97-impl-T-P5-03b
claimed_at: 2026-12-16T18:12Z
size: L
priority: normal
depends_on: [T-P5-02, T-P5-03a, T-P5-01b, T-P2-09, T-P3-08, T-CHK-25, T-CHK-37, T-CHK-39, T-CHK-45, T-OUT-16, T-OUT-17, T-TRK-14, T-TRK-16, T-TRK-29, T-FLOW-24, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-FLOW-28, T-BLT-21, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-BLT-35, T-PIPE-07, T-CHK-28, T-CHK-38, T-OUT-14, T-OUT-19, T-OUT-20, T-OUT-21, T-OUT-23]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/translation.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/translate/test/gen-type-arguments.test.ts"
  - "packages/translate/test/fixtures/gen-type-arguments/**"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/fixtures/effect-gen-emission/**"
  - "vitest.config.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "lean/TsLeanCorpus/**"
  - "fixtures/golden/tsir/**"
  - "packages/front/src/lower/module.ts"
  - "lean/TsLean/Lib/Effect.lean"
  - ".reports/tsl/drt/pr.json"
  - "packages/translate/src/effect.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/gen-type-arguments.test.ts"
  - "packages/front/test/services-record-identity.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/front/test/effect-adapter-golden.test.ts"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/verify/report.json"
  - "scripts/check-extract-callers.mjs"
  - "features/ts_lean_extract.feature"
  - "features/step-definitions/ExtractSteps.ts"
kpis: []
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-325
---

# T-P5-03b — Translator Effect adapter and corpus regeneration

> **Status:** `todo` · **Size:** L · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-02](T-P5-02-effect-adapter-front.md), [T-P5-03a](T-P5-03a-effect-lean-model.md), [T-P5-01b](T-P5-01b-effect-spec-clarifications.md), [T-P2-09](../../P2-translator/tasks/T-P2-09-corpus-lean.md), [T-P3-08](../../P3-ownership/tasks/T-P3-08-ownership-integration.md)
> **Unblocks:** [T-P5-04a](T-P5-04a-effect-proof-port-a.md), [T-P5-04b](T-P5-04b-effect-proof-port-b.md), [T-P5-04c](T-P5-04c-effect-proof-port-c.md), [T-P5-04d](T-P5-04d-effect-proof-port-d.md), [T-P5-04e](T-P5-04e-effect-proof-port-e.md)

## Goal

The translator emits Effect TSIR (`genBlock`, `lib` Effect types, ports) into `EffM`, replacing the P2 opaque placeholders. The corpus is regenerated and builds.

## Plan note (2026-10-11, PROTOCOL §6.3)

- Size is closer to **L**. `packages/translate/src/emit.ts` and `packages/translate/src/adapters/` do not exist: the emission files are `packages/translate/src/{expr,stmt,funs,types,convert,program,translation}.ts`, with `packages/front/src/lower/module.ts` and `packages/front/src/adapters/effect.ts` on the front side. Also touched: the translate tests and fixtures, deliberately named (no `packages/translate/test/**` glob, which would serialize every translate test task behind this one; new test files beyond these are amended under §6.3) (the `gen-type-arguments/blocks.ts` rows must move into the Node-vs-Lean `#guard` list), `vitest.config.ts` (`SPAWNING_TESTS`), spec 011 §10 emission rows and 008 E400 (`spec/components/011-effect-adapter.md`; a CCR is needed), the TSIR goldens, the Lean corpus and the report digest.
- The 10 withheld declarations come back: `authorize`, `resolveAttribute`, `transfer`, `processPayment`, `lookupName`, `checkout`, `activate`, `signatureCount`, `Directory.findUser`, `SignatureHistory.signaturesFor`. List each status change.
- A call of a fallible plain function inside a `gen` body must lift to `EffFault.die` or be refused, never to `fail`.
- Ordered LAST among the tasks that touch `lower/module.ts` (T-CHK-25, T-CHK-37, T-CHK-39, T-CHK-45, T-OUT-16) and `translate/src/funs.ts` (T-OUT-17), by this task's `depends_on`, so those small tasks are not delayed behind it. `ccr` is left to the claim: take the next free CCR-EL-NNN at the claim (T-P3-13 took CCR-EL-235 and T-PIPE-07 CCR-EL-236; CCR-EL-234 is unused, so check the register and every task's `ccr:` first).

## Why

It completes the Effect path end to end.

## Read first

- `packages/translate/src/*`

## Deliverables

- the adapter + regenerated corpus

## Instructions

1. Target EL-COMP-011 rev 1.2 §10 (the TSIR encoding T-P5-02 produces). Remove the TSL-E400 gate (`effectComputationUse` in `packages/front/src/lower/module.ts`) in the same change that adds the emission, regenerate goldens/corpus, and list every status change.
2. (T-P5-02 review) Enforce what the front-end does not check yet: a `sync` thunk body must lower to a pure, total term (a thunk that may throw or calls a fallible function refuses, §4 `sync`), and a JavaScript exception raised in an `Effect.gen` body or a row's callback (including through a call of a plain function that throws) is routed to `EffFault.die` or refused, never to `EffFault.fail` (§2). Each with a negative test.
3. (T-P5-01b review) Update the docstrings of `lean/TsLean/Lib/Effect.lean` to the pinned rev-1.1 spellings (`Effect.flatMap(ea, f)`, `Effect.catch(fst, () => snd)` for `orElse`, `Effect.result(ea)` for `either`, `Effect.catchTag(ea, "Tag", handler)`); docstrings only, no change to a definition.

## Acceptance criteria

- [x] `lake build TsLeanCorpus` exits 0
- [x] `node scripts/gen-corpus-lean.mjs --check` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [x] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-16T20:40Z · wf97-impl-T-P5-03b · claimed → in-progress
- Did: implementation started in worktree `/home/yopu/Project/Perso/tsl-T-P5-03b`, branch `tsl/T-P5-03b-effect-translate` (base `bf4e6f949`). Touches amended on `main` under the lock (§6.3, estimate miss): `bf4e6f949`, `3798a2fe9`, `29ab1286c`, `23117ed04`, `bb4054381`, `595853e27`.

### 2026-12-16T20:45Z · wf97-impl-T-P5-03b · in-progress → review
- Did: (1) `packages/translate/src/effect.ts` (new): the Effect emission of EL-COMP-011 §10. An Effect computation is a pure term of `TsLean.Lib.Effect.EffM R E A` (`never` = `_root_.Empty`, `Unit` as `R`); `Effect.gen` = `((fun (r : R) => do …) : EffM R E A)` in `JsResult (EffFault E)`; `yield*` = run of the yielded effect after `embed π ι`; port read = `r.<key>`; port op = `liftJs`; rows succeed/fail/sync/map/flatMap/catch/catchTag/result/option/all. Hub `expr.ts`: local edits only (libCall `pkg:effect/` routing, `yieldStar`, call lift, extCall refusal in an effect scope). `stmt.ts`: `throw`/`try` refuse in an effect scope. `types.ts`: Effect/Result/Option/never Lean types, `mentionsEffect`. `convert.ts`: `never` → `Empty.elim`, Effect→Effect flow conversion (embed + `mapM`), union-of-literals → declared record for a gen success value, a variant tag fills a string-enum slot. `oracle.ts`/`codec.ts`: an Effect value has no tsl-value/0 codec (refused with a reason, like `unknown`). `sourcemap.ts`: a class-form static accessor `Tag.op` spells only `op` in its span. (2) Gate removed: `packages/front/src/lower/module.ts` (both TSL-E400 blocks), `packages/front/src/adapters/effect.ts` (`effectComputationUse` deleted, header updated); `keepEffectComputations` is a no-op left for T-BLT-22. Ownership passes judge what the gate masked: `exact.ts` (a `never` value is no non-record value), `external.ts` (an Effect value / `never` is no writable holder). (3) `lean/TsLean/Lib/Effect.lean`: rev-1.1 docstring spellings; ADDED `liftJs`, `embed` and 8 `rfl` simp lemmas (no existing definition changed). (4) Spec CCR-EL-325: EL-COMP-011 rev 1.8 (§9 E400 retired, §10 *Lean emission* table + effect scope), EL-COMP-008 rev 1.87 (E400 row retired, E500 triggers), `spec/README.md` rev 1.326.
- Status changes (the 10 declarations TSL-E400 withheld): `authorize`, `resolveAttribute`, `transfer`, `processPayment`, `lookupName`, `checkout`, `activate`, `Directory.findUser` → extracted and emitted (DRT: notRun "no oracle: an Effect value has no tsl-value/0 codec"); `SignatureHistory.signaturesFor` → TSL-E309 (hands its `query` record to the port op, an uncontracted callee, R-External); `signatureCount` → TSL-E217 (calls it). Fixtures: `literal-node-text/effect.ts#readClock` emitted and Lean-checked; `#catchBommed` translator TSL-E500 (its `catchTag` narrows the error type `Booms` → `Plain`; the model's `catchTag` keeps it; refused in v0, documented in §10); `ownership-exact/effect#effectRecordSucceed` → TSL-E309 (record handed to `Effect.succeed`); qadi `RenderablePredicate.ts#nullOnRequired` TSL-E400 → TSL-E217.
- Acceptance: `lake build TsLeanCorpus` (check-step 75-lake-corpus) exit 0 · `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (153 files byte-identical) · `gen-tsir-goldens.mjs --check` exit 0 (52) · `pnpm ts-lean drt --profile pr --out .tmp/drt-repin` exit 0 (PASS, 23204 cases), `pr.json` copied · check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs")…'`) exit 0, "0 rise(s), 0 stale module(s), 0 unpinned" · `npx vitest run packages/cli/test/drt-gate.test.ts` exit 0 (44) · `pnpm check` exits 0: deferred to §9 step 5 (reviewer) · `npx vitest run packages/translate` 3261/3262 then the one failure (`mutation-names-sourcemap` "g." empty member) fixed in `sourcemap.ts` and its file + `sourcemap.test.ts` re-run 63/63 · `npx vitest run packages/front` 8777/8777 · `npx vitest run packages/tsir` 2068/2068 · `npx vitest run packages/cli` 890/890 · `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` exit 0 for each of 50-lake-tslean, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps (re-run after the fix), 80-lake-oracle, 84-translate-imports, 88-census-generality-fresh, 90-report-claims · `node scripts/check-lean-axioms.mjs TsLean` / `TsLeanCorpus` exit 0 · `pnpm typecheck:packages` exit 0 · `node scripts/check-front-hygiene.mjs` ok · spec `check-registries`/`check-links`/`check-ccr` exit 0.
- Tests: new `packages/translate/test/effect-gen-emission.test.ts` (+ fixture dir, in `SPAWNING_TESTS`): Node `Effect.runSyncExit` vs the Lean run, all three outcomes (success, `EffFault.fail`, `EffFault.die` via `liftJs` of an opaque thrower in a gen body and in a `map` callback); negative rows: a failing `sync` thunk, throw/try in a gen body (TSL-E404), a block-bodied throwing callback, a declared thrower, a function value — each refused, located, and Node confirms each is a `Die`. `gen-type-arguments` (translate): the blocks rows moved into the Node-vs-Lean `#guard` list (`Effect.runSync`). Updated pins: adapter-effect, front gen-type-arguments, services-record-identity, ownership-exact, literal-node-text, oracle, sourcemap totals (173 functions, 19 front refusals), conversion-point-guard (`effect.ts` may import `leanKey` only), form-migration (corpus `pkg:` calls held to `form: null`).
- Tree: see the branch commit; base `bf4e6f949`.
- Baseline-only: no.
- Probes: mutation -> killing test: sync may-fail refusal removed -> effect-gen-emission "never routes"; declared thrower lifted -> same; function-value refusal removed -> same; opaque callee not lifted -> effect-gen-emission Node-vs-Lean (Lean type error); embed skipped -> effect-gen-emission + literal-node-text; catchTag narrowing guard removed -> literal-node-text (survived first, test strengthened to pin the message, then killed); Lean `liftJs` thrown → `none` -> effect-gen-emission (lemma + guards). Survivors: none recorded; the `stmt.ts` throw/try refusal in an effect scope is defence in depth (the front end refuses TSL-E404 first, a block-bodied callback is refused earlier), not reachable from a fixture.
- Regenerated artifacts: changed. Goldens: the 8 Effect modules gain their computations; `a:trust-N` ids renumber in 6 unrelated modules (program-global counter). Corpus: the Effect modules, `Shapes.lean`, `Oracle.lean`, new `Apps/ClassServicePort/Oracle.lean`. Digest claims part unchanged; counts extracted/translated/built 366 → 374, extractionRefused 27 → 19, 2 new `a:trust` rows. `.reports/tsl/verify/report.json` and `.reports/tsl/census/qadi.json` regenerated (amended touches).
- DRT re-pin: totals identical (120 functions, 23204 cases, 0 divergences, outside counts unchanged, 0 rises); notRun 52 → 60 (the 8 emitted Effect computations, "no oracle"); blindSpots 10 → 12 (the T-P6-49 class-member pair, now listed because `Directory.findUser`, a class member, is in the program); `payment-port.ts#findReceipt` distinctInputs 199 → 200 (its module's type table gained the `checkout` types, so the seeded generator draws differently; cases and outcomes unchanged); 13 module `tsirHash` changes (the regenerated goldens).
- Flakes: none (loads 18–58 during the runs; no timing failure).
- Evidence: `.reports/tsl/drt/pr.json`, `packages/cli/test/golden/corpus.report.digest.json`.
- Deviations: 1. Touches amended six times (estimate miss): `effect.ts`, ownership `exact.ts`/`external.ts`, `oracle.ts`/`codec.ts`, `sourcemap.ts`, nine tests, two reports. 2. `catchTag` that narrows the error type is refused TSL-E500 in v0 (no corpus use); a full emission needs a per-variant re-raise conversion. 3. `SignatureHistory.signaturesFor`/`signatureCount` stay refused (E309/E217), not emitted: the R-External verdict the gate had masked. 4. `effectModelLabel` (`registry/effect.ts`) is now used only by tests; `keepEffectComputations` stays as a no-op for T-BLT-22.
- Open: hub `packages/translate/src/expr.ts`: clean (no co-holder).
- Next: reviewer runs `pnpm check` (§9 step 5). On a rebase onto a `main` that moved the corpus, regenerate goldens → corpus → digest → census → DRT pin in that order.

### 2026-12-16T21:15Z · wf97-rev-T-P5-03b · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P5-03b-effect-translate` at `21218d849` (base `bf4e6f949`; `main` moved only by plan commits since). §9 step 1: tracker diff empty; `node scripts/check-plan.mjs --touches-diff T-P5-03b` → exit 0 (77 paths, all inside `touches` on `main`); the `vitest.config.ts` hunk is a `SPAWNING_TESTS` entry only (no §7 exception).
- Acceptance re-run: `lake build TsLeanCorpus` → exit 0 · `gen-corpus-lean.mjs --check` → exit 0 (153 byte-identical) · `gen-tsir-goldens.mjs --check` → exit 0 (52) · check-step 80 → PASS, "0 rise(s), 0 stale module(s), 0 unpinned" · `npx vitest run packages/cli/test/drt-gate.test.ts` → 44/44 · `effect-gen-emission`, `gen-type-arguments`, `literal-node-text` (translate) → 10/10.
- Reviewer probes (throwaway, not committed): the front fixture `packages/front/test/fixtures/effect-adapter/rows.ts` (the canonical §4/§7 rows) through `extractTypeValid` → `translate` → `lake env lean`.
- Mutations (independent): M1 `effectCallLift` opaque → no lift: killed (effect-gen-emission Node-vs-Lean) · M6 `sync` bindings guard removed: killed (effect-gen-emission negatives) · M4 `exact.ts` `never` exclusion removed: killed (adapter-effect) · M2 `expr.ts` extCall effect-scope refusal removed: SURVIVED the whole translate suite (3262 + probe) · M7 `expr.ts` backward-callee effect-scope refusal removed: SURVIVED (effect tests) · M5 `external.ts` `never` exclusion removed: SURVIVED the whole front suite (8804) + form-migration · M3b `Effect.all` member order reversed: SURVIVED · M8 `Effect.result`/`Effect.option` emissions swapped: SURVIVED.
- Findings (fix, then back to review):
  - [ ] **F1 (correctness) `Effect.catch` is reported `emitted` but its Lean does not type-check.** `rows.ts#catchRow` (`Effect.catch(ea, (e) => Effect.fail(e._tag))`) translates with status `emitted`; `lean` fails: `Type mismatch: Lib.Effect.fail e.tsTag has type EffM Unit Enum_EnumInvalidNotFound Empty but is expected to have type EffM Unit Enum_EnumInvalidNotFound JsNum`. `callback()` embeds only the channels E/R of an effectful callback body, never a `never` success type into the row's `A` (the same gap reaches `flatMap` whose callback ends in `Effect.fail`); and the handler's error channel is spelled `Enum_EnumInvalidNotFound` against the declared `TsLean.JsString` of the result. Either emit a well-typed term (a `never` success converts by `mapM Empty.elim`; the error channel goes through the flow conversion) or refuse TSL-E500, located; never `emitted` for a term Lean rejects.
  - [ ] **F2 (test coverage) the rows `catch`, `catchTag` (accepted path), `result`, `option`, `all` and the non-`yield*` port read (`Context#Service`) have no translate test**: nothing Lean-checks them or compares them with Node (M3b and M8 survive; F1 went unseen). Add Node-vs-Lean rows (`Effect.runSyncExit`, success / typed failure / defect where reachable) for each row in `effect-gen-emission`, including the canonical rows of `effect-adapter/rows.ts` (or twins of them).
  - [ ] **F3 (refusal guards without a killing test)**: M2 (extCall inside an effect scope), M7 (backward callee inside an effect scope) and M5 (`never` in `external.ts#holdsWritable`) survive. Add a negative fixture row per refusal (an external call in a gen body; a call of a backward function in a gen body) and a test that pins the `never` case of `holdsWritable`, or record a per-mutant equivalence argument. The handoff's "Survivors: none recorded" was not accurate.
  - [ ] **F4 (over-refusal, decide and document)**: `Effect.sync(() => n + 1)` (`rows.ts#syncRow`) is refused "may fail": the `bindings.length > 0` test refuses every thunk that does arithmetic, though `JsNum.add` is generic in ε and total. `Effect.catch(fst, () => snd)` (the *orElse* spelling this task pinned in `Effect.lean`) and `Effect.catchTag(ea, "T", () => …)` (`rows.ts#orElseRow`, `#catchTagRow`) are refused because `callback()` requires exactly one parameter. Admit them (a zero-parameter handler ignores its argument; a thunk whose bindings are all ε-generic total calls is pure), or list each as a v0 limit in spec 011 §10 and in the handoff.
  - [ ] **F5 (handoff accuracy, R3)**: the digest's claims part did change: `summary` (extracted/translated/built 366 → 374, extractionRefused 27 → 19) and `register` (+`a:trust-52`, `a:trust-53`). The changes are explained, but the handoff and report call the claims part "unchanged". Restate them as claims changes, and name the declarations `a:trust-52`/`a:trust-53` belong to.
  - [ ] **F6 (status change to record)**: with the gate gone, `rows.ts#failRow` (`Effect.fail(e)` of an `AppError` parameter) and `#genRow` are refused TSL-E309 (R-External: a record handed to the Effect row). That is the basic `Effect.fail(error)` shape. List it with the other status changes, and file a follow-up if R-External should treat an Effect row as a contracted, non-writing callee.
- Not run (bounce before step 5): the rebase, R4 and the pre-merge gate.
- baseline-only: n/a (no full or pre-merge gate run).

### 2026-12-16T23:10Z · wf97-impl-T-P5-03b · in-progress → review (changes requested round 1)
- Did (worktree `/home/yopu/Project/Perso/tsl-T-P5-03b`, on top of `38e5c521c`):
  - [x] **F1** `packages/translate/src/effect.ts`: new `atSuccess` brings a computation to the row's success type: one Lean type unchanged; a `never` success `(TsLean.Lib.Effect.mapM (fun x => _root_.Empty.elim x) t : EffM R E A)`; any other difference refused TSL-E500, located (front-unreachable today: the front end keeps one success type for `catch`/`catchTag`, TSL-E405, and `flatMap`'s A is its callback's). Applied to the `flatMap`/`catch`/`catchTag` callback result and to the protected effect of `catch`/`catchTag`. `rows.ts#catchRow` now type-checks and runs against Node (twin `effect-gen-emission/rows.ts#catchRow`). The error channel: the handler's `fail (tsTag e)` is spelled `Enum_EnumBrokenMissing` (`abbrev … := TsLean.JsString`), the declared result `TsLean.JsString`; `sameLean` judges them one Lean type and Lean accepts them definitionally (the Node-vs-Lean rows prove it). Found while testing, same class as F1: `Effect.succeed(a)`/`Effect.fail(e)` emitted the argument as it is, so `Effect.fail<Fault>({ _tag: "Missing", key })` (a variant record into the union channel) was `emitted` and ill-typed; now refused TSL-E500 when the argument's Lean type is not the channel's (`refused.ts#failVariant`).
  - [x] **F2** new fixture `packages/translate/test/fixtures/effect-gen-emission/rows.ts` (twins of `packages/front/test/fixtures/effect-adapter/rows.ts`, over effect parameters so no R-External hand-off) and the test "the rows catch (and its orElse spelling), catchTag, flatMap into a failure, result, option, all, sync over arithmetic and the port read outside `yield*` …": 45 `#guard` rows, Node `Effect.runSyncExit` (with `Effect.provideService` for the port rows) against the real Lean run, all three outcomes: `catchRow`, `orElseRow` (`() => snd`), `catchTagRow` (`() => Effect.succeed(0)`, the canonical row), `flatMapFail`, `flatMapInto` (a `never` callback), `resultRow`, `optionRow`, `allRow` (both members failing: the first one's failure is the outcome), `syncRow`, `neverHanded`, `scaled` (`RatesTag.useSync`) and `shifted` (`RatesTag.use`) — the `Context#Service` read outside `yield*`.
  - [x] **F3** killing tests for M2/M7/M5 (below). `refused.ts#externalInGen` (`Math.hypot` in a gen body, an `extCall`); new test "refuses a call of a backward function …": the front end does not admit a parameter-writing function yet (T-OUT-03), so the test marks `refused.ts#readBox` backward in a clone of the extracted module (the facts `backward-mode.test.ts` builds by hand) and pins the refusal of `backwardInGen`, and that the unmarked call is emitted; `rows.ts#neverHanded` (`Effect.succeed(yield* Effect.fail("negative"))`, a `never` operand handed to an Effect row) must be extracted and emitted. Correction to the previous entry: "Survivors: none recorded" was wrong; the reviewer's M2, M7, M5, M3b and M8 survived then, and all are killed now.
  - [x] **F4** admitted, not documented as limits: a callback of zero parameters (`Effect.catch(fst, () => snd)`, `Effect.catchTag(ea, "T", () => …)`, also `map`/`flatMap`): the binder is `(_ : <the value's type>)`. `Effect.sync(() => n + 1)`: the old `bindings.length > 0` test is replaced by a count of `liftJs` lifts made while emitting the thunk (`lifted`, incremented by `effectCallLift` and the port operation); in an effect scope a JavaScript exception can only come from a lifted call (throw/try, declared throwers, function values, externals, backward callees are refused there), so a thunk with no lift fails only with a model error and is emitted as `fun _ => do <bindings>; pure t`; a thunk with a lift (`throwingSync`, `syncPort`: a port op in the thunk) stays refused (Instruction 2). Still v0 limits, refused and located, listed in spec 011 §10 *v0 limits of the emission*: `catchTag` that narrows the error type (`literal-node-text/effect.ts#catchBommed`); a `catchTag` handler that takes the declared interface of a variant over a union of interfaces (`refused.ts#catchTagNamed`: the union keeps tagless variant records); a value conversion into the channel of `succeed`/`fail` (`refused.ts#failVariant`); a union injection of an error channel; a callback with a block body or more than one parameter. Front TSL-E405 rows pinned: `catchWidens`, `recoverNever`, `catchTagNever`.
  - [x] **F5** restated (R3): the digest's claims part DID change, `main` (`bf4e6f949`) against the branch: `summary.extracted`/`translated`/`built` 366 → 374, `summary.extractionRefused` 27 → 19 (the 8 declarations TSL-E400 withheld that are now emitted); `register` gains two rows: the new `numberInput` assumptions of `v:apps/ledger-service.ts#transfer` and `v:apps/payment-port.ts#checkout` (`a:trust-28` and `a:trust-35` on the branch); the program-global counter renumbers the rest, so the ids that appear at the end of the register, `a:trust-52`/`a:trust-53`, are `v:apps/volume-quote.ts#total`/`#totalOrZero` (`a:trust-50`/`51` on `main`). No register id is removed (51 → 53), `verdict` and `steps` unchanged (`pass`), `theorems` unchanged (786 PROVEN). This round changes no regenerated artifact (goldens, corpus, digest, pin byte-identical).
  - [x] **F6** recorded as a status change: with the gate gone, `packages/front/test/fixtures/effect-adapter/rows.ts#failRow` (`Effect.fail(e)`, `e: AppError` a parameter) and `#genRow` (`yield* Effect.fail(onNegative)`) are `TSL-E309` (R-External: every `pkg:effect/…` row is an uncontracted external, and an Effect row captures its argument); a local bound to an object literal and a call's result are refused the same way, an object literal is accepted. The other rows of that file: `succeedRow`, `syncRow`, `mapRow`, `flatMapRow`, `catchTagRow`, `catchRow`, `orElseRow`, `resultRow`, `optionRow`, `allRow`, `bump` extracted and now all emitted (before this round `syncRow`, `orElseRow`, `catchTagRow` were translator TSL-E500 and `catchRow` was emitted ill-typed). Follow-up filed: **T-P5-13** "R-External: an Effect row as a contracted callee" (plan commit `4c8ff6552` on `main`, under the lock, `--check-trackers` exit 0). Spec 011 §10 names it.
  - Spec: EL-COMP-011 §10 rows `succeed/fail`, `sync`, `map/flatMap`, `catch`, `catchTag` updated, *v0 limits of the emission* paragraph added, 1.8 Change History row extended (same CCR-EL-325).
- Mutations (`node mutate.py` in the private script dir: each applied alone, `npx vitest run packages/translate/test/effect-gen-emission.test.ts`, reverted): `atSuccess` never branch removed → killed (rows test, Lean type error) · zero-parameter callback refused again (`params.length !== 1`) → killed (rows test) · `sync` lift guard removed → killed ("never routes": `throwingSync`, `syncPort` emitted) · `sync` with bindings refused again → killed (rows test, `syncRow`) · port-op lift not counted → killed ("never routes": `syncPort`) · `succeed`/`fail` argument check removed → killed ("never routes": `failVariant`) · M2 `expr.ts` extCall effect-scope refusal removed → killed ("never routes": `externalInGen`) · M7 `expr.ts` backward-callee effect-scope refusal removed → killed ("refuses a call of a backward function") · M5 `external.ts` `never` exclusion removed → killed (rows test: `neverHanded` is TSL-E309) · M3b `Effect.all` lines reversed → killed (rows test, `allRow` guards) · M8 `either`/`option` swapped → killed (rows test). Survivor, justified: `atSuccess`'s refusal of a non-`never` success mismatch replaced by the unchanged term → survives; equivalent on every input the front end admits (TSL-E405 refuses a `catch`/`catchTag` whose sides succeed with different types, pinned by `catchWidens`/`recoverNever`/`catchTagNever`; `flatMap`'s success type is its callback's as TypeScript infers it), so the branch is defence in depth.
- Pre-review gate (load 21–60): `npx vitest run packages/translate` → exit 0, 193 files, 3264/3264 · `npx vitest run packages/front` → exit 0, 162 files, 8777/8777 · `npx vitest run packages/tsir` → exit 0, 2068/2068 · `npx vitest run packages/cli` → exit 0, 890/890 · `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0 · `--step 75-lake-corpus` (`lake build TsLeanCorpus`) → exit 0 · `--step 84-translate-imports` → exit 0 · `--step 80-drt-pr` → exit 0, "120 declaration(s) held to their pinned outside counts, 0 rise(s), 0 stale module(s), 0 unpinned", PASS. Census/TSIR inputs unchanged (no front change this round): `gen-tsir-goldens.mjs --check` → 52 byte-identical.
- Cheap gates: `pnpm typecheck:packages` → exit 0 · `node scripts/check-front-hygiene.mjs` → ok · `node scripts/check-plan.mjs` → exit 0 (738 tasks valid, warnings only) · `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 153 byte-identical · spec `check-registries` / `check-links` / `check-ccr` → exit 0 · `npx vitest run packages/translate/test/conversion-point-guard.test.ts` → pass (`effect.ts` still imports only `leanKey`).
- Acceptance: `lake build TsLeanCorpus` (step 75) exit 0; `gen-corpus-lean.mjs --check` exit 0; DRT pin unchanged and fresh (step 80 above; corpus byte-identical this round); `pnpm check` exits 0: deferred to §9 step 5.
- Touches: unchanged (`rows.ts` is under `packages/translate/test/fixtures/effect-gen-emission/**`; the vitest config is not touched: the test file is already in `SPAWNING_TESTS`).
- Baseline-only: n/a (no full run, §7). Flakes: none.
- Open: hub `packages/translate/src/expr.ts`: clean (no co-holder; no `expr.ts` change this round). T-P5-13 filed (F6).
- Next: reviewer re-runs the findings' tests and mutations, then §9 step 5.

### 2026-12-16T22:55Z · wf97-rev-T-P5-03b · review → review (approved (train))
- Reviewed: round-1 fixes `6c158bf5e`/`0b2f1c12a` against findings F1–F6, then the whole branch. §9 step 1: `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P5-03b` → exit 0 (78 paths inside `touches` on `main`); the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry (no §7 exception (a)/(b)); `normal` priority, not an exit task, so the merge train applies.
- Findings: F1 fixed (`atSuccess`; `catchRow` twin Lean-checks and matches Node) · F2 fixed (45 Node-vs-Lean `#guard` rows over `rows.ts`, all three outcomes seen) · F3 fixed (M2/M7/M5 now killed, re-confirmed below by the implementer's tests passing and my own probes) · F4 admitted (zero-parameter callbacks; `sync` refused only on a `liftJs` lift) with the remaining v0 limits listed in spec 011 §10 · F5 restated, and I reproduced it: the digest claims part on rebased `main` vs the branch differs only in `summary` (extracted/translated/built 366 → 374, extractionRefused 27 → 19) and `register` (+`a:trust-52`, `a:trust-53`, both `numberInput`); `verdict` `pass`, `steps` identical, theorems 786 PROVEN on both · F6 recorded; T-P5-13 is on `main` (`4c8ff6552`).
- Deviations judged: (1) `succeed`/`fail` argument refusal: correct, the same class as F1 (refuse rather than emit ill-typed Lean); pinned by `failVariant`. (2) F4 admitted: I checked the `lifted` counter. It is a module counter compared before and after within one synchronous emission, so it gives the same answer on every run. It is raised by both lift sites (`effectCallLift` opaque, port op), and both mutants are killed (R1 below; the implementer's port-op one). (3)–(5), (7) accepted. (6) T-P5-13 not in an EXIT `depends_on`: the `.plan` filing snippet does not require it; accepted.
- Acceptance re-run (my run, rebased tree): `lake build TsLeanCorpus` (step 75) → exit 0 · `gen-corpus-lean.mjs --check` → exit 0, 153 byte-identical · step 80 `80-drt-pr` → exit 0, PASS, "120 declaration(s) held to their pinned outside counts, 0 rise(s), 0 stale module(s), 0 unpinned" · `npx vitest run packages/cli/test/drt-gate.test.ts tests/vitest-projects.test.ts` → 51/51 · `effect-gen-emission`, `gen-type-arguments`, `literal-node-text` (translate) → 12/12 · `pnpm check` exits 0: left to the merge train (§9.1).
- Reviewer mutations (independent; each applied alone to `packages/translate/src/effect.ts` or the test, then the 3 Effect test files run): R1 opaque `liftJs` not counted → killed ("never routes": `throwingSync` emitted) · R2 `catchTag` zero-parameter binder typed by the error channel → killed (rows test, Lean) · R3 `flatMap`/`map` binder typed by the error channel → killed (rows test, Lean) · R4 `sync` drops its bindings → killed (rows test) · R5 `succeed` checked against the `E` slot → killed (both Node-vs-Lean tests) · R8 `atSuccess` `never` map ascribed with `E = Empty` → killed (rows test) · T1 test: Node runs `allRow` with its members reversed → killed (Lean `#guard`) · T2 test: Node runs `catchRow` for `catchTagRow` → killed. Survivors: R6/R7 (`atSuccess` on the protected effect of `catch`/`catchTag` removed). These are equivalent on every input the front end admits. A protected `never` side under a handler that succeeds is TSL-E405 (`recoverNever`, `catchTagNever`, and my probe `catchLit` with `Effect<1>` under `succeed(2 as const)`). With both sides `never` (my probe `catchNeverBoth`) the types are the same, so the code returns before that branch. It is defence in depth, like the implementer's recorded `atSuccess` refusal survivor.
- Throwaway probes (deleted after use): `catchNeverBoth`, `catchTagChain` (two nested `catchTag`, a handler failing with `{…} as Fault`), `syncCall` (`sync` over a generic module function plus arithmetic), `syncIdx` (`sync` over `xs[0]`), `failStr`, `mapZero`. All were extracted and emitted, and the module Lean-checks (`lean` exit 0). `catchLit` is front TSL-E405; `flatMapUnion` (a union error channel) is front TSL-E103.
- Rebase onto `main` `39e394eb7`: one conflict, in `spec/README.md` (the append-only Change History cell, against T-P6-63's CCR-EL-323 1.326 entry). I kept both entries, renumbered this task's entry to 1.327 and bumped Revision to 1.327; `check-registries` / `check-links` / `check-ccr` → exit 0.
- R4 (rebased tree): `gen-tsir-goldens.mjs` → 52, no change · `gen-corpus-lean.mjs` → 153, no change · `pnpm ts-lean verify --gate --report … --digest …` → exit 0, verdict pass, digest and report byte-identical (claims part as F5 above). Census (step 71, step 88) and the DRT pin (step 80) are fresh, so nothing was regenerated or committed.
- Pre-merge gate (rebased tree, load 42–67): `npx vitest run packages/translate` → 193 files, 3264/3264 · `packages/front` → 163 files, 8782/8782 · `packages/tsir` → 32 files, 2068/2068 · `packages/cli` → 36 files, 890/890 · `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, each exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 79-source-maps, 80-drt-pr, 84-translate-imports, 88-census-generality-fresh, 90-report-claims.
- Cheap gates: `pnpm typecheck:packages` → exit 0 · `node scripts/check-front-hygiene.mjs` → ok · `node scripts/check-plan.mjs` → exit 0 (742 tasks valid, 28 warnings) · `gen-corpus-lean.mjs --check` / `gen-tsir-goldens.mjs --check` → byte-identical · `check-lean-axioms.mjs TsLean` / `TsLeanCorpus` → clean · spec checks → exit 0.
- hub `packages/translate/src/expr.ts`: clean (no active co-holder on `main`).
- baseline-only: n/a (no full gate run by the reviewer; the train runs it). Flakes: none.
- Verdict: approved (train)
train: ready
