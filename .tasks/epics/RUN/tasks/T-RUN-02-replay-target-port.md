---
id: T-RUN-02
title: "smt's ReplayTarget port: smt no longer depends on drt, and the confirmation rules live on the port"
phase: RUN
lane: smt
status: done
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

### 2026-10-05T01:00Z · impl-RUN02 · claimed → review
- Did:
  - **Port.** `packages/smt/src/replay-target.ts` (new): `ReplayRequest`, `TsReplay`, `LeanReplay`, `ReplayRun`, `ReplayTarget`; `index.ts` exports them (`export type *`).
  - **Rules.** `reify.ts`: `replayCounterexample(..., { target, refine?, timeoutMs? })` with `target` required; `replayOnce` awaits `target.replay` and applies the rules (`threw` confirms; `returned` judged as before; `outside` -> unconfirmed, status `outside`, reason `outside the model: <reason>`; `failed` -> unconfirmed, status `error`, reason `replay failed: <reason>`). The drt import, `REPLAY_TIMEOUT_MS` and the `timeout` status are gone; `ReplayEvidence.replay.status` is `ok | thrown | outside | error`.
  - **Dependency.** `@ts-lean/drt` removed from `packages/smt/package.json`; `pnpm install --offline` refreshed `pnpm-lock.yaml`.
  - **Test adapters.** `packages/smt/test/support/{scripted-target,in-process-target}.ts`. In-process: fresh copy of the module per replay (query-string cache-buster), live returned object, `RangeError` "Maximum call stack size exceeded" -> `outside`, load failure -> `failed` ("cannot load module ..."), Lean side `skipped: "in-process target"`. Scripted: rows `(fn, args) -> TsReplay` (a row may be a function of the request and its index), records every request, throws on an unscripted request.
  - **smt tests.** `replay-rules.test.ts` (new, 24 rows through the scripted target); `reify`, `replay-inputs`, `early-return`, `precision`, `names` and `fraction-order` (deviation 1) pass `{ target: inProcessTarget() }`; `reify.test.ts` gained the stack -> outside row and a fresh-module-state row. No smt test spawns a worker.
  - **Production adapter.** `packages/cli/src/replay-target.ts`: `tsReplayOf` (the exhaustive `TsOutcome -> TsReplay` switch with a `never` check), `erasedReason`, `openReplayTarget({ timeoutMs })`: one `openTsRunner` per module path (per-call isolation), reused, all closed by `close()`; a replay after `close()` is `failed` and starts no worker; Lean side `skipped: "lean replay lands in T-RUN-03"`.
  - **analyze.** `runAnalyze(args, openTarget = production)` opens one target after extraction, passes it to the module loop and the bench, and closes it in `finally`; the real call budget is the constant `REPLAY_CALL_TIMEOUT_MS = 5000` (same value the replay used before). The second parameter is a test seam (deviation 3).
  - **cli tests.** `replay-target.test.ts` (new, 12 tests: a `satisfies Record<TsOutcome["k"], ...>` table of 16 mapping rows, plus live rows for throw/stack/instance/hang/missing module/state isolation/two modules/close in flight/close then replay); `analyze.test.ts` gained "opens ONE replay target per run" and an `outside` row for `replayedVerdict`, and its `timeout`-status row became an `error`-status row; `smt-differential.test.ts` passes the production adapter (opened in the module scope, closed in `afterAll`). `vitest.config.ts`: `replay-target.test.ts` added to SPAWNING_TESTS (rule (d)).
  - **Spec.** `spec/components/010-smt-analyzer.md` rev 1.5 (§7: the port; the confirmation rules for `threw`, `returned`, `outside`, `failed`; unconfirmed reasons) and `spec/README.md` rev 1.198, CCR-EL-197 (reserved in the claim commit).
- Acceptance:
  - `rg -n '@ts-lean/drt' packages/smt` exit 1 (no match); `node -e 'process.exit(require("./packages/smt/package.json").dependencies["@ts-lean/drt"] ? 1 : 0)'` exit 0
  - `rg -n "worker_threads|@ts-lean/drt|drt/src" packages/smt/test` exit 1 (no match); `pnpm vitest run packages/smt` exit 0, 15 files, 195 passed
  - wall time of `pnpm vitest run packages/smt` (see Deviation 2): before 7.4 s (168 tests, 20.5 s user CPU, load ~10); after 7.7 s at the same load for 189 tests, and 15.5-20.6 s wall at load 31 for 195 tests (22.6 s user CPU). Not a measurable speedup: the baseline smt suite replays about 20 times in 7 s (the old 179 s figure in the T-RUN-01 handoff included `translate/test/oracle.test.ts`). The gain is structural (no worker, no drt import, rules testable without processes).
  - `pnpm vitest run packages/smt/test/replay-rules.test.ts packages/cli/test/replay-target.test.ts` exit 0, 2 files, 37 passed (24 + 13 at the time; final run of the pair: 12 cli + 24 smt)
  - `pnpm vitest run packages/cli/test/analyze-bigint.test.ts packages/cli/test/smt-differential.test.ts packages/cli/test/analyze.test.ts packages/cli/test/replay-target.test.ts tests/vitest-projects.test.ts` exit 0, 5 files, 145 passed (before the later test additions; the final `pnpm check` ran everything)
  - `pnpm ts-lean analyze --bench --out .tmp/a1.json` exit 0; `cmp .tmp/a0.json .tmp/a1.json` identical (baseline `a0.json` taken on the claim tree before any edit); the bench confirms 4 of 4 seeded bugs through the production adapter
  - `node spec/scripts/check-registries.mjs` exit 0, `check-links.mjs` exit 0, `check-ccr.mjs` exit 0
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (280 tasks); `node .tasks/tracker.mjs`: validation clean, exit 1 only for "TRACKER.md is stale" (status moved to review; TRACKER is regenerated on main)
  - `pnpm check` (the diff touches `vitest.config.ts`) exit 0, "run-check: all steps passed", exactly 3 KNOWN-FAILURE lines (`evaluate-decision.differential`, three tests); load average 21-32 during the run
- Tree: code commit 98ce7e81 (base claim commit 1c3360d4 on main 22bc45b8); this handoff and the status flip are in the next commit.
- Baseline-only: yes (the 3 known failures are the only ones); the reviewer still owes the one rebased full run.
- Probes: 28 mutants run with the new tests as killers, 26 killed, 2 survivors argued equivalent.
  - reify.ts: failed-reason prefix, outside confirms, outside status, outside reason, threw disabled, `resolve(modulePath)` dropped, failed confirms, args dropped, refine budget 0: all killed. Two survived at first (outside/failed returning `kind: "confirmed"` while keeping verdict `unconfirmed`: only the fraction-decoding loop observes `kind`); killed after adding the "fraction decodings continue past an attempt that does not confirm" rows.
  - cli adapter: stack -> threw, erased threshold `> 1`, erased ignored, timeout -> outside, runner -> threw, closed guard dropped, `closed = true` dropped, `per-module` isolation, `runner.close()` loop dropped (survived until the close-in-flight test asserted the reason "the runner was closed"), thrown value text, timeout option: all killed.
  - analyze: `target.close()` removed in `finally`: killed by the ONE-target test.
  - in-process target: stack mapping dropped, cache-buster dropped: killed.
  - Survivors (equivalent): (1) reusing one runner per module path versus a fresh runner per call (per-call isolation recycles the worker after every call, so the cache is not observable through the port); (2) `const target = openTarget(); void 0` (a no-op mutant of mine).
- Regenerated artifacts: unchanged. The diff touches no drt, translate, front, tsir or Lean source, no generator input, so DRT pr/nightly, the census and the corpus digest cannot change; they were not re-run (the full `pnpm check` includes the staleness gates and passed).
- Flakes: none.
- Evidence: `.tmp/a0.json`, `.tmp/a1.json`, `.tmp/check.log` (not committed); commit 98ce7e81.
- Deviations:
  1. `packages/smt/test/fraction-order.test.ts` also calls `replayCounterexample`; it needed the same one-line change and was added to `touches`, with `spec/README.md` (the CCR row) and `vitest.config.ts` (SPAWNING_TESTS).
  2. The "smt wall time has dropped" criterion is not met as a measurement (see Acceptance). The baseline suite was already 7 s; I report the numbers, not a claimed gain.
  3. `runAnalyze` gained an optional second parameter `openTarget` (default: the production adapter). The task asked for "opens one target per run"; the seam is what lets a test prove "one target, module loop and bench, closed" without a process-level mock.
  4. `openReplayTarget` takes `{ timeoutMs }` only (the Interface section), not `{ functions, timeoutMs}` (the Deliverables line). `functions` belongs to D-06's probe-based adapter in T-RUN-03.
  5. `threw` maps to `threw` even when the call left erased facts on its arguments (D-06's mapping lists erased facts only under `returned`; a throw confirms by the spec rule). Erased facts on a `returned` run (result or `$arg<i>`) are `outside`.
  6. A runner `timeout` is no longer a distinct evidence status: `TsReplay` has one `failed` kind, so the row reads `replay failed: timed out after 5000 ms` with status `error` (it read `replay timed out - cannot confirm`, status `timeout`). No corpus or bench row reaches it; `analyze.test.ts` was adjusted. A runner failure keeps its exact text (`replay failed: <runner message>`).
  7. The real-call budget is now a named constant in `analyze.ts` (5000 ms, the old `REPLAY_TIMEOUT_MS`), not smt's.
- Open (needs filing by the coordinator, PROTOCOL 6.5):
  - (a) D-06 policy question carried from T-RUN-01, still open and now visible on the port: a fault that belongs to no call (an unhandled rejection or timer throw after a call returned) is reported as `runner: died` on the next head call, so the port sees `failed` (unconfirmed, never REFUTED). Needs a D-06 amendment before a code change.
  - (b) The `smt-analyze/2` report has no field for the new `outside` evidence status beyond the row reason; T-RUN-03 / CLAIM own the report format.
  - (c) The pitfall "in-process target shares module state" is handled by a cache-buster, which leaks one module record per replay in a test process (bounded by the test count); not worth a task.
- Next: T-RUN-03 replaces `LEAN_NOT_YET` in `packages/cli/src/replay-target.ts` and turns `openReplayTarget` into the probe-based adapter; `ReplayRun.lean` and `request` are already on the port and ignored by `reify.ts`. TRACKER needs regenerating on main (status review).

### 2026-10-05T01:30Z · reviewer-RUN02 · review → done
- Verdict: APPROVED (soundness review). Merged ff-only onto main after one rebased full run.
- Soundness findings (none blocking):
  - Confirmation only on `threw` (real throw) or on a `returned` value that violates ensures / is a non-safe integer; `outside` and `failed` return `unconfirmed` before any evaluation (reify.ts replayOnce), and `replayedVerdict` maps every non-REFUTED evidence to `unconfirmed` (never BOUNDED, never "no counterexample"; `aggregateVerdict` keeps unconfirmed above BOUNDED).
  - stack -> outside: the in-process test target and the production worker use the same `Maximum call stack size exceeded` RangeError test; both map to `outside`.
  - Erased facts: `returned` + erased (result or `$arg<i>`) -> `outside`; `threw` + erased -> `threw` (deviation 4/5). Sound: a throw is the program's own behaviour on inputs the requires admit; the clone-erased facts only matter for judging a value, and a throw is judged by nothing. D-06 line 271 lists erased only under `returned`; the task text said "result or argsAfter -> outside" for both; the reviewer rules the narrower rule sound and keeps it.
  - Deviation 5/6 (no `timeout` status; one `failed` kind): fine, no consumer read `timeout` (analyze.test.ts row updated).
  - `outside` has no dedicated report field, only the row `reason` prefix `outside the model: ...` and no `result`. Acceptable for `smt-analyze/2`: `verdict`/`reason` carry the unconfirmed fact and T-RUN-03 (`smt-analyze/3`) and T-CLAIM-03 own the report format. Suggest T-RUN-03 pins the two reason prefixes in its row tests.
  - Wall-time item: Verify step 8 only, not an Acceptance checkbox (the checkbox says "wall time before/after recorded", which is met). Reviewer measurement, same machine, load ~20: main 168 tests 9.4 s and 8.1 s; branch 195 tests 8.3 s and 7.8 s (-0.3 to -1.1 s while 27 tests were added). No amendment needed; the gain is structural.
- Acceptance (reviewer re-run, real exit codes):
  - `rg -n '@ts-lean/drt' packages/smt` exit 1 (none); package.json node check exit 0; `rg -n "worker_threads|@ts-lean/drt|drt/src" packages/smt/test` exit 1 (none); lockfile `packages/smt` importer has no drt; no tsconfig references or exports mention drt in smt.
  - `pnpm vitest run packages/smt` exit 0, 15 files, 195 passed; replay-rules + cli replay-target exit 0, 37 passed; analyze-bigint + smt-differential + analyze exit 0, 130 passed.
  - `pnpm ts-lean analyze --bench` on branch vs a clean main worktree (632a33ff): both exit 0, `cmp` identical (exit 0); 4 of 4 seeded bugs REFUTED (spec).
  - `check-registries`, `check-links`, `check-ccr` exit 0; `pnpm typecheck:packages` exit 0; `check-front-hygiene` exit 0; `check-plan` exit 0; `node .tasks/tracker.mjs` only "TRACKER stale" before the status flip (regenerated at merge).
- Mutations: 31 run (reply text swaps, failed/outside/stack treated as thrown, threw not confirming, status swaps, fraction loop stops early, re-solve stops on non-ok, requires check dropped, modulePath dropped, adapter: erased ignored, stack/timeout/runner remapped, threw message, isolation, timeoutMs, close loop, closed guard, Lean side, analyze: close removed, per-module target, bench target, outside counted as REFUTED), 30 killed, 1 survivor: `fn` replaced by the module's last function in the ReplayRequest (equivalent for the single-function modules the smt tests use; the scripted target matches by name, so a two-function row would kill it; not worth a task). Adding a TsOutcome kind in a scratch copy fails `pnpm typecheck:packages` at both the `never` check and the test's `Record<TsOutcome["k"], ...>` table (reverted). First batch had a harness mistake (zsh did not word-split the test list, so unrun mutants showed rc=1); all `reify.ts` mutants were re-run with real test files.
- Full gate, once, on the rebased tree (clean rebase onto 632a33ff): `pnpm check` exit 1 at the vitest step only: 6984 tests, 3 KNOWN-FAILURE (evaluate-decision.differential) plus 1 unexpected: `packages/drt/test/tsrunner.property.test.ts` "call 0 (exit) gave timeout: expected ['runner'] to include 'timeout'" after 759 sequences, at load average ~30 (115 s test). Rule 10: re-run alone once -> exit 0, 1 passed (121 s, load ~20). The diff touches no drt file. All 86 other steps `ok`. Baseline-only: yes, with that one load flake noted. Suggest a coordinator look at the property test's timeout margin under load (not filed).
- Open: none from the reviewer beyond the notes above (T-RUN-08 owns the no-owner fault; a runner `died` is `failed`, never REFUTED).
- Rebase addendum (main moved to 6af11976 during the review: T-PIPE-05, T-RUN-08 claim, T-TRK-06, touching cli and `vitest.config.ts`): clean rebase, then the full gate again on the final tree (same package): `pnpm check` exit 1 at the vitest step only, 6991 tests, the same 3 KNOWN-FAILURE plus the same 1 unexpected: `tsrunner.property.test.ts` sequence 759 (fixed seed 20261004, `exit` gave `runner` where `timeout` was expected; the 150 ms head-of-queue race of T-RUN-01 "Known, kept", which T-RUN-08 tightens), at load average ~43. Re-run alone: branch exit 0 (121 s, load ~20); a clean main worktree at 6af11976 exit 0 (124 s, load ~40 falling). No drt file is in this diff. All other 86 steps `ok`; `tests/vitest-projects.test.ts` and the seam gate pass on the merged config. Judged a load flake per PROTOCOL 11 rule 10; baseline-only: yes. The coordinator may want T-RUN-08 to widen that property's allowance or make the race deterministic, since it now fails in the full gate under load.

