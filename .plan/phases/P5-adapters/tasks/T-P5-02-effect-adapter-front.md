---
id: T-P5-02
title: "Effect adapter in the front-end (registry and lowering)"
phase: P5
lane: adapters
status: review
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

> **Status:** `review` · **Size:** L · **Lane:** adapters · **Priority:** normal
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
