---
id: T-P5-03b
title: "Translator Effect adapter and corpus regeneration"
phase: P5
lane: adapters
status: claimed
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

- [ ] `lake build TsLeanCorpus` exits 0
- [ ] `node scripts/gen-corpus-lean.mjs --check` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.
