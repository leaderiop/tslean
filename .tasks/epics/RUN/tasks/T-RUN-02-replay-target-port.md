---
id: T-RUN-02
title: "smt's ReplayTarget port: smt no longer depends on drt, and the confirmation rules live on the port"
phase: RUN
lane: smt
status: in-progress
owner: impl-RUN02
claimed_at: 2026-10-04T22:20Z
size: M
priority: critical-path
depends_on: [T-RUN-01, T-PIPE-04, T-PS-17]
human_gate: null
touches:
  - "packages/smt/src/replay-target.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/index.ts"
  - "packages/smt/package.json"
  - "pnpm-lock.yaml"
  - "packages/smt/test/reify.test.ts"
  - "packages/smt/test/replay-inputs.test.ts"
  - "packages/smt/test/early-return.test.ts"
  - "packages/smt/test/precision.test.ts"
  - "packages/smt/test/names.test.ts"
  - "packages/smt/test/fraction-order.test.ts"
  - "packages/smt/test/replay-rules.test.ts"
  - "packages/smt/test/support/scripted-target.ts"
  - "packages/smt/test/support/in-process-target.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/replay-target.test.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/smt-differential.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
  - "vitest.config.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-002, ADR-EL-015]
evidence: []
ccr: CCR-EL-197
decision: [D-06, D-10]
findings: [C06.4, C06.5]
fulfils: []
relates: []
---

# T-RUN-02 — smt's ReplayTarget port: smt no longer depends on drt, and the confirmation rules live on the port

## Goal

**The port.** `packages/smt/src/replay-target.ts` defines `ReplayTarget`. `replayCounterexample(modulePath, tsir, fnName, cex, { target, refine?, timeoutMs? })` **requires** a target, with no default. `reify.ts` imports no execution code, and `@ts-lean/drt` leaves `packages/smt/package.json`, which restores ADR-EL-002 and ARCHITECTURE §3.

**Confirmation rules** are defined on `TsReplay`:
- `threw` confirms;
- `stack` and erased facts are `outside` and **never** confirm (behaviour change, C06.5);
- `failed` (runner or timeout) is unconfirmed.

**Two test adapters** live with smt's tests: `scripted-target.ts` (a table of runs per argument vector) and `in-process-target.ts` (dynamic import in the test process; the Lean side is `skipped`). The smt tests stop spawning workers.

**The production adapter** `packages/cli/src/replay-target.ts` maps drt's `openTsRunner` onto the port. Its Lean side is `skipped: "lean replay lands in T-RUN-03"` until T-RUN-03 removes that. It is opened once per `analyze` run, for the module loop and the bench, and closed in `finally`.

## Why

- **C06.4.** `@ts-lean/smt` imports `@ts-lean/drt` (`smt/package.json:12`, `reify.ts:13`). ADR-EL-002 ("`translate`, `drt`, and `smt` consume `tsir`; `cli` composes the packages") and ARCHITECTURE §3 (`smt → tsir, z3-solver`) forbid that edge.
  - The consequence: smt's replay rules, the most soundness-critical logic in the analyzer, can only be tested by spawning workers.
  - Execution is exactly what varies between production and tests, so it belongs behind a port with two adapters (D-06 Rationale, "Seam placement").
- **C06.5.** A call-stack `RangeError` confirms a counterexample today: `runTs` reported it as a throw, and replay confirms throws.
  - Stack overflow is excluded by the declared realm assumption "bounded recursion depth" (ADR-EL-012), so it is out of model, the same way DRT classifies Node's `stack` as `outside` (`compare.ts:470`).

## Findings addressed

- **C06.4**, closed fully: the port, and `smt/package.json` without `@ts-lean/drt`.
- **C06.5**, closed fully: `stack → outside`, pinned by the scripted-target rule table.

## Decision

- **D-06 Decision 4** (smt owns `ReplayTarget`; required option; smt drops `@ts-lean/drt`), **Decision 5** (the production adapter in `packages/cli/src/replay-target.ts`, opened once per run and closed in `finally`) and **Decision 8** (the confirmation rules on the TS side).
- **D-06 Interface sketch:**
  - the `replay-target.ts` port: `ReplayRequest`, `TsReplay`, `LeanReplay`, `ReplayRun`, `ReplayTarget`;
  - the cli adapter mapping `TsOutcome → TsReplay`.
- **D-06 Consequences 2**, with the list of smt tests migrated to the in-process adapter.
- **D-10 §8.** On `analyze.ts`, PIPE-04 comes before **RUN-02**, so the adapter is wired into PIPE-04's pipeline-based `analyze`.

## Read first

- `.tasks/decisions/D-06-ts-runner-and-replay.md`: Decision 4, 5, 7, 8; the Interface sketch (the port and the cli adapter mappings); Tests "smt replay rules"; Migration path 2.
- `packages/smt/src/reify.ts`, as T-RUN-01 left it: `replayCounterexample` (`:513`), `replayModel` (`:574`), `replayOnce` (`:650`), `ReplayEvidence` (`:429`), `unconfirmed`.
- `packages/smt/package.json`; `packages/smt/src/index.ts`.
- `packages/cli/src/commands/analyze.ts`, as T-PIPE-04 left it: the per-module replay closure (`analyzeModule`, `:453–490` on `main` @ 87316129) and the bench replay (`:568–600`).
- The smt tests: `reify.test.ts:208–330`, `replay-inputs.test.ts`, `early-return.test.ts:103`, `precision.test.ts`, `names.test.ts:132–195`.
- `packages/cli/test/smt-differential.test.ts:844` (production replay against Node).
- `spec/components/010-smt-analyzer.md` §7.

## Deliverables

- **`packages/smt/src/replay-target.ts`** (new): the port types from D-06's sketch.
- **`packages/smt/src/reify.ts`:**
  - `replayCounterexample` takes `{ target: ReplayTarget, refine?, timeoutMs? }`, and `target` is required.
  - `replayOnce` builds a `ReplayRequest` and awaits `target.replay(...)`, which never rejects. It then applies the rules:
    - `returned` → evaluate `requires`/`ensures` and the no-fail check, as today;
    - `threw` → REFUTED;
    - `outside` → unconfirmed, with reason `outside the model: <reason>`;
    - `failed` → unconfirmed, with reason `replay failed: <reason>`.
  - Block-and-re-solve continues past `outside`/`failed`/unconfirmed havoc attempts, as today.
  - The `@ts-lean/drt` import is gone.
  - `ReplayEvidence.replay.status` gains `"outside"`; the report's row reason reflects it.
- **`packages/smt/src/index.ts`:** exports the port types (`export type * from "./replay-target.ts"`).
- **`packages/smt/package.json`:** `@ts-lean/drt` removed. `pnpm install --offline` refreshes `pnpm-lock.yaml`.
- **`packages/smt/test/support/scripted-target.ts`:** a `ReplayTarget` from a table `(fnName, args) → ReplayRun`, recording every request.
- **`packages/smt/test/support/in-process-target.ts`:** `await import(pathToFileURL(modulePath))` in the test process. It calls the export, maps a thrown `RangeError` "Maximum call stack size exceeded" to `outside`, and always sets the Lean side to `skipped: "in-process target"`.
- **`packages/smt/test/replay-rules.test.ts`** (new): the rule table through `replayCounterexample` with the scripted target (below).
- **`packages/smt/test/{reify,replay-inputs,early-return,precision,names}.test.ts`:** pass `{ target: inProcessTarget() }`; they no longer spawn workers.
- **`packages/cli/src/replay-target.ts`** (new): `openReplayTarget({ functions, timeoutMs })` wraps drt's `openTsRunner`, with per-call isolation, one runner per module path, reused across attempts and closed by `close()`. Its mappings are:
  - `returned`/`threw` → `returned`/`threw`, with erased facts on the result or `argsAfter` → `outside`;
  - `stack` → `outside("call-stack RangeError: bounded recursion is a realm assumption")`;
  - `timeout`/`runner` → `failed`;
  - Lean side `skipped: "lean replay lands in T-RUN-03"`.
- **`packages/cli/test/replay-target.test.ts`** (new): every `TsOutcome` variant maps to the right `TsReplay`. A `satisfies never` exhaustiveness check fails to compile when a variant is added.
- **`packages/cli/src/commands/analyze.ts`:** opens one target per run (module loop and bench), passes it to every `replayCounterexample`, and closes it in `finally`.
- **`packages/cli/test/analyze.test.ts`, `smt-differential.test.ts`:** pass the production adapter (`openReplayTarget`) where they call `replayCounterexample` directly.
- **`spec/components/010-smt-analyzer.md` §7:** replay runs through a port; `stack` is outside and never confirms; `failed` and `outside` are unconfirmed with a reason. The CCR is reserved here, or this task cites T-RUN-03's CCR if both land together (D-06 Spec).

## Interface

```ts
// packages/smt/src/replay-target.ts — the port (smt owns it)
export interface ReplayRequest { readonly module: TsirModule; readonly fn: TsirFunction; readonly modulePath: string; readonly args: readonly unknown[] }
export type TsReplay =
  | { readonly k: "returned"; readonly value: unknown }
  | { readonly k: "threw"; readonly message: string }
  | { readonly k: "outside"; readonly reason: string }   // stack overflow, erased facts on result/args
  | { readonly k: "failed"; readonly reason: string }    // runner cause or timeout
export type LeanReplay =
  | { readonly k: "agree" }
  | { readonly k: "diverge"; readonly kind: string; readonly ts: string; readonly lean: string }
  | { readonly k: "outside"; readonly reason: string }
  | { readonly k: "harness"; readonly detail: string }
  | { readonly k: "skipped"; readonly reason: string }
export interface ReplayRun { readonly ts: TsReplay; readonly lean: LeanReplay; readonly request: string | null }
export interface ReplayTarget {
  /** Never rejects: every failure is a TsReplay / LeanReplay. */
  replay(request: ReplayRequest): Promise<ReplayRun>
}
// packages/smt/src/reify.ts
export function replayCounterexample(modulePath: string, tsir: TsirModule, fnName: string, cex: ReplayCounterexample,
  options: { readonly target: ReplayTarget; readonly refine?: number; readonly timeoutMs?: number }): Promise<ReplayEvidence>
// packages/cli/src/replay-target.ts — the production adapter
export function openReplayTarget(options: { readonly timeoutMs: number }): ReplayTarget & { close(): void }
```

## Instructions

1. Claim this task when T-RUN-01, T-PIPE-04 and T-PS-17 are `done`.
2. **Baseline:**
   - `time pnpm vitest run packages/smt` (wall time, recorded in the handoff);
   - `pnpm ts-lean analyze --bench --out /tmp/a0.json`;
   - `pnpm vitest run packages/cli/test/smt-differential.test.ts`.
3. Write `replay-rules.test.ts` against the port first (red): a scripted target and one row per rule.
4. Add the port. Make `target` required. Move the rule logic in `replayOnce` onto `TsReplay`. Delete the drt import, and `rg -n "@ts-lean/drt" packages/smt` → empty.
5. Add the two smt test adapters, and switch the five smt test files to `inProcessTarget()`.
6. Add the cli adapter and its test, then wire `analyze.ts`.
7. Remove `@ts-lean/drt` from `smt/package.json`, then run `pnpm install --offline` and `pnpm typecheck:packages`.
8. **Verify:**
   - the analyze report equals the baseline byte for byte. No corpus or bench function recurses, so `stack → outside` changes nothing; if a row does change, the handoff explains it;
   - `smt-differential` is green;
   - smt unit-test wall time has dropped (recorded).
9. Update spec 010 §7, then run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:**
  - `packages/smt/test/replay-rules.test.ts`, through `replayCounterexample` with the scripted target. It covers every row of D-06 Decision 8:
    - `threw` confirms;
    - `stack` gives `outside`, unconfirmed;
    - erased facts give unconfirmed;
    - `failed` (timeout, runner) gives unconfirmed with its reason;
    - `returned` violating an ensures confirms; satisfying every ensures is unconfirmed ("encoder bug" for exact, "havoc" for inexact);
    - `requires` violated by decoded inputs gives unconfirmed;
    - no-fail with a safe integer gives unconfirmed, and with a non-safe result it confirms.

    It also checks that block-and-re-solve continues past `outside`/`failed`/unconfirmed havoc attempts, and that the target sees exactly the expected requests;
  - `packages/cli/test/replay-target.test.ts` (adapter mapping, exhaustive).
- **Deleted as waste:** the worker-spawning variants of smt replay tests. Their behaviour is now covered at the port; the five test files keep their assertions over the in-process target.
- **Kept unchanged (regression guards):**
  - `packages/cli/test/analyze-bigint.test.ts` (T-BUG-01);
  - `packages/cli/test/smt-differential.test.ts` assertions (only the adapter argument is added);
  - the analyze report determinism test.

## Acceptance criteria

- [ ] `rg -n '@ts-lean/drt' packages/smt` → no match; `node -e 'process.exit(require("./packages/smt/package.json").dependencies["@ts-lean/drt"] ? 1 : 0)'` → exit 0
- [ ] `pnpm vitest run packages/smt` → green, and no smt test imports `node:worker_threads` or drt (`rg -n "worker_threads|@ts-lean/drt|drt/src" packages/smt/test` → no match); wall time before/after recorded
- [ ] `pnpm vitest run packages/smt/test/replay-rules.test.ts packages/cli/test/replay-target.test.ts` → every rule row passes; `stack` never confirms
- [ ] `pnpm vitest run packages/cli/test/analyze-bigint.test.ts packages/cli/test/smt-differential.test.ts packages/cli/test/analyze.test.ts` → green
- [ ] `pnpm ts-lean analyze --bench --out /tmp/a1.json && cmp /tmp/a0.json /tmp/a1.json` → identical (or each difference explained in the handoff)
- [ ] Spec 010 §7 states the `stack` rule; spec scripts → exit 0
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **The port's duplication is deliberate.** smt's `TsReplay`/`LeanReplay` sit next to drt's `TsOutcome`/`Verdict`. The consumer owns its port, and the cli adapter is the one type-checked mapping (D-06 Open risks). Do not import drt types into smt to "save" the duplication; that re-creates C06.4.
- **The in-process adapter shares module state across calls.** Tests that depend on fresh module state per replay (as `reify.test.ts` does implicitly) must import a fresh copy, with a query-string cache-buster on the file URL, or use the scripted target.
- **Keep ensures evaluated on the real JS value.** The in-process adapter returns the live object. Evaluate with the same `evalEnsures`, and do not re-clone.
- **Level words.** `ReplayEvidence.verdict` stays `"REFUTED" | "unconfirmed"`. T-CLAIM-03 turns it into the raw `confirmed` fact (D-08).

## Out of scope

- The Lean side of replay, the differential probe, and `--oracle`/`--lean-replay`: T-RUN-03.
- The report format bump (`smt-analyze/3`): T-RUN-03.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
