---
id: T-RUN-01
title: "One total TS runner (openTsRunner): every call resolves to an outcome; runTs and tslToJs are deleted"
phase: RUN
lane: drt
status: done
owner: impl-RUN01
claimed_at: 2026-10-04T17:24Z
size: L
priority: critical-path
depends_on: [T-BUG-01, T-VAL-04, T-OUT-01, T-P4-07, T-PS-17, T-FLOW-09]
human_gate: null
touches:
  - "packages/drt/test/run.test.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/index.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/tsrunner.fixtures.ts"
  - "packages/drt/test/tsrunner.property.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/index.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/smt/test/replay-inputs.test.ts"
  - "packages/translate/test/oracle.test.ts"
kpis: [TSL-S8, TSL-S3]
adrs: [ADR-EL-015, ADR-EL-014]
evidence: []
ccr: null
decision: [D-06, D-10]
findings: [C06.1, C06.2]
fulfils: []
relates: [T-P5-03c]
---

# T-RUN-01 — One total TS runner (openTsRunner): every call resolves to an outcome; runTs and tslToJs are deleted

## Goal

`packages/drt/src/tsrunner.ts` becomes the only module that executes the user's TypeScript. It exposes `openTsRunner(modulePath, { timeoutMs, isolation, loadTimeoutMs })`, and `run(calls)` resolves every call to a `TsOutcome`:

- `returned` / `threw`, with `argsAfter` and `erased` facts;
- `stack`;
- `timeout`;
- `runner`, with cause `load`, `load-timeout`, `not-callable`, `uncloneable` or `died`.

`run` never rejects, and no handler throws. The runner **does not encode**: it returns structured-clone JS values (bigint allowed) plus what the clone erases.

**Migrated callers:**
- DRT's lanes, `runSingle`, `investigate` and `captureNode`;
- `translate/test/oracle.test.ts`;
- SMT replay, with per-call isolation. smt still imports drt here; T-RUN-02 cuts that edge.

**Deleted:** `runTs`, `TsRunRequest`, `TsRunOutcome`, `decodeArgs`, the per-call `WORKER_SOURCE`, `ModuleWorker` as a separate class, and smt's `tslToJs`.

**Proof and regressions.** A table test and a fast-check property test prove totality. T-BUG-01's CLI regression passes **unchanged**, and the DRT `pr` report stays byte-identical.

## Why

- **C06.1.** Two runners behave differently:
  - `runTs` (`drt/src/tsrunner.ts:119–178`) starts a fresh worker per call and encodes in the parent;
  - `ModuleWorker` (`drt/src/run.ts:394–497`, with its own `WORKER_SOURCE` at `:280–355`) pipelines calls, times them from the head of the queue, and detects exotic values, `Error` info and the call-stack `RangeError`.

  SMT replay uses the weaker `runTs`, which caused B1. T-BUG-01 patched it but kept both runners.
- **C06.2.** Replay then turns the tsl-value result back into JS through a second decoder, `tslToJs` (`smt/src/reify.ts:725–746`). That round trip:
  - exists only because `runTs` is shaped for DRT;
  - loses bigint results;
  - rebuilds unions as `{tag, value}` instead of the real object.

  Replay needs JS values and nothing else (D-06 Rationale, "JS values, not tsl-values, at the runner interface").
- **One more bug.** `reify.ts:694` reports a thrown value as `String(run.thrown)`, which prints `[object Object]` for a tsl-value. With JS values, the message is the real one.

## Findings addressed

- **C06.1**, closed fully: one runner and one worker source. `ModuleWorker`'s discipline (head-of-queue timeout, load timeout, restart after a fault, ordered pipelining) moves behind `openTsRunner`.
- **C06.2**, closed fully: `tslToJs` is deleted, and replay evaluates `ensures` on the returned JS value.

## Decision

- **D-06 Decision 1–3.**
  - The one runner is total and JS-valued. Per-call isolation is an option, not a second runner.
  - bigint is **not** an erased fact: it survives the clone, and each consumer judges it (DRT's `captureNode`: no tsl-value form, so `unencodable`; replay: a valid SMT value).
  - Values outside a model become outcomes, never exceptions.
- **D-06 Interface sketch** for `tsrunner.ts`: `TsCall`, `Erased`, `Thrown`, `TsOutcome`, `TsRunnerOptions`, `TsRunner`, `openTsRunner`.
- **D-06 Consequences 1**, as reconciled by **D-10 §3 (B1).** The live crash was fixed by T-BUG-01 in `runTs`. This task deletes `runTs` and keeps T-BUG-01's CLI test unchanged.
  - Replay moves onto `openTsRunner` with `isolation: "per-call"` and still imports drt until T-RUN-02.
  - The `stack` rule change (outside, never confirms) is T-RUN-02's. Here `stack` maps to today's "thrown" confirmation, to keep verdicts unchanged within this task.
- **D-10 §6/§8.** `translate/test/oracle.test.ts` moves after T-OUT-01. `drt/src/run.ts` changes in the order VAL-04 → **RUN-01** → RUN-03.

## Read first

- `.tasks/decisions/D-06-ts-runner-and-replay.md`: Question (the runner table), Decision 1–3, 8, the Interface sketch, Tests "Runner interface" / "Runner property test", Migration path 1.
- `packages/drt/src/tsrunner.ts`, as T-BUG-01 and T-VAL-04 left it.
- `packages/drt/src/run.ts`:
  - `:270–497`: `WORKER_SOURCE`, `WorkerReply`, `RawNodeResult`, `ModuleWorker`;
  - `:581–615`: `captureNode`, which consumes `RawNodeResult`;
  - `:711–731`: `Lane`, `laneWorker`;
  - `:752–830`: `runFunction` (the retry on fresh processes);
  - `:846–852`: `runSingle`;
  - `:881–948`: `investigate`.
- `packages/smt/src/reify.ts:650–723` (`replayOnce`) and `:725–746` (`tslToJs`). `packages/smt/src/index.ts:18` exports `tslToJs`.
- `packages/translate/test/oracle.test.ts:455–480` (`viaRunner`, `compare`).
- `packages/drt/test/tsrunner.test.ts` (all) and `tsrunner.fixtures.ts`.
- `packages/cli/test/analyze-bigint.test.ts` (T-BUG-01): must pass unchanged.

## Deliverables

- **`packages/drt/src/tsrunner.ts`:**
  - The one worker source: `ModuleWorker`'s, with the exotic detector split into `erased` facts (`instance`, `accessor`, `symbol-keys`, `hole`) and bigint no longer among them.
  - The `TsOutcome` union.
  - `openTsRunner`: queue, generations, head-of-queue timer, load timer, restart after a fault, and `isolation: "per-call"`, which recycles the worker after every call.
  - Every `message`/`error`/`exit` handler is total.
  - A structured-clone failure on post becomes `runner: uncloneable`; `process.exit` in the module becomes `runner: died`; a load that exceeds `loadTimeoutMs` becomes `runner: load-timeout`.
  - `runTs`, `TsRunRequest`, `TsRunOutcome`, `decodeArgs` and `encodeThrown` are deleted.
- **`packages/drt/src/run.ts`:**
  - `WORKER_SOURCE`, `WorkerReply`, `RawNodeResult` and `ModuleWorker` are deleted.
  - `Lane.workers` holds `TsRunner`s.
  - `captureNode(fn, c, outcome: TsOutcome, codec)` maps `TsOutcome` exactly as `RawNodeResult` was mapped:
    - `stack` → `{k:"stack"}`;
    - `threw` with an `error` → `{k:"error"}`;
    - `runner: uncloneable` → `unencodable`;
    - other `runner`/`timeout` → `harness`/`timeout`;
    - `erased` facts → violations, with the same message texts as today.
  - `runSingle`, `investigate`'s fresh runs and `runFunction`'s retry take `{ oracle, runner }`.
- **`packages/drt/src/index.ts`:** exports unchanged in shape (`export *`). Confirm that `openTsRunner` and the types are public, since T-RUN-03's probe and T-PIPE-05 use them.
- **`packages/smt/src/reify.ts`:**
  - `replayOnce` opens `openTsRunner(modulePath, { timeoutMs, isolation: "per-call" })` per attempt, runs one call, and closes it in `finally`.
  - The mapping is:
    - `returned` → the JS value;
    - `threw` → `thrown`, with `Thrown.error.message` or `String(value)`;
    - `stack` → thrown, confirming as today (see Decision);
    - `timeout` → `timeout`;
    - `runner` → `error`.
  - `ensures` are evaluated on the returned JS value, and `tslToJs` is deleted.
  - `ReplayEvidence` keeps its shape. `replay.detail` for a throw is now the real message, not `[object Object]`.
- **`packages/smt/src/index.ts`:** the `tslToJs` export is removed.
- **`packages/drt/test/tsrunner.test.ts`:** rewritten at the runner interface (below); every `runTs`/`decodeArgs` test is deleted. **`tsrunner.fixtures.ts`** gains the fixtures the table needs.
- **`packages/drt/test/tsrunner.property.test.ts`** (new): the totality property.
- **`packages/smt/test/reify.test.ts`, `replay-inputs.test.ts`:** assertions on `replay.detail` for throws use the real message. Behaviour is otherwise unchanged; these still spawn workers until T-RUN-02.
- **`packages/translate/test/oracle.test.ts`:** `viaRunner(runTs(…))` becomes `openTsRunner` + `captureNode`-style mapping to the test's `Outcome`, with `codec.decode` for the arguments. The Node side stays behind the real worker (worker isolation, per-call timeout).

## Interface

```ts
// packages/drt/src/tsrunner.ts — the only runner (D-06 sketch)
export interface TsCall { readonly exportName: string; readonly kind: "function" | "constant"; readonly async: boolean; readonly args: readonly unknown[] }
export interface Erased { readonly path: string; readonly what: "instance" | "accessor" | "symbol-keys" | "hole" }
export type Thrown = { readonly k: "error"; readonly error: JsErrorInfo } | { readonly k: "value"; readonly value: unknown }
export type TsOutcome =
  | { readonly k: "returned"; readonly value: unknown; readonly argsAfter: readonly unknown[]; readonly erased: readonly Erased[] }
  | { readonly k: "threw"; readonly thrown: Thrown; readonly argsAfter: readonly unknown[]; readonly erased: readonly Erased[] }
  | { readonly k: "stack" }
  | { readonly k: "timeout"; readonly ms: number }
  | { readonly k: "runner"; readonly cause: "load" | "load-timeout" | "not-callable" | "uncloneable" | "died"; readonly message: string }
export interface TsRunnerOptions { readonly timeoutMs: number; readonly isolation: "per-call" | "per-module"; readonly loadTimeoutMs?: number }
export interface TsRunner {
  /** One outcome per call, in order. Never rejects, never throws; resolves within loadTimeoutMs + n·timeoutMs. */
  run(calls: readonly TsCall[]): Promise<TsOutcome[]>
  readonly restarts: number
  close(): void
}
export function openTsRunner(modulePath: string, options: TsRunnerOptions): TsRunner
// packages/drt/src/run.ts
export function captureNode(fn: DrtFunction, c: DrtCase, outcome: TsOutcome, codec: ValueCodec): NodeCapture
```

## Instructions

1. Claim this task when T-BUG-01, T-VAL-04, T-OUT-01, T-P4-07 and T-PS-17 are `done` (the tracker's "Eligible now" shows it).
2. **Baseline:**
   - `pnpm ts-lean drt --profile pr --jobs 4 --out /tmp/drt0`;
   - `pnpm ts-lean analyze --bench --out /tmp/a0.json`;
   - `pnpm vitest run packages/smt` wall time;
   - `node scripts/drt-mutation.mjs` score.
3. **Write the runner table test** (`tsrunner.test.ts`) against the D-06 interface first. It is red.
4. Move `ModuleWorker`'s worker and queue into `tsrunner.ts` as `openTsRunner`. Add the `load-timeout`/`uncloneable`/`died` paths, and remove bigint from the exotic list.
5. Switch `run.ts` to it, and keep `captureNode`'s outputs identical. Delete `ModuleWorker`, `WORKER_SOURCE` and `RawNodeResult` from `run.ts`.
6. Switch `reify.ts` replay to `openTsRunner` with per-call isolation. Delete `tslToJs` and its export.
7. Switch `translate/test/oracle.test.ts`.
8. Delete `runTs`, `decodeArgs`, `TsRunRequest` and `TsRunOutcome`. `rg -n "runTs|decodeArgs|TsRunOutcome|TsRunRequest|tslToJs|ModuleWorker" packages` → empty.
9. Add the property test.
10. **Verify:**
    - `cmp` the new DRT `pr.json` with the baseline;
    - `cmp` the analyze report with the baseline (differences only in thrown-message detail, which the handoff lists);
    - T-BUG-01's CLI test passes unchanged;
    - the mutation score is unchanged.
11. Run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface** (`packages/drt/test/tsrunner.test.ts`). One table covers every outcome (D-06 "Runner interface"):
  - a number result; a bigint result and a bigint argument (`returned`, no crash); a symbol or function result (`runner: uncloneable`); a class instance (`returned` with `erased: instance`);
  - an accessor (`erased: accessor`); a thrown `Error` (`threw`, `k: error` with ctor, name and message); a thrown primitive; a throw after mutating an argument (`argsAfter` shows it);
  - async return and async throw; stack overflow (`stack`); a hang (`timeout`, and the next call succeeds after the restart);
  - a missing module, a syntax error and a top-level throw (`runner: load`); a load that hangs (`load-timeout`, with an injected 200 ms budget); a non-function export (`not-callable`); `process.exit(3)` in the module (`died`);
  - per-call versus per-module state (a module counter).
- **Also new:** `packages/drt/test/tsrunner.property.test.ts`. fast-check generates random pipelined sequences of those behaviours. Every promise resolves, results come back in order and one per call, and `process.on("uncaughtException")` and `unhandledRejection` never fire. It runs 1000 sequences.
- **Deleted as waste:**
  - every `runTs` test in `tsrunner.test.ts`, including `decodeArgs` and "golden corpus decodable through the same seam". Codec round trips belong to T-VAL-02/03;
  - the `ModuleWorker`-specific assertions, replaced by the table.
- **Kept unchanged (regression guards):**
  - `packages/cli/test/analyze-bigint.test.ts` (T-BUG-01), **byte-for-byte**;
  - the DRT `pr` gate and committed reports;
  - `packages/cli/test/smt-differential.test.ts`;
  - `scripts/drt-mutation.mjs`.

## Acceptance criteria

- [x] `rg -n 'runTs|decodeArgs|TsRunOutcome|TsRunRequest|tslToJs|ModuleWorker|encodeThrown' packages` → no match
- [x] `rg -c 'WORKER_SOURCE' packages/drt/src` → exactly one file (`tsrunner.ts`)
- [x] `pnpm vitest run packages/drt/test/tsrunner.test.ts packages/drt/test/tsrunner.property.test.ts` → every row passes; property 1000 runs, no uncaught exception
- [x] `git diff --exit-code packages/cli/test/analyze-bigint.test.ts` → exit 0, and `pnpm vitest run packages/cli/test/analyze-bigint.test.ts` → pass (REFUTED, `defaulted: ["u"]`)
- [x] `pnpm ts-lean drt --profile pr --jobs 4 --out /tmp/drt1 && cmp /tmp/drt0/pr.json /tmp/drt1/pr.json` → identical
- [x] `node scripts/drt-mutation.mjs` → 100 % detected, same counts as the baseline
- [x] `pnpm vitest run packages/smt packages/translate/test/oracle.test.ts` → green
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **Totality is the whole point.** Every handler body must be wrapped so nothing it calls can throw into the event loop. The property test attaches `uncaughtException` and fails if it fires. T-BUG-01's class of bug must become impossible by construction.
- **Timer discipline.** Keep `ModuleWorker`'s generation counter. A late message from a terminated worker must never settle a newer call.
- **`erased` messages feed report text.** `captureNode` turns them into violation strings, and the DRT report must stay byte-identical, so keep the exact wording ("an instance of X (the model has plain values only)", "an accessor property", "symbol-keyed properties", "an array hole").
- **bigint.** It is no longer an exotic fact. DRT's `captureNode` still reports a bigint value as `unencodable`, because `codec.encodeAt` fails at every tsl-value form. Check that the report text is unchanged.
- **`packages/drt/test/run.test.ts` is shared with T-PIPE-05.** It constructs `ModuleWorker` (`:9`, `:131`, `:243`, `:259`), so this task edits it (in `touches`). T-PIPE-05 later moves that file's corpus section to `packages/cli/test/drt-gate.test.ts`; the edge `T-PIPE-05 depends_on T-RUN-01` orders the two, so migrate the constructions here and leave the corpus section in place for T-PIPE-05.

## Out of scope

- The `ReplayTarget` port, and `stack → outside`: T-RUN-02.
- The differential probe and the Lean side of replay: T-RUN-03.
- Encoding: the runner never encodes; `captureNode` and the probe do.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T20:50Z · impl-RUN01 · claimed → review
- Did: `packages/drt/src/tsrunner.ts` is the one runner (`openTsRunner`, `TsCall/Erased/Thrown/TsOutcome/TsRunnerOptions/TsRunner`; one `WORKER_SOURCE`; queue, generations, head-of-queue timer, load timer, restart after a fault, `per-call` isolation; every handler wrapped; uncloneable arguments, `process.exit` and load hangs become outcomes; pending calls resolve on `close()`). `run.ts`: `WORKER_SOURCE`, `WorkerReply`, `RawNodeResult`, `ModuleWorker` deleted; `Lane.workers` holds `TsRunner`; `captureNode(fn, c, outcome: TsOutcome, codec)` keeps every violation text; `runSingle` takes `{oracle, runner}`. `smt/src/reify.ts`: `replayOnce` opens a per-call `openTsRunner`, evaluates `ensures` on the returned JS value, throws report the real message (`stack` still confirms as a throw, T-RUN-02 moves it); `tslToJs` and its export deleted. `translate/test/oracle.test.ts` goes through `openTsRunner`. `runTs`, `decodeArgs`, `TsRunRequest`, `TsRunOutcome`, `encodeThrown` deleted. Tests: `tsrunner.test.ts` rewritten as the D-06 table (20 rows), `tsrunner.fixtures.ts` extended, new `tsrunner.property.test.ts` (1000 sequences, seed fixed, uncaughtException/unhandledRejection listeners), `run.test.ts` constructions migrated, `reify.test.ts` asserts the real throw message and a bigint result.
- Acceptance:
  - `rg -n 'runTs|decodeArgs|TsRunOutcome|TsRunRequest|tslToJs|ModuleWorker|encodeThrown' packages` -> no match; `rg -c WORKER_SOURCE packages/drt/src` -> one file (tsrunner.ts)
  - `pnpm vitest run packages/drt/test/tsrunner.test.ts` exit 0, 20 passed; `tsrunner.property.test.ts` exit 0, 1 passed (1000 runs, no uncaught exception, 109 s)
  - `git diff --exit-code packages/cli/test/analyze-bigint.test.ts` exit 0; `pnpm vitest run packages/cli/test/analyze-bigint.test.ts packages/cli/test/analyze.test.ts packages/cli/test/smt-differential.test.ts` exit 0, 129 passed
  - `pnpm ts-lean drt --profile pr --jobs 4 --out .tmp/drt1` exit 0 PASS; `cmp` with the baseline `pr.json` identical (and identical to committed `.reports/tsl/drt/pr.json`, and `divergences.json`)
  - `pnpm ts-lean drt --profile nightly --jobs 4` exit 0 PASS; `nightly.json` byte-identical to the committed one
  - `pnpm ts-lean analyze --bench`: report JSON equal to the baseline (no thrown-message differences arise in the bench)
  - `node scripts/drt-mutation.mjs --out .tmp/mutation1.json` exit 0: 290 mutants, killed 234, survived 0, equivalent 8, score 100 %; byte-identical to the baseline run on the same tree
  - `pnpm vitest run packages/smt packages/translate/test/oracle.test.ts` exit 0, 15 files, 180 passed (179 s wall; baseline wall not measured separately)
  - `pnpm vitest run packages/drt` (without the property file) exit 0, 127 passed incl. analyze-bigint
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node .tasks/tracker.mjs` exit 0; `node scripts/check-plan.mjs` exit 0
  - `pnpm check`: not run (diff touches none of scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, tsir schema.ts)
- Tree: see the commit; base eaf5b9e9 (claim commit on 9a168b0b).
- Baseline-only: no full run by the implementer (reviewer's §9 run pending).
- Probes: mutation harness as above (234 killed, 0 survivors); the property test covers 20 behaviours across both isolations.
- Regenerated artifacts: unchanged (pr.json, nightly.json, divergences.json, mutation.json content identical to baseline). The committed `.reports/tsl/drt/mutation.json` is stale before this task (corpus hash and Lean type spelling from T-OUT-01); a fresh run on main writes the same bytes as mine; I did not commit a regeneration (not in `touches`).
- Flakes: none (machine load 35-75 during the work).
- Evidence: .tmp baselines (not committed).
- Deviations: (1) `Erased` gained an optional `detail` (the class name of an `instance`) so the report text stays byte-identical; D-06's sketch had no field for it. (2) A load-time fault (`load-timeout`, or the worker dying before ready) resolves every queued call with that outcome instead of restarting per call, so a run resolves within loadTimeoutMs + n*timeoutMs. (3) `runSingle`'s `fresh` object field renamed `worker` -> `runner`. (4) `stack` replay maps to the `thrown` detail "RangeError: Maximum call stack size exceeded" (was the encoded RangeError message): same verdict. (5) bigint in an argument after the call is no longer listed as a violation text; it is judged by `encodeAt` (no corpus case reaches it).
- Open: stale committed `.reports/tsl/drt/mutation.json` (pre-existing, from T-OUT-01); whoever next regenerates it should commit it. No gap tasks filed.
- Next: T-RUN-02 can build the ReplayTarget port on `openTsRunner`; `stack -> outside` is its change in `reify.ts`.

### 2026-10-04T22:55Z · impl-RUN01 · in-progress → review (round 1 fixes)
- Did: reviewer findings (a)-(e) fixed and pinned. `tsrunner.ts`: `fault()` is a no-op (clears the timer) on an empty queue; `closed` flag: `run()` after `close()` resolves `runner: died` ("the runner was closed") without starting a worker; the worker wraps classification, `errorInfo` and the erased walk in a try/catch so an Error with a throwing name/message getter, a Proxy with throwing traps (thrown, returned, nested, revoked) become `runner: uncloneable` and the worker keeps its state; the erased walk is bounded (ancestor set for cycles, 50000-node budget for DAGs, nine-fact cap inside array loops); `describe()` makes every worker-side message safe. `run.ts`: `captureNode` names bigint positions in the result and in arguments after the call (`bigintPaths`), restoring the old violation text (deviation 5). Tests: 30 table rows in `tsrunner.test.ts` (exotic values, each in a pipelined batch with a counter call before and after, on per-module and per-call), marker-file tests for close, the empty-queue fault, concurrent runs, late exit/throw/rejection; `tsrunner.property.test.ts` gained 21 rows; `run.test.ts` gained 2 captureNode rows.
- Defects found (all reproduced on HEAD 3ed5c8f6 by the new tests before the fix):
  1. Circular return with shared references (`a.self=a; a.pair=[a,a]`) and a 60-level diamond: the erased walk ran 3^64 / 2^60 steps, the call that had RETURNED was reported `timeout` and the worker restarted (state lost). Fixed (ancestors + node budget).
  2. A 3-million-hole sparse array built 3 million erased facts (6 s). Fixed (cap in the array loop).
  3. (c) Throwing name/message getter, thrown or returned Proxy, revoked Proxy: `runner died` ("worker error: ...") and restart. Now `runner uncloneable`, worker kept.
  4. (b) Run after `close()` spawned a worker (marker file written by the module proves the load). Now `died` without a spawn.
  5. (a) NOT reproducible as described on HEAD: in `run()` the sends precede `armTimer()`, which returns on an empty queue, and the ready path likewise; I could not make a timer fire with an empty queue through the public interface. Added the invariant anyway (`fault` no-op on an empty queue; the test calls `fault` on an idle runner, fails without the guard: restarts 1, state lost) plus a public-interface test (uncloneable call, wait 3.6x timeoutMs, counter continues, restarts 0), which passes on HEAD as well. A "re-arm in send()" line was written and removed again: mutation showed it equivalent (run() and the ready path re-arm after the sends).
  6. Known, kept (total but imprecise): an unhandled rejection or timer throw AFTER a call returned kills the worker; if the next queued call is then the head it is reported `died` (the reply and the worker error race on different channels). Pinned as "returned or runner" in the table. A fix needs a per-call started-ack and a retry of unstarted calls; not done here.
- Failing-without-fix evidence: running the new `tsrunner.test.ts` against HEAD's `tsrunner.ts`: 12 failed (close x2, getter/proxy x7, circular, diamond, late reject); property test fails at once (`call 0 (retCircular) gave timeout`); sparse and empty-queue tests fail separately (9.7 s / restarts 1).
- Deviation 5 evidence: old tree = detached worktree at eaf5b9e9 (removed afterwards), new = this tree, same fixture, `captureNode` on 8 bigint cases (bigint param/result, array mutated to hold bigint, bigint pushed, bigint in array result, thrown bigint, thrown object with bigint, object with bigint field). Before the fix the text differed in 2 cases (`arrMutate`, `arrAddBig`): old had an extra violation `$arg0[0]: a bigint value` before `$arg0: argument mutated ...`; new lost it (the position stays in the mutated text but only the first one). Restored by `bigintPaths` in `captureNode`; after it the 8 outputs are byte-identical (`diff` exit 0). Pinned by `run.test.ts` "captureNode: a bigint the call left behind" (fails without it).
- Acceptance (all in this worktree, TMPDIR=.tmp):
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0
  - `node .tasks/tracker.mjs`: validation clean, exit 1 only for "TRACKER.md is stale" (the task is `review`, TRACKER says `claimed`; TRACKER is regenerated on main, not edited here)
  - `pnpm vitest run packages/drt packages/smt packages/translate/test/oracle.test.ts packages/cli/test/analyze-bigint.test.ts` exit 0, 23 files, 349 passed (property: 1000 sequences, seed 20261004, no uncaught exception)
  - `git diff --exit-code packages/cli/test/analyze-bigint.test.ts` exit 0
  - `pnpm ts-lean drt --profile pr --jobs 4 --out .tmp/drt3` exit 0 PASS; `cmp` with baseline `pr.json` and with committed `.reports/tsl/drt/pr.json` identical
  - `pnpm ts-lean drt --profile nightly --jobs 4 --out .tmp/drtn3` (last) exit 0 PASS; `nightly.json` and `divergences.json` byte-identical to the committed files
  - `node scripts/drt-mutation.mjs --out .tmp/mut-r1.json` exit 0: 290 mutants, killed 234, survived 0, equivalent 8; `cmp` identical to the pre-change baseline run (`mutation0.json`, written 20:01 on the unmodified tree), to my earlier run, and to the reviewer's `mut-new.json`; NOT identical to committed `.reports/tsl/drt/mutation.json` (166 diff lines: corpus hash and Lean type spelling, both from T-OUT-01). A separate clean-main run was not repeated (60 min); the 20:01 baseline run on the unmodified tree stands for it.
- tsrunner.ts mutations (tsrunner.test.ts as the killer): swallow a rejection KILLED (6 failing); drop close pending-resolve KILLED; drop call timeout KILLED (6); drop load-timeout KILLED; timeout->stack tag KILLED (6); uncloneable->died tag KILLED; drop fault empty-queue guard KILLED; drop closed guard KILLED; drop closed flag KILLED; drop hostile catch KILLED (7); drop node budget KILLED; drop hole cap KILLED; drop per-call recycle KILLED; drop generation check KILLED; drop postMessage fallback KILLED; drop cycle ancestors: first SURVIVED (budget alone bounded it), then killed after adding the `cycleWithAccessor` row (one fact, not one per lap); re-arm-in-send SURVIVED as equivalent, code removed. 16 killed, 0 survivors.
- Gap task filed (PROTOCOL 6.5): T-RUN-07 regenerate the stale committed `mutation.json` after this merges (added to T-RUN-EXIT `depends_on`). TRACKER needs regenerating on main.
- Baseline-only: no full run by the implementer (reviewer's §9 run pending).
- Deviations: items 1-5 of the previous entry stand; deviation 5 is now closed (text restored, no information lost). New: `Erased` walk is bounded (50000 objects, nine facts per array loop), so a structure with more than 50000 objects reports facts only from its first 50000; `.tasks/epics/RUN/tasks/T-RUN-EXIT-run-exit.md` edited (depends_on) and T-RUN-07 added, outside `touches`, as the tracker requires.
- Open: item 6 above; T-RUN-07.

### 2026-10-04T23:05Z · reviewer-RUN01-r2 · review → in-progress (changes requested, small)
- Verdict: CHANGES REQUESTED. Runner, totality, hostile values, close, cycles, replay and DRT mapping are sound; two items about the new `bigintPaths` text-parity code remain (below). No full `pnpm check` was run (§9.2.5: only on an approve). The branch merges cleanly onto current main (`git merge-tree` clean; main moved to 7d59d9ca/03ea460f by T-TRK-02, T-OUT-02, T-OUT-04, T-BLT-02), so the final tree still needs the rebase and the one full run.
- Acceptance re-run (this worktree, TMPDIR=.tmp, real exit codes):
  - `rg -n 'runTs|decodeArgs|TsRunOutcome|TsRunRequest|tslToJs|ModuleWorker|encodeThrown' packages` exit 1 (no match); `rg -c WORKER_SOURCE packages/drt/src` -> only tsrunner.ts
  - `pnpm vitest run packages/drt packages/smt packages/translate/test/oracle.test.ts packages/cli/test/analyze-bigint.test.ts` exit 0, 23 files, 349 passed (346 s); `pnpm vitest run packages/cli/test/smt-differential.test.ts packages/cli/test/analyze.test.ts` exit 0, 128 passed; `git diff main...HEAD -- packages/cli/test/analyze-bigint.test.ts` empty
  - `pnpm ts-lean drt --profile pr --jobs 4` exit 0 PASS, `pr.json` cmp-identical to committed; `pnpm ts-lean drt --profile nightly --jobs 4` (last) exit 0 PASS, `nightly.json` and `divergences.json` cmp-identical to committed
  - `pnpm ts-lean analyze --bench` exit 0 on this tree and on a clean worktree at the merge base eaf5b9e9: report JSON cmp-identical
  - `node scripts/drt-mutation.mjs` exit 0 (about 50 min under load 20-35): 290 mutants, 234 killed, 0 survived, 8 equivalent, score 100; cmp-identical to the implementer's `mut-r1.json`; differs from the committed `.reports/tsl/drt/mutation.json` only in the corpus hash and the Lean spelling of record types (55 lines of old text with the long names), i.e. the staleness is T-OUT-01's, confirming T-RUN-07 is a real gap
  - `pnpm typecheck:packages` exit 0; `check-front-hygiene.mjs` exit 0; `check-plan.mjs` exit 0; `node .tasks/tracker.mjs` exit 1 only for "TRACKER.md is stale" (no validation error; TRACKER is regenerated on main after the merge)
- Probes at the public interface (hostile values, host `uncaughtException`/`unhandledRejection` listeners that log, every runner closed, watchdog): throw of string/object-with-bigint/null/undefined/symbol/function, throwing `message` getter, Proxy (thrown, returned, in array), bigint/symbol/function/nested function results, circular and 100-level diamond results, 50 MB string, 2M-element array, 5M-hole sparse array, thenable (sync: uncloneable, async: awaited), class instance, Date, sync and async infinite loops (timeout, next call served after restart), never-resolving promise (async: timeout; sync: uncloneable), `process.exit` in a call (died) and in a later timer (call returned, idle worker replaced silently), late timer throw, deep-stack and async-stack overflow (stack), a fake `RangeError("Maximum call stack size exceeded")` (stack), uncloneable argument, load error / syntax error / top-level throw / top-level hang (load-timeout in 602 ms) / top-level `process.exit(5)`, close mid-flight, double close, run after close, concurrent `run` calls, three hangs in one pipeline (3 restarts, 968 ms). Every call resolved to an outcome, in order, on both isolations; the host listeners saw nothing. (My first probe hung because MY OWN `JSON.stringify` of a circular value threw into my listener; not a runner defect.)
- (a) idle-timer kill: NOT reproducible through the public interface; REFUTED. I tried an uncloneable argument as the only queued call (cold start and warm worker), behind a pending head, ahead of ok calls in one batch, from a second concurrent `run`, with timeoutMs 400 and waits of 3x timeoutMs between steps, on both isolations, reading the module counter and `restarts` after each: `restarts` stayed 0 and the counter continued ([1],[2],[3]...). The send-before-arm order in `run()` and the ready path, plus `armTimer` clearing on an empty queue, make it impossible. The `fault()` guard is a harmless invariant; mutation of it survives, and that is correct (equivalent).
- KNOWN race (late unhandled rejection after a call returned), measured: `export const f = () => { Promise.reject(new Error("rej")); return 9 }` in a batch [count, f, count, count]: per-module 59/60 runs `1,9,died,1` and 1/60 `died,9,died,1`; per-call 59/60 `1,9,1,1`, 1/60 `1,died,1,1`. DECISION: accepted, not a blocking defect, because (1) D-06's contract is totality ("never rejects", one outcome per call, in order), which holds; (2) the wrong attribution is always toward `runner: died`, which DRT turns into `harness` (the gate fails, exit 1: loud) and replay into `unconfirmed` (never REFUTED); neither a divergence nor a confirmation can be fabricated, and a real divergence of the innocent neighbour can only be turned into a loud non-verdict, never into a pass; (3) it is the legacy `ModuleWorker` behaviour unchanged (same fault-on-worker-error); (4) the proposed per-call started-ack would NOT fix it: in the measured case the neighbour had already finished and its reply was in flight when the worker error arrived (the worker runs a synchronous batch in one tick), so the loss is of a completed reply, and attributing a background fault to any call is a policy question (D-06 defines no outcome for "a fault belonging to no call"). Changing it needs a D-06 amendment (for example: a leaked fault is reported on the call that created it, or ignored), not an implementation tweak. Recorded here so T-RUN-02/03 can cite it; if the owner wants it closed, open the D-06 amendment first.
- Mutation of new code (sample, `tsrunner.test.ts` / `run.test.ts` as killers, 59 tests resp. file): 35 mutants: 18 killed, 17 survived (the implementer's 16/0 does not reproduce for my set). Equivalent or defensive (no action): drop `fault` empty-queue `clearTimer` (timer already cleared), drop reply-id check (replies are in order), drop depth cap in the tsrunner walk (RangeError is caught as uncloneable), `bigintPaths` accessor skip, exotic-proto walk and hole skip (it walks the parent-side CLONE, which has no accessors or class prototypes, and structuredClone keeps holes). Killed: node budget (huge, check dropped, never counted), ancestors dropped, array-loop cap dropped, facts cap huge, generation check, closed guard, per-call recycle, restart of the rest, restarts counter, load-timeout cause, symbol-keys, hole, instance, missing export, bigintPaths args dropped, bigints not pushed.
- Findings (to fix, then re-review; all small):
  1. Survivors that are observable report text, to pin with tests: (i) `ancestors.delete(v)` removed (a shared object reported once instead of at every path: `[k, k]` with `k` an instance must give two `instance` facts, as the old worker did); (ii) `bigintPaths` Map key (`<key #i>`), Map value (`<value #i>`), Set (`{#i}`) path text; (iii) a bigint left in an UNDECLARED field of the result (the only way the `$` value walk is observable, since encoding fails otherwise); (iv) the nine-facts cap of `bigintPaths` (`out.length > 8`); (v) a plain `Error("Maximum call stack size exceeded")` (not a `RangeError`) must be `threw`, not `stack`; (vi) `run([])` must start no worker (marker file); (vii) a module that exits at top level with three queued calls must give three `died` and `restarts === 1` (deviation 2 pinned).
  2. Deviation 5 is over-claimed as "byte-identical". I diffed the old worker's `exotics` (from eaf5b9e9) against `erased` + `bigintPaths` over 20 shapes x result/thrown/argument. Differences remain, all in exotic combinations, none on the corpus: (A) ORDER: erased facts now precede the bigint lines (old text interleaved them in walk order), e.g. `[1n, , 2n]` was bigint, hole, bigint and is now hole, bigint, bigint; an object `{a: 1n, b: [, 1]}` likewise; (B) EXTRA LINE: a bigint field of a class instance or accessor object is now also named (`$.b: a bigint value` after the `instance of K` line), because the parent walks the clone, which lost the prototype; (C) the nine-fact cap is now per list, not shared. Either make the text exact, or (preferred, since D-06 says the runner does not judge bigint) accept A-C and state them in the handoff as deviation 5b with these examples, and drop the dead branches of `bigintPaths` (accessor skip, exotic-proto skip, hole test), which cannot fire on a clone. Pin A and B in `run.test.ts` so the accepted wording cannot drift unnoticed.
- Gap task and tracker: the `T-RUN-EXIT` `depends_on` edit and the new `T-RUN-07` are acceptable: PROTOCOL 6.5 asks for the new task file and the dependency edge, the validator reports only the stale TRACKER (regenerated on main by the merger, §5 "TRACKER is edited only on main"), `T-RUN-07` is `todo`, touches only the stale `mutation.json`, and no in-flight task touches it. The two files are outside `touches` and say so in the handoff. No objection.
- Baseline-only: not applicable (no full run yet).
- Next: implementer fixes 1 and 2 (tests and a text-only edit in `run.ts`; the runner needs no change), re-runs `vitest run packages/drt packages/smt packages/translate/test/oracle.test.ts packages/cli/test/analyze-bigint.test.ts`, `drt --profile pr` then `nightly` cmp, and sets `review`. The next review repeats §9 steps 1-4 on the new diff, runs the finding-specific mutations, rebases onto main, and runs the full `pnpm check` once.

### 2026-10-04T23:25Z · impl-RUN01 · in-progress → review (round 2 fixes)
- Did: reviewer findings 1 and 2 done; the runner is unchanged. `run.ts`: `bigintPaths` loses its dead branches (exotic-prototype skip, accessor skip, `i in v` hole test: it walks the parent-side structured CLONE, which has none of them) and its comment now says what it is (clone walk, deviation 5b). Tests: `tsrunner.test.ts` + fixtures: a shared instance `[k, k]` gives two `instance` facts; plain `Error("Maximum call stack size exceeded")` is `threw`; `run([])` resolves `[]` and loads nothing (marker file); a module that exits at top level with three queued calls gives three `died` and `restarts === 1`; erased facts of a thrown non-Error value and of an argument the call mutated; at most nine facts per call and the 64-level depth; worker uncaught exception named in the `died` message; a second `run` joining a pending head does not restart the head's clock. `run.test.ts`: `bigintPaths` Map key / Map value / Set path text, a bigint in an undeclared field of the result and of a thrown value, the per-list cap of nine, deviation 5b (A) and (B). Rebased onto main 64164190 (contains 03ea460f).
- Acceptance (this worktree, TMPDIR=.tmp, real exit codes):
  - `pnpm vitest run packages/drt packages/smt packages/translate/test/oracle.test.ts packages/cli/test/analyze-bigint.test.ts` exit 0, 23 files, 362 passed (174 s; the async-stack fixture prints a RangeError trace on stderr, as before)
  - `pnpm ts-lean drt --profile pr --jobs 4 --out .tmp/drt4` exit 0 PASS; `pr.json` cmp-identical to committed `.reports/tsl/drt/pr.json`
  - `pnpm ts-lean drt --profile nightly --jobs 4 --out .tmp/drtn4` (last) exit 0 PASS; `nightly.json` and `divergences.json` cmp-identical to the committed files (the pr-profile `divergences.json` differs from the committed one by design: the committed file is the nightly's)
  - `pnpm typecheck:packages` exit 0 (after fixing a Map element type in the new test); `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node .tasks/tracker.mjs` exit 1 only for "TRACKER.md is stale" (regenerated on main)
  - `pnpm check`: not run (not required; reviewer runs it once)
- Tree: code commit f27fc913 (plus this handoff and a test typing fix in the next commit); base main 64164190.
- Baseline-only: no full run by the implementer.
- Probes: census of 46 mutants of the new code in `tsrunner.ts` and `run.ts` (killers: `tsrunner.test.ts` resp. `run.test.ts -t captureNode`). With the first batch of pins (reviewer items i-vii) 36 killed / 10 survived (the earlier "16 killed, 0 survivors" counted a smaller set and did not reproduce on this one). After the second batch (depth, facts cap, thrown/arg walk, worker error message, head clock): 43 killed, 3 survived, all equivalent or defensive:
  - reply-id check dropped (`head.id !== reply.id`): replies come in order from one worker, a stale generation is already dropped, so an id mismatch cannot occur; defensive.
  - `fault` empty-queue `clearTimer` dropped: the timer that called `fault` has already fired, and `armTimer` clears on an empty queue; the guard itself (`if (queue.length === 0)`) is killed.
  - `armTimer` empty-queue guard dropped: the timer then fires into `fault`, whose empty-queue guard is a no-op; equivalent given `fault`'s guard.
  - Newly killed by the pins: ancestors.delete (two facts), ancestors check, node budget, depth cap (both mutants), facts cap in `erasedIn`, array-loop cap, hole, accessor, symbol keys, any-Error-as-stack, `run([])` guard, load-death restarts counter (`restarts === 1`), `wasIdle` (head clock), thrown-value walk, argument walk, worker `error` event message, `bigintPaths` Map key / Map value / Set text and walks, undeclared-field result walk, thrown path, caps, args, pushes.
  - Already killed: closed guard and flag, per-call recycle, generation check, fault guard and restart counter, restart of the rest, load-timeout cause, died-idle guard, armTimer ready guard, arm after run, ready-path arm, send failure dequeue, postMessage fallback.
- Regenerated artifacts: unchanged (pr.json, nightly.json, divergences.json identical to committed).
- Flakes: none.
- Evidence: .tmp logs (not committed); commit f27fc913.
- Deviations: items 1-4 stand; deviation 5 is replaced by deviation 5b (the earlier "byte-identical" claim was over-claimed and is withdrawn). 5b: the text of the bigint violations is built in the parent from the structured clone (D-06: the runner does not judge bigint), so it differs from the old worker's `exotics` in exotic combinations, none reached by the corpus: (A) order: the erased facts come first, then the bigint lines, instead of walk order, e.g. an argument left as `[1n, , 2n]` used to read bigint, hole, bigint and now reads hole, bigint, bigint (pinned in `run.test.ts`); (B) extra line: a bigint field of a class instance or accessor object is also named, because the clone lost the prototype: `{a: 1, b: 2n}` that was an instance of K now reads `$: an instance of K ...` then `$.b: a bigint value` (pinned); (C) the nine-line cap is per list (erased facts, bigint lines) instead of shared (pinned for the bigint list). Accepted; `pr.json`, `nightly.json` and the 8 bigint probes of round 1 are unaffected. Making the text exact would need the worker to emit bigint positions, i.e. the runner judging bigint; not done.
- Open: D-06 policy question, recorded as the reviewer asked (no runner change): a fault that belongs to no call (an unhandled rejection or timer throw after a call returned) is attributed to the next head call as `runner: died`, and the completed neighbour's reply can be lost in the race. Measured (reviewer, `f = () => { Promise.reject(new Error("rej")); return 9 }`, batch [count, f, count, count]): per-module 59/60 runs gave `1, 9, died, 1` and 1/60 `died, 9, died, 1`; per-call 59/60 `1, 9, 1, 1` and 1/60 `1, died, 1, 1`. The error is always toward `died` (DRT: harness, the gate fails loudly; replay: unconfirmed, never REFUTED), it is the legacy ModuleWorker behaviour, and a per-call started-ack would not fix it (the neighbour's reply was already in flight). It needs a D-06 amendment deciding what a fault with no owning call becomes (reported on the call that created it, or ignored); T-RUN-02/03 may cite this. Also T-RUN-07 (stale `mutation.json`) stands.
- Next: reviewer repeats §9 steps 1-4 on the new diff, runs the finding-specific mutations (script idea: `.tmp/mut.py` is local, not committed), and the one full `pnpm check` on the rebased tree.

### 2026-10-05T00:00Z · reviewer-RUN01-r3 · review → done
- Verdict: APPROVED, merged ff-only. Diff since the round-2 request read against Deliverables / Out of scope / Pitfalls / D-06: the runner is unchanged; `run.ts` `bigintPaths` lost its dead branches (clone walk); new pins in `tsrunner.test.ts`, `tsrunner.fixtures.ts`, `run.test.ts`. Deviation 5b (A order, B extra line for an instance/accessor bigint field, C per-list cap) accepted; A and B are pinned in `run.test.ts` ("deviation 5b (A)", "(B)"). The "byte-identical bigint text" claim is withdrawn in the code comment and in the previous handoff entry; the remaining "byte-identical" in this file refer to `pr.json` / `nightly.json` / `mutation.json` and are true.
- Acceptance re-run on the round-2 tree (before the final rebase onto b6d492d3, which only added T-PIPE-08 test and tracker changes):
  - `pnpm vitest run packages/drt packages/smt packages/translate/test/oracle.test.ts packages/cli/test/analyze-bigint.test.ts` exit 0, 23 files, 362 passed
  - `pnpm ts-lean drt --profile pr --jobs 4` exit 0 PASS, `pr.json` cmp-identical to committed; `pnpm ts-lean drt --profile nightly --jobs 4` (last) exit 0 PASS, `nightly.json` and `divergences.json` cmp-identical to committed
  - earlier in round 2 (runner and corpus unchanged since): `drt-mutation.mjs` exit 0, 290/234/0/8; `analyze --bench` cmp-identical to the merge base; smt-differential + analyze 128 passed
- Mutation census (reviewer's own script, `tsrunner.test.ts` / `run.test.ts -t` killers): 40 mutants run, 36 killed, 4 survived. All seven round-2 observable survivors are now killed (shared instance / ancestors.delete, Map key, Map value, Set path, undeclared-field result walk, bigint cap, plain-Error-as-stack, `run([])`, load-death restarts). Survivors: (1) `fault` empty-queue `clearTimer` dropped, (2) reply-id check dropped, (3) `armTimer` empty-queue guard dropped: all three argued unobservable and I could not build a case (replies are in order per generation; every path that empties the queue goes through `armTimer`, `stop` or `failAll`, which clear the timer; a timer that fires on an empty queue reaches `fault`, whose guard is a no-op; `close()` clears timers). (4) `bigintPaths` depth cap (`depth > 64`) dropped: not pinned (a bigint at nesting depth 65+ is named instead of silently skipped); text-only, non-blocking, noted for whoever next touches `run.ts` (the runner's own 64-level walk is pinned).
- Full gate on the final rebased tree (main b6d492d3 + 6 branch commits): `pnpm check` exit 0 with exactly 3 KNOWN-FAILURE lines (the `evaluate-decision.differential` tests); no unexplained failure; load average 14-17 at the end. baseline-only: yes.
- Open (needs filing by the coordinator per PROTOCOL 6.5; it was only prose in the handoffs): D-06 policy question "a fault that belongs to no call" (an unhandled rejection or timer throw after a call returned is reported as `runner: died` on the next head call, nondeterministically, and the completed neighbour's reply can be lost; always toward `died`: DRT harness, replay unconfirmed). Needs a D-06 amendment (report it on the call that created it, or ignore it) before any code change; candidates T-RUN-02/03. T-RUN-07 (stale `mutation.json`) is already a task file in this merge. TRACKER regenerated on main by the merger.
