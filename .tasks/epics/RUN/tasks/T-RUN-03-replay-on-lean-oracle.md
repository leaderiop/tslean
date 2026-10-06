---
id: T-RUN-03
title: "Replay on the real TS and the Lean oracle: the differential probe, --oracle and --lean-replay, and translation-divergence findings"
phase: RUN
lane: drt
status: done
owner: impl-T-RUN-03
claimed_at: 2026-10-05T10:28Z
size: L
priority: critical-path
depends_on: [T-RUN-02, T-RUN-08, T-PIPE-05, T-VAL-05, T-CLAIM-01, T-P4-07, T-PS-17]
human_gate: null
touches:
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/index.ts"
  - "packages/drt/test/probe.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/replay-target.test.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/analyze-bigint.test.ts"
  - "packages/cli/test/fixtures/analyze-lean-replay/**"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/replay-target.ts"
  - "packages/smt/test/replay-rules.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/009-drt-encoding.md"
  - "docs/cli.md"
  # scope amendments (PROTOCOL 6.3), see the handoff: the probe needs DrtFunction.paramNames and a "fault" kind,
  # the oracle process needs an `error` handler (ambient types), the scripted/in-process targets carry faults.
  # vitest.config.ts: two SPAWNING_TESTS lines (rule (d)); added by the reviewer once T-FLOW-19 (which held it) was merged (PROTOCOL 6.3).
  - "vitest.config.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/fixtures/analyze-faults/**"
  - "packages/smt/test/support/scripted-target.ts"
  - "packages/smt/test/support/in-process-target.ts"
  - "packages/smt/test/reify.test.ts"
  # review F1 (the settle: the runner waits for pending timers before a worker ends) and the review gaps (PROTOCOL 6.3):
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/tsrunner.fixtures.ts"
  - "packages/cli/src/commands/drt.ts"
  - "fixtures/README.md"
kpis: [TSL-S8, TSL-S3]
adrs: [ADR-EL-015, ADR-EL-014]
evidence: []
ccr: CCR-EL-198
decision: [D-06, D-08, D-10]
findings: [C06.3]
fulfils: []
relates: [T-PS-07, T-RUN-08, T-CLAIM-03]
---

# T-RUN-03 — Replay on the real TS and the Lean oracle: the differential probe, --oracle and --lean-replay, and translation-divergence findings

## Goal

**The probe.** `packages/drt/src/probe.ts` runs one input on the TS runner and on the Lean oracle, and classifies the pair. It is the generalisation of `runSingle`. DRT's confirmation, shrinking and time-sensitive retries use it, with per-call isolation and a fresh oracle process, and the DRT reports stay byte-identical.

**Both sides in analyze.** `ts-lean analyze` asks both sides on **every** replay attempt: every fraction set, every block-and-re-solve round, exact and havoc alike. The production adapter maps the probe's Lean side onto `LeanReplay`.

**Oracle build and flags.**
- In corpus mode `tsl-oracle` is built lazily, on the first replay of a run, through the pipeline's `buildOracle` on the toolchain port.
- `--oracle <exe>` overrides the oracle, which is also the test seam.
- `--lean-replay auto|off` controls replay (default `auto`).
- Every skip records its reason: no oracle entry (with the translator's refusal), an argument with no tsl-value form (for example `u: bigint`), the oracle unavailable (with the build's first error), or disabled.

**Evidence and findings.**
- `ReplayEvidence` gains `lean`, from the confirming or last attempt, and `findings`, from every attempt.
- A TS/Lean disagreement is a **translation-divergence finding**. It never changes the verdict, and it carries the tsl-value request line and a `ts-lean drt --only <fn>` replay command.

**Report format.** `smt-analyze/3` is the one bump (D-10 §8). It carries the Lean side and the findings per row, plus `modules: [{path, tsirHash}]` from `moduleHash`.

**Runner faults surface (D-06 A1; filed 2026-10-05).** T-RUN-08 made a fault with no owning call (an unhandled rejection or an uncaught timer exception in the user's module) out of band: `TsRunner.faults()` = `{message, afterCall}[]`, never a call outcome. Nothing reads it yet. This task makes both consumers read it:
- **DRT: a `fault` observation (decided, below).** A module whose run left a fault fails the gate as a divergence of kind `fault`, with the reason text. Spec 009 §8.3 gains it.
- **Replay: faults are recorded and printed.** A replay whose run produced a fault carries it in the evidence, the report row and stdout, and is never reported as a clean confirmation.

**Specs.** Spec 010 §7 and spec 009 §7 and §8.3 are revised (one CCR, CCR-EL-198, reserved in the plan commit that added this deliverable).

## Why

- **C06.3.** ADR-EL-015: "Counterexamples are replayed on the real TypeScript and Lean oracle before they are reported."
  - No code sends a replay to the Lean oracle today (`reify.ts:682` calls only the TS runner).
  - A TS/Lean disagreement at an attempted input is a translator or model defect of the same class as a DRT divergence. Today it disappears silently, whether or not the TS side confirms the violation (D-06 Decision 6, "Why both, every time").

## Findings addressed

- **C06.8**, the surfacing half (T-RUN-08 closed the attribution half): the new `faults` consumers below. It is listed in `relates` only, because T-RUN-08 owns the finding.
- **C06.3**, the corpus-mode half: both sides on every attempt, explicit skip reasons, findings, flags and report fields. T-RUN-04 closes the `--project`/`--bench` oracle build.

## Decision

- **D-06 Decision 6.** Every attempt runs on both sides, and the oracle is built lazily. In corpus mode that is `lake build tsl-oracle` at the repo root, through D-07's `buildOracle` (T-PIPE-05). The flags are `--oracle`/`--lean-replay`, and the skip reasons are the four listed above.
- **D-06 Decision 7, binding.** The TS/Lean table:

  | TS side | Lean side | Verdict | Finding |
  |---|---|---|---|
  | confirms | `agree` | REFUTED | none |
  | confirms | `diverge` | REFUTED | translation divergence |
  | confirms | `outside` | REFUTED | none (recorded) |
  | confirms | `skipped` | REFUTED | none (reason recorded) |
  | does not confirm | `diverge` | unconfirmed | translation divergence |
  | does not confirm | anything else | unconfirmed | as today |
  | `outside` / `failed` | any | unconfirmed | a divergence only when Lean diverges from a captured TS value |
  | any | `harness` | as by TS | harness finding, never agreement |

- **D-06 Interface sketch.** `probe.ts` (`ProbeEnv`, `LeanSide`, `ProbeRun`, `DifferentialProbe`, `openDifferentialProbe`), `ReplayFinding`, and the cli adapter mapping `ProbeRun → LeanReplay`.
  - `ProbeEnv.ctx` becomes `codec: ValueCodec` after T-VAL-04.
  - Request arguments are encoded with `codec.encodeAt` and written with plain `toJson`, since after T-VAL-05 no workaround exists (D-10 §8).
- **D-06 Amendment A1, last paragraph (binding input).** A1 left to this task whether DRT reports a fault "as a section 8.3 style observation (needs a CCR) or as a warning". **Decision: an observation, with a CCR. Decision rule:** *a runner fault is surfaced as a gate-failing DRT observation, not a warning, because (1) the gate's pass means "no divergence observed", and a fault is module behaviour the Lean model has no counterpart for (the model has no stray asynchronous exception), the same class as every §8.3 observation (own extra field, class instance, mutated argument); a warning would let such a module pass while it differs from its translation; (2) a miss here is a missed divergence, the `critical-path` harm D-01 defines; (3) before T-RUN-08 the same module failed the gate (as `harness`, by scheduling accident), so the observation restores the failure deterministically and with a reason, and no module that passed deterministically starts failing; (4) the reversal cost is low (a one-line severity change in `describeFault`) while a silent pass cannot be recovered after a release. A warning would be right only if faults could arise from the harness itself; A1 items 1 to 7 make the runner's own machinery immune, so they cannot.* **No human gate:** the decision is within the plan's authority (a CCR-reviewed spec revision, like every other §8.3 entry); `human_gate` stays `null`. If the owner wants a warning instead, it is the severity change above plus a CCR amendment.
- **Replay rule.** Faults never change a replay verdict (a confirmed counterexample is still true) but are never silent: *a replay whose run produced faults is reported together with them wherever the replay is reported*. Gating on them is D-08's (T-CLAIM-03), which reads the new row field.
- **D-08.** `claims` owns how a translation divergence gates a report. This task lands the fields; T-CLAIM-03/05 judge them. Level words are unchanged here.
- **D-10 §8.** The single `smt-analyze/3` bump happens here, with module hashes; that is why this task depends on T-CLAIM-01 for `moduleHash`. T-CLAIM-03 changes no format.

## Read first

- `.tasks/decisions/D-06-ts-runner-and-replay.md`: Decision 6–7, the Interface sketch (probe, ReplayFinding, cli adapter mapping), Tests "Probe" and "CLI Lean-side tests", Migration path 3, Open risks.
- `.tasks/decisions/D-06-ts-runner-and-replay.md` Amendment A1 (`:391`): `TsRunner.faults()`, the ordering and bounds (items 2, 3, 6), the Limits, and the closing "Behaviour change recorded for the consumers"; `packages/drt/src/tsrunner.ts#faults`.
- `.tasks/decisions/D-08-claim-levels.md`: `ReplayOutcome` and the `smt-analyze/3` row in its report table. That is where these fields go next.
- `packages/drt/src/run.ts`, as T-RUN-01 and T-PIPE-05 left it: `OracleProcess` (`:157`), `syncProbe`, `runSingle`, `investigate`, `runFunction`'s retry, `describeNode`/`describeLean`.
- `packages/drt/src/compare.ts`: `classify`, `parseLeanLine`.
- `packages/cli/src/pipeline/drt-corpus.ts` (T-PIPE-05): `corpusFunctions`, `buildOracle(tc, root)`.
- `packages/cli/src/replay-target.ts` and `packages/smt/src/replay-target.ts` (T-RUN-02).
- `packages/cli/src/commands/analyze.ts`: the args, `runAnalyze`, `rowJson`, the summary and stdout.
- `packages/tsir/src/canonical.ts#moduleHash` (T-CLAIM-01).
- `packages/cli/test/analyze-bigint.test.ts` (T-BUG-01); the fake/proxy oracle in `packages/cli/test/drt-gate.test.ts` (moved there by T-PIPE-05 from `drt/test/run.test.ts:141–230, :300–360`).
  **The proxy tests moved.** Since T-PIPE-05 (b8f19e7f) the real-oracle sections (the mutating proxy, `rerunMinimal`, T-P4-12) live in `packages/cli/test/drt-gate.test.ts`; `packages/drt/test/run.test.ts` no longer imports `runSingle`. Find them with `rg -n 'runSingle|rerunMinimal' packages/*/test` before deleting or rewriting.
- `spec/components/010-smt-analyzer.md` §7; `spec/components/009-drt-encoding.md` §7.

## Deliverables

- **`packages/drt/src/probe.ts`** (new): `openDifferentialProbe(env, isolation)`. For each call it:
  - encodes the request from the JS args with `codec.encodeAt` per `fn.params`. A failure makes the Lean side `skipped: "argument <name> (<path>): <reason>"`, and the TS side still runs;
  - skips the Lean side with the refusal reason when `fn.refused !== null`;
  - runs the TS side on an `openTsRunner` (T-RUN-01) and the Lean side on an `OracleProcess`;
  - builds `node = captureNode(...)`, then `verdict = classify(node, lean, sig, types)` when Lean answered.

  It never rejects.
- **`packages/drt/src/run.ts`:** `runSingle` is replaced by the probe. `investigate` (confirm, shrink, final re-run) and `runFunction`'s time-sensitive retry open a probe with `isolation: "per-call"` and a fresh oracle process, the same semantics as today. The DRT reports are byte-identical.
- **`packages/drt/src/index.ts`:** exports `probe.ts`.
- **`packages/smt/src/replay-target.ts`:** adds `ReplayFinding`.
- **`packages/smt/src/reify.ts`:**
  - Every attempt records `run.lean` and appends findings per the Decision 7 table.
  - `ReplayEvidence` gains `lean: LeanReplay` (confirming or last attempt) and `findings: readonly ReplayFinding[]` (all attempts, in order), plus the request line of the reported attempt.
  - The verdict logic is unchanged: the Lean side never upgrades or downgrades.
- **`packages/cli/src/replay-target.ts`:**
  - `openReplayTarget({ timeoutMs, functions, oracle })` wraps `openDifferentialProbe`.
  - Its Lean side is mapped: `skipped` → `skipped`; an `agree` verdict → `agree`; `divergence` → `diverge` (kind, `describeNode`, `describeLean`); `outside` → `outside`; `harness` → `harness`.
  - `oracle` is resolved **lazily**: the first `replay` call triggers `buildOracle(tc, root)` unless `--oracle` was given. A build failure makes every Lean side `skipped: "oracle unavailable: <first build error>"`.
  - The T-RUN-02 placeholder skip is removed.
- **`packages/cli/src/commands/analyze.ts`:**
  - `--oracle <exe>` and `--lean-replay auto|off`, parsed and described in `ANALYZE_HELP`.
  - In corpus mode the adapter is given `corpusFunctions` for the analyzed modules and the lazy oracle. In `--project`/`--bench` mode the Lean side is `skipped: "project/bench oracle build: T-RUN-04"` until T-RUN-04 replaces it.
  - The report is `smt-analyze/3` and **conforms to T-CLAIM-01's `AnalyzeReportView` / `AnalyzeRowView`** (`packages/cli/src/claims.ts`), the contract `claimInvariants` checks. See the next bullet for the field list.
  - The report stays byte-identical across runs (no timestamps; oracle build time goes to the timings file).
- **The `smt-analyze/3` contract**, with exact names and shapes:
  - **Report fields:**
    - `reportVersion: "smt-analyze/3"`;
    - `modules: [{ path, tsirHash }]`: one per analyzed module, `tsirHash = moduleHash(m)` (64 lower-case hex), sorted by `path`, unique;
    - `summary.{functions, refuted, unconfirmed, bounded, unknown}`: the per-function counts, names and meanings unchanged from `smt-analyze/2`;
    - `functions`: the rows.
  - **Row fields** (`AnalyzeRowView`), in the existing key order: `module, fn, verdict, depth?, query?, reason?, input?, defaulted?, result?`.
    - A REFUTED row carries `input` and `result` (the replay record, T-PS-20).
    - An `unconfirmed` row carries `reason`.
    - A BOUNDED row carries `depth` and neither `input` nor `result`.
    - `verdict` keeps today's words (`REFUTED | unconfirmed | BOUNDED | unknown`). Turning the replay record into the raw `confirmed` fact that `claims` judges is T-CLAIM-03's (D-08; T-CLAIM-01's `ReplayOutcome` doc comment).
  - **Keys added after `result` on every REFUTED/unconfirmed row.** They are not part of the view, but the view permits them:
    - `lean`: exactly the `ReplayOutcome.lean` union of T-CLAIM-01, which is D-06's `LeanReplay`: `{k:"agree"}`, `{k:"diverge", kind, ts, lean}`, `{k:"outside", reason}`, `{k:"harness", detail}` or `{k:"skipped", reason}`;
    - `findings`: `[{ k, args (tsl-value/0 JSON), request, kind, ts, lean, replay: "pnpm ts-lean drt --only <fn>" }]`, `k` ∈ `translation-divergence | harness`.
  - **The replay's own status is first-class (item from the T-RUN-02 implementer; filed 2026-10-05).** T-RUN-02 gave `ReplayEvidence.replay.status` the value `"outside"` and left the row with only the `reason` text (`outside the model: …`, `replay failed: …`), so a consumer cannot tell a TS replay that went outside the model from one that failed, timed out or simply did not confirm without parsing prose. Every REFUTED/unconfirmed row therefore also carries, after `findings`:
    - `replayStatus`: the closed set `"ok" | "thrown" | "outside" | "failed" | "timeout"`, the TS side of `ReplayEvidence.replay.status` (`ok`/`thrown` = the real call returned/threw; `outside` = stack overflow or erased facts, never confirms; `failed` = the port's `failed` (T-RUN-02's evidence value `"error"` is renamed `failed` in the report and in `ReplayEvidence`, one rename, pinned by `replay-rules.test.ts`); `timeout`). The `reason` text keeps its wording; `replayStatus` is the machine-readable form and the only thing a consumer may branch on. `replayStatus` is independent of `lean` (the Lean side's `outside`).
    - A REFUTED row has `replayStatus` `ok` or `thrown`; `outside`, `failed` and `timeout` rows are `unconfirmed` (a violated pairing is a `claimInvariants` problem, T-CLAIM-03).
    - `summary` gains `replayOutside`, `replayFailed`, `replayTimeout` (counts of rows by `replayStatus`), beside `translationDivergences` and `leanSkipped`.
  - **Keys added to `summary`:** `queries` (kept from `/2`), `translationDivergences`, and `leanSkipped` (a count per skip-reason class). `claimInvariants` ignores keys outside the view.
  - stdout prints one line per finding.
- **Tests** (below), including the fixture `packages/cli/test/fixtures/analyze-lean-replay/`:
  - `tsconfig.json`;
  - `src/m.ts`, with one function whose `ensures` is false at a known input and one correct function;
  - `fake-oracle.mjs`, a JSON-lines oracle that answers a scripted wrong `ok` for one function and delegates nothing else.
- **`packages/cli/test/analyze-bigint.test.ts`:** extended **only** with the expected `lean` field: `skipped`, with a reason naming `u` and `bigint` (D-06 Consequences 1). Every other assertion stays byte-identical.
- **Spec 009 §8.3:** adds the observation "the module left a runner fault: an unhandled promise rejection or an uncaught exception from a timer, reported by the runner as out of band (D-06 A1)" with the attribution caveat and the §8.5 confirmation rule, and §8.6's gate sentence is unchanged (a `fault` is a divergence). **Spec 010 §7:** replay records faults and never reports a clean confirmation without them. This is the one CCR (CCR-EL-198): prepend its entry to the Change History cell of `spec/README.md`, bump the revision, and cite it in the Change History of 009 and of 010.
- **`spec/components/010-smt-analyzer.md` §7:** replay through the port on both sides, the `replayStatus` field and its closed set (the same CCR as the rest of the `smt-analyze/3` revision; if T-RUN-02 already reserved one, cite it), the Decision 7 table, skip reasons, findings, the `smt-analyze/3` fields, and `stack → outside` (if T-RUN-02 did not already land it). **`spec/components/009-drt-encoding.md` §7:** the differential probe as the one "one input on both sides" operation, used by DRT confirmation and SMT replay. One CCR.
- **Fault surfacing, DRT (`packages/drt/src/run.ts`, `packages/drt/src/index.ts`).**
  - After each batch (`runFunction`'s batch, `investigate`'s confirmation and shrink runs, the probe), read `runner.faults()` before closing the runner.
  - A fault becomes a `Divergence` of `kind: "fault"`, with `node` outcome text `fault: <message>`, the case whose window it surfaced in (`afterCall + 1`, or the module's last case when `afterCall` is the last call) and an attribution note `surfaced after call <afterCall>; may originate from an earlier call or a timer` (A1: the runner cannot attribute any better). A fault after the final case of a module is attributed to the module's last case.
  - Confirmation reuses the existing path: the per-call re-run with a fresh oracle process either reproduces a fault (status `confirmed`; a rejection raised by the call itself is posted before its reply, A1 item 3, so it reproduces) or not (status `flaky`, which fails the gate either way, §8.6). A timer fault raised after the reply is unobservable per-call (A1 item 6): such a divergence is `flaky`, never silently dropped.
  - A fault does not alter the per-case verdicts of the other cases in the batch (A1 invariant): the case counts and `agree` totals are unchanged, the fault is an additional divergence.
  - The report schema `tsl-drt-report/0` keeps its shape (a new `kind` value only). Reports of runs with no fault stay byte-identical.
- **Fault surfacing, replay.**
  - `packages/smt/src/replay-target.ts`: `ReplayRun` gains `faults: readonly { message: string; afterCall: number }[]`; `ReplayEvidence` gains `faults` (all attempts, in order, deduplicated by message and attempt index; capped at the runner's bound). `ReplayFinding` gains `{ k: "fault"; args; message; afterCall }`.
  - `packages/smt/src/reify.ts`: every attempt appends its faults; the verdict logic is unchanged.
  - `packages/cli/src/replay-target.ts`: the adapter copies `TsRunner.faults()` (via the probe's `ProbeRun.faults`, added in `probe.ts`) into the run. `ProbeRun` gains `faults`.
  - `smt-analyze/3` row, after `replayStatus`: `faults: [{ message, afterCall }]`, present (non-empty) only when the replay produced faults; `summary.replayFaults` counts the rows that carry them. `findings` also carries the `fault` finding so the stdout rule (one line per finding) prints it.
  - stdout: a REFUTED or unconfirmed row with faults prints `  fault: <message>` under the row; the `REFUTED` line is not changed.
  - `analyze` exit code is unchanged (a fault alone never changes it; D-08 decides gating).
- **`docs/cli.md`:** `analyze --oracle`, `--lean-replay`, the new report fields and the finding lines.

## Interface
```ts
// fault surfacing (D-06 A1 consumers)
// packages/drt/src/probe.ts:       ProbeRun gains   readonly faults: readonly { readonly message: string; readonly afterCall: number }[]
// packages/smt/src/replay-target.ts: ReplayRun/ReplayEvidence gain the same `faults`;
//                                  ReplayFinding gains { k: "fault"; args: readonly unknown[]; message: string; afterCall: number }
// packages/drt/src/run.ts:         Divergence.kind gains "fault"; describeFault(message, afterCall): string (the one place severity is set)
```

```ts
// packages/drt/src/probe.ts (D-06 sketch; ctx → codec after T-VAL-04)
export interface ProbeEnv { readonly codec: ValueCodec; readonly timeoutMs: number; readonly oracle: OracleCommand | { readonly unavailable: string } }
export type LeanSide = { readonly k: "answered"; readonly answer: LeanAnswer } | { readonly k: "skipped"; readonly reason: string }
export interface ProbeRun { readonly ts: TsOutcome; readonly node: NodeCapture; readonly lean: LeanSide; readonly verdict: Verdict | null; readonly request: string | null }
export interface DifferentialProbe { run(fn: DrtFunction, args: readonly unknown[]): Promise<ProbeRun>; close(): void }   // never rejects
export function openDifferentialProbe(env: ProbeEnv, isolation: "per-call" | "per-module"): DifferentialProbe

// packages/smt/src/replay-target.ts (added)
export type ReplayFinding =
  | { readonly k: "translation-divergence"; readonly args: readonly unknown[]; readonly request: string | null; readonly kind: string; readonly ts: string; readonly lean: string }
  | { readonly k: "harness"; readonly args: readonly unknown[]; readonly detail: string }
// ReplayEvidence gains: readonly lean: LeanReplay; readonly findings: readonly ReplayFinding[]; readonly request: string | null

// packages/cli/src/replay-target.ts
export function openReplayTarget(options: {
  readonly timeoutMs: number
  readonly functions: (fnId: string) => DrtFunction | { readonly refused: string }
  readonly oracle: () => OracleCommand | { readonly unavailable: string }   // lazy; built at most once per run
}): ReplayTarget & { close(): void }
```

## Instructions

1. Claim this task when T-RUN-02, T-PIPE-05, T-VAL-05, T-CLAIM-01, T-P4-07 and T-PS-17 are `done`.
2. **Baseline:**
   - `pnpm ts-lean drt --profile pr --jobs 4 --out /tmp/drt0`;
   - `pnpm ts-lean analyze --out /tmp/a0.json` and `--bench --out /tmp/b0.json`;
   - the list of REFUTED/unconfirmed rows over `fixtures/apps`.
3. Write `probe.test.ts` (red) with the fake/proxy oracle:
   - agree;
   - diverge (the oracle answers a different value);
   - outside (the oracle answers `{"fail":…}`);
   - harness (a garbled or error answer);
   - skipped, when the function has no oracle entry;
   - skipped, for a bigint argument (the TS side still runs and returns).
4. Implement `probe.ts`. Switch `investigate`, the retry and confirmation to it, and delete `runSingle`. Check that DRT `pr` is byte-identical to the baseline.
5. Extend `reify.ts` with `lean`/`findings`/`request`. Extend `replay-rules.test.ts` with the Decision 7 rows through the scripted target, and check that findings accumulate across block-and-re-solve attempts.
6. Extend the cli adapter with the Lean side and the lazy oracle. Extend `replay-target.test.ts` so every `Verdict` bucket and `LeanSide` variant maps exhaustively (`satisfies never`).
7. Add the analyze flags, the `smt-analyze/3` report fields and module hashes, the summary counters and the stdout lines. Update `analyze.test.ts` (report shape, determinism) and `analyze-bigint.test.ts` (the `lean` field only).
8. Add `analyze-lean-replay.test.ts`:
   - (a) `analyze --project <fixture> --oracle <fixture>/fake-oracle.mjs` gives a translation-divergence finding on the scripted function, while the verdict stays as the TS side decides;
   - (b) against the real `tsl-oracle` (built once in `beforeAll` through the toolchain port), a corpus fixture with a false `ensures` gives `lean: agree`;
   - (c) `--lean-replay off` makes every row `lean: skipped: "disabled"`;
   - (d) with no toolchain (`TSL_LAKE=/nonexistent`) and no `--oracle`, every row is `lean: skipped: "oracle unavailable: …"` and the exit code is unchanged.
9. **ADR-EL-015 audit.** `pnpm ts-lean analyze --out /tmp/a1.json`: every REFUTED/unconfirmed row over `fixtures/apps` has a `lean` field. Record the counts by `lean.k` in the handoff.
10. **Fault surfacing (after step 8).**
    - Fixture `packages/cli/test/fixtures/analyze-faults/` (or an extra module in the lean-replay fixture): `leakyRejection` (`() => { Promise.reject(new Error("rej")); return 9 }` shape, typed so the oracle answers `9` and the TS result agrees), `leakyTimer` (`setTimeout(() => { throw new Error("tick") }, 0)` then returns), one clean function, and one function whose `ensures` is false so the analyzer reaches replay.
    - Red tests first: (a) DRT over the fixture module with the real or fake oracle: the gate is `fail`, the `leakyRejection` function has one confirmed `fault` divergence whose reason names `rej`, the clean function's cases are unaffected, the other cases' counts are unchanged; `leakyTimer` is `confirmed` or `flaky` (both fail the gate) and never absent; (b) replay: the false-`ensures` function whose body also leaks a rejection yields REFUTED **with** `faults` in evidence, the report row and the stdout `fault:` line; the same function without the leak has no `faults` key and byte-identical output to today; (c) `--lean-replay off` still records faults (TS side only).
    - Implement, then the mutation proof listed in the acceptance.
11. Update the specs and the docs, then run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:**
  - fault surfacing: `probe.test.ts` (`ProbeRun.faults` for a rejection and a timer, per-call and per-module), the DRT `fault` divergence in `packages/cli/test/drt-gate.test.ts` (gate fails, reason text, neighbours untouched, no-fault run byte-identical), the replay cases in `replay-rules.test.ts` (faults accumulate across attempts and never change the verdict) and `analyze-lean-replay.test.ts`/`analyze.test.ts` (row `faults`, `summary.replayFaults`, stdout line);
  - `packages/drt/test/probe.test.ts`;
  - `packages/cli/test/analyze-lean-replay.test.ts` (fake oracle, real oracle, disabled, unavailable);
  - the Decision 7 rows in `packages/smt/test/replay-rules.test.ts`;
  - the `Verdict`/`LeanSide` exhaustiveness in `packages/cli/test/replay-target.test.ts`.
- **Deleted as waste:** the `runSingle`-specific tests, now covered by `probe.test.ts`. They live in `packages/cli/test/drt-gate.test.ts` (the `rerunMinimal` / T-P4-12 sections), not in `drt/test/run.test.ts` (T-PIPE-05 moved them; `drt-gate.test.ts` is in this task's `touches` for that reason). Their fake-oracle fixtures are reused. Ordering with T-CLAIM-04, the other task that touches `drt-gate.test.ts`: T-CLAIM-04 depends on this task, so this task edits the file first (V8).
- **Kept unchanged (regression guards):**
  - the DRT `pr` gate and reports, byte-identical;
  - `packages/cli/test/analyze-bigint.test.ts` except the added `lean` field;
  - `packages/cli/test/smt-differential.test.ts`;
  - `scripts/drt-mutation.mjs`.

## Acceptance criteria

- [x] `rg -n 'runSingle' packages` → no match
- [x] `pnpm ts-lean drt --profile pr --jobs 4 --out /tmp/drt1 && cmp /tmp/drt0/pr.json /tmp/drt1/pr.json` → identical
- [x] **Fault surfacing, DRT.** The fixture module that leaves an unhandled rejection fails `ts-lean drt --only <fn>` (exit non-zero) with a `fault` divergence whose reason contains the rejection message (`jq '[.divergences[] | select(.kind=="fault")] | length' <out>/divergences.json` → at least 1); a clean module's report is byte-identical to the baseline (`cmp`).
- [x] **Fault surfacing, replay.** `analyze` over the false-`ensures` fixture that also leaks a rejection prints a `fault:` line, its row has non-empty `faults` and `findings` has a `k:"fault"` entry, `summary.replayFaults` ≥ 1, verdict and exit code are as without the leak. With `--lean-replay off` the row still carries `faults`.
- [x] **Mutation proof (recorded in the handoff with mutations run and survivors, 0 survivors).** Each of these makes at least one named test fail: (m1) `describeFault` returns no divergence (the faults list is not read in `run.ts`); (m2) the probe drops `ProbeRun.faults` (always `[]`); (m3) `reify.ts` stops appending faults after the first attempt; (m4) `rowJson` omits `faults`; (m5) stdout omits the `fault:` line; (m6) the `fault` divergence is demoted to a warning (gate passes); (m7) a fault changes a neighbour case's verdict (`died`). `node scripts/drt-mutation.mjs` stays 100 % (the harness catalogue is T-RUN-07's; this task adds no mutant to the script).
- [x] Spec 009 §8.3 and 010 §7 carry the fault text, CCR-EL-198 is in `spec/README.md` Change History and cited in 009 and 010: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `pnpm vitest run packages/drt/test/probe.test.ts packages/smt/test/replay-rules.test.ts packages/cli/test/replay-target.test.ts packages/cli/test/analyze-lean-replay.test.ts packages/cli/test/analyze-bigint.test.ts packages/cli/test/analyze.test.ts` → green
- [x] `pnpm ts-lean analyze --out /tmp/a1.json` → `reportVersion` is `smt-analyze/3`; `modules` lists every analyzed module with its `tsirHash`; every REFUTED and unconfirmed row has a `lean` field (a jq check in the handoff: `jq '[.functions[] | select(.verdict=="REFUTED" or .verdict=="unconfirmed") | select(.lean == null)] | length'` → `0`)
- [x] `replayStatus`: a test in `analyze.test.ts` (and `replay-rules.test.ts` for the rename) drives one row of each status through the scripted target and asserts the report row's `replayStatus` and unchanged `reason` text; `jq '[.functions[] | select(.verdict=="REFUTED" or .verdict=="unconfirmed") | select(.replayStatus == null)] | length' /tmp/a1.json` → `0`; mutation: mapping `outside` to `failed` in `rowJson` is caught.
- [x] T-CLAIM-01's view parses a RUN-03 report. A test in `packages/cli/test/analyze.test.ts`:
  - types the parsed `/tmp/a1.json` (and a `--bench` report) as `AnalyzeReportView` (a compile-time check: the test file imports the type from `packages/cli/src/claims.ts`);
  - asserts `claimInvariants(report)` → `[]`;
  - asserts every REFUTED/unconfirmed row's `lean` satisfies T-CLAIM-01's `ReplayOutcome["lean"]` union exactly, `k` included.
- [x] Two runs of `pnpm ts-lean analyze --bench --out …` → byte-identical reports
- [x] `node scripts/drt-mutation.mjs` → 100 % detected (the probe did not weaken confirmation)
- [x] Spec 010 §7 and 009 §7 revised; spec scripts → exit 0; `docs/cli.md` documents the flags
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **Oracle build cost.** A cold `lake build tsl-oracle` takes minutes. Build lazily, at most once per run, and only when a counterexample reaches replay. Most corpus functions end BOUNDED with no replay at all. Record the build time in the timings file, never in the report.
- **Fake-oracle drift.** Keep at least one real-oracle end-to-end test, (b) above (D-06 Open risks).
- **The request line must be the probe's own.** Encode it from the JS args with `codec.encodeAt` at the parameter types. Never re-read inputs from a report through a type.
- **A fault is not a call outcome and has no owner (D-06 A1).** Never attribute it to a call in the verdict: the DRT divergence names the window it surfaced in and says it may come from elsewhere. Do not make a neighbour `died` and do not drop the fault; both are the pre-A1 bugs.
- **Byte-identity carve-out.** The DRT `pr` baseline (`cmp`) stays identical only if no corpus module leaves a fault; step 2 records `faults()`-bearing corpus functions first (`rg -n 'Promise.reject|setTimeout|setInterval' fixtures lean/TsLeanCorpus` as a first filter). If any exists, it is a real finding to log, and its divergence is the only allowed report difference.
- **Timer faults after the reply are unobservable per-call (A1 item 6).** That is why a non-reproducing fault is `flaky` (fails the gate), not dropped.
- **The verdict is never changed by the Lean side.** A `diverge` with a TS confirmation is REFUTED **plus** a finding. The replay-rules table pins this. Gating the report on findings is D-08's job (T-CLAIM-03/05), not this task's.
- **Keep `stack` → outside** from T-RUN-02. A Lean `fail`/`none`/timeout/crash is `outside` too (ADR-EL-014).

## Out of scope

- Building an oracle for `--project` and for the bench's scratch modules: T-RUN-04.
- Judging claim levels and gating on findings (including whether a replay fault lowers a claim): T-CLAIM-03 and T-CLAIM-05. This task only lands the `faults` field they read.
- Changing the runner or the fault list (T-RUN-08, done) and adding a mutant to `scripts/drt-mutation.mjs` (T-RUN-07).
- The wire contract (`__result`, dual bindings): T-RUN-05.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T13:30Z · impl-T-RUN-03 · in-progress → review
- Did: `drt/src/probe.ts` (`openDifferentialProbe`: `run(fn, args, skipLean?)`, `runCase`, lazy `OracleSource`, faults per run; never rejects); `run.ts`: `runSingle` deleted, confirmation/shrink/retry through probes, runner faults read when a module's runner closes (call ledger places each on the case of its window), `FAULT_SEVERITY`/`describeFault`, `fault` divergence kind (compare.ts), gate fails on any divergence record, `OracleProcess` `error` handler; `smt`: `TsReplay` gains `timeout`, `ReplayRun.faults`, `ReplayFinding`, `ReplayEvidence` gains `lean`/`findings`/`request`/`faults`, status `error` renamed `failed`, Decision 7 table in `reify.ts`; cli adapter (`replay-target.ts`: `leanReplayOf`, `replayRunOf`, `drtFunctionOf`, lazy oracle, `--lean-replay off`), `analyze.ts` (`--oracle`, `--lean-replay`, `smt-analyze/3`: `modules`, `lean`, `findings`, `replayStatus`, `faults`, summary counts, finding stdout lines, `oracleBuildMs` in timings), `corpusOracle`; specs 009 (1.8, §7.5, §8.3), 010 (1.6, §7), CCR-EL-198 in spec/README (1.204); `docs/cli.md`; fixtures `analyze-lean-replay/`, `analyze-faults/`; tests: `probe.test.ts` (16), `analyze-lean-replay.test.ts` (14), replay-rules (+35), replay-target (23), drt-gate (+5 fault tests), analyze.test (+13), bigint (`lean` only).
- Acceptance:
  - `rg -n runSingle packages` exit 1 (no match)
  - `pnpm ts-lean drt --profile pr --jobs 4` exit 0; `cmp` of pr.json with the committed/baseline pr.json identical; nightly (`--jobs 4`, exit 0) nightly.json and divergences.json identical to committed. No DRT report regenerated.
  - `pnpm vitest run` probe, replay-rules, replay-target, analyze-lean-replay, analyze-bigint, analyze, drt-gate, smt-differential, drt, packages/drt, packages/smt: exit 0 (final: 660 tests green after the reify.test rename and the two added survivor-killing assertions)
  - `node scripts/drt-mutation.mjs --out <scratch> --jobs 2` exit 0 (100 %, 6 equivalent survivors, all listed)
  - `pnpm ts-lean analyze --out a1.json` exit 0: `smt-analyze/3`, 47 modules, REFUTED/unconfirmed rows over fixtures/apps = 0 (so counts by `lean.k` are all 0); both jq checks `0`; two `--bench` runs `cmp` identical; bench entries all `lean: skipped project/bench oracle build: T-RUN-04`
  - spec scripts (registries, links, ccr) exit 0
  - `pnpm check` exit 0 "run-check: all steps passed" (8m18s, load < 50 at start; 0 KNOWN-FAILURE lines this run); `node scripts/check-plan.mjs` exit 0 (trackers stale by design on a branch); `node .tasks/tracker.mjs` exit 1 only for the stale tracker; check-front-hygiene exit 0; typecheck:packages exit 0
- Tree: base 8c67f737 (claim commit)
- Baseline-only: yes (no failing test)
- Probes (mutations, each must fail a named test): m1 faults not read (drt-gate fault tests) KILLED; m2 probe drops faults (probe.test, replay-target) KILLED; m3 reify stops appending faults after the first attempt (replay-rules) KILLED; m4 rowJson omits faults KILLED; m5 stdout omits `fault:` KILLED; m6 demoted to a warning KILLED; m7 a fault makes a neighbour harness/died KILLED; replayStatus outside->failed in the row KILLED; plus m8 skip order, m9 harness->agree, m10/m11 Decision 7 finding rows, m12 `off` override, m14 gate ignores fault record, m15 timeout->failed, m16 fault never reproduces, m17 fault window off by one, m18 oracle `error` handler removed, m19 bench skip, m20 divergence count: all KILLED (m8 and m12 first survived; two assertions added, then killed). m21 (module sort in `modules` replaced by a no-op) SURVIVES: the extractor already yields modules in path order, so no input distinguishes it; the sort is defensive and `claimInvariants` re-checks order.
- Regenerated artifacts: unchanged (TSIR goldens, Lean corpus, digest, DRT reports). `.reports/tsl/drt/mutation.json` on main is stale (a fresh run differs: corpus hash 694a550a... vs 7c12d5af..., equivalent 6 vs 8); not touched, T-RUN-07 regenerates it.
- Flakes: none
- Evidence: scratchpad run03 logs (not committed)
- Deviations: (1) touches amended: `drt/src/compare.ts` (`fault` kind), `drt/src/node-runtime.d.ts` (child `error` event type), `cli/src/pipeline/drt-corpus.ts` (`paramNames`, `corpusOracle`), `cli/test/fixtures/analyze-faults/**`, `smt/test/support/{scripted,in-process}-target.ts`, `smt/test/reify.test.ts` (the `error`->`failed` rename). (2) `vitest.config.ts` gets two SPAWNING_TESTS lines (rule (d): probe.test.ts, analyze-lean-replay.test.ts) but is NOT in `touches`: T-FLOW-19 (claimed) lists it, V8 would error. T-FLOW-19's edit is a comment, no textual conflict; the reviewer/orchestrator must order the two or add an edge. (3) `TsReplay` gained a `timeout` variant (D-06 port had four) so `replayStatus` can say `timeout`. (4) `describeFault` returns the text; the severity is the adjacent exported `FAULT_SEVERITY` const (a string cannot set severity). (5) `openReplayTarget` options: `functions(fnId, request)` with a `skipLean` result, optional `codec`, optional `oracle`/`functions` (smt-differential.test keeps `openReplayTarget({timeoutMs})` unchanged); `ProbeEnv.oracle` also accepts a thunk, resolved at most once and only when an attempt can reach the Lean side (stricter than "first replay"); `DifferentialProbe` also has `runCase`, and `run` a `skipLean` argument. (6) Faults are read when a module's runner closes (not per batch; same data, ledger-attributed), after a 10 ms settle for per-module runners. (7) A TS runner failure maps to a Lean `harness` (D-06 table row "any/harness"), a replay that never reached the target to `skipped: "the replay did not run"`. (8) Bench replays use the same target; their Lean side is `skipped` by the `functions` hook. (9) `--oracle` also works with `--project` (brings the oracle table via `corpusFunctions`). (10) Fixtures' `leakyRejection`/`leakyTimer` are refused by the front end (promise/timer), so the analyzer-level leak uses an import-time rejection (`leaky.ts`); the two are DRT-only.
- Open: gaps to file on main: (a) vitest.config.ts V8 vs T-FLOW-19 (above); (b) stale `.reports/tsl/drt/mutation.json` (T-RUN-07's regeneration should land); (c) D-06's `functions: (fnId)` signature differs (deviation 5), nothing to file; (d) `fixtures/README.md` has no provenance rows for the new test fixtures (the neighbouring analyze-bigint fixture has none either).
- Next: T-RUN-04 replaces `PROJECT_BENCH_ORACLE` (`analyze.ts`, the `oracle` thunk and the bench `skipLean` hook); T-CLAIM-03 reads `lean`, `findings`, `replayStatus`, `faults` from the row.

### 2026-10-05T11:43Z · reviewer-T-RUN-03 · review → in-progress (changes requested)
- Reviewed: branch HEAD 090c66ee (base 8c67f737; main is 779dbe60, not rebased because the outcome is a bounce). Every acceptance command re-run unpiped from this worktree: `rg -n runSingle packages` exit 1 (no match); the six named vitest files exit 0 (151 tests); `packages/drt packages/smt drt-gate smt-differential tests/vitest-projects` exit 0 (563 tests); spec scripts (registries, links, ccr) exit 0; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (trackers stale by design); `analyze --out` exit 0 (smt-analyze/3, 47 modules, 0 REFUTED/unconfirmed rows over fixtures/apps, both jq checks 0); two `analyze --bench` runs exit 0 and `cmp` identical; `node scripts/drt-mutation.mjs --out <scratch> --jobs 2` exit 0 (290 mutants, 234 killed, 0 survived, 6 equivalent, 100 %); `drt --profile pr --jobs 4` exit 0, `cmp` pr.json against the committed report identical; then `drt --profile nightly --jobs 4` LAST exit 0, nightly.json and divergences.json `cmp` identical to committed. Nothing written under ../qadi (no census run: no acceptance item asks for it). No repo-tree writes (git status clean apart from .tmp).
- Not run (only on approve): the rebase, `pnpm check`. Generators not needed (no translator/tsir/schema change).
- Independent mutations (21, none overlapping the implementer's list by number): R1 probe faults not sliced from `faultsBefore`; R2 refusal/skip precedence swapped; R3 `verdict === null` -> agree; R4 comparator harness -> agree; R5 `timeout/` guard removed in `attemptExtras`; R6 later block-and-re-solve findings dropped; R7 later fraction-set findings dropped; R8 harness finding not recorded; R9 oracle thunk not memoised; R10 `translationDivergences` always 0; R11 `tsirHash` constant; R12 fault after last call placed on the first span; R13 fault `occurrences` constant 1; R14 oracle `error` handler without the stale-generation guard; R15 closed target replays anyway; R16 fault `afterCall` dropped in the adapter; R17 `skipClass` oracle-unavailable merged; R18 timeout status reported as `failed`; R19 `findingLines` dedupe removed; R20 `wellTyped` always true; R21 probe `closed` never set. KILLED 16 (R1-R11, R15-R18, R21). SURVIVORS 5: R12 (placeFaults across several spans: every test has one span, so the first/last span coincide), R13 (the test asserts `occurrences >= 1`), R14 (stale-generation race, equivalent in practice), R19 (the stdout de-duplication is untested), R20 (`ProbeRun.node` of an ill-typed call is unread by the adapter; no assertion on it).
- Soundness probes (all through the real CLI unless said): a Lean-side failure is never reported as `agree`. `--oracle` set to a garbling script gives `lean: harness` plus a harness finding; a script that answers `{fail}` gives `outside`; one that never answers gives `outside: div?`; one that exits at once, and a path that does not exist, give `outside: crash`; one that answers twice gives `diverge`/`agree` by the answer, with the stray line ignored (the probe never reads `OracleProcess.unsolicited`). A TS runner failure maps to Lean `harness` (the comparator's node-harness row) and `replayStatus: failed`, never agreement. `--lean-replay off` is reachable only through its flag (no env path; `runAnalyze` has one caller). Faults never change a replay verdict, and in DRT a fault is a separate `divergent` key, so a fault cannot mask a case divergence or a REFUTED; the DRT/analyze asymmetry is the task's own decision (analyze records, D-08 gates).
- Findings (all must be closed or answered; the checklist is the work):
  - [x] **F1 (spec overclaims; demonstrated).** Spec 009 §8.3 says a timer fault "raised after the reply ... is `flaky`, never dropped", and 010 §7 says a replay that left faults "is never reported as a clean confirmation". Both are false in the cases the runner cannot see (D-06 A1 item 6), and the 10 ms settle (`FAULT_SETTLE_MS`) is a heuristic. Reproduced with a unary function and a hand-built declaration against the real runner: `setTimeout(() => { throw new Error("t") }, 50)` or a rejection raised from a 30 ms timer leaves the DRT gate at `pass`; a 15 ms timer at 1 case passes; the same `setTimeout(..., 0)` throw in a module whose function `mutatesCaptures` (per-call isolation, no settle pause) passes with no `fault` record, and `openDifferentialProbe(..., "per-call")`, which is what `analyze` uses, returns `faults: []` for a `setTimeout(..., 0)` throw (a per-module probe sees it only when it is read before the reply). Fix: state the limits in 009 §8.3 and 010 §7 (and in the `describeFault`/`FAULT_SETTLE_MS` comments): a fault is observed when it surfaces before a reply, or, for a per-module DRT runner, within the settle window after its last call; a timer fault later than that, and any timer fault of a per-call module or of replay, is not observable; drop "never dropped"/"never a clean confirmation" or qualify them; reword "so it is flaky" to "may be flaky". Add one test that pins the dropped late fault as the documented limit (so a later widening is deliberate). Reuse of the same wording in `docs/cli.md`. No runner change (T-RUN-08 owns it).
  - [x] **F2 (a Lean side that never ran is reported as the model, not as unavailable).** `--oracle <path that does not exist or cannot start>` gives every row `lean: {k:"outside", reason:"crash"}`, the same words as a real Lean crash, with no finding and no summary counter, while spec 010 §7 lists "the oracle unavailable" as a skip with a reason. `probe.test.ts` pins the crash on purpose, but a process that never started is not the model leaving its fragment (ADR-EL-014). Fix: an oracle that cannot be started (ENOENT, EACCES: the `error` event `OracleProcess` now handles) maps to `skipped: "oracle unavailable: oracle could not start: <message>"` on the Lean side (probe-level or in `OracleProcess` exposing the cause), and `--oracle` with a missing file is reported the same way up front; keep a real mid-run crash as `outside`. Update the test that pins it and the spec 010 skip list. Also pass `repoRoot` (not `resolve(".")`) to `corpusOracle` so the build root is the one `corpusFunctions` uses.
  - [x] **F3 (row and findings disagree for a TS timeout).** When the TS call times out and Lean answers a value, the row carries `lean: {k:"diverge", kind:"timeout/ok"}` but `findings` is empty and `summary.translationDivergences` does not count it ("a timeout is none", `attemptExtras`). T-CLAIM-01's `judgeFidelity` (`claims.ts`, the `smt-replay-oracle` witness) will read `lean.k === "diverge"` and call it REFUTED, so the report contradicts itself. Decide one rule and make `lean`, `findings`, the summary and spec 010's table agree and pin it in `replay-rules.test.ts`/`analyze.test.ts`: either record the divergence as a finding (DRT already treats `timeout/ok` as a divergence, and "the program did not finish where the model returned" is a real disagreement), or report the Lean side of that attempt as `outside` (or another non-diverge word) with the reason.
  - [x] **F4 (test strength; kill or justify each survivor above).** R13: assert the exact `occurrences` of a fault record (`leakyRejection` over 20 cases) instead of `>= 1`. R12: a placeFaults test over a ledger with two spans (more cases than one chunk, a fault whose window is the second span, and one after the last reply). R19: a test where two attempts leak the same message and stdout prints it once. R20: assert `ProbeRun.node` is `harness` with the argument reason for a bigint call, or delete the dead branch. R14 may stay with its justification.
  - [x] **F5 (touches).** Done by the reviewer in this commit: `vitest.config.ts` is now listed in `touches` (the two SPAWNING_TESTS lines; T-FLOW-19, which held it, is merged on main). Verified: `check-plan` on main's tree plus this task file reports 423 tasks valid, exit 0 (V8 clean). On this branch `check-plan` still errors because the branch's copy of T-FLOW-19 is `claimed`; rebasing onto main clears it. Keep the line; rebase before resubmitting and re-run `check-plan`.
- Deviations 1-9 reviewed: accepted (1 amended touches, now includes vitest.config.ts; 3 `timeout` variant; 4 `FAULT_SEVERITY` const beside `describeFault`; 5 thunk/`skipLean`/`runCase`; 7 runner failure -> harness; 8, 9 fine; 6 settle: see F1; 10 fine). Not defects, to be filed as gaps: (a) the stale `.reports/tsl/drt/mutation.json` on main is NOT this task's (the corpus text moved long ago: fresh run corpus 694a550a... vs committed 7c12d5af..., equivalent survivors 6 vs 8, outside-only 20 vs 18, still 100 %); T-RUN-07 already owns the regeneration and the `--check-fresh` gate, nothing to file. (b) `totals.divergences`/the `drt:` summary line stay 0 for a run that fails only through a `fault` record (the DIVERGENCE lines show it): count fault records in a summary field or the line (file). (c) a `summary.leanOutside`/Lean-outcome counter beside `leanSkipped`, so a run whose oracle crashes on every attempt is visible in the summary (file with F2 if not fixed here). (d) the probe never reads `OracleProcess.unsolicited`, so an oracle that writes stray lines is not a harness finding in replay as it is in DRT (file). (e) per-call isolation and the settle window make late timer faults unobservable (A1 item 6): a task for the runner/probe to hold a per-call worker for a bounded settle, if the owner wants timer leaks gated (file after F1 states the limit). (f) `fixtures/README.md` provenance rows for the new fixtures (the implementer's gap d).
- Next: implementer closes F1-F4, rebases onto main (spec/README revisions will conflict with other merges: keep both Change History entries), re-runs the acceptance set, sets `review`.

### 2026-10-05T14:45Z · impl-T-RUN-03 · in-progress → review (review round 1: F1-F5 closed)
- Did: rebased onto main (cd372cc4; spec/README Change History kept both entries, CCR-EL-198 is now 1.206 above main's 1.205 CCR-EL-206; revision 1.206).
  - **F1 closed in code, not documented away.** `tsrunner.ts`: a worker settles before it ends. After a call returns, it waits until it holds no pending timer, immediate or I/O request (`process.getActiveResourcesInfo()`, the worker's own `MessagePort` excluded) or until `settleMs` (default `DEFAULT_SETTLE_MS` = 100 ms) have passed, so a fault raised by anything armed in time is posted before the reply. A per-call worker settles before every reply (call budget gets the settle as slack); a per-module worker settles on `TsRunner.settle()` (a private queue entry that consumes no call id), called once by `runDrt` after a module's last case (replacing the 10 ms sleep `FAULT_SETTLE_MS`, deleted) and by the probe after each per-module run. Chosen because a sound bound exists: it looks at what is armed, not at the clock, so only a delay within a few ms of the bound is scheduling-dependent. Limits now stated exactly (spec 009 §8.3, 010 §7, docs/cli.md, `analyze --help`, `TsRunner.faults` comment, README CCR text): not observable are a timer or request later than the bound (pinned by tests with a 600 ms timer), an `unref()`ed timer (pinned), anything after the run ends. "never dropped"/"never a clean confirmation" removed or qualified. `describeFault` text unchanged.
  - **F2.** `oracleStartFailure` (run.ts, `ORACLE_START_FAILURE`); `leanReplayOf` maps a crash answer that begins `oracle could not start:` to `skipped: "oracle unavailable: oracle could not start: <message>"`; a missing `--oracle` path is reported up front the same way (`isFile`), an existing non-executable file through the spawn error; a real mid-run crash stays `outside: crash`. The probe keeps the comparator's crash (DRT needs a non-null verdict; `probe.test.ts` pins it and the carried cause). `corpusOracle(repoRoot)`.
  - **F3.** One rule, chosen: the Lean side is `diverge` exactly when the attempt has a translation-divergence finding. The cli adapter reports a TS timeout against a Lean value as `outside` (reason `timeout/ok: the TypeScript call timed out, so no TypeScript value was captured ...`), so the machine-dependent timeout never becomes a finding and `judgeFidelity` cannot read REFUTED from it (the Decision 7 row "a divergence only against a captured TS value"); `reify.ts` records a finding for every `diverge` (the `timeout/` special case deleted). Pinned in `replay-rules` (every table row asserts `diverge <=> finding`), `replay-target`, `analyze-lean-replay`; spec 010 §7 table and prose.
  - **F4.** R12 `placeFaults` exported with `CallLedger`, tested over two spans (`run.test.ts`); R13 `occurrences` asserted exactly 20; R19 `findingLines` unit test; R20 `ProbeRun.node` of a bigint call asserted `harness` with the argument reason (and the well-typed skip keeps the real capture). R14 justified below.
  - **Gaps done:** `drt:` summary line adds `(+ N runner fault(s) ...)` (new exported `summaryLine`; `totals.divergences` keeps counting cases, the report bytes are unchanged); `summary.leanOutcomes` (every Lean outcome, every key) and `summary.leanOutside` (by reason); `ProbeRun.unsolicited` (stray oracle lines, attributed once to the run that read them) mapped to a Lean `harness` and a harness finding; `fixtures/README.md` rows for both new fixtures inserted below the deviation row (line numbers above untouched); fixtures `analyze-faults` gains four late-timer functions.
  - Tests added/updated: `tsrunner.test.ts` (+17 settle tests, two T-RUN-08 expectations updated: a 30 ms timer in a per-call worker is now a fault placed after call 0, a 0 ms timer there exactly one fault), `probe.test.ts`, `run.test.ts`, `drt-gate.test.ts`, `replay-target.test.ts`, `replay-rules.test.ts`, `analyze-lean-replay.test.ts` (+4 oracle tests), `analyze.test.ts`.
- Acceptance (all unpiped, from the worktree at the final tree):
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `rg -n runSingle packages` exit 1 (no match)
  - `node scripts/check-plan.mjs` exit 0 (F5: 427 tasks valid, no V8 overlap with this task; trackers stale by design on a branch)
  - `node spec/scripts/check-registries.mjs` 0, `check-links.mjs` 0, `check-ccr.mjs` 0
  - targeted vitest (packages/drt, packages/smt, drt-gate, replay-target, analyze-lean-replay, analyze-bigint, analyze, smt-differential, vitest-projects, translate oracle) exit 0: 31 files, 693 tests, before the last additions; `tsrunner.test.ts` alone after them exit 0 (111 tests)
  - `node scripts/drt-mutation.mjs --out <scratch> --jobs 2` exit 0: 290 mutants, killed 234, survived 0, equivalent 6, uncompared 28, outside-only 20, unreachable 2, score 100 % (identical to the reviewer's run)
  - `pnpm ts-lean analyze --out a1.json` exit 0: `smt-analyze/3`, 47 modules, REFUTED/unconfirmed rows 0 (both jq checks 0; `leanOutcomes` all 0); two `analyze --bench` runs exit 0 and `cmp` identical, bench `lean.k` = skipped x4
  - `pnpm check` exit 0, "run-check: all steps passed" (7888 passed, exactly 3 KNOWN-FAILURE lines: the evaluate-decision differential; load 14 to 16)
  - last: `pnpm ts-lean drt --profile pr --jobs 4` exit 0 and `cmp` pr.json identical to the committed report; `pnpm ts-lean drt --profile nightly --jobs 4` exit 0 (1000070 cases), nightly.json and divergences.json `cmp` identical. The reports did not move: no corpus module holds a pending timer at the end of its run, so the settle adds nothing there.
- Tree: code tree `ad291f76be2130dac1f6dfd12eafdad2a92b897a` at 6c4409d8 (this entry is the only later change); base main cd372cc4
- Baseline-only: yes
- Probes (mutations of the new code/tests, each run against its named tests): S1 settle never waits, S2 settle ignores the bound, S3 per-call worker does not settle, S4 pending counts the worker port, S5 settle() a no-op, S6 settle consumes a call id, S7 no timer slack in per-call, S9 runDrt does not settle, S10 probe does not settle, F2a start failure not mapped, F2b no up-front `--oracle` check, F2c start-failure prefix changed, F3a timeout kept as diverge, F3b reify skips timeout findings, G1 stray lines ignored by the adapter, G2 probe unsolicited always 0, G3 probe re-reports strays, G4 `leanOutcomes.outside` wrong, G5 `leanOutside` empty, G6 summary line without the fault count, R12 placeFaults last span to first, R12b span boundary, R13 occurrences constant, R19 findingLines without de-dup, R20 `wellTyped` always true: ALL KILLED (25). S8 (a redundant `ensureHandlers()` before the settle) SURVIVED: equivalent (the settle loop calls it first), so the line was deleted. R14 (the stale-generation guard of the oracle `error` handler) stays a survivor, equivalent in practice: it only matters when an old child's spawn failure arrives after the process was replaced, and the replacement is the same command, which fails identically. F2 `corpusOracle(repoRoot)` vs `resolve(".")` is not mutation-testable here (every test runs with cwd = repo root; the difference needs another cwd): reasoned, not tested.
- Regenerated artifacts: unchanged (no generator affected; DRT reports `cmp` identical)
- Flakes: none (tsrunner timing tests use bounds 20x the effect: settle 5000 ms asserted under 2500, 250 ms timer against a 100 ms budget with a 400 ms settle)
- Evidence: scratchpad logs (not committed); mutation script scratchpad `mut.py`
- Deviations: (1) touches amended again (PROTOCOL 6.3): `packages/drt/src/tsrunner.ts`, `tsrunner.test.ts`, `tsrunner.fixtures.ts` (the settle lives in the runner T-RUN-08 owns; no V8 overlap), `packages/cli/src/commands/drt.ts` (summary line), `fixtures/README.md`. (2) Behaviour change in the runner, accepted by F1's instruction to close in code: a per-call worker now settles (a pending timer delays its reply by up to 100 ms; a module with a never-ending interval pays the bound per call, per module only once); a per-module fault of a late timer is placed on the module's last case (afterCall = last call). (3) `placeFaults`/`CallLedger` exported (tested). (4) A start failure is `skipped` in the adapter, not in the probe: DRT keeps `outside: crash` for it. (5) Not done: `corpusOracle` mutation (above).
- Open: gaps for the filer: none new. (a) `analyze` leaves the settle bound fixed at 100 ms (no flag); a timer longer than that remains a documented blind spot, and a DRT warning "module still holds N pending timers after the settle" would make it visible without changing reports only for modules that have them (the corpus has none) - the owner may want that as a task. (b) stale `.reports/tsl/drt/mutation.json` (T-RUN-07) as in the first handoff.
- Next: reviewer re-runs the acceptance set; `TsRunner.settle`/`DEFAULT_SETTLE_MS` and the `leanOutcomes`/`leanOutside` summary keys are new public surface (claims ignores keys outside the view).

### 2026-10-05T15:30Z · reviewer2-T-RUN-03 · review → in-progress (changes requested, round 2)
- Reviewed: branch HEAD 9deb8b2c, base main cd372cc4 (== merge-base; no rebase needed, main has not moved). Every acceptance command re-run unpiped from this worktree, all green: `rg -n runSingle packages` exit 1; `typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (427 valid, trackers stale by design); spec registries/links/ccr 0; vitest packages/drt packages/smt + drt-gate, replay-target, analyze-lean-replay, analyze-bigint, analyze, vitest-projects: 29 files, 584 tests, exit 0; `analyze --out` exit 0 (smt-analyze/3, 47 modules, both jq checks 0); two `analyze --bench` runs exit 0 and `cmp` identical; `node scripts/drt-mutation.mjs --jobs 2` exit 0 (290 mutants, killed 234, survived 0, equivalent 6, score 100 %); five `gen-*.mjs --check` exit 0; `verify --gate --digest` exit 0 and the regenerated digest `cmp` identical to the committed one (so the claims part is unchanged, nothing to diff); `drt --profile pr --jobs 4` exit 0, `cmp` pr.json identical; `drt --profile nightly --jobs 4` LAST exit 0 (1000070 cases, 21.8 s), nightly.json and divergences.json `cmp` identical. pr wall time on this branch 1.96-2.14 s vs main 2.01-2.19 s (3 runs each): no measurable DRT cost, because no corpus module holds a pending resource. Nothing written under ../qadi (no census run). `pnpm check` NOT run (bounced first).
- F1 attacks (own probes against the real runner, both isolations): timers at 60/90/95/98/99/100 ms observed, 101 flaky at the edge (2 of 3 per-call workers), >=102 ms not observed (as documented); nested timers (3 x 30 ms), a 2000-hop setImmediate chain, a 5000-link promise chain, a promise-armed timer, a connect() close callback, fs.readFile, MessageChannel (timer-armed and immediate), queueMicrotask/nextTick throws: all observed. A pending interval, an open server or a listening MessageChannel cost exactly one 100 ms stall per call in per-call workers (3 calls = ~400 ms) and once per module in per-module; own MessagePort is not miscounted (clean module settles at 0 ms); unref'd timers are invisible (as documented). A module that removes the process listeners and patches getActiveResourcesInfo from a timer is still settled and its later fault is still recorded. The two edited T-RUN-08 expectations are legitimate (the old `<= 1` is strengthened to an exact fault, the `[]` per-call expectation could only change because the worker now settles) and weaken no guard; DRT/analyze wall time unaffected on the corpus. Claims in spec 009 §8.3, 010 §7, docs/cli.md, help text are accurate for the stated limits.
- Findings (the checklist is the work):
  - [x] **F6 (soundness; demonstrated; the settle changes a per-call call's outcome).** The reply is built before the settle but is posted after it, so whatever the module's own timer does during the settle can destroy it. Against the real runner, `export function exitT(){ setTimeout(()=>process.exit(3),10); return 7 }` in `per-call` isolation: on main the call is `returned 7`; on this branch it is `runner: died`. `export function spinT(){ setTimeout(()=>{ for(;;){} },10); return 7 }`: main `returned 7`; branch `timeout` (and the three calls take 15 s). In `analyze` replay (always per-call) and for `mutatesCaptures` DRT modules this turns a returned value into `failed`/`timeout`/`outside`, i.e. a post-reply timer decides a call's verdict, which is what D-06 A1 and this task's Pitfall ("never attribute a fault to a call in the verdict", "a call's outcome never depends on them") forbid. A replay that would have confirmed a REFUTED becomes unconfirmed, and a DRT case becomes a time-sensitive divergence. Per-module is unaffected (the settle is after the last call; the outcome is already delivered). Fix: the call's outcome must survive its own settle. E.g. the worker posts the finished reply immediately as a held message (`{id, final: false, ...}`) and then a `settled` message; the runner delivers the held outcome when `settled` arrives, or when the worker dies / the settle budget expires (a death or timeout DURING the settle is then recorded as a runner fault with its cause, `afterCall` = the call, and does not replace the outcome; the next call starts a fresh worker anyway in per-call). The settle's own deadline (settleMs plus slack) must be what the runner timer enforces, not the call budget. Add tests: exit-in-timer and spin-in-timer functions return their value in both isolations and leave a fault record (or none for the spin, but never a changed outcome), in `tsrunner.test.ts`; one `analyze-lean-replay`/`replay-target` case showing the row's `replayStatus` stays `ok`. Update the TsRunner.faults comment and 009 §8.3 / 010 §7 to say the outcome is never changed by the settle.
  - [x] F2: judged correct. `--oracle` missing/EACCES/directory-like gives `skipped: oracle unavailable: oracle could not start: ...` on every row (own probes, 4 oracle variants), a real mid-run crash stays `outside: crash` and is counted in `summary.leanOutside`. DRT with an unstartable oracle (`drt --oracle /nonexistent --no-build`) fails the gate (exit 1, HARNESS, 5 harness cases): the probe-level `outside: crash` is not a silent pass.
  - [x] F3: judged correct and consistent: `diverge` iff a translation-divergence finding; TS timeout vs Lean value is `outside` with the `timeout/ok:` reason, matching D-06 Decision 7's row ("outside / failed ... a divergence only when Lean diverges from a captured TS value"); `claims.ts` `judgeFidelity` cannot read REFUTED from it.
  - [x] F4, F5: closed (survivors killed; `check-plan` clean, vitest.config.ts in touches). `fixtures/README.md` rows are inserted after the deviation row with no line above moved; digest unchanged (verified).
  - [x] F7 (small): spec 009 §8.3 / docs say "a chain of such timers counts as one wait"; the 100 ms deadline is from the start of the settle, so a chain whose total exceeds 100 ms is cut (60+60 ms is not observed). Reword to "a chain is observed while its total stays within the bound".
- Independent mutations (all against the named tests): tsrunner A pending ignores Timeout, B per-call timer slack removed, C negative settle ids counted in lastReplied, D per-module worker settles after every call, E ensureHandlers removed from the settle loop, F settle deadline removed; probe I faultsBefore constant 0, O probe per-module settle removed; replay J unsolicited check removed, M start-failure test widened to every crash detail; run N placeFaults off by one; analyze Q up-front `--oracle` file check removed. 12 mutations, 12 KILLED, 0 survivors. Not covered by any test (the finding F6): a timer that exits or spins during a per-call settle.
- Open question answered (DRT warning for modules that still hold timers past the bound): yes, worth doing, but as a separate gap, not a blocker: have `TsRunner.settle()`/the per-call reply report whether resources were still pending at the bound, and `runDrt` add a `warnings` entry (`<module>: still holds N pending timers/requests after the 100 ms settle bound; later faults are not observable`). The corpus has none, so pr/nightly bytes do not move; an interval-holding module gets one deterministic line. File it after F6 (it needs the same plumbing).
- Gaps to file (not filed): (1) the DRT pending-resource warning above; (2) bench entries' Lean skips are not counted in `summary.leanSkipped` (the summary counts function rows only; harmless, say so in 010 or count them).
- Next: implementer closes F6 and F7, re-runs the acceptance set (drt pr then nightly last, cmp identical), sets `review`; the reviewer then runs the rebase, `pnpm check` once, and merges.

### 2026-10-05T16:05Z · impl-T-RUN-03 · in-progress → review (review round 2: F6, F7, gaps A and B closed)
- Did:
  - **F6 closed.** `tsrunner.ts`: a per-call worker posts the finished reply FIRST, marked `held`, then settles, then posts `{settled, pending}`; the runner holds the outcome and delivers it on `settled`, or, if the worker dies or the settle outlasts `settleMs + SETTLE_SLACK_MS` (1000 ms) wall clock, delivers the held outcome anyway and records the death/block as a FAULT (`killed the worker (...)` / `blocked the worker for more than N ms`). While the reply is held the runner timer is the settle deadline, not the call budget (the old `+ settleMs` slack on the call timer is gone). Per-module is unchanged (it never settled before a reply). Both repros now give `returned 7` (exit and spin), identical to main. `fault` entries from a settle death carry `afterCall` = the previous call (`lastReplied`), the same window as every other fault raised while that call's worker settles; the reviewer proposed "= the call"; I kept window consistency (it is placed on that call's case, as an in-band settle fault is). Comments in `tsrunner.ts`, spec 009 section 8.3, 010 section 7, docs/cli.md, spec/README 1.206 say the settle never changes an outcome.
  - **F7.** 009, docs, `TsRunner.faults` reworded: the deadline runs from the start of the settle, a chain is cut where the bound falls (60+60 ms not observed, 30+30 observed; pinned in both isolations by `chainOf` tests).
  - **Gap A.** `TsRunner.pendingAtBound()` (largest count of timers/requests still held when a settle gave up; the worker reports it in `settled`/the settle reply); `runDrt` adds `<module>: still holds N pending timer(s)/request(s) after the 100 ms settle bound; a fault they raise later is not observable` to `warnings` (sorted with the fault warnings, kept by `mergeReports` through `isObservabilityWarning`), printed by the existing `drt: warning:` line, and the `drt:` summary line appends `(N module(s) still hold pending timers past the settle bound ...)`. A shared worker accumulates the intervals of every case (3 cases = 3), a per-call worker holds one. Corpus reports did not move (no corpus module holds a pending resource). unref()ed timers are not seen (documented in 009, tested). Fixtures: DRT-only `analyze-faults/drt/settle.ts` (outside the analyzer tsconfig include: first placed in `src/m.ts`, it made `analyze` exit 2, moved).
  - **Gap B.** Stated in spec 010 section 7 (+ change history, docs/cli.md): the summary counts function rows; bench entries' Lean skips are not in `leanSkipped`/`leanOutcomes`. Pinned by an assertion in the `--bench` test of `analyze.test.ts` (`leanSkipped` is `{}` with four skipped bench entries).
  - Tests added: `tsrunner.test.ts` (F6 block: exit/spin per isolation, next call unaffected, thrown/async/nested outcomes kept, thrown-after-return nested fault recorded in both isolations, clean call; F7 chain; pendingAtBound), `probe.test.ts` (exit/spin timers, per-call), `replay-target.test.ts` (exitT/spinT: `ts` is `returned`, so replayStatus stays ok), `drt-gate.test.ts` (leakyExit/leakySpin cases agree and one fault divergence; pending warning in both isolations, unref not seen, shard merge), `analyze.test.ts` (gap B).
- Acceptance (unpiped):
  - `rg -n runSingle packages` exit 1; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (427 valid; trackers stale by design); spec `check-registries`/`check-links`/`check-ccr` 0
  - vitest: packages/drt packages/smt + drt-gate, replay-target, analyze-lean-replay, analyze-bigint, analyze, drt, vitest-projects: exit 0 (626 tests) before the last additions; drt-gate + analyze-lean-replay + analyze exit 0 (90) and tsrunner/probe/replay-target exit 0 after
  - five `scripts/gen-*.mjs --check` exit 0; `pnpm ts-lean verify --gate --report ... --digest <scratch>` exit 0 and the digest `cmp` identical to the committed one
  - `pnpm ts-lean analyze --out` exit 0 (smt-analyze/3, both jq checks 0); two `analyze --bench` exit 0, `cmp` identical
  - `node scripts/drt-mutation.mjs --out <scratch> --jobs 2` exit 0: 290 mutants, killed 234, survived 0, equivalent 6, score 100 %
  - LAST: `drt --profile pr --jobs 4` exit 0, `cmp` pr.json identical; `drt --profile nightly --jobs 4` exit 0, nightly.json and divergences.json `cmp` identical. No report moved.
  - `pnpm check`: NOT RUN, blocked by the disk guard (see Open).
- Tree: see git; base 9deb8b2c (reviewer commit 873fae64), code commit 9c48f72a.
- Baseline-only: no
- Probes (13 mutations, 13 killed after one test fix, 0 survivors): M1 worker posts the reply after the settle (old behaviour) killed (13 tests: tsrunner, probe, replay-target, drt-gate); M2 `fault()` replaces the held outcome killed (6); M3 settle fault not recorded killed (8); M4 settle deadline = call budget killed (2); M5 `maxPending` never updated killed (5); M6 worker reports 0 pending at the bound killed (5); M7 settle fault `afterCall` = head id killed (2); M8 deadline extended by 100 ms killed (2, the F7 chain); M9 pending warning not pushed killed (2); M10 merge drops pending warnings killed (1); M11 summary line omits the pending note killed (1); M12 `settled` releases a wrong outcome killed (46); M13 `SETTLE_SLACK_MS` 10x SURVIVED the first time (the spin test bound used the constant), fixed with an absolute 3500 ms bound, then killed.
- Regenerated artifacts: unchanged (digest claims part identical; DRT reports cmp identical).
- Flakes: none.
- Evidence: commit 9c48f72a.
- Deviations: 1. settle-death fault `afterCall` = previous call, not the call (window consistency, above); 2. `pnpm check` not run (disk).
- Open: `pnpm check` must be run once on the final tree: `df` showed 4.18 GiB free on /System/Volumes/Data (`run-check` needs 5 GiB, TSL_MIN_FREE_GB not lowered); my worktree holds only .lake 162 MB, node_modules 325 MB, .tmp 27 MB, .reports 6.4 MB, so cleaning it cannot reach the margin. Gap: the analyze-level (CLI row) `replayStatus` for exit/spin is covered at the replay-target level (the row's TS side), not by an analyze fixture, because the front end refuses a timer in an analyzed module and a module-level timer would race the call.
- Next: reviewer rebases, runs `pnpm check` once when the volume has room, and merges.


### 2026-10-05T17:10Z · reviewer3-T-RUN-03 · review → in-progress (changes requested, round 3: two mutation survivors in the new settle state, one doc/behaviour gap)
- Reviewed: branch HEAD 36452443 (code 9c48f72a), base cd372cc4. NOT rebased (changes requested). Main has moved (e63373b8): `git merge-tree` is textually clean (spec/README Change History merges without a conflict), but main changed `fixtures/golden/tsir/apps__number-guard-erasure.tsir.json`, `lean/TsLeanCorpus/Apps/NumberGuardErasure.lean` and `packages/cli/test/golden/corpus.report.digest.json`, so reviewer duty R4 (regenerate TSIR goldens, Lean corpus, digest in that order after the rebase; compare the digest claims part) and a fresh DRT pr/nightly cmp are due on the rebased tree.
- Acceptance, re-run unpiped on this tree, all green: `rg -n runSingle packages` exit 1; `typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; spec `check-registries`/`check-links`/`check-ccr` 0; five `gen-*.mjs --check` 0; vitest packages/drt packages/smt + drt-gate, replay-target, analyze-lean-replay, analyze-bigint, analyze, vitest-projects: 29 files, 606 tests, exit 0; `analyze --out` exit 0 (`smt-analyze/3`, both jq checks 0); two `analyze --bench` exit 0 and `cmp` identical; `verify --gate --report --digest` exit 0 and the digest `cmp` identical to `packages/cli/test/golden/corpus.report.digest.json`; `node scripts/drt-mutation.mjs --jobs 2` exit 0 (290 mutants, killed 234, survived 0, equivalent 6, score 100 %); LAST `drt --profile pr --jobs 4` exit 0 and pr.json `cmp` identical to `.reports/tsl/drt/pr.json`; `drt --profile nightly --jobs 4` exit 0 (1000070 cases) and nightly.json + divergences.json `cmp` identical (8 existing warnings, none is a pending-resource warning, so no corpus report moved). Nothing written under ../qadi (no census run).
- Own probes against the real runner (scratch scripts, not committed): `setTimeout(()=>process.exit(3),10); return 7` and `setTimeout(()=>{for(;;){}},10); return 7` in per-call isolation both `returned 7` (main: `returned 7`), each with one recorded fault ("killed the worker (worker exited with code 3)" / "blocked the worker for more than 1100 ms"); per-module `returned 7` too. A thrown call that arms a timer: `threw`, late fault recorded. A call that never returns plus a timer: `timeout 1500`, no fault. 12 mixed pipelined calls (exit, spin, throw-timer, counter, reject-timer, never, interval) give the same outcomes as per-module for every call without a death; sequential runs: no call-id confusion, the held outcome is delivered exactly once (one outcome per call, `restarts` counts only the workers actually replaced). After `close()` a run resolves to `runner: died: the runner was closed`; process handles after close: none left. 200 throw-timer calls: faults 200, rss 93 MB (no growth), 100 exit calls 2.8 s. Wall time with a pending interval: 131 ms per call (100 ms settle + worker start; 20 calls 2.6 s, 3 calls about 0.4 s), plain calls 14 ms per call: acceptable, and the corpus holds no such module (pr 1.0 s). While a reply is held the runner timer is the settle deadline (settleMs + 1000), verified: a 1500 ms async call after a settle death is `returned 5` (not cut at 1100), a never-returning call after a settle death is `timeout 2000`. F7 wording verified: 30+30 and 50+40 observed, 60+60 and 50+60 not (both isolations). Gap A verified: pendingAtBound 1 for an interval (both isolations), 3 for three cases in a shared worker, 0 for an unref()ed interval and a clean module; `warnings` unchanged in the corpus reports. F2-F5 hold (their tests are in the green set; `check-plan` clean).
- Independent mutations of `tsrunner.ts` (16, against tsrunner/probe/replay-target/drt-gate tests): KILLED B (kept outcome dropped on a settle fault), C (held deadline = call budget), D (no timer armed on held), E (lastReplied not advanced in fault), F (settle timeout not recorded), H (maxPending = last value), J (settle fault never recorded), L (recycle skipped on settled), M (worker never holds). SURVIVED: A (reply id compare dropped: equivalent, replies of a recycled worker are discarded by the generation guard and a worker answers in order), K (settled with no held outcome delivers a death: equivalent, a stale `settled` after a delivery is dropped by the generation), O (ensureHandlers after the settle in the worker: equivalent, the settle loop re-asserts them each turn), P (`this.held = null` after a delivery: equivalent, `recycle()` calls `stop()` which clears it). Real survivors, in the findings: G, N, and I (below).
- Findings (the checklist is the work):
  - [x] **F8 (test gap in the F6 state machine; two survivors).** (G) `stop()` without `this.held = null` survives: after a settle death or block (`fault()` captures `kept`, then `stop()`), the stale held outcome would make the NEXT call's timer the 1100 ms settle deadline and let a timeout of that call be swallowed and answered with the previous call's outcome. The code is right (probe: a 1500 ms call after an exit-in-timer call is `returned 5`, a never-returning one is `timeout 2000`) but nothing pins it. Add to `tsrunner.test.ts` (per-call, real worker): `[exitT, a call longer than settleMs + SETTLE_SLACK_MS (an async slow one), exitT, a never-returning call]`, expecting the second to return its own value, and the fourth to be `timeout` (not `returned 7`). (N) the uncloneable fallback in the worker's `send` without `held: message.held` survives: a per-call call that returns an uncloneable value (a function) and arms a throwing timer must be `runner: uncloneable` AND leave the timer's fault (probe: `late-unclone` is recorded today); add that case to `tsrunner.test.ts` (both isolations if per-module is meaningful, per-call at least).
  - [x] **F9 (per-module: the settle's own death or block is silent; spec/behaviour mismatch).** In per-module isolation, a module whose timer exits the worker or spins during the one final settle leaves no fault (probe: `exitT` then `settle()` gives `faults []`, `restarts 1`; per-call records it). 009 §8.3 / 010 §7 / `TsRunner.faults` say "the death or the block is a runner fault" without limiting it to per-call, and the tests assert the fault only for per-call. A shared-worker module that exits from a timer after its last case therefore passes the DRT gate while the same module in per-call fails it. Fix: in `fault()`, when the head is the runner's own settle call (`head.id < 0`), record the same fault (message "killed the worker (...)" / "blocked the worker for more than N ms", `afterCall` = lastReplied), and test it in both outcomes (exit, spin) with `runDrt`'s fault divergence for a shared-worker fixture; or, if that is judged out of scope, say in 009 §8.3, 010 §7, docs/cli.md and the `TsRunner.faults` comment that only a per-call settle reports its own death, and file the gap. Do not leave the text as it is.
  - [ ] I (note, not a blocker, no action unless you like): `SETTLE_SLACK_MS = 0` survives; the slack only matters when the runner timer would race the worker's own settle end (an interval-holding module), which a unit test cannot pin deterministically. If you add a test, assert an interval module in per-call (`settleMs` 40) gives `faults()` empty and `restarts` 0.
- Open: `pnpm check` NOT run: `df` shows 4.26 GiB free on /System/Volumes/Data (4468272 KiB), below the 5 GiB guard (TSL_MIN_FREE_GB not lowered). After F8/F9 the next reviewer needs: rebase onto main, R4 regeneration, DRT pr then nightly (cmp identical or justified), and the one full `pnpm check` (vitest.config.ts is in the diff) once the volume has 5 GiB.
- Gaps to file (not filed): (1) none new beyond F9 if it is judged out of scope; (2) the full `pnpm check` is the only item outstanding apart from F8/F9.
- Next: implementer closes F8 and F9, re-runs the acceptance set, sets `review`.

### 2026-10-05T18:00Z · impl-T-RUN-03 · in-progress → review (review round 3: F8, F9 closed; rebased onto main)
- Did:
  - **F8 closed** (`tsrunner.test.ts`, F6 block; fixture `lateUnclone`): (1) per-call `[exitT, async slow 1300 ms, exitT, never-returning (timeoutMs 400)]` gives `returned 7`, `returned 1300`, `returned 7`, `timeout 400`, two faults; (2) a call returning a function and arming a throwing timer is `runner: uncloneable` with the timer's fault recorded, both isolations.
  - **F9 fixed in code, not documented away.** `fault()` records the settle-death/block fault also when the head is the runner's own settle call (`head.id < 0`), same message, `afterCall` = lastReplied. Tests: `tsrunner.test.ts` per-module exit (fault, `afterCall` 1, outcomes `[1, 7]`, restarts 1) and spin (fault "blocked the worker", outcome unchanged); `drt-gate.test.ts` shared-worker leakyExit/leakySpin: cases agree, a `fault` divergence, verdict fail. Wording: `TsRunner.faults` comment, spec 009 §8.3 (+ one sentence), spec/README 1.206 entry (still CCR-EL-198, revision stays 1.206 and 009 stays 1.8: same CCR). 010 §7 and docs/cli.md speak of per-call replay and stay true.
  - **Rebase** onto main 5c26a178: no conflicts; spec/README keeps all entries (1.206 mine above 1.205 CHK-06); main's revision is 1.205 so 1.206 stays.
  - **R4**: gen-tsir-goldens, gen-corpus-lean, then `verify --gate --digest` regenerated in D-11 order: no file changed (`git status` clean for goldens, lean corpus, digest; `git diff main` empty for them), so the digest claims part is identical to main's; nothing of this task moves.
- Mutations (against the new tests): G (`stop()` without `this.held = null`) KILLED (F8 test 1); N (uncloneable fallback without `held`) KILLED (F8 uncloneable, per-call; per-module does not use `held`, so that variant passes by design); F9 (fault() without the `head.id < 0` branch) KILLED (2 tsrunner tests per-module, 2 drt-gate shared-worker tests). 0 survivors.
- Acceptance (unpiped, exit codes): `rg -n runSingle packages` 1; typecheck:packages 0; check-front-hygiene 0; check-plan 0; spec/scripts check-* (ccr, contracts, doc-examples, dod-table, ir-doc, links, registries, source-maps, subset-rules) 0; five gen-*.mjs --check 0; vitest packages/drt packages/smt + probe, replay-target, analyze-lean-replay, analyze-bigint, analyze, drt-gate, verify, vitest-projects, test-tree-purity: 32 files, 664 tests exit 0 (before the drt-gate additions; the two new drt-gate tests exit 0); analyze --out 0 (smt-analyze/3, 47 modules); two --bench 0 and cmp identical; drt-mutation exit 0 (290 mutants, killed 234, survived 0, equivalent 6, score 100 %).
- Regenerated artifacts: unchanged. Nothing written under ../qadi.

### 2026-10-05T19:15Z · closer-T-RUN-03 · review (NOT merged: main itself is red)
- Branch HEAD 29b42b98 == main 5c26a178 + the task commits (merge-base is main HEAD; rebase is a no-op). Diff sane: no stray files, no `.reports`/TRACKER changes, `touches` cover every file (vitest.config.ts, tsrunner.ts, drt.ts, fixtures/README.md included).
- Green on the final tree (all unpiped, exit 0): gen-tsir-goldens, gen-corpus-lean, `verify --gate --digest` in D-11 order (no file changed, so the digest claims part equals main); five `gen-*.mjs --check`; `rg -n runSingle packages` exit 1; typecheck:packages; check-front-hygiene; check-plan; nine spec/scripts/check-*; `analyze --out` (47 modules); two `analyze --bench` cmp identical; drt-mutation (290 mutants, killed 234, survived 0, equivalent 6, 100 %); `drt --profile pr` cmp identical, `drt --profile nightly` LAST, nightly.json and divergences.json cmp identical.
- Full `pnpm check`: exit 1. Vitest: 7959 tests, 3 known evaluate-decision failures plus 2 UNEXPECTED: `packages/translate/test/array-index-callbacks.test.ts` (restParams expects TSL-E101, gets TSL-E230) and `packages/translate/test/tuples.test.ts` (callRestTuple expects TSL-E217, gets TSL-E230). Rerun alone: the same 2 fail, deterministic, not load flakes. The same 2 fail identically on a plain main 5c26a178 (primary checkout, vitest run of those two files), and this task's diff does not touch packages/translate or packages/check. Cause: T-CHK-06 (tuple rest) and T-CHK-21 (E230 for rest function types) merged without reconciling these two tests. Not this task's. No merge done; the task stays `review`.
- Needs: a fix on main for those two tests (the T-CHK-24/25 plan items or a repair task), then re-run the closer steps (rebase no-op or trivial, `pnpm check` once, merge).

### 2026-10-06T02:30Z · closer2-T-RUN-03 · review → done (merged)
- Did: second merge-closer (not the implementer, a reviewer or the first closer). Main had moved: T-CHK-27 hotfix, T-FLOW-06, T-FLOW-11, T-BLT-07, T-FLOW-13, T-OUT-05, T-BLT-18, T-OUT-06. Rebased three times as main kept moving (final base a0eea8cc). spec/README and fixtures/README Change History / table rows kept both sides; this task's entry is CCR-EL-198 at README revision 1.209 (main: 1.206 CCR-EL-208, 1.207 CCR-EL-209, 1.208 CCR-EL-210); 009 stays 1.8 and 010 stays 1.6 (their own revisions, unchanged); no other file cited the README revision.
- Regeneration in D-11 order on the rebased tree (all exit 0): gen-tsir-goldens, gen-corpus-lean, `verify --gate --digest`: no file changed, so goldens, corpus and digest equal main and the digest claims part diff is empty.
- Green on the first rebased tree (base 203ce6e9; all unpiped exit 0): five `gen-*.mjs --check`; `rg -n runSingle packages` exit 1; typecheck:packages; check-front-hygiene; check-plan; nine spec/scripts/check-*; `analyze --out` (smt-analyze/3, 0 REFUTED/unconfirmed rows without `lean` or `replayStatus`); two `analyze --bench` cmp identical; targeted vitest (drt, smt, drt-gate, replay-target, analyze*, tsrunner, probe, vitest-projects; 619 tests) exit 0; drt-mutation exit 0 (290 mutants, killed 234, survived 0, equivalent 6, 100 %; it rewrites the committed `.reports/tsl/drt/mutation.json` for the corpus hash only, restored with git checkout, not this task's); `drt --profile pr` then `--profile nightly` LAST exit 0, pr.json, nightly.json and divergences.json cmp identical to committed.
- Full `pnpm check` on that tree: exit 0, 8208 passed, exactly 3 KNOWN-FAILURE lines (evaluate-decision), load 24 at start (1-min), the T-BLT-08 and T-OUT-06 agents' checks were not running at its start except a T-OUT-06 run-check already hours old. An earlier full check on the b3b11f07 base also exit 0 with the same 3.
- After the later rebases (T-OUT-05/-06, T-BLT-18, a0eea8cc; they touch translate deletions, tsir goldens, check-steps, spec text, none of drt/smt/cli) re-ran only what they can affect, all exit 0: goldens/corpus/digest regeneration (no diff), five gen --check, typecheck, hygiene, check-plan, spec checks, analyze + two bench cmp, targeted vitest (615 tests). One FLAKE: in the first targeted run alongside the other files, `packages/drt/test/probe.test.ts` "an oracle line with no request pending is counted on the run that read it, once" failed once (expected 0 to be 1; load was 6 but the project runs spawning tests in parallel); alone 3 of 3 passes and the whole targeted set rerun passes (615/615); it also passed in both full checks. Note for T-TRK: a timing-sensitive stray-line assertion in probe.test.ts.
- Qadi: nothing written under ../qadi by this closer (no census run).
- Gaps: none new.
