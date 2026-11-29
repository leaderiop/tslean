# RUN — One real-TS runner; replay on TS and the Lean oracle

> **Decision:** [D-06](../../decisions/D-06-ts-runner-and-replay.md), as reconciled by [D-10](../../decisions/D-10-reconciliation-and-task-graph.md) §3 (B1), §8 and §12. D-06's "RUN-01" is split into T-BUG-01 (the live crash, fixed in `runTs` only) and T-RUN-01 (the one runner). D-10 adds T-RUN-05 for the encoder–replay wire contract.
> **ADRs:** ADR-EL-015 (counterexamples are replayed on the real TypeScript **and** the Lean oracle), ADR-EL-002 (`smt → tsir, z3-solver` only), ADR-EL-014 (DRT compares through tsl-value/0; Lean `fail`/divergence is out of model).

## Goal

1. **One runner.** `packages/drt/src/tsrunner.ts` is the only module that executes the user's TypeScript. It exposes `openTsRunner` with a total outcome type (`returned | threw | stack | timeout | runner`), and every call resolves: nothing ever throws out of an event handler.
   - It returns structured-clone JS values plus the facts only the worker can see (instances, accessors, symbol keys, holes).
   - `runTs`, `decodeArgs`, the second `WORKER_SOURCE` and smt's `tslToJs` are deleted.
2. **An smt-owned port.** `ReplayTarget` in `packages/smt/src/replay-target.ts`: `replayCounterexample` requires one, `smt` drops `@ts-lean/drt` (ADR-EL-002 restored), and the confirmation rules live on the port.
   - Stack overflow becomes *outside* and never confirms.
   - Two test adapters (scripted, in-process) make smt's replay rules testable without processes.
   - The production adapter lives in `packages/cli/src/replay-target.ts`.
3. **Replay on both sides.** Every replay attempt also asks the Lean oracle, through drt's differential probe `drt/src/probe.ts`, which generalises `runSingle`.
   - Every skip records its reason.
   - A TS/Lean disagreement is a **translation-divergence finding** that never changes the verdict.
   - This works in corpus mode (T-RUN-03), and in `--project` and `--bench` mode through the pipeline's oracle build (T-RUN-04).
4. **One owner of the encoder–replay wire contract.** The result local is spelled once, in `@ts-lean/tsir` `ids.ts`. One smt module binds symbols, parameters are bound by id only, and `evalExpr`'s bare-name fallback is gone (T-RUN-05).
5. **A post-state channel in the DRT oracle protocol** (T-RUN-06). Backward functions (T-OUT-03, ADR-EL-012) are run and compared on their result **and** on the post-state of every mutated argument, on the return path and the throw path, as ADR-EL-014 requires. They are no longer counted as harness failures.

## Findings

| Finding | Summary | Closed by |
|---|---|---|
| B1 | `analyze` crashes on an unused `bigint` parameter | T-BUG-01 (fix + CLI regression test); **T-RUN-01** deletes the patched `runTs` and keeps the test |
| C06.1 | Two TS runners behave differently; replay uses the weaker one | **T-RUN-01** |
| C06.2 | Replay round-trips JS → tsl-value → JS through a second decoder `tslToJs` | **T-RUN-01** |
| C06.3 | Replay never asks the Lean oracle (ADR-EL-015) | **T-RUN-03** (corpus mode), **T-RUN-04** (`--project`, `--bench`) |
| C06.4 | `@ts-lean/smt` imports the DRT runner (ADR-EL-002) | **T-RUN-02** |
| C06.5 | A stack overflow in the real TS confirms a counterexample | **T-RUN-02** |
| C06.6 | The encoder and `reify` share a wire contract no module owns (`__result` spelled ×4, dual binding, bare-name fallback) | **T-RUN-05** |
| C06.7 | The DRT oracle protocol has no post-state channel, so declared-mutated declarations are harness failures and backward functions cannot be validated | **T-RUN-06** |
| C06.8 | A fault that belongs to no call (an unhandled rejection or timer throw after a call returned) is attributed to the next head call as `runner: died` and a neighbour's completed reply can be lost; D-06 does not say what a no-owner fault becomes | **T-RUN-08** |
| C06.11 | `scripts/drt-mutation.mjs` has no post-state mutant class (a dropped write-back, a stale throw-path post-state, swapped post-states, a short post list), and the committed corpus has no backward function to mutate | **T-RUN-11** |
| C06.12 | The post-state mutant class has no `post-long` mutant, `main()`'s `0 targets` exit and the `error` status are untested, the corpus path never runs for real, and the per-class synthetic fallback is undecided | **T-RUN-12** |
| C06.13 | `drt` and `verify` run `lake` synchronously with no bound and no interrupt cleanup (T-RUN-09 closed `analyze` only) | **T-RUN-13** |
| C06.14 | A lake bound above `setTimeout`'s maximum becomes a 1 ms kill (analyze, drt, verify) | **T-RUN-14** |

## Task graph

```mermaid
flowchart LR
  BUG01[T-BUG-01<br/>runTs total, CLI test] --> R1
  V4[T-VAL-04<br/>consumers through codec] --> R1
  OUT01[T-OUT-01] --> R1
  P407([T-P4-07 in flight]) --> R1
  PS17([T-PS-17 in flight]) --> R1
  R1[T-RUN-01<br/>openTsRunner] --> R2[T-RUN-02<br/>ReplayTarget port]
  PIPE04[T-PIPE-04] --> R2
  R2 --> R3[T-RUN-03<br/>probe + Lean side]
  PIPE05[T-PIPE-05<br/>buildOracle] --> R3
  V5[T-VAL-05] --> R3
  CLAIM01[T-CLAIM-01<br/>moduleHash] --> R3
  R3 --> R4[T-RUN-04<br/>--project / --bench oracle]
  PIPE05 --> R4
  R4 --> CLAIM03[T-CLAIM-03] --> R5[T-RUN-05<br/>wire contract]
  BLT07[T-BLT-07] --> R5
  NAME01[T-NAME-01<br/>ids.ts] --> R5
  FLOW01[T-FLOW-01] --> R5
  R1 --> V5
  R3 --> CLAIM04[T-CLAIM-04]
  R4 --> PIPE06[T-PIPE-06]
  OUT03[T-OUT-03<br/>backward mode] --> R6[T-RUN-06<br/>post-state channel]
  R4 --> R6
  CLAIM04 --> R6
  V6[T-VAL-06] --> R6
  P255([T-P2-55 in flight]) --> R6
  R1 --> R8[T-RUN-08<br/>no-owner runner fault: D-06 amendment + runner]
  R1 --> R7[T-RUN-07<br/>regenerate mutation report]
  R7 --> RX
  R8 --> RX
  R1 & R2 & R3 & R4 & R5 & R6 --> RX[T-RUN-EXIT]
  R1 --> PIPE05[T-PIPE-05]
  R5 --> PIPE06
  PS18([T-PS-18, T-PS-22 in flight]) --> R5
  BLT08[T-BLT-08] --> R5
```

**Sequencing.**
- `drt/src/run.ts` changes in the order T-P4-07 → VAL-01 → VAL-02 → VAL-04 → **RUN-01** → **RUN-03** → CLAIM-04.
- `smt/src/reify.ts` changes in the order T-PS-17 → VAL-02 → VAL-04 → **RUN-01** → **RUN-02** → **RUN-03** → CLAIM-03 → **RUN-05**.
- `cli/src/commands/analyze.ts` changes in the order … → PIPE-04 → **RUN-02** → **RUN-03** → **RUN-04** → CLAIM-03 → **RUN-05** (all from D-10 §8).
- **Level words.** RUN tasks never change what a level means. `ReplayEvidence.verdict` keeps `"REFUTED" | "unconfirmed"` until T-CLAIM-03 turns it into the raw `confirmed` fact that `claims.ts` judges (D-08).
- **Report format.** The one `smt-analyze/3` bump is made by T-RUN-03 (D-10 §8). It carries the Lean side, the findings and the module hashes (`moduleHash` from T-CLAIM-01).

**Filed later (PROTOCOL §6.5).**
- **T-RUN-07** (regenerate `.reports/tsl/drt/mutation.json`, filed 2026-10-04) now runs after every epic that can change the corpus text, because the full regeneration takes about 6 hours at `--jobs 3` and a report made before a later corpus change is stale again; it also carries the staleness gate (see its file). T-RUN-EXIT depends on it.
- **T-RUN-08** (a fault that belongs to no call; D-06 Amendment A1 plus the runner change; filed 2026-10-05 from the T-RUN-01 reviewer's open D-06 question, previously prose in the T-RUN-01 handoff only) depends on T-RUN-01 and touches only `drt/src/tsrunner.ts` and its tests, so it overlaps no other open task. T-RUN-EXIT depends on it.
- **T-RUN-11** (a post-state mutant class in `scripts/drt-mutation.mjs`, filed 2026-10-08 from the T-RUN-06 implementer's follow-ups) follows T-RUN-06 and precedes T-RUN-07, which regenerates the report and must hash the synthetic backward program the class targets; T-RUN-EXIT depends on it.
- **T-RUN-12** (the T-RUN-11 gaps: a `post-long` mutant, a spawn test of `main()`'s `0 targets` exit and the `error` status, the corpus path run on a corpus-shaped root, the per-class fallback decided; filed 2026-10-08 from the T-RUN-11 reviewer's open items) follows T-RUN-11 and precedes T-RUN-07, which regenerates the report once the class set is final (`depends_on` edge added in the filing commit; T-RUN-12 touches only `scripts/drt-mutation.mjs`, its `.d.mts`, the already-spawning `tests/drt-mutation-post-state.test.ts` and the shared builder, so it adds no `vitest.config.ts` edge); T-RUN-EXIT depends on it.
- **T-RUN-13** (`drt` and `verify` bound their `lake` builds and clean up on SIGINT/SIGTERM with the pieces T-RUN-09 built; filed 2026-10-11 from the T-RUN-09 implementation) follows T-RUN-09 and T-CLAIM-09 (V8 on `docs/cli.md`).

**Cross-epic edges (added by the planner):**
- T-RUN-01 edits `packages/drt/test/run.test.ts` (in `touches`), which constructs `ModuleWorker` at `:131, :243, :259`. T-PIPE-05 later moves that file's corpus section into `packages/cli/test/drt-gate.test.ts`; the edge `T-PIPE-05 depends_on T-RUN-01` orders them (critical path unchanged).
- **T-RUN-06** adds 2.5 agent-days to the programme's critical path (36 → 38.5), because it follows T-OUT-03. That comes with the scope C06.7 adds, not with the ordering.
- T-RUN-05 edits `packages/front/src/specs.ts` (in `touches`), which spells `l:${RESULT_NAME}` at `:644` and holds `RESULT_NAME` at `:235`; T-PS-18 and T-PS-22 held it in flight, so T-RUN-05 depends on both (V10). T-RUN-05 also edits `cli/src/commands/analyze.ts` before T-PIPE-06 (edge `T-PIPE-06 depends_on T-RUN-05`).
- T-RUN-05 depends on T-BLT-08 and **takes over its `libCallForm` follow-up**: it adds `form` to `smt/test/precision.test.ts`'s hand-built nodes, switches `smt/src/encode.ts` to `expr.form`, and deletes `libCallForm` from `tsir/src/builtins/forms.ts` (closing the last part of C03.6).

## Spec and CCRs

| Task | Spec change |
|---|---|
| T-RUN-02 | EL-COMP-010 §7: `stack` is outside and never confirms. Cite the RUN-03 CCR if the text lands there, or reserve its own. |
| T-RUN-03 | EL-COMP-010 §7: the port, the Lean side, the finding table, skip reasons, `smt-analyze/3`. EL-COMP-009 §7: the differential probe. One CCR. `docs/cli.md` gets `--oracle` and `--lean-replay`. |
| T-RUN-04 | `docs/cli.md` (not normative): project and bench oracle builds, `oracleBuildMs` |
| T-RUN-05 | none normative, unless spec 005 §2's wording of the result binding changes (then a CCR) |
| T-RUN-06 | EL-COMP-009 §7.2 (`okPost`/`throwPost` answers), §7.3 (post codecs), §8.1–§8.3 (the post-state comparison, `post/ok` and `post/throw`, missing or extra post is harness), §8.6 (blind spot rewritten). One CCR. |

No ADR changes: ADR-EL-015 is implemented as written, and ADR-EL-002 is restored.

## Exit gate (T-RUN-EXIT)

These are D-06's Verification section, plus D-01's requirement that the seeded-bug harness re-runs against the unified runner.

1. The bigint reproduction yields REFUTED with a written report: `packages/cli/test/analyze-bigint.test.ts`, unchanged since T-BUG-01 except the `lean` field that T-RUN-03 added.
2. `rg -n 'runTs|tslToJs|decodeArgs|TsRunOutcome|TsRunRequest' packages` gives nothing. `packages/smt/package.json` lists no `@ts-lean/drt`, and `rg -n '@ts-lean/drt' packages/smt` gives nothing. Exactly one `WORKER_SOURCE` exists, in `drt/src/tsrunner.ts`.
3. The runner property test passes 1000 generated sequences with no uncaught exception.
4. DRT `pr` and nightly reports are unchanged by T-RUN-01 and T-RUN-03, apart from fields added deliberately.
5. SMT unit-test wall time drops, recorded before and after in T-RUN-02's handoff.
6. **ADR-EL-015 audit:** every REFUTED and unconfirmed row in `ts-lean analyze` over `fixtures/apps`, `--bench`, and a `--project` fixture carries a Lean side that is `agree`, `diverge`, `outside`, `harness` or `skipped` with a reason. None is missing.
7. `node scripts/drt-mutation.mjs` still detects 100 % against the unified runner (T-P4-07's harness).
8. **Post-state.** Backward functions run under DRT. The end-to-end test agrees, and it catches both seeded post-state bugs (throw path and ok path). No declaration is a harness failure because it declares mutated parameters.

## Risks

- **Oracle build cost in analyze.** It is lazy (only when a counterexample reaches replay), built once per run, and skippable with `--lean-replay off`, which every row then reports.
- **Fake and real oracle drift.** T-RUN-03 keeps one real-oracle end-to-end test.
- **`stack → outside` changes a verdict class** (T-RUN-02). The CCR states it, and the bench's scalar classes do not recurse.
- **The in-flight T-P4-07 and T-PS-17** hold `run.ts`, `arbitrary.ts`, `reify.ts` and the smt tests. T-RUN-01 cannot be claimed before both are done.
