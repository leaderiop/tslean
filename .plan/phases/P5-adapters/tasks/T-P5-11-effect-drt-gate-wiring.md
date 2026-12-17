---
id: T-P5-11
title: "Wire Effect functions into the DRT gate"
phase: P5
lane: drt
status: in-progress
owner: wf107-impl-T-P5-11
claimed_at: 2026-12-17T08:45Z
size: M
priority: normal
depends_on: [T-P5-03c, T-P5-03b, T-P5-14, T-P5-18]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/test/effect-gate*.test.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/effect-gate*.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "spec/invariants.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-334
---

# T-P5-11 — Wire Effect functions into the DRT gate

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P5-03c](T-P5-03c-effect-drt.md), [T-P5-03b](T-P5-03b-effect-translate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

`pnpm ts-lean drt --profile pr` runs every translated Effect function of the corpus: the harness calls it through `TsRunner.runEffect` (T-P5-03c) with generated port stubs, asks the oracle for the same function under the same stubs, and compares the Exit channel by channel (success A / typed failure E / defect), with the recorded port calls.

## Why

T-P5-03c delivered the runner half (run an Effect export with `Effect.runSyncExit`, bind ports from module Layers or stubs, encode the Exit as success / failure / defect / interrupt / empty, record port calls) but could not wire it into `run.ts`: every Effect computation is withheld with `TSL-E400` until the translator emits `TsLean.Lib.Effect` (T-P5-03b), so there is no oracle answer to compare with, and `run.ts` belonged to the in-flight T-P4-13. Without this task the DRT gate stays green on the Effect corpus only because the Effect functions are not run (review I8).

## Read first

- `packages/drt/src/effect.ts` (the `EffectCall` / `EffectOutcome` contract, the stub and layer semantics)
- `packages/drt/src/run.ts` (`DrtFunction`, `nodeCall`, `captureNode`)
- EL-COMP-011 §2 (the three channels), §5 (ports by key), §10 (the services record); EL-COMP-009 (the oracle answer forms)
- T-P5-03b's oracle encoding of `EffM R E A` (how an Effect function's answer and its `R` argument are serialized)

## Deliverables

- `DrtFunction` marks an Effect function (from its TSIR result type `pkg:effect/Effect#Effect`) and carries its services record (port keys and operation result types);
- the arbitrary samples stub replies per port operation from the operation's declared result type; the same stub reaches Node (`EffectServices.stubs`) and the oracle;
- `captureNode` (or an Effect sibling) encodes an `EffectOutcome`: `success` at `A`, `failure` at `E`, `defect` as the defect channel, `interrupt`/`empty` and the Effect runner causes as harness verdicts; port calls compared with the oracle's;
- a gate test with at least the corpus service-port fixtures.

## Instructions

1. Read T-P5-03b's oracle encoding of an Effect function first; if it has none for the services argument, stop and follow PROTOCOL §10.

## Acceptance criteria

- [ ] `pnpm ts-lean drt --profile pr` runs the corpus Effect functions (the report lists them as run, not refused) and stays green
- [ ] a mutation that swaps the failure and defect channels on either side is a divergence the gate reports
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A port the stubs do not bind is the runtime's own defect (`Service not found`), not a divergence of the function: bind every key of `R`.
- A tagged error crosses the worker as the record of its fields plus `_tag` (T-P5-03c); encode it at `E` like any record.

## Out of scope

- The runner itself (T-P5-03c). Asynchronous effects (refused by the adapter; `async-effect` is a runner verdict).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T04:40Z · wf9-impl-T-P5-03c · (new) → todo
- Did: filed from T-P5-03c (PROTOCOL §6 step 5): the runner half is delivered there; the run.ts wiring needs T-P5-03b's oracle encoding and run.ts was in T-P4-13's touches. Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → exit 0
- Deviations: none
- Open: none
- Next: eligible once T-P5-03c and T-P5-03b are `done`.

### 2026-12-17T08:46Z · wf103-impl-T-P5-11 · claimed → blocked
- Did: claimed (orchestrator wave 103, a new claim: no branch, worktree or earlier review of T-P5-11 existed, contrary to the prompt's "a reviewer requested changes"). Followed Instruction 1 before any edit: T-P5-03b has **no** oracle encoding of an Effect function, neither for the services argument `R` nor for its Exit answer. Evidence: `packages/translate/src/oracle.ts#codecOf` throws `Refused(EFFECT_NO_CODEC)` for every type that mentions Effect (`packages/translate/src/types.ts:157`, "an Effect value … has no tsl-value/0 codec: it is modelled as `TsLean.Lib.Effect.EffM`, not as a value"); EL-COMP-011 §10: "An Effect value is no `tsl-value/0` value: the DRT oracle and the record codecs refuse a position that holds one"; the T-P5-03b handoff lists the 8 emitted Effect computations as DRT `notRun` "no oracle". There is therefore no oracle answer to compare `TsRunner.runEffect` with, and the acceptance (corpus Effect functions run, a failure/defect swap reported) cannot be met inside this task's touches (`packages/drt/src/run.ts`, `compare.ts`, the gate test).
- Per Instruction 1 and PROTOCOL §10 (no improvised architecture): filed T-P5-14 (the Lean oracle answers an Effect function: the services record as an oracle input, the Exit on its three channels, the port calls; it also must decide two semantic gaps, scripted reply sequences vs a pure `R`, and the port-call log), added it to `depends_on` here and in T-P5-EXIT, status `blocked`.
- Unblocking condition: T-P5-14 `done`; then rebase/branch from `main` and implement the Deliverables against T-P5-14's request/answer forms.
- Acceptance: none run (no code change). `node scripts/check-plan.mjs --check-trackers` → see the plan commit.
- Deviations: the orchestrator asked for `status: review`; PROTOCOL §10 and the task's Instruction 1 win (protocol over prompt), so the status is `blocked`.
- Open: none beyond T-P5-14.

### 2026-12-17T18:05Z · wf107-impl-T-P5-11 · blocked → in-progress
- Unblocked: T-P5-14 is `done` (train wf105-train-2, `ef64e38d1`); its request/answer forms are EL-COMP-009 §7.6 (CCR-EL-332), `OracleEntry.effect` in `packages/translate/src/oracle.ts`.
- Touches amended (§6.3, plan commit on `main`): +`packages/drt/src/effect-gate.ts` (new: the Effect case: stub-reply sampling, the services script built from Node's port calls, the Effect capture and classification), `packages/drt/test/effect-gate*.test.ts` (replaces the single file name), +`packages/cli/src/pipeline/drt-corpus.ts` (the corpus entry carries `effect`; the gate's view runs it), +`packages/cli/src/commands/drt.ts` (the gate asks for that view), +`packages/cli/test/effect-gate*.test.ts` (the gate on the corpus Effect functions against the real `tsl-oracle`). None is held by an active task.
- Not taken, held by the claimed T-P5-18: `packages/cli/test/effect-oracle-drt.test.ts` (it pins that `corpusFunctions` lists an answered Effect entry as not run with `EFFECT_NOT_WIRED`) and `packages/drt/src/effect.ts`. §6.3(c), finish without them: the plain-call view of `corpusFunctions` (SMT replay through the differential probe, which cannot run an Effect) keeps that refusal; the DRT gate asks for the Effect view. `.reports/tsl/drt/pr.json` (D-14, held by T-P2-158) is not needed: the newly run Effect declarations are unpinned (`outsideDrift`), which does not fail the gate, and no module TSIR changes.
- Owner: wf107-impl-T-P5-11 (was wf103-impl-T-P5-11).
