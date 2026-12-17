---
id: T-P5-14
title: "The Lean oracle answers an Effect function: the services record as an oracle input, the Exit on its three channels, and the port calls"
phase: P5
lane: translate
status: in-progress
owner: wf105-impl-T-P5-14
claimed_at: "2026-12-17T13:41Z"
size: L
priority: normal
depends_on: [T-P5-03b, T-P5-03c]
human_gate: null
touches:
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/test/effect-oracle*.test.ts"
  - "packages/translate/test/fixtures/effect-oracle*/**"
  - "packages/translate/test/oracle.test.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/effect-oracle*.test.ts"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Lib/Effect.lean"
  - "lean/TsLean/Lib/EffectOracle.lean"
  - "lean/TsLean.lean"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-332
---

# T-P5-14 — The Lean oracle answers an Effect function

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P5-03b](T-P5-03b-effect-translate.md), [T-P5-03c](T-P5-03c-effect-drt.md)
> **Unblocks:** [T-P5-11](T-P5-11-effect-drt-gate-wiring.md)

## Goal

The generated Lean oracle (`tsl-oracle`) answers a request for a translated Effect function (a declaration whose result is `TsLean.Lib.Effect.EffM R E A`): it takes the function's arguments **and** a services record `R` built from DRT stub replies, runs the computation, and answers its Exit on the three channels of EL-COMP-011 §2 (success at `A`, typed failure at `E`, defect), together with the port calls the run made, in a form `packages/drt` can compare with `TsRunner.runEffect`'s `EffectOutcome` (T-P5-03c).

## Why

T-P5-11 (wire Effect functions into the DRT gate) cannot start: its Instruction 1 requires T-P5-03b's oracle encoding of an Effect function, and T-P5-03b has none. `packages/translate/src/oracle.ts#codecOf` refuses every position whose type mentions Effect (`EFFECT_NO_CODEC`, `packages/translate/src/types.ts`: "an Effect value … has no tsl-value/0 codec: it is modelled as `TsLean.Lib.Effect.EffM`, not as a value"), EL-COMP-011 §10 states "An Effect value is no `tsl-value/0` value: the DRT oracle and the record codecs refuse a position that holds one", and the T-P5-03b DRT re-pin lists the 8 emitted Effect computations as `notRun` "no oracle: an Effect value has no tsl-value/0 codec". Found by wf103-impl-T-P5-11 (2026-12-17), filed per PROTOCOL §6 step 5 / §10.

## Read first

- `packages/drt/src/effect.ts` (`EffectCall`, `EffectServices`, `PortStub`, `StubReply`, `EffectOutcome`, `portCalls` and its paths `$port<i>.arg<j>`)
- `packages/translate/src/oracle.ts` (`codecOf`, the request/answer rendering), `packages/translate/src/effect.ts` (the `EffM` emission, the services record as the TSIR services-record fields, §10)
- `lean/TsLean/Lib/Effect.lean` (`EffM R E A := R → JsResult (EffFault E) A`, `EffFault.fail/die`), `lean/TsLean/Oracle.lean`
- EL-COMP-009 §7 (requests, outcomes, codecs, what the model cannot represent), EL-COMP-011 §2, §5, §10

## Deliverables

- an oracle request form for an Effect function: its arguments plus, per port key of `R`, one reply per operation decoded at the operation's declared result type (succeed at its `A`, fail at its `E`, die as a defect), from which the oracle builds the `R` record;
- an oracle answer form for the run: `success` (encoded at `A`), `failure` (encoded at `E`; a tagged error is the record of its fields plus `_tag`, as T-P5-03c reads it on Node), `defect`, plus the port-call log (key, op, argument values) when the design keeps it;
- the decision, recorded in EL-COMP-009 §7 and EL-COMP-011 §10 with a CCR, on the two semantic gaps between the Node stubs and a pure `R`: (1) Node stubs answer a scripted reply **sequence** (the last repeats) while a Lean `R` field is a pure function, so either the DRT samples one reply per operation (or a reply keyed by argument) or `R` threads a call counter; (2) Node records `portCalls`, a pure `R` does not, so either the oracle instruments `R` with a call log (a writer over the run) or the comparison of port calls is declared out of the oracle's reach and bounded another way;
- `codecOf`'s `EFFECT_NO_CODEC` refusal narrowed to the positions that still have no codec (an Effect value inside a record field or an argument), not the result of an Effect function;
- tests in task-prefixed files (`packages/translate/test/effect-oracle*.test.ts`) running Node `runEffect` against the oracle answer on the corpus service-port fixtures, for each of the three channels.

## Instructions

1. Design the request/answer forms and the two decisions above first; write them into EL-COMP-009 §7 and EL-COMP-011 §10 (CCR reserved in the claim commit).
2. Keep the T-P5-03c Node contract unchanged unless the decision requires it; if `packages/drt/src/effect.ts` must change (for example, one reply per operation), amend touches per PROTOCOL §6.3 and say why.
3. Regenerate the Lean corpus (`node --experimental-strip-types scripts/gen-corpus-lean.mjs`) and the digest if its inputs change (R3).

## Acceptance criteria

- [ ] the oracle answers every emitted corpus Effect computation (no `notRun` "no oracle: an Effect value has no tsl-value/0 codec" left for them) — `packages/translate/test/effect-oracle*.test.ts` → exit 0
- [ ] Node `runEffect` and the oracle agree on success, failure and defect for the corpus service-port fixtures under the same stubs, and a swap of the failure and defect channels in the oracle answer is caught by a test
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0 after regeneration; check-steps 74, 75, 80-lake-oracle pass
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A port the stub record does not bind is the runtime's own defect on Node (`Service not found`); the oracle's `R` must bind every key of `R` with the same replies, or the comparison is meaningless.
- `never` channels are `_root_.Empty`: no reply can be decoded at them; a stub op whose `E` is `never` has no `fail` reply.

## Out of scope

- Wiring the run into `packages/drt/src/run.ts` and the gate (T-P5-11). Asynchronous effects (a runner verdict, T-P5-03c).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T08:46Z · wf103-impl-T-P5-11 · (new) → todo
- Did: filed from T-P5-11 (PROTOCOL §6 step 5, §10): T-P5-11's Instruction 1 stops when T-P5-03b has no oracle encoding for the services argument; it has none (`EFFECT_NO_CODEC` in `packages/translate/src/oracle.ts#codecOf`, EL-COMP-011 §10). T-P5-11 now depends on this task and is `blocked`. Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → exit 0
- Deviations: none
- Open: the two semantic decisions in Deliverables (reply sequences, port-call log).
- Next: eligible now (T-P5-03b and T-P5-03c are `done`).
