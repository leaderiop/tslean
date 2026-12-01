---
id: T-P2-26
title: "Interpret Number.isInteger/isFinite/isNaN through the library instead of opaque externals, and drop the NumberGuardErasure hypotheses"
phase: P2
lane: translate
status: in-progress
owner: wf19-impl-T-P2-26
claimed_at: 2026-12-01T05:02:10Z
size: S
priority: normal
depends_on: [T-P2-11l, T-P2-22]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/number.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/fixtures/externals-params/input.ts"
  - "packages/front/test/externals-register.test.ts"
  - "packages/front/test/fixtures/externals-register/input.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/number-predicates-interpreted.test.ts"
  - "packages/translate/test/fixtures/number-predicates-interpreted/**"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/opaque-entries.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/fixtures/oracle/input.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/NumberGuardErasure.lean"
  - ".plan/reports/P2-proof-port/T-P2-26.md"
  - ".reports/tsl/drt/pr.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/verify.test.ts"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-011]
evidence: []
ccr: CCR-EL-265
---

# T-P2-26 — `Number.is*` are library functions, not externals

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11l](T-P2-11l-proof-port-l.md), [T-P2-22](T-P2-22-rebase-proofs-array-facade.md) (the same treatment for array callbacks)

## Goal

`lean/TsLean/Num.lean` defines `JsNum.isInteger`, `isFinite`, `isNaN` (ECMA-262 §21.1.2.2/.4/.10), but `packages/front/src/registry/es.ts` registers `Number.isInteger/isNaN/...` as `opaque`, so the corpus calls `ext_es_NumberConstructor_isInteger_0da01d74` (and `isFinite`, `isNaN`) and every proof about `number-guard-erasure` carries the named hypotheses `IsIntegerSpec`, `IsFiniteSpec`, `IsNaNSpec` (T-P2-11l, `proof/TsLeanProofs/NumberGuardErasure.lean`). Register the three (and `isSafeInteger` if a corpus site uses it) as interpreted library calls onto the `JsNum` predicates, regenerate the corpus, and delete the three hypotheses from the proofs (each theorem loses `hs : Specs`, exactly as T-P2-22 did for the array specs).

## Acceptance criteria

- [ ] `Number.isInteger/isFinite/isNaN` no longer produce `ext_es_NumberConstructor_*` in `lean/TsLeanCorpus/Apps/NumberGuardErasure.lean`; `External.lean` loses those constants when no other module uses them
- [ ] every T-P2-11l theorem is re-proved with no external hypothesis (`Specs`, `IsIntegerSpec`, `IsFiniteSpec`, `IsNaNSpec` deleted)
- [ ] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [ ] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/test/**` → `packages/translate/test/number-predicates-interpreted.test.ts`, `packages/translate/test/fixtures/number-predicates-interpreted/**`, `packages/translate/test/facade.test.ts`

### 2026-12-01T05:02Z · wf19-impl-T-P2-26 · todo → claimed (plan amendment, PROTOCOL §6.3)
- touches amended at claim: `packages/front/src/registry/es.ts` no longer exists (the ES library knowledge moved to the BLT catalogue, `packages/tsir/src/builtins/`; `es/number.ts` itself names the dead registry rows), so it is replaced by `packages/tsir/src/builtins/forms.ts` (the `FormId` union and the form rows) and `packages/tsir/src/builtins/es/number.ts` (the `Number` static rows gain their forms). `packages/translate/src/**` is narrowed to `packages/translate/src/facade.ts` (the only translator file a new form needs; the broad glob made `check-plan` fail V10 against open `.tasks` tasks T-FLOW-31/32, T-BLT-37, T-VAL-08, T-OUT-24/26). `packages/front/test/externals-params.test.ts` added: it uses `Number.isInteger` as its example of an opaque external, which this task makes interpreted. No in-flight task touches these paths (§3.4 checked).
