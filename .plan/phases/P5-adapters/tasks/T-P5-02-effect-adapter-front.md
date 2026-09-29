---
id: T-P5-02
title: "Effect adapter in the front-end (registry and lowering)"
phase: P5
lane: adapters
status: done
owner: omp-adapters
claimed_at: 2026-09-29T19:44Z
ccr: CCR-EL-156
size: L
priority: normal
depends_on: [T-P5-01, T-P0-09]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/fixtures/effect-adapter/**"
  - "packages/front/src/registry/effect.ts"
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/lower-gen.test.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - ".plan/phases/P0-front-end/tasks/T-P0-53-tuple-element-flags.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-54-scope-outlives-function.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/EffectDataGuards.lean"
  - "proof/TsLeanProofs.lean"
kpis: [TSL-C1]
adrs: [ADR-EL-016, ADR-EL-005]
evidence: []
---

# T-P5-02 — Effect adapter in the front-end (registry and lowering)

> **Status:** `done` · **Size:** L · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-01](T-P5-01-effect-adapter-spec.md), [T-P0-09](../../P0-front-end/tasks/T-P0-09-lower-generators.md)
> **Unblocks:** [T-P5-07](T-P5-07-schema-inputs.md), [T-P5-03b](T-P5-03b-effect-translate.md), [T-P5-03c](T-P5-03c-effect-drt.md)

## Goal

Registry entries for the modelled Effect surface (by origin: `pkg:effect/Effect#…`, `pkg:effect/Context#Service`, `pkg:effect/Data#TaggedError`, …), and lowering of `genBlock`/`yieldStar`, Effect combinators, service classes and tagged-error classes into TSIR `libCall`/`lib` types per spec 011.

## Why

It replaces the legacy name-based recognition and the svc-0 special cases with origin-based adapter lowering (ADR-EL-005, ADR-EL-016).

## Read first

- `spec/components/011-effect-adapter.md`
- `packages/front/src/lower/gen.ts`

## Deliverables

- `adapters/effect.ts` + registry entries + tests on all 15 Effect fixtures (TSIR validates; no refusals except documented ones)

## Instructions

1. Service ports: the `R` channel type's services become a record type in TSIR (one field per service, each a record of operations).

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/adapter-effect.test.ts` passes
- [x] the 15 fixtures produce TSIR with 0 unexpected refusals (list any expected ones in the P5 exit report)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Class-based services (`class X extends Context.Service<…>()(…)`) extend a *library* class. That's allowed via the adapter even though user class inheritance is refused (E121).

## Out of scope

- Lean side (T-P5-03a) and translator side (T-P5-03b)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T20:30Z · omp-adapters · claimed → review
- Branch `tsl/T-P5-02-effect-adapter-front`, STACKED on `tsl/T-P5-01b-effect-spec-clarifications` (its two commits are replayed on main at the base; they drop out when T-P5-01b merges): T-P5-02 amends EL-COMP-011 §9 and adds §10, on top of rev 1.1. Merge T-P5-01b first.
- Did (front-end only; the translator, `extract.ts`, the ownership passes and `lakefile.toml` are untouched):
  - `packages/front/src/adapters/effect.ts` (new): origin + export-name recognition (`effect/dist/<Module>.d.ts`; `Effect.catch`/`void` are declared `catch_`/`void_` and re-exported, so the EXPORT name is used). Types: `Effect<A,E,R>` → `lib pkg:effect/Effect#Effect [A,E,R]`, `never` → `lib:ts/never#type`, `R` → a synthesized services record, one field per port KEY; `Result`/`Option`/`Layer` → their `lib` types; a class-form service tag as a value type → E403; other runtime-module types → E401. Ports: a project-wide `Context.Service` table (const and class form, named Shapes only); `yield* Tag` → port read `pkg:effect/Context#Service`; `port.op(…)` → `pkg:effect/Context#Service.op` (receiver = the field read); class-form static accessors → functions `Tag.op`; `Tag.use`/`useSync` → `flatMap`/`map` of the read (verified against Context.js and at runtime). Rows: the data-first §4/§7 rows as `libCall pkg:effect/Effect#<row>` with shape checks (arity, catchTag literal tag on a `_tag` union with the tag, handler success/error embedding, sync thunk arity, all over a tuple literal lowered member-wise). `yield*` typed by the success channel, its E/R channels checked to embed into the block's. Data classes (`Data.TaggedError`/`TaggedClass`/`Class`, `Schema.TaggedError`): the record of the declared fields plus `_tag`, also when imported by another module; a member read outside those fields → E401. The TSL-E400 gate (`effectComputationUse`).
  - hooks: `types.ts` (adapter first in `mapType`; data classes registered/mapped like interfaces in `collectTypeDecls` and in union members and imported instances in `mapObject`; E107 skipped for data/service classes; `declIdFor`/`typeArgumentsOf` exported), `lower/expr.ts` (tag references, adapter calls, yield*, member refusals), `lower/gen.ts` (rewritten: `libCall gen` around the `genBlock` lambda, options form/non-inline/parameters → E401, scope restored, captures read off the TSIR through `tsir-walk.ts`), `lower/stmt.ts` (`throw`/`try` in a gen body → E404), `lower/module.ts` (service consts/classes typeOnly, accessors lowered, Layer consts/results → E402, the E400 gate, the TEST-ONLY `keepEffectComputations` option), `lower/context.ts` (the option field), `diagnostics.ts` (E400–E405), `registry/effect.ts` (rows and types, status `adapter`), `registry/index.ts` (`adapter` status).
  - Pre-existing defects fixed on the way (each surfaced by an Effect fixture, each with a test): a `yield*` whose operand contains a template literal was refused as a tagged template (E206 on `activate`); a union alias with a union-alias member (`QadiError = EvaluationError | InvalidBoundedPermits`) was not flattened (E103); an unannotated function's `result` was its own function type (the accessors are unannotated).
  - spec: EL-COMP-008 rev 1.15 (adapter block E400–E405), EL-COMP-011 rev 1.2 (§9 refusal posture, §10 TSIR encoding), `spec/README.md` 1.155 — CCR-EL-156.
  - Lean: `proof/TsLeanProofs/EffectDataGuards.lean` (8 theorems, ∀ payload: `errorCode` per constructor + totality, `isAllow`, `missingAttribute`, `stampSubjectId`), imported from `proof/TsLeanProofs.lean`.
  - tests: `packages/front/test/adapter-effect.test.ts` (58: every row's encoding, ports, accessors, use/useSync, data classes incl. imported and untyped, every refusal code with its located message, the E400 gate and its production-source pin, the 15 corpus fixtures with and without the gate, channel embedding units, 7 pinned-runtime claims on real `effect@4.0.0-rc.117`, and a Node-vs-Lean differential: the fixture's functions on real `Data`/`Schema` instances, then the SAME cases `#guard`-evaluated on the committed corpus Lean via `lake env lean`); fixtures `packages/front/test/fixtures/effect-adapter/{rows,services,data,refusals}.ts`; `lower-gen.test.ts` / `origin.test.ts` updated to the `libCall` encoding and the new registry rows; `packages/translate/test/sourcemap.test.ts` totals.
- Decisions on the six former E213 refusals (spec §5): `class-service-port#lookupName`, `payment-port#checkout`, `service-port#activate`, `signature-history#signatureCount` lower fully (TSIR valid with the keep option) and are WITHHELD (E400) until T-P5-03b; `signature-history#SignatureHistoryNone`, `#signatureHistoryFromSignatures` are Layer wiring → E402 (recognized, never verified). No E213 remains in the 15 Effect fixtures.
- Status changes (37, main manifest → branch; codes, reason):
  - now typeOnly/extracted (21): `class-service-port`: `Directory` (E121→typeOnly: service class = port), `DirectoryShape` (E101→typeOnly: Effect type maps); `payment-port`: `GatewayService` (E101), `Gateway` (E101→typeOnly: const-form port); `service-port`: `DatabaseService`, `AuditService` (E101), `Database`, `Audit` (E101→typeOnly ports); `signature-history`: `SignatureHistory` (E121→typeOnly port), `SignatureHistoryShape` (E101); `tagged-data-union`: `MissingResource`, `CircularRoleInheritance`, `InvalidBoundedPermits`, `Allow`, `Deny`, `Stamp` (E121→typeOnly: data classes), `EvaluationError`, `Decision` (E111→typeOnly: unions of data classes), `QadiError` (E103→typeOnly: flattened union alias), `errorCode` (E101→extracted), `isAllow`, `missingAttribute`, `stampSubjectId` (E111→extracted).
  - E400 withheld (10): `authorize`, `resolveAttribute`, `transfer`, `processPayment` (E101→E400: the Effect type maps, the gen block lowers), `lookupName`, `checkout`, `activate`, `signatureCount` (E213→E400), `Directory.findUser`, `SignatureHistory.signaturesFor` (new declaration ids: the service classes' accessors; E400).
  - E402 (2): `SignatureHistoryNone`, `signatureHistoryFromSignatures` (E213→E402).
  - re-coded refusals (2): `cross-module-tagged-error#AccessFailure` (E121→E101: its `cause: Schema.Defect()` field is `unknown`), `#failureSubjectId` (E111→E101, the same root).
  - documented refusals of the 15 fixtures (unchanged, §6 Schema rules): see `DOCUMENTED` in the test (matcher-union/schema-union-widening `Schema.Unknown` E101 + untagged union E103; schema-alias/struct-widening E106/E107/E108/E208).
  - corpus totals (source maps): functions 90→94, constants 6, types 115→146 (spanned 54→68), front refusals 98→77, translator refusals 0.
- Faithfulness: the only Effect-adapter forms that reach Lean are the data-class records/unions and the four functions over them; `EffectDataGuards.lean` proves their meaning for every payload, and the differential test checks the committed Lean against Node on real instances. Every Effect COMPUTATION is withheld (E400), never emitted as something else: the default production extraction contains no `pkg:effect`/`genBlock`/`yieldStar`/`lib:ts/never` node (asserted). Typed failure / defect / interruption: the encoding keeps `fail` as its own row, refuses every defect producer (`Effect.die`, `throw` in a gen body → E401/E404) and every interruption source (`Effect.interrupt` → E401); the runtime claims are pinned in the test. The Service-shape records with Effect-typed fields reach Lean through the translator's standing `lib → TslValue` rule (uninterpreted, no behaviour).
- Merged proofs: no proof references a changed or removed generated name (checked: the only "removed" shape in the diff is a reordering; no proof imports an Effect-fixture module); all build.
- Acceptance / DoD (worktree, load 4–6):
  - `pnpm vitest run packages/front/test/adapter-effect.test.ts` → 58 passed; full `pnpm vitest run` → all passed after the totals update.
  - `pnpm check` → exit 0 (2m52s, then 2m54s on the final state).
  - `pnpm tsc -p packages/tsconfig.json` → exit 0.
  - `node scripts/gen-tsir-goldens.mjs --check` and `node scripts/gen-corpus-lean.mjs --check` → byte-identical, twice.
  - per-module `lake build TsLeanCorpus.Apps.<M>` → 47/47; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` → exit 0 (114 jobs).
  - `check-lean-axioms`: TsLean 1095 decls clean; TsLeanCorpus 2394 clean; TsLeanProofs 841 clean.
  - `check-registries` / `check-links` / `check-ccr` / `check-dod-table` → exit 0 (151 CCRs registered/cited); `check-plan` → 214 tasks valid (warnings: append-only `spec/README.md`, generated goldens/corpus overlapping T-P3-08/T-P4-02 globs, and 011 with the stacked T-P5-01b).
  - `git diff --stat main...HEAD`: only touches (+ the stacked T-P5-01b commits).
- Deviations: stacked on T-P5-01b (above); touches widened (declared at claim, plus `lower/context.ts`, `lower-gen.test.ts`, `origin.test.ts`, `translate/test/sourcemap.test.ts` and the two follow-up task files); the three pre-existing front defects fixed here (above); spec 011 §9 no longer says "no new codes" (the adapter block exists); TSIR encoding documented in 011 §10 rather than 005 (005 is T-P3-08's).
- Follow-ups filed: T-P0-53 (the type mapper tests the wrong `ElementFlags` bits: every fixed tuple is refused E115 — it blocks `Effect.all` declarations; `allRow` pinned at E115), T-P0-54 (a function's parameter names outlive it in the lowering scope; name-based lambda captures over-approximate). For T-P5-03b (not edited, todo): it must remove the E400 gate (`effectComputationUse` in `lower/module.ts`) as it adds the emission, regenerate goldens (touches), and target EL-COMP-011 §10; `EffectDataGuards.lean` is independent of it.
- Open: none for this task.

### 2026-09-29T21:55Z · omp-reviewer · review → done
- Rebase: `git rebase --onto main 403424d` (drops the two stacked T-P5-01b commits, merged as 1b06e22). Conflicts resolved by hand in `packages/front/src/diagnostics.ts` (T-P3-08's ownership block E300–E307 kept, the adapter block E400–E405 after it), `packages/front/src/lower/module.ts` (`extractProgram` passes BOTH `keepEffectComputations` to `buildProgram` and `outcomes` to `annotate`, T-P3-08's signature), `spec/README.md` (1.154/1.155/1.156 taken by CCR-EL-152/153/154: this task's entry is **1.157**, its text now cites EL-COMP-008 revision 1.16), `spec/components/008-tsl-diagnostics.md` (1.15 is T-P3-08's CCR-EL-152: this task's entry and the Revision are **1.16**; both entries kept). CCR numbers: 154 T-P5-01b, 155 reserved by T-PS-10 (SMT lane, not skipped), 156 this task; unique on main and on every `tsl/*` branch. Follow-up ids T-P0-53/T-P0-54 are free on main, on every `tsl/*` branch and in every worktree (T-P0-52 is reserved by the SMT lane's T-PS-10 branch). Generated files were not hand-merged: `gen-tsir-goldens` and `gen-corpus-lean` regenerated after the rebase (33c9a88): the only differences to the implementer's files are the T-P3-08 ownership facts of the four newly extracted functions (`errorCode`: `self` escaping — the switch scrutinee, the wired pass's conservative reading; `isAllow`/`missingAttribute`/`stampSubjectId`: `self` borrowed) and the T-P4-02 per-module oracles of the five changed modules.
- Census (production extraction of `fixtures/tsconfig.json`, main 1b06e22 vs the rebased branch, per declaration): exactly **37** status changes, identical to the implementer's list (the handoff's "21" subheading counts 23 rows: 19 types/consts now typeOnly + 4 functions extracted; 10 E400 incl. the two new accessor ids; 2 E402; 2 re-coded), none in a non-Effect fixture, and the wired ownership passes refuse none of the new declarations. Merged totals: functions **90→94**, constants 6, types **115→146**; outcomes extracted 96→100, typeOnly 93→112, refused **98→77** (values 69→64, types 29→13); translator refusals 0. `sourcemap.test.ts` totals already equal the merged numbers.
- E400 gate: the regenerated goldens contain no `pkg:effect/*`, `genBlock`, `yieldStar` or `lib:ts/never` in any function, constant or external (48 files), and no corpus Lean file mentions `EffM`/`Lib.Effect`; `keepEffectComputations` is pinned like `keepReceiverMutation` (only `lower/context.ts`, `lower/module.ts` mention it outside tests; `extract.ts`, the CLI and the generators cannot set it).
- Refusal probes (reviewer scratch project, default extraction): `Stream.make`, `Schedule.spaced`, `Ref.make`, `Queue.unbounded`, a `Fiber` parameter, `Effect.promise`, `Effect.tryPromise`, `Effect.runPromise`/`runSync` in a plain function (also inside `try`), `Option.some`/`Option.isSome`, `Result.succeed`, `yield*` of an array and of an `Option` in `Effect.gen` → TSL-E401, located; `Effect.gen` with `try/catch` → E404; an alias `const E2 = Effect` → E213 and its use `E2.succeed` → E400; an Effect hidden behind a generic identity → E400 on the instance and the caller; a plain `function*` delegating to an array → E238, to an Effect → E103; `new` of a `Data.TaggedError`/`TaggedClass`/`Schema.TaggedError` (incl. a refined `Schema.Number.check(…)` field) → E205; `===` on data instances → E303. Nothing extracted silently; the three extracted probe functions (`Object.keys(b).length`, `JSON.stringify(b)`, `p._tag`) are an opaque external or a declared field (runtime: `_tag` is an own enumerable property of every tagged instance).
- Faithfulness: `EffectDataGuards.lean`'s 8 theorems are stated over the corpus constants `TsLeanCorpus.Apps.TaggedDataUnion.*` (no local redefinition); `#print axioms` → `propext`/`Classical.choice`/`Quot.sound` for the six `simp` proofs, none for the two `rfl` ones. The Node-vs-Lean differential re-run (`pnpm vitest run packages/front/test/adapter-effect.test.ts` → 58 passed, incl. the `#guard` run on the committed Lean). Failing-first spot check: restoring the old backtick test in `lower/expr.ts` fails the corpus test with `service-port#activate: TSL-E206` (restored afterwards).
- Finding (medium, pre-existing on main, not introduced here; T-P0-54 amended in 33c9a88 and raised to critical-path): the stale parameter scope is NOT only a capture over-approximation — it under-approximates refusals. A name that is neither a collected declaration nor a local (an ambient `.d.ts` value, `NaN`, `Infinity`) resolves to an earlier function's parameter of the same name: the declaration is reported `extracted` with an ill-scoped TSIR reference (`l:q`, `l:NaN`), and the emitted Lean names an unbound identifier. Every probe fails the Lean build (loud, no silent wrong meaning found); the committed corpus is clean (scan of 48 goldens: 0 of 94 functions has an unbound local reference). T-P0-54 now requires a regression test and a TSIR well-scopedness check.
- Finding (low, deferred by E400, recorded for T-P5-03b): EL-COMP-011 §4 requires a `sync` thunk body to be pure and total and a JavaScript exception in a gen body/callback to be routed to `EffFault.die` or refused; the front-end checks only the thunk's arity, and a call to a throwing plain function inside a gen body lowers. Unreachable while E400 withholds every Effect computation; T-P5-03b's instructions now carry it, the gate removal and the `TsLean.Lib.Effect` docstring update (T-P5-01b finding).
- Gates (rebased worktree, 33c9a88): `pnpm check` → exit 0 (240 s, load 14–30; 128 files / 3734 tests); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` (48) and `gen-corpus-lean --check` (128) byte-identical, twice; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → success (227 jobs); `check-lean-axioms` TsLean 1285 / TsLeanCorpus 2394 / TsLeanCorpus.Oracle 478 / TsLeanProofs 841, clean; `check-registries`/`check-links`/`check-ccr` (153/153)/`check-dod-table` → 0; `check-plan` → 218 tasks valid; per-module `lake build TsLeanCorpus.Apps.<M>` → **47/47**.

