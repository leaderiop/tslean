---
id: T-P4-04
title: "TS runner: call the real module, capture results and post-state"
phase: P4
lane: drt
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-27T06:07:02Z
size: M
priority: normal
depends_on: [T-P4-01]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/tsrunner.test.ts"
kpis: []
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-04 — TS runner: call the real module, capture results and post-state

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-01](T-P4-01-value-encoding.md)
> **Unblocks:** [T-P4-05](T-P4-05-drt-gate.md), [T-PS-04](../../PS-smt/tasks/T-PS-04-smt-replay.md)

## Goal

`runTs(modulePath, exportName, args)` imports the **real** TS module (Node type stripping), calls the export, and returns `{ok: value}` or `{throw: value}` plus the post-state of arguments the callee may mutate (for backward-function comparison), all encoded as tsl-value.

## Why

DRT must compare against the code users ship, never against a model of it.

## Read first

- `@ts-lean/tsir` value encoder
- how `tests/differential/*.test.ts` import real qadi modules (precedent)

## Deliverables

- `tsrunner.ts` + tests (a throwing function, a mutating owned-param function, a function returning −0)

## Instructions

1. Run in a worker thread per module, with a per-call timeout.

## Acceptance criteria

- [ ] `pnpm vitest run packages/drt/test/tsrunner.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Module-level state in the user module persists across calls. Document it; the corpus shouldn't rely on it (flag it as an assumption).

## Out of scope

- Effect functions (P5 adds `Effect.runSyncExit` handling)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T08:45Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/drt/src/tsrunner.ts` — `runTs({modulePath, exportName, args, argTypes?, resultType?, thrownType?, ctx?, timeoutMs?})` imports the real `.ts` module (Node type stripping, absolute file URL), invokes the export (async awaited), and returns a tagged outcome: `{status:"ok", result, postArgs}` / `{status:"thrown", thrown, postArgs}` / `{status:"timeout", timeoutMs}` / `{status:"error", message}` — results, post-state and thrown values encoded as tsl-value with optional TsirType guidance. Per instruction 1, each call runs in a fresh worker thread (`new Worker(source, {eval:true})`) terminated after `timeoutMs` (default 5 s). `decodeArgs(args, types, ctx)` is the T-PS-04 replay seam: a captured counterexample decodes through it and replays through the same `runTs` entry point. Post-state comes from the worker echoing the argument array after the call, so callee mutations of owned parameters are captured (verified with a mutating Counter and a renamed string field). Assumption documented in source + tests (ADR-EL-014): each call gets a fresh worker, so module-level state resets between calls; the corpus MUST NOT rely on it. `packages/drt/test/tsrunner.test.ts`: 14 tests over runtime-generated fixture modules in a temp dir (pure add, −0 result, async, Error + primitive + async throws, owned-param mutation ×2, timeout, per-call state reset, missing export, decodeArgs replay incl. negZero).
- Acceptance: `pnpm vitest run packages/drt/test/tsrunner.test.ts` → 14 passed; `pnpm check` → exit 0 (vitest 60 files / 340 tests; lake + axiom audits green; package typecheck green); `git diff --stat main...HEAD` → 6 files: touches + 3 documented §6.3 additions below; no spec/ changes → no CCR; no randomness in the runner (seeded randomness lives in P4-03's arbitraries).
- Evidence: branch `tsl/T-P4-04-ts-runner`; `packages/drt/src/tsrunner.ts`, `packages/drt/test/tsrunner.test.ts` (224 lines).
- Deviations: three new files beyond `touches`, all §6.3-checked (no in-flight task touches them): `packages/drt/src/tsrunner.fixtures.ts` (fixture module sources, written to a per-run temp dir so the repository stays untouched), `packages/drt/src/node-runtime.d.ts` (the workspace typechecks against minimal ambient node stubs — pattern from `packages/tsir/src/node-crypto.d.ts`, no `@types/node` dependency; the runner needs `worker_threads`/`path`/`url`/`os` plus an extra `node:fs` overload, which the tsir stub does not declare), and `packages/drt/src/index.ts` gained the tsrunner re-export line (barrier export, same shape as P4-03's arbitrary re-export).
- Open: none. Effect-function running is out of scope (P5). T-PS-04 can replay counterexamples via `decodeArgs` + `runTs`.
- Next: reviewer re-runs §7 gates from this branch; T-P4-05 wires arbitraries + runner into the DRT gate.
