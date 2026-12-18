---
id: T-P5-21
title: "The Lean DRT oracle and the Node stubs run an Effect computation whose port record has a data (non-function) field"
phase: P5
lane: drt
status: in-progress
owner: wf110-impl-T-P5-21
claimed_at: 2026-12-18T05:49Z
size: M
priority: normal
depends_on: [T-P6-72]
human_gate: null
touches:
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/effect-oracle-port-data*.test.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/effect-oracle-port-data*.test.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/src/run.ts"
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/cli/test/fixtures/effect-oracle-port-data/**"
  - "packages/cli/test/effect-gate-corpus.test.ts"
  - "packages/drt/test/effect-oracle-port-data*.test.ts"
  - "lean/TsLean/Lib/EffectOracle.lean"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - ".reports/tsl/drt/pr.json"
  - "packages/tsir/test/spread-calls.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: [TSL-E3]
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-339
---

# T-P5-21 — The DRT oracle runs an Effect computation whose port record has a data field

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P6-72](../../P6-generality/tasks/T-P6-72-port-operation-contract.md)
> **Filed by:** T-P6-72 (wf108-impl-T-P6-72), PROTOCOL §6 step 5: a DRT coverage gap found while re-pinning; not a soundness issue.

## Goal
`v:apps/signature-history.ts#signatureCount` (and, through it, `SignatureHistory.signaturesFor`) gets a DRT run: the Lean oracle answers an Effect computation whose services record has a port whose operations record carries a non-function field (here the optional `name?: string | undefined` of `SignatureHistoryShape`), and the Node side binds the same field in its stubs; or the refusal is shown to be the only sound verdict and recorded in EL-COMP-009 §7.6.

## Why
After T-P6-72 both declarations extract and translate, but `portsOf` (`packages/translate/src/oracle.ts`) refuses the whole port when any field is not a required function: "the operation `qadi/SignatureHistory.name` is not a required function (EL-COMP-011 §5)". The DRT PR report lists `signatureCount` not run with that reason, so the two restated theorems have no differential cross-check. A data field is never called by the computation under test here; the oracle and the stub could both carry a fixed value (or `undefined` for an optional field) without changing any answered run.

## Read first
- `packages/translate/src/oracle.ts` `portsOf`, `effectEntryLines` (T-P5-14), EL-COMP-009 §7.6, EL-COMP-011 §5
- `packages/cli/src/pipeline/drt-corpus.ts` (the services script), `packages/drt/src/effect.ts` (Node stubs)
- `fixtures/apps/signature-history.ts`; the T-P6-72 handoff

## Deliverables
- the oracle and the stubs agree on a port data field (optional: absent; required: a generated value both sides take from the services script), with tests in task-prefixed files
- `packages/translate/test/oracle.test.ts`: the two SignatureHistory entries move from the port-data-field refusal pin to the answered Effect list
- regenerated Lean corpus; the DRT PR pin re-pinned (`pnpm ts-lean drt --profile pr`)
- the spec rule (EL-COMP-009 §7.6) and its CCR

## Acceptance criteria
- [ ] `signatureCount` runs in `pnpm ts-lean drt --profile pr` with 0 divergences, and `.reports/tsl/drt/pr.json` no longer lists it not run
- [ ] a port whose data field the computation reads still refuses, or gets a test showing both sides answer it alike
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (check-step 74)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `.reports/tsl/drt/pr.json` is exclusive (D-14): wait for any active task that lists it.
- `oracle.test.ts` is a shared test file: list it, as here, and order against any other open task naming it.

## Out of scope
- Layer wiring (`TSL-E402`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T23:10Z · wf108-impl-T-P6-72 · (new) → todo
- Did: filed from T-P6-72 (PROTOCOL §6 step 5): the oracle refuses the SignatureHistory port for its optional data field `name`. Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → see the plan commit.
- Deviations: none
- Open: none
