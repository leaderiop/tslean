---
id: T-P5-03c
title: "DRT support for Effect functions"
phase: P5
lane: adapters
status: review
owner: wf9-impl-T-P5-03c
claimed_at: 2026-11-30T04:07:56Z
size: M
priority: normal
depends_on: [T-P5-02, T-P4-05, T-RUN-01]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/test/effect.test.ts"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
---

# T-P5-03c — DRT support for Effect functions

> **Status:** `review` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-02](T-P5-02-effect-adapter-front.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

The DRT TS runner executes Effect-returning functions with `Effect.runSyncExit`, supplying the port implementations from the fixture's Layer (or generated stubs), and encodes `Exit` as ok / fail(E) / defect.

## Why

The DRT gate must cover the Effect corpus (review I8).

## Read first

- `packages/drt/src/tsrunner.ts`

## Deliverables

- the runner support + tests

## Instructions

1. —

## Acceptance criteria

- [x] `pnpm ts-lean drt --profile pr` stays green including Effect functions (see deviation 1: green, the Effect functions are still withheld by TSL-E400 until T-P5-03b; wiring filed as T-P5-11)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (baseline-only: the 3 KNOWN-FAILURE tests plus one load flake that passes alone)

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-10-05T03:00Z · impl-trk-01 · todo → todo
- Did: appended `T-RUN-01` to `depends_on` (cross-root edge, D-01 §3 "Phase-exit edges"; delivered by T-TRK-01): the Effect DRT adapter runs through the one real-TS runner (D-10 §12 maps D-06 RUN-01 onto T-RUN-01). Plan-maintenance edit, not a claim; no other change.
- Acceptance: `node scripts/check-plan.mjs` → exit 0 (no cycle, every edge resolves across roots)
- Deviations: none
- Open: none
- Next: this task is not eligible until the new dependencies are `done`.

### 2026-11-30T05:45Z · wf9-impl-T-P5-03c · in-progress → review
- Did: `packages/drt/src/effect.ts` (new): the `EffectCall` / `EffectServices` (`layers`: module Layer exports, constants or builders with args; `stubs`: generated operations records by port KEY, scripted replies succeed/fail/die, last repeats) / `EffectOutcome` contract and the worker half. `TsRunner.runEffect(calls)` (`tsrunner.ts`) runs an Effect export in the same worker, queue, timers, isolation and fault discipline as `run`: it calls the export (or reads the constant), provides the layers (first listed innermost) inside the stubs (`Effect.provideContext(Context.makeUnsafe(stubs))`), runs `Effect.runSyncExit` of the `effect` runtime the module itself resolves (`createRequire(module).resolve("effect")`), and encodes the Exit as `success` / `failure` (typed E) / `defect` (a `Thrown`), plus `interrupt` and `empty` (never one of the three channels) and `others` (further cause reasons; the first decides). Stub operation calls are recorded (`portCalls`). A throw before an Effect exists is `threw`; a call-stack overflow is `stack`; runner causes `not-effect` (no Effect / not a Layer / builder threw), `async-effect` (an async boundary: its fiber is interrupted), `effect-runtime`. Tagged data (Data.Class/TaggedClass/Error/TaggedError, Schema.TaggedError) is read as the record of its fields plus `_tag` inside Effect runs only (an Error-based one is copied to a plain record before the clone, which would keep only its message; its runtime symbol keys are not facts). `run()` is unchanged; `TsOutcome` is unchanged (run.ts compiles untouched). Effect types are re-exported from `tsrunner.ts` (so `@ts-lean/drt` exports them without editing `index.ts`). 27 tests in `packages/drt/test/effect.test.ts` over the corpus fixtures `fixtures/apps/service-port.ts`, `class-service-port.ts`, `signature-history.ts` (stubs, class-form key, Layer constant, Layer builder, layer-over-stub precedence) and an edge module written under `.tmp/`.
- Acceptance:
  - `pnpm vitest run packages/drt/test/effect.test.ts` → exit 0, 27 passed
  - `pnpm vitest run packages/drt/test` → exit 0, 10 files, 328 passed (before the last 1 test was added; effect.test.ts re-run alone afterwards: 27 passed)
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`)
  - `node scripts/check-plan.mjs` → exit 0 (531 tasks valid; the stale-tracker warning is by design on a branch)
  - `pnpm check` (detached, full, at c546adef) → exit 1; ratchet: 11694 tests, 3 KNOWN-FAILURE (evaluate-decision.differential) + 1 unexpected: `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored ...)" (fake lake reported an empty `lean --version`, the known load flake); every other step ok, including `80-drt-pr` (37.4 s, ok) and the generator steps 72/74/77
  - `pnpm vitest run packages/cli/test/oracle-build.test.ts` alone → exit 0, 22 passed (loadavg 13.47 before, 11.10 after; during the full run ~22)
  - `pnpm ts-lean drt --profile pr` → ok as check-step 80 in the full run above
  - `git diff --stat main...HEAD` → only `packages/drt/src/effect.ts`, `packages/drt/src/tsrunner.ts`, `packages/drt/test/effect.test.ts` and this task file; no tracker change
- Tree: dd62c98f8e5db650d3b985c4c9f30843ad8de171 (HEAD c546adef, before this entry); base f9d07c1a
- Baseline-only: yes (3 KNOWN-FAILURE + the oracle-build load flake, passed alone)
- Probes: 14 mutations of effect.ts / the worker walk, all killed by effect.test.ts (layers not provided; failure read as defect; no record copy of tagged errors; walk ignoring data classes; no stack verdict in a defect; stub reply not repeating; no fiber interrupt on async; others not counted; a sync throw read as a defect; port calls not recorded; data reading leaking into ordinary calls; symbol-key facts dropped for all objects; interrupt read as empty; the not-an-Effect check removed). Survivors: none (M12 survived once; the symbol-key test was added and kills it).
- Regenerated artifacts: unchanged (no input of the TSIR goldens, Lean corpus or digest is touched; steps 72/74/77 ok)
- Flakes: `packages/cli/test/oracle-build.test.ts` processProgramOracleAsync SIGTERM case, passed alone (loadavg 13.47)
- Evidence: commits 24690ebf (tests), 2a613ede (implementation), c546adef
- Deviations:
  1. The Goal is delivered as the runner primitive, not yet as the gate's run of the Effect corpus. Evidence: every Effect computation is withheld with TSL-E400 until the translator emits `TsLean.Lib.Effect` (T-P5-03b, `todo`; `packages/front/src/adapters/effect.ts` header), so the oracle has no Effect function to answer, and `packages/drt/src/run.ts` (where a `DrtFunction` would be routed to `runEffect`) is in the touches of the in-flight T-P4-13 and outside this task's touches. The acceptance "drt --profile pr stays green including Effect functions" holds (step 80 ok) because they are refused, not run. The wiring is filed as T-P5-11 (plan commit 544d89ff on main, depends on T-P5-03c and T-P5-03b; added to T-P5-EXIT depends_on). Reviewer: accept or bounce.
  2. The task's Instructions were empty ("1. —"); the design (port binding by key, stub reply scripts, layer-inside-stubs precedence, `interrupt`/`empty` encodings, the data-class record reading) follows EL-COMP-011 §2, §5, §6, §10; no spec text changed (no CCR).
  3. `TsRunner` gains a method (`runEffect`); no other implementation of the interface exists in the repo.
- Open: a port the services leave unbound is the runtime's own defect (`Service not found: <key>`), indistinguishable by channel from a defect of the function: T-P5-11 must bind every key of R (listed in its Pitfalls). `Option`/`Result` values in an Effect outcome are still `instance` facts: their encoding belongs with T-P5-03b/T-P5-11.
- Next: T-P5-11, once T-P5-03b lands: route Effect `DrtFunction`s to `runEffect`, sample stubs from the services record, compare the Exit with the oracle's `EffM` answer.
