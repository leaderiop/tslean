---
id: D-06
title: "Which real-TypeScript runner survives, what is its interface, and how does SMT counterexample replay run on the real TypeScript and the Lean oracle (ADR-EL-015)?"
status: decided
decided_by: fork-D-06 (decision agent, session e0716885)
date: 2026-09-30
epics: [RUN]
adrs: [ADR-EL-002, ADR-EL-014, ADR-EL-015]
reopens: []
human_gate: null
---

# D-06 — One real-TS runner; SMT replay through a port that asks both the real TypeScript and the Lean oracle

## Question

`@ts-lean/drt` has two runners for "call the real TypeScript export":

| | `runTs` (`packages/drt/src/tsrunner.ts:119–178`) | `ModuleWorker` (`packages/drt/src/run.ts:275–470`) |
|---|---|---|
| used by | SMT replay (`smt/src/reify.ts:13, :682`), `translate/test/oracle.test.ts:18` | the DRT run, `runSingle` (confirmation), shrinking |
| worker | fresh `Worker` per call, its own `WORKER_SOURCE` (`:47–93`) | one worker per module, pipelined, its own `WORKER_SOURCE` (`:281–348`) |
| sees | load failure, uncloneable outcome | also call-stack `RangeError`, `Error` info, class instances, accessors, symbol keys, holes, bigint |
| output | tsl-value (`encodeValue` of result **and** post-args) | raw structured clone; `captureNode` encodes it, inside `try` |

`runTs` encodes inside the worker `message` handler, after it has set `settled` and outside any `try` (`:141–166`). If `encodeValue` throws, the throw escapes an event handler. The promise never resolves, and the process dies with an uncaught exception. Replay (T-PS-11) defaults an unconstrained `bigint` parameter to `0n` (`reify.ts:267`). tsl-value/0 has no bigint form (`value.ts:188`, EL-COMP-009 §1). So a counterexample for `f(x: number, u: bigint)` crashes `ts-lean analyze`, which then writes no report. `analyze.ts:464–479` wraps each function in `try`, but that `try` cannot catch a throw from an event handler.

Replay then turns the tsl-value result back into JS with a second decoder, `tslToJs` (`reify.ts:725–746`), because `runTs` is shaped for DRT. The JS → tsl-value → JS round trip exists only because of that shape. It also cannot carry a bigint *input*, even though the SMT encoder and `reify` support bigint parameters (`reify.ts:316–319`).

ADR-EL-015 requires counterexamples to be "replayed on the real TypeScript **and Lean oracle** before they are reported". No code sends a replay to the Lean oracle today.

`smt` imports `@ts-lean/drt` (`smt/package.json`, `reify.ts:13`). ADR-EL-002 ("`translate`, `drt`, and `smt` consume `tsir`; `cli` composes the packages") and `.plan/ARCHITECTURE.md` §3 (`smt → tsir, z3-solver`) do not allow that edge.

The questions the implementer cannot settle alone:
1. Which runner survives.
2. The runner's outcome type.
3. Where the seam between smt and the runner sits, and the package dependency direction.
4. How the Lean oracle takes part in replay: when it runs, when it is skipped, and what a TS/Lean disagreement means for the verdict.
5. What replaces `tslToJs`.
6. The regression test for the crash.

## Constraints

- **ADR-EL-002 / ARCHITECTURE §3.** `smt` consumes `tsir` (and `z3-solver`), and `cli` composes the packages. Restoring this rule needs no human gate. Formalising the `smt → drt` edge would change §3 and would need the owner's sign-off.
- **ADR-EL-014.** DRT compares through `tsl-value/0`. Lean `fail`/divergence is out of model, never a divergence. `-0`, NaN, ±Inf, `undefined` and post-state are preserved.
- **ADR-EL-015.** REFUTED means a counterexample confirmed on the real TypeScript. Replay also runs on the Lean oracle. Z3 is never trusted.
- **Spec 010 §7.** Replay is the only way to REFUTED:
  - A module load failure or an uncloneable outcome is a runner error, never a throw.
  - A throw confirms.
  - Unconfirmed answers carry a reason. An exact counterexample that does not confirm is an encoder bug.
  - Block-and-re-solve interleaves replay with solver calls (`reify.ts:513–560`).
- **Spec 009.** The oracle protocol is one JSON line per request, answered in order. `{ fn, args }` carries tsl-value/0 arguments. bigint, null and function values have no form.
- **Boundaries with other decisions:**
  - D-04 owns the tsl-value/0 codec.
  - D-07 owns the CLI pipeline and the Lean toolchain seam, including building an oracle for a project or a scratch module set.
  - D-08 owns claim-level judgement and how evidence is presented in reports.
- **In-flight `.plan` tasks that touch the same files. These must be `done` before this work starts:**
  - T-P4-07 (claimed): touches `packages/drt/src/run.ts`.
  - T-PS-17 (claimed): touches `packages/smt/src/reify.ts`, `packages/smt/test/**`, `packages/cli/test/smt-differential.test.ts` and `spec/components/010-smt-analyzer.md`.

## Options considered

### Option A — `ModuleWorker` becomes the only runner; smt keeps importing drt

- **What changes:**
  - `ModuleWorker` and its worker move into `tsrunner.ts` with a total outcome type. `runTs` is deleted.
  - `reify.ts` calls the runner directly, and also calls drt's `OracleProcess` and `classify` for the Lean side.
  - ARCHITECTURE §3 is amended to `smt → tsir, z3-solver, drt`.
- **Seam:** none between smt and execution. smt reaches straight into drt's process machinery.
- **Depth:** the runner deepens. smt's replay logic (decoding, requires, confirmation rules, block-and-re-solve) can only be tested by spawning workers, and it would also need an oracle executable path passed in.
- **Cost:** smallest diff.
- **Risk:** keeps an undocumented dependency and turns it into policy. It needs a human gate (§3 change). smt tests stay slow and process-bound. The "which oracle, built where" configuration leaks into smt.

### Option B — one runner in drt; smt owns a `ReplayTarget` port; cli composes the adapter

- **Runner:**
  - `packages/drt/src/tsrunner.ts` becomes the single runner: `ModuleWorker`'s worker, a total outcome type, JS values in and out, and per-call or per-module isolation.
  - `runTs`, `decodeArgs` and the second `WORKER_SOURCE` are deleted.
- **Probe:**
  - drt adds a **differential probe**, the generalisation of `runSingle` (`run.ts:846–852`). It runs one input on the TS runner and the oracle and classifies the pair.
  - DRT confirmation and shrinking use it.
- **Port and adapters:**
  - smt defines the **port** `ReplayTarget`: it replays one function with JS arguments and receives a TS side plus a Lean side.
  - The production adapter is in cli (`cli → drt, smt`): it maps drt's probe to the port.
  - The test adapters live with smt's tests: a scripted table fake and an in-process importer.
  - smt drops `@ts-lean/drt`. `tslToJs` is deleted because the TS side hands back JS values.
- **Seam:** at smt's interface: two adapters in use, so a real seam.
- **Depth:**
  - The runner is deep: every failure mode sits behind a small `run` that always resolves.
  - smt's replay module keeps all of spec 010 §7 behind `replayCounterexample(…, { target })`.
- **Locality:** runner defects, such as the crash, live in one module. Replay rules live in one module.
- **Cost:** moderate. It is one new port type and one small adapter in cli, and analyze already injects replay into `benchEntryVerdict` (`analyze.ts:395`).
- **Risk:** the port's two type definitions (smt's port, drt's probe result) could drift. The cli adapter is the only place they meet, and `tsc` checks it there.

### Option C — cli orchestrates replay; smt only decodes models and judges runs

- **What changes:**
  - smt exposes `reifyInputs` and a pure `judge(run) → confirmed | unconfirmed`.
  - cli runs the TS runner and oracle and drives the fraction-set loop and block-and-re-solve by calling back into smt's solver.
- **Seam:** smt becomes a set of pure helpers. The replay procedure, the most soundness-critical logic in the analyzer, moves to cli, split between smt (judging), cli (loop) and drt (execution).
- **Depth:** shallow. The verdict ladder that D-08 is trying to consolidate gets split across one more module. The loop needs solver access, so cli would call `solveBlocked` directly.
- **Risk:** it reintroduces the "real bugs hide in how pure helpers are called" pattern that this review flags elsewhere.
- **Rejected.**

## Decision

**Option B.**

1. **One runner.** `packages/drt/src/tsrunner.ts` is the only module that executes the user's TypeScript.
   - It hosts `ModuleWorker`'s worker source and queue discipline: head-of-queue timeout, load timeout, restart after a fault, and pipelined calls in order.
   - It exposes a total, JS-valued interface (sketch below).
   - `runTs`, `TsRunRequest`, `TsRunOutcome`, `decodeArgs` and the old per-call `WORKER_SOURCE` are deleted.
   - Per-call isolation is an option, `isolation: "per-call"`, not a second runner.
2. **The runner is total.**
   - `run` never rejects, and its handlers never throw.
   - Every call resolves within `loadTimeoutMs + timeoutMs`.
   - Every failure is an outcome: `runner` (load, not callable, uncloneable, died, load-timeout), `timeout`, or `stack`.
   - The runner **does not encode**. It returns structured-clone JS values plus the facts only the worker can see before the clone erases them: class-instance prototypes, accessors, symbol keys and array holes.
   - bigint is **not** one of those facts. It survives the clone, so each consumer judges it against its own model. For DRT, tsl-value/0 has no bigint. For replay, SMT's domain includes bigint.
   - Encoding into tsl-value belongs to the consumer: DRT's `captureNode` and the probe's oracle request.
3. **Values outside a model become outcomes, never exceptions.**
   - DRT: `captureNode` stays total. Any encode failure becomes `unencodable` or a post-state violation, as it does today (`run.ts:589–608`).
   - The probe: an argument with no tsl-value/0 form makes the Lean side `skipped` with the parameter path and reason. The TS side still runs.
   - Replay: a result or argument carrying erased facts, or a call-stack `RangeError`, is `outside` and never confirms.
4. **smt owns the port `ReplayTarget`, and `replayCounterexample` takes it as a required option (no default).**
   - `smt/package.json` drops `@ts-lean/drt`, and `reify.ts` imports no execution code.
   - `tslToJs` is deleted: the TS side of the port carries the JS result that `evalEnsures` reads.
   - Replay needs **no tsl-value decoder**.
5. **The production adapter is `packages/cli/src/replay-target.ts`.** It wraps drt's differential probe, maps its result onto the port, and is opened once per `analyze` run and closed in `finally`.
6. **Every replay attempt runs on both sides.** That covers every fraction set, every block-and-re-solve round, and exact and havoc tiers alike.
   - Why both, every time: a TS/Lean disagreement at any attempted input is a translator defect, whether or not TS confirms the violation.
   - When the oracle is built:
     - It is built lazily on the first replay of a run, because most functions end BOUNDED with no counterexample.
     - Corpus mode: `lake build tsl-oracle` at the repo root, as `ts-lean drt` does today (`cli/commands/drt.ts:210–219`).
     - `--project` and `--bench` modes: D-07's pipeline builds it for the analyzed program or the bench module set.
   - Explicit overrides are `analyze --oracle <exe>` (also the test seam for a fake oracle) and `--lean-replay auto|off` (default `auto`).
   - The Lean side is `skipped`, with a recorded reason, when:
     - the function has no oracle entry (a translator refusal, with its code);
     - an argument has no tsl-value/0 form (e.g. `u: bigint`);
     - the oracle is unavailable (the toolchain is missing or the build failed, with the build's first error);
     - replay was disabled with `--lean-replay off`.
7. **What a TS/Lean disagreement means.** REFUTED is a claim about the TypeScript program, confirmed on the real TypeScript (ADR-EL-015 table). The Lean side never upgrades or downgrades the verdict; it adds a finding:

   | TS side | Lean side | Replay verdict | Additional finding |
   |---|---|---|---|
   | confirms (violating result, or throw) | `agree` | REFUTED | none; the evidence says the translation reproduces the failure, so the Lean statement of this ensures is false at this input |
   | confirms | `diverge` | REFUTED | **translation divergence**: a translator/model defect, the same class as a DRT divergence |
   | confirms | `outside` (Lean fail/none/timeout/crash) | REFUTED | none (out of model, ADR-EL-014); recorded |
   | confirms | `skipped(reason)` | REFUTED | none; the reason is recorded, and D-08 decides how "TS only" is presented |
   | does not confirm | `diverge` | unconfirmed | **translation divergence** |
   | does not confirm | anything else | unconfirmed | as today (encoder bug or havoc artifact) |
   | `outside` / `failed` | any | unconfirmed | a divergence finding only if Lean diverges from a TS value that was captured |
   | any | `harness` (comparator could not classify, e.g. an ambiguity) | as by TS | **harness finding**, never agreement |

   A translation divergence is never silent. It carries the input in the `tsl-value/0` request form and a `ts-lean drt --only <fn>` replay line. D-08 decides how it gates the report (the recommendation is to fail it like DRT's gate).
8. **Confirmation rules on the TS side:**
   - `threw` confirms (spec 010 §7, unchanged).
   - `stack` (call-stack `RangeError`) is `outside` and does **not** confirm. This is a behaviour change: today `runTs` reports it as a throw and replay confirms it. Stack overflow is excluded by the declared realm assumption "bounded recursion depth".
   - `runner`/`timeout` are `failed` and unconfirmed.
   - Erased facts on the result are `outside` and unconfirmed.

## Rationale

- **Depth.** Every way an execution can go wrong sits behind the runner's small interface. Callers learn one outcome union instead of two runners' quirks. The crash class ("an exception escapes a worker event handler") becomes impossible by construction, and the interface test surface proves it.
- **Seam placement.** The seam goes where the variation is: execution (a worker plus a Lean process, or an in-process or scripted stand-in) varies. The replay rules do not vary. Putting the port in smt keeps spec 010 §7 in one module and makes that module testable without processes. Option A leaves smt untestable without workers. Option C scatters §7.
- **JS values, not tsl-values, at the runner interface.** Replay's domain (bigint inputs, plain JS evaluated by `evalEnsures`) is wider than tsl-value/0. Encoding at the runner forced the JS → tsl → JS round trip, lost bigint, and needed `tslToJs`. Encoding is a consumer's view: DRT encodes for comparison, and the probe encodes for the oracle line.
- **Dependency hygiene.** Removing `smt → drt` restores ADR-EL-002 and ARCHITECTURE §3 at no human-gate cost.
- **ADR-EL-015 compliance, fully.** Lean replay runs on every attempt that can be encoded. Every skip has an explicit, reported reason, and a TS/Lean disagreement surfaces as a translator finding instead of disappearing.

## Interface sketch

```ts
// ---------- packages/drt/src/tsrunner.ts — the only runner ----------
export interface TsCall {
  readonly exportName: string
  readonly kind: "function" | "constant"
  readonly async: boolean
  /** Structured-clone-able JS values (bigint allowed; functions/symbols are not). */
  readonly args: readonly unknown[]
}
/** A fact the structured clone erases, observed in the worker before posting. */
export interface Erased {
  readonly path: string                          // "$", "$<thrown>", "$arg0.items[2]" …
  readonly what: "instance" | "accessor" | "symbol-keys" | "hole"
}
export type Thrown =
  | { readonly k: "error"; readonly error: JsErrorInfo }   // ctor, name, message
  | { readonly k: "value"; readonly value: unknown }
export type TsOutcome =
  | { readonly k: "returned"; readonly value: unknown; readonly argsAfter: readonly unknown[]; readonly erased: readonly Erased[] }
  | { readonly k: "threw"; readonly thrown: Thrown; readonly argsAfter: readonly unknown[]; readonly erased: readonly Erased[] }
  | { readonly k: "stack" }                                                  // engine call-stack RangeError
  | { readonly k: "timeout"; readonly ms: number }
  | { readonly k: "runner"; readonly cause: "load" | "load-timeout" | "not-callable" | "uncloneable" | "died"; readonly message: string }
export interface TsRunnerOptions {
  readonly timeoutMs: number                     // per call, head-of-queue
  readonly isolation: "per-call" | "per-module"  // per-call = fresh module state for every call
  readonly loadTimeoutMs?: number                // default 60000
}
export interface TsRunner {
  /** Resolves with one outcome per call, in order. Never rejects, never throws. */
  run(calls: readonly TsCall[]): Promise<TsOutcome[]>
  readonly restarts: number
  close(): void
}
export function openTsRunner(modulePath: string, options: TsRunnerOptions): TsRunner

// ---------- packages/drt/src/probe.ts — one input on both sides ----------
export interface ProbeEnv {
  readonly ctx: ValueTypeContext
  readonly timeoutMs: number
  /** null: every Lean side is skipped with `reason`. */
  readonly oracle: OracleCommand | { readonly unavailable: string }
}
export type LeanSide =
  | { readonly k: "answered"; readonly answer: LeanAnswer }
  | { readonly k: "skipped"; readonly reason: string }
export interface ProbeRun {
  readonly ts: TsOutcome
  readonly node: NodeCapture          // captureNode(ts): the DRT view (total)
  readonly lean: LeanSide
  readonly verdict: Verdict | null    // classify(node, lean) when lean answered
  readonly request: string | null     // the oracle line (tsl-value/0), when encodable
}
export interface DifferentialProbe {
  /** `args` are JS values; the oracle line is encoded from them per `fn.params`. Never rejects. */
  run(fn: DrtFunction, args: readonly unknown[]): Promise<ProbeRun>
  close(): void
}
export function openDifferentialProbe(env: ProbeEnv, isolation: "per-call" | "per-module"): DifferentialProbe

// ---------- packages/smt/src/replay-target.ts — the port (smt owns it) ----------
export interface ReplayRequest {
  readonly module: TsirModule
  readonly fn: TsirFunction
  readonly modulePath: string          // absolute
  readonly args: readonly unknown[]    // reified JS values, bigint allowed
}
export type TsReplay =
  | { readonly k: "returned"; readonly value: unknown }
  | { readonly k: "threw"; readonly message: string }
  | { readonly k: "outside"; readonly reason: string }   // stack overflow, erased facts on result/args
  | { readonly k: "failed"; readonly reason: string }    // runner cause or timeout
export type LeanReplay =
  | { readonly k: "agree" }
  | { readonly k: "diverge"; readonly kind: string; readonly ts: string; readonly lean: string }
  | { readonly k: "outside"; readonly reason: string }   // Lean fail / none / timeout / crash
  | { readonly k: "harness"; readonly detail: string }   // comparator could not classify
  | { readonly k: "skipped"; readonly reason: string }
export interface ReplayRun { readonly ts: TsReplay; readonly lean: LeanReplay; readonly request: string | null }
export interface ReplayTarget {
  /** Never rejects: every failure is a TsReplay/LeanReplay. */
  replay(request: ReplayRequest): Promise<ReplayRun>
}

// replayCounterexample(modulePath, tsir, fnName, cex, { target, refine?, timeoutMs? })
//   ReplayEvidence gains: lean: LeanReplay (of the confirming or last attempt),
//   and findings: readonly ReplayFinding[] (every attempt's divergence/harness, with its args and request line).
export type ReplayFinding =
  | { readonly k: "translation-divergence"; readonly args: readonly unknown[]; readonly request: string | null; readonly kind: string; readonly ts: string; readonly lean: string }
  | { readonly k: "harness"; readonly args: readonly unknown[]; readonly detail: string }

// ---------- packages/cli/src/replay-target.ts — the production adapter ----------
export function openReplayTarget(options: {
  readonly functions: (fnId: string) => DrtFunction | { readonly refused: string }
  readonly probe: DifferentialProbe
}): ReplayTarget & { close(): void }
```

**Mapping in the cli adapter (TsOutcome → TsReplay):**
- `returned` → `returned(value)` if `erased` is empty, otherwise `outside`. Erased facts on the arguments after the call also count.
- `threw` → `threw(error.message | String(value))`.
- `stack` → `outside("call-stack RangeError: bounded recursion is a realm assumption")`.
- `timeout` and `runner` → `failed`.

**Mapping in the cli adapter (ProbeRun → LeanReplay):**
- `skipped` → `skipped`.
- An `agree` verdict → `agree`.
- A `divergence` verdict → `diverge`.
- An `outside` verdict → `outside`.
- A `harness` verdict → `harness`.

**What D-04 must supply** (the decoder/encoder interface this decision needs):
- `encodeAt(value, type, ctx)`, a total encoder: `{ ok: true, value: TslValue } | { ok: false, path: string, reason: string }`. The probe uses it for request arguments and `captureNode` for captures. No throwing encoder remains on these paths.
- `toJson`/`fromJson` round-trip safe for sentinel-spelled strings. Then the probe writes request lines with plain `toJson`, and `unambiguousJson` (`run.ts:511–531`) goes away.
- `decodeValue(v, type, ctx)`, total over encodable values, for DRT's generated inputs → JS (`nodeCall`, `run.ts:560–567`). Replay itself needs no decoder.

## Consequences for the plan

Tasks the RUN epic must contain, in order. Every task keeps `pnpm check` green.

1. **RUN-01 — One total TS runner, and the `analyze` bigint crash fix.** Critical-path. Depends on T-P4-07 and T-PS-17 being done.
   - Move `ModuleWorker` and its worker into `tsrunner.ts` behind `openTsRunner`. Implement `TsOutcome`. Remove bigint from the worker's exotic list; bigint is judged by consumers.
   - Make every handler total, and add the load-timeout, uncloneable and died paths.
   - Migrate `run.ts` (`laneWorker`, `captureNode`, `runSingle`) and `translate/test/oracle.test.ts` onto `openTsRunner`.
   - Migrate `reify.ts` replay onto `openTsRunner` with `isolation: "per-call"`. This is temporary: it still imports drt, until RUN-02. Evaluate ensures on the returned JS value.
   - Delete `runTs`, `TsRunRequest`, `TsRunOutcome`, `decodeArgs`, the old `WORKER_SOURCE` and `tslToJs`.
   - Write the CLI regression test (below). It must pass in this task and survive RUN-02 to RUN-04 unchanged; RUN-03 extends it only with the expected `lean` field.
   - This task **is** the fix for the report's live bug. No interim `try` patch to `runTs` lands separately, because that would layer a fix onto a module being deleted.
2. **RUN-02 — smt's `ReplayTarget` port; smt drops `@ts-lean/drt`.**
   - Add `smt/src/replay-target.ts`. `replayCounterexample` takes `{ target }` as required.
   - Confirmation rules move onto `TsReplay`, including the `stack → outside` change.
   - Add the two test adapters: `packages/smt/test/support/scripted-target.ts` (a table of runs per args) and `packages/smt/test/support/in-process-target.ts` (dynamic import in the test process; the Lean side is skipped).
   - Migrate `reify.test.ts`, `replay-inputs.test.ts`, `early-return.test.ts`, `precision.test.ts` and `names.test.ts` to the in-process adapter; they stop spawning workers.
   - Add the cli adapter (`packages/cli/src/replay-target.ts`) with TS-only behaviour; its Lean side is `skipped: "lean replay lands in RUN-03"`, which RUN-03 removes.
   - Wire `analyze.ts` (the per-module loop and the bench) to open one target per run and close it in `finally`.
   - Update `.plan/ARCHITECTURE.md` §3 only if it differs after the edge is removed. It doesn't: removal restores it.
3. **RUN-03 — Lean side of replay (corpus mode) and the differential probe.**
   - Add `drt/src/probe.ts`, which generalises `runSingle`. DRT confirmation and shrinking (`investigate`, `run.ts:881–`) use the probe with per-call isolation and a fresh oracle, keeping today's "fresh worker and fresh oracle process" semantics.
   - The cli adapter maps the Lean side.
   - `analyze` gains `--oracle <exe>` and `--lean-replay auto|off`, and builds `tsl-oracle` lazily on first replay in corpus mode.
   - `ReplayEvidence` gains `lean` and `findings`.
   - Report rows carry the Lean side and findings. The format change and version bump (`smt-analyze/3`) are agreed with D-08's CLAIM tasks; this task lands the field, and CLAIM owns presentation and gating.
   - Spec changes: `spec/components/010-smt-analyzer.md` §7 is revised to describe the port, the Lean side, the finding table and `stack` as outside. Spec 009 §7 gains the probe. These need a CCR.
   - Preferably lands after D-04's codec task, so the probe uses plain `toJson`. If it lands first, it uses `unambiguousJson`, and the VAL task lists `packages/drt/src/probe.ts` in its touches and deletes the workaround there.
4. **RUN-04 — Lean replay for `--project` and `--bench`.** Depends on D-07's pipeline task that builds an oracle for an arbitrary program or scratch module set.
   - The oracle build goes through the Lean toolchain seam, once per run.
   - Bench timings exclude the one-time build and record it separately as `oracleBuildMs` in `<out>.timings.json`, so TSL-E5's median stays the replay time.

**Tests:**

- **Runner interface** (`packages/drt/test/tsrunner.test.ts`, rewritten; its `runTs` tests are deleted, not kept). One table covers every outcome:
  - a number result; a bigint result and a bigint argument (`returned`, no crash); a symbol or function result (`runner: uncloneable`); a class instance (`returned` with `erased: instance`);
  - an accessor; a thrown `Error` (with info); a thrown primitive; a throw after mutating an argument (`argsAfter` shows it);
  - async return and async throw; stack overflow; a hang (`timeout`, and the next call succeeds after the restart);
  - a missing module, a syntax error and a top-level throw (`runner: load`); a load that hangs (`load-timeout`, with a small injected budget); a non-function export; `process.exit` in the module (`died`);
  - per-call versus per-module state.
- **Runner property test** (fast-check): for a random pipelined sequence of those behaviours, every promise resolves, results come back in order, and no unhandled rejection or uncaught exception occurs. The test attaches `process.on("uncaughtException")` and fails if it fires.
- **smt replay rules:** tested through `replayCounterexample` with the scripted target. The table covers every row of Decision §7 and §8, plus block-and-re-solve continuing past `outside`/`failed`/unconfirmed havoc attempts, with findings accumulated across attempts.
- **Probe** (`packages/drt/test/probe.test.ts`), using the existing fake/proxy oracle from `run.test.ts`: agree, diverge, outside (Lean `fail`), harness (ambiguity), skipped (no entry), and skipped for an input outside tsl-value/0 (bigint).
- **CLI regression for the crash** (`packages/cli/test/analyze.test.ts`), fixture `packages/cli/test/fixtures/analyze-bigint/` (tsconfig plus `src/m.ts`):

  ```ts
  //@ ensures __result === x + 1
  export function f(x: number, u: bigint): number { return x === 3 ? 0 : x + 1 }
  ```

  - `ts-lean analyze --project <fixture>/tsconfig.json --out <tmp>/a.json` exits 0 and writes the report.
  - Row `f` has verdict REFUTED, `defaulted: ["u"]` and input `x = 3`.
  - From RUN-03 on, the row's `lean` is `skipped` with a reason naming `u` and bigint.
  - Before RUN-01, the process dies with "value of type bigint is outside the model" and writes no report.
- **CLI Lean-side tests** (RUN-03): `analyze --oracle <fake>`, a scripted oracle that answers a wrong result, produces a translation-divergence finding. Against the real `tsl-oracle` on a corpus fixture with a false ensures, `lean: agree`.
- **Tests deleted as waste:**
  - `tsrunner.test.ts`'s `decodeArgs` / "golden corpus decodable through the same seam" cases. Codec round-trip coverage belongs to D-04's tests.
  - The worker-spawning variants of smt replay tests. Their behaviour is now covered at the port.

**Spec / ADR / CCR impact:**
- Spec 010 §7 (replay: the port, the Lean side, the finding table, `stack` → outside) and spec 009 §7 (the probe) are revised under one CCR in RUN-03. RUN-02 cites the same CCR if it lands a text change for `stack`.
- No ADR change: ADR-EL-015 is implemented, not altered, and ADR-EL-002 is restored.

## Migration path

1. **RUN-01:**
   - Extract `openTsRunner` from `ModuleWorker` with the total outcome type. `run.ts` calls it; DRT reports stay byte-identical on the `pr` profile, as checked by `pnpm ts-lean drt --profile pr`, whose report digest is unchanged.
   - Switch replay to it. The smt tests still pass: they run real workers until RUN-02.
   - Delete `runTs` and `tslToJs`. Add the bigint CLI regression test.
2. **RUN-02:**
   - Add the port and make `replayCounterexample` require `target`.
   - Add the cli adapter (TS only) and wire analyze.
   - Move the smt tests to the in-process and scripted adapters. Remove `@ts-lean/drt` from `smt/package.json`, and `pnpm install --offline` refreshes the lockfile.
   - `smt-analyze/2` reports stay byte-identical, apart from the `stack` rule, which no corpus function hits. Check with the existing determinism check and the smt-differential test.
3. **RUN-03:**
   - Add the probe, and switch DRT's confirmation to it; DRT reports stay byte-identical.
   - Add the Lean side to the adapter, lazy oracle build, flags, evidence, report fields (with the CLAIM task) and spec text.
4. **RUN-04:** add the project and bench oracle builds through D-07's pipeline.

## Verification

- The report's bigint reproduction (a function with an unused `bigint` parameter and a false ensures) goes from "crash, no report" to REFUTED with a written report. This is the CLI regression test.
- `grep -rn "runTs\|tslToJs\|decodeArgs\|TsRunOutcome" packages` returns nothing. `packages/smt/package.json` lists no `@ts-lean/drt`. `grep -rn "@ts-lean/drt" packages/smt` returns nothing.
- The runner property test passes 1000 generated sequences with no uncaught exception.
- DRT `pr` and nightly reports are unchanged by RUN-01 and RUN-03, byte-identical apart from any fields CLAIM adds deliberately.
- SMT test time drops: smt unit tests no longer spawn workers. Record before/after wall time of `pnpm vitest run packages/smt` in the RUN-02 handoff.
- ADR-EL-015 audit: every REFUTED row in the analyze report of `fixtures/apps` carries a Lean side that is `agree`, `diverge`, `outside`, `harness` or `skipped` with a reason. None is missing.

## Open risks

- **Oracle build cost in analyze.** `lake build tsl-oracle` takes minutes cold. Mitigations:
  - It is lazy: built only if some counterexample reaches replay.
  - It is cached through D-07's pipeline, keyed by content hash.
  - `--lean-replay off` exists for environments without Lean, and every row then says so.
- **The fake oracle and the real oracle drift.** Mitigation: RUN-03 keeps one real-oracle end-to-end test, reusing the `tsl-oracle` build that `run.test.ts` already pays for in `beforeAll`.
- **The `stack → outside` rule changes a verdict class.** A counterexample that only confirms through a stack overflow becomes unconfirmed. This follows the declared realm assumption. The bench's four scalar classes don't recurse, and the CCR states the change.
- **Structured clone and replay values.** Replay evaluates ensures on the clone, not the live object. The old path went through tsl-value and lost more, so this is strictly more faithful. The `erased` facts cover what the clone drops.
- **Port type duplication** (smt's `TsReplay`/`LeanReplay` next to drt's `TsOutcome`/`ProbeRun`). Mitigations:
  - The duplication is deliberate: the consumer owns its port.
  - The cli adapter is the single mapping and is type-checked.
  - An adapter test covers every `TsOutcome` and `Verdict` variant, with a `satisfies never` exhaustiveness check.
- **Sequencing.** T-P4-07 and T-PS-17 are claimed and touch `run.ts`, `reify.ts` and the smt tests. RUN-01 cannot be claimed until both are `done`; the RUN task files list them in `depends_on` as external `.plan` ids.

## Amendment A1 (T-RUN-08, 2026-10-05): a fault that belongs to no call

D-06 Decisions 1 to 3 stand unchanged: the outcome union keeps its five tags, `run` is total and ordered. A1 fills the case Decision 2 left silent. Status stays `decided`. It is a clarification plus one additive method on `TsRunner`, so it is not a superseding record (PROTOCOL section 10, D-01): no consumer's `switch` over `TsOutcome` changes.

### Evidence (C06.8)
`leaky = () => { Promise.reject(new Error("rej")); return 9 }`, batch `[countCall, leaky, countCall, countCall]`, 200 runs each, on the runner as T-RUN-01 left it:

| isolation | correct | wrong |
|---|---|---|
| per-module | 0 of 200 | 176 gave `1,9,died,1`; 19 `died,9,died,1`; 4 `died,died,1,2`; 1 `1,died,1,2` |
| per-call | 169 of 200 | 21 gave `1,died,1,1`; 7 `died,9,1,1`; 3 `died,died,1,1` |

(The T-RUN-01 reviewer saw 59 of 60 and 1 of 60: the rate depends on load and on the isolation. Per-module on this machine lost on every run.) The cause: the worker thread dies on the unhandled rejection, the parent sees it on the `error` event, a different channel from the replies, and `fault()` gives it to whichever call is at the head of the queue by arrival time. The neighbour's finished reply can be in flight and is dropped with the worker. A per-call "started" acknowledgement does not help: the neighbour had started and finished.

### Decision: option C (in-band faults), surfaced as option A's event
1. **The worker survives a fault with no owner.** `unhandledRejection` and `uncaughtException` handlers inside the worker post `{ fault: <message> }` on the same `message` channel as the replies and the worker keeps running. A rejection or a timer throw changes no state the runner owns, and module state is the user's (per-module isolation already means "calls share state").
2. **A fault is never a call outcome.** It does not settle the head call, does not become `died`, does not restart the worker. It is appended to `TsRunner.faults(): readonly { message, afterCall }[]`, where `afterCall` is the id of the last call settled before the fault (-1 if none). Because replies and faults share one ordered channel, the position of a fault among the replies is deterministic; the parent never compares an `error` event with a message by arrival time.
3. **One macrotask before each reply.** The worker yields one `setImmediate` before posting a reply. Node reports a rejection after the microtask queue drains, so a rejection raised by a call (synchronously or in its microtasks) is posted before that call's reply, in both isolations. This is what makes per-call deterministic: the parent recycles the worker at the reply, and without the yield the fault would race the termination. Cost: one macrotask per call.
4. **What stays `runner: died`:** a death the handlers cannot see, for the call running at that moment: `process.exit` (in a call, at top level, or from a later timer that fires while a call runs), out of memory, a native crash, and the worker being terminated. This is the only exception to the invariant below, and it is the honest one: the call really was running when the worker died. A death with an empty queue stays a silent replacement.
5. **A call that never settles is a `timeout`, whatever else is going on.** An async call whose promise never resolves while an unrelated timer throws used to be reported `died`; it is now `timeout` (and the exception is a fault). It is the call's own behaviour that decides this outcome.
6. **Bounds.** The worker posts at most 64 faults, each message at most 500 characters; the parent keeps the first 1000. `run` still resolves within `loadTimeoutMs + n * timeoutMs`; nothing waits for a fault. In `per-call` isolation the parent terminates the worker when a call's reply arrives. The worker may run the next pipelined call speculatively until `terminate()` lands (T-RUN-01 design, unchanged); its replies and faults belong to a stale generation and are dropped. So a fault raised after the reply (a timer) is not observable; it cannot affect any call, and the module state it could have corrupted is discarded.

7. **The worker's own machinery is immune to the module's globals.** `setImmediate`, `Promise`, `postMessage` and `process.on` are captured once at worker start, before the module is imported; a call that patches or deletes them (a fake-timer library) cannot change its own outcome. The two handlers are re-installed after every call and after the import, so a call that runs `process.removeAllListeners("unhandledRejection")` and then rejects still yields a fault.

### Limits (stated, not hidden)
- A fault is detected only while the handlers are installed. User code that removes them (`process.removeAllListeners`) in a later turn of the event loop, between two re-installation points, and then rejects, turns that rejection into the worker's death: `runner: died` for whichever call is running then. (Removal and rejection inside one call are covered.) That is a call killed by a worker death, the one exception of the invariant, not a fabricated verdict.
- A native crash, `process.exit` and out of memory are not faults (item 4).
- Replies are not delayed for macrotasks other than the single `setImmediate`: a rejection raised by a later turn of the event loop (a timer) is positioned wherever it lands, so `afterCall` of a timer fault depends on timing; its outcome effect does not.

### Behaviour change recorded for the consumers
A module whose function leaves an unhandled rejection used to fail the DRT gate sometimes, as `harness` (the worker died and the next call got `runner: died`, depending on scheduling). It now passes silently: the runner records the fault and DRT does not read it. EL-COMP-009 does not list an unhandled rejection among the observations (section 8.3), so the spec does not require a failure. Whether DRT reports it, as a section 8.3 style observation (needs a CCR) or as a warning, is T-RUN-03's decision.

### Invariant
For any batch, the outcome of call i depends only on call i's own behaviour (and, under `per-module`, on the state earlier calls left in the module, which is the module's contract), except when the worker dies while call i runs (then `runner: died` for i). A fault with no owner is reported once, out of band, and never as a call outcome.

### Why the other options lose
- **(B) retry of unstarted calls:** does not repair the measured loss (a completed reply in flight), needs a started acknowledgement per call, and re-running anything risks doubling the user's side effects. Rejected.
- **(A) with a separate channel (the `error` event) and an ownership proof:** two channels cannot be ordered without a sequence number carried on the reply channel; once the fault itself travels on that channel (C), ownership is decided by position and the separate proof is unnecessary. Rejected as stated, kept as the surfacing (`faults()`).
- **Attribute the fault to the call that was running (or to the call that created it):** not decidable. An uncaught exception raised while an async call awaits may come from that call, from an earlier call's timer, or from a library; the runner cannot tell. Any attribution would make an innocent call's outcome depend on a neighbour. The faults list names the position (`afterCall`) so a consumer can still correlate.

### Soundness
A no-owner fault can no longer turn a real result into `died`, so it can neither hide a real divergence behind a harness error nor, in replay, drop a counterexample that the real TypeScript confirms. It cannot fabricate a verdict: it creates no `returned` or `threw` value and no `timeout` the call did not earn. The one change toward a verdict is item 5: a call that never resolves was `died` (DRT `harness`, replay `unconfirmed`) when an unrelated exception was raised during it, and is `timeout` now; DRT's `timeout` against a Lean answer is a divergence (`compare.ts`, `timeout/ok`), which is correct because the call really did not finish; replay treats `timeout` as `failed`, unconfirmed.

### Consumers
`captureNode` (`runner` to `harness`) and the replay adapter (`runner`/`timeout` to `failed`) need no change: they see fewer `died` outcomes and a new method they may ignore. DRT and replay do not read `faults()` in this change (T-RUN-03 owns what replay reports with it). Test doubles of `TsRunner` need a `faults()` method.

### Per-call budget (added with the property-test fix)
`TsCall` gains an optional `timeoutMs`: this call's budget in place of `TsRunnerOptions.timeoutMs`, measured the same way (from the moment it is the head). Additive; no consumer changes. It exists so a test (or a consumer that knows a call is cheap) need not tie a short global budget to wall-clock neighbours: the runner property test gives only the rows that must time out (they never complete) a 150 ms budget and everything else 120 s, so its outcomes no longer depend on machine load. Before, a 150 ms global budget plus a 5 s load budget made sequence 759 of seed 20261004 fail at load 30 to 43 in the full gate.

### Property test
The runner property test gains the leaky behaviours and expects `returned` for them and for every neighbour; the previous "returned or runner" allowance for the late-rejection row is deleted. It draws 1000 sequences as four concurrent streams of 250 from four seeds (20261004 to 20261007), not the original single stream of 1000. Every run is raced against a 30 s watchdog and `endOnFailure` is set, so a runner that loses a reply fails an assertion naming the sequence instead of hanging the suite.
