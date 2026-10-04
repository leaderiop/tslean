---
id: T-RUN-08
title: "Decide and implement what a runner fault with no owning call becomes (an unhandled rejection after a call returned must not turn the next call into `runner: died`)"
phase: RUN
lane: drt
status: review
owner: impl-RUN08
claimed_at: 2026-10-04T23:03Z
size: M
priority: normal
depends_on: [T-RUN-01]
human_gate: null
touches:
  - ".tasks/decisions/D-06-ts-runner-and-replay.md"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/tsrunner.property.test.ts"
  - "packages/drt/test/tsrunner.fixtures.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014, ADR-EL-015]
evidence: []
ccr: null
decision: [D-06]
findings: [C06.8]
fulfils: []
relates: [T-RUN-01, T-RUN-02, T-RUN-03, T-BUG-01]
---

# T-RUN-08 — A runner fault that belongs to no call

> **Filed 2026-10-05 under PROTOCOL §6.5.** It was recorded only as prose in the T-RUN-01 handoff ("Open: D-06 policy question", at the round-2 request and again at the review/merge entry, which asked the coordinator to file it). Neither T-RUN-01's nor the RUN epic's task list tracks it: T-RUN-02 to T-RUN-07 do not mention it (`rg -n "no-owner|owning call|unhandled rejection" .tasks/epics/RUN` found only the T-RUN-01 handoff). It is a separate task because D-06 must first be amended (a decision), and because it changes `tsrunner.ts` after T-RUN-01 closed it.

## Goal
D-06 states what a fault that belongs to no call becomes, and the runner implements it: a late unhandled rejection or timer throw in the user's module, after the call that created it has already returned, is never reported as a `runner: died` outcome of an innocent neighbouring call, and a neighbour's completed reply is never lost to it. The reproduction batch gives the neighbours' real results in 200 of 200 runs (deterministically, not 59 of 60).

## Why
Measured by the T-RUN-01 reviewer with `export const leaky = () => { Promise.reject(new Error("rej")); return 9 }` and a batch `[count, leaky, count, count]`:
- per-module isolation: 59 of 60 runs gave `1, 9, died, 1`, one gave `died, 9, died, 1`;
- per-call isolation: 59 of 60 gave `1, 9, 1, 1`, one gave `1, died, 1, 1`.
The cause (`packages/drt/src/tsrunner.ts`, `worker.on("error")` at about `:281`, `fault()` at about `:355`): the worker thread dies with an uncaught error that the parent sees on the `error` event, a different channel from the `message` channel that carries replies. When the fault arrives the parent attributes it to whichever call is at the head of the queue, which is the next call, not the call that created it; and the reply of a call that had already completed can still be in flight, so it can be lost in the race. D-06 Decision 1 to 3 require totality (one outcome per call, in order, never rejects), which holds; they do not say what a fault with no owner becomes. Consequences today: DRT turns `runner: died` into `harness` (the gate fails loudly), replay into `unconfirmed` (never REFUTED), so no divergence or confirmation can be fabricated; but an innocent call's real result (possibly a real divergence) becomes a loud non-verdict, and the result depends on thread scheduling. The behaviour is the legacy `ModuleWorker`'s, preserved by T-RUN-01 (reviewer's ruling: not blocking, needs a decision). The reviewer also noted that a per-call "started" acknowledgement alone would not fix it, because the neighbour's reply was already in flight when the error arrived.

## Findings addressed
- **C06.8** (new, `.tasks/FINDINGS.md`): closed in full.

## Decision
- **D-06 Decisions 1 to 3 (total outcome type, one runner) stand.** This task adds **Amendment A1** to `.tasks/decisions/D-06-ts-runner-and-replay.md`: the policy for a fault with no owning call. D-06 is silent on the case, so this is a clarification appended to the record (status stays `decided`), not a reversal; if the chosen policy changes the `TsOutcome` union or the `TsRunner` interface that consumers compile against, write it as a superseding record per PROTOCOL §10 and D-01 instead and cite it here.

## Read first
- `.tasks/decisions/D-06-ts-runner-and-replay.md`: Decision 1 to 3 and 8, the Interface sketch, "Runner interface" / "Runner property test" under Tests, Open risks.
- `packages/drt/src/tsrunner.ts`: the worker source (`WORKER_SOURCE`: how replies are posted, where `unhandledRejection` / `uncaughtException` are or are not handled), `worker.on("message" | "error" | "exit")`, `fault()`, generations (`gen`), restart counter, `closed`, the "died idle" path (a fault on an empty queue is a silent replacement: that case is already correct and stays).
- T-RUN-01's handoff entries: "Known, kept (total but imprecise)", the KNOWN race measurement, and the "Open" entries; the property test `tsrunner.property.test.ts` (its "returned or runner" allowance for this race must be tightened by this task).
- Consumers of `TsOutcome`: `packages/drt/src/run.ts#captureNode` (`runner` to `harness`), `packages/smt/src/reify.ts#replayOnce` (`runner` to `unconfirmed`).

## Deliverables
1. **Amendment A1 in D-06** deciding, with the measured reproduction as evidence, between at least these options (the author may add others, and must state why the rejected ones lose):
   - **(A) separate fault event:** a no-owner fault is not an outcome of any call. The runner records it and surfaces it out of band (a `faults()` list read on `close()` or after `run()`, or a callback in `TsRunnerOptions`), consumers decide (DRT: a harness note on the module, not on a call; replay: ignored or a warning). Calls are attributed only when the fault provably belongs to them. Needs a way to prove ownership (below).
   - **(B) retry of unstarted calls:** after a fault the runner restarts the worker and re-runs the calls whose reply it has not received and that the worker never started (needs a per-call started acknowledgement); started calls get `runner: died`. Re-running a call that completed but whose reply was lost would double its side effects and is not allowed.
   - **(C) in-band faults:** install `process.on("unhandledRejection" | "uncaughtException")` inside the worker, post `{ fault, afterSeq }` on the SAME `message` channel as replies, then let the worker continue (it is still alive and its state is unchanged by a rejection). Ordering with replies is then deterministic: a fault posted after the reply of call N belongs to no call and is the "fault event" of option (A); a fault posted while call N+1 is running (its own sync throw is already a `threw`) is attributed by sequence number, not by queue position. A truly fatal death (`process.exit`, OOM, a throw in a native callback) stays `died` for the call that was running.
   The amendment records the chosen policy, the invariant it gives ("a call's outcome never depends on a fault another call caused"), the consumer behaviour of each outcome and event, and the effect on D-06's totality statement and on the property test.
2. **`packages/drt/src/tsrunner.ts`:** the chosen policy. `TsOutcome` keeps its five tags unless the amendment says otherwise (adding a tag forces `run.ts` and `reify.ts` switches; if so, list them in `touches` in a plan commit, ordered after T-RUN-02/03/05 and T-CLAIM-03/04 by V8). The fault of an idle worker with an empty queue stays a silent replacement unless the amendment surfaces it.
3. **Tests (`tsrunner.test.ts`, `tsrunner.fixtures.ts`, `tsrunner.property.test.ts`):**
   - the reproduction as a table row run 200 times in a loop (batch `[count, leaky, count, count]`) under both isolations: every iteration yields `1, 9, 1, 1` (per-module) and `1, 9, 1, 1` (per-call), never `died`; assert the faults surface per the amendment (event or list contains exactly one entry naming the rejection message);
   - variants: a late `setTimeout(() => { throw new Error("t") })`; a rejection that fires while the NEXT call is running (a long async neighbour must still return); two leaky calls in a row; a leaky call that is the last one (fault arrives after the queue drained, then `close()`); a rejection created by a call that then times out (the timeout owns it, a single `timeout` outcome);
   - what stays `died`: `process.exit(3)` in a call and in module top level (T-RUN-01's rows, unchanged), a worker killed while a call runs;
   - the property test's "returned or runner" allowance for the late-rejection behaviour is replaced by the exact expectation; the sequence generator gains the leaky behaviour.
4. **Consumer check (no code change expected):** a short note in the handoff on `captureNode` and `replayOnce` for the surfaced event, and a test in `packages/drt/test/run.test.ts` only if the amendment changes what DRT does with it (then add `packages/drt/src/run.ts` and `packages/drt/test/run.test.ts` to `touches` first).

## Interface
```ts
// packages/drt/src/tsrunner.ts. Final shape fixed by Amendment A1; the invariant is fixed here.
// Invariant: for any batch, the outcome of call i depends only on call i's own behaviour,
// except when the worker is killed while call i runs (then `runner: died` for i).
// A fault with no owning call is reported once, out of band, and never as a call outcome.
// Candidate surface (option A or C): TsRunner.faults(): readonly { readonly message: string; readonly afterCall: number }[]
```

## Instructions
1. Reproduce first: add the 200-iteration row and watch it fail on current `main` (record how many iterations give `died`; the reviewer measured 1 in 60 to 59 in 60 depending on isolation).
2. Prototype option (C) in the worker (cheapest, ordering is deterministic because replies and faults share one channel) and measure; if it fails for a reason the amendment can state (for example a fault that cannot be intercepted in the worker), evaluate (A) with another ownership proof, then (B).
3. Write Amendment A1 with the decision and the measurements, then implement exactly that.
4. Run `pnpm exec vitest run packages/drt packages/smt/test/reify.test.ts packages/cli/test/analyze-bigint.test.ts`. Check the DRT reports are unchanged: `node scripts/check-steps/80-drt-pr.mjs` or `ts-lean drt --profile pr` and `cmp` against the committed `.reports/tsl/drt/pr.json`.

## Tests replaced (deleted / moved)
- **New at the interface:** the late-fault rows and the exact property-test expectation.
- **Deleted:** the "returned or runner" allowance for the late-rejection race in `tsrunner.test.ts` / `tsrunner.property.test.ts` (it pinned the imprecision; it is replaced by the exact expectation and listed in the handoff).
- **Kept unchanged (regression guards):** every T-RUN-01 table row (30+), `run.test.ts`, `analyze-bigint.test.ts`, the DRT reports.

## Acceptance criteria
- [x] Amendment A1 exists in D-06, names the chosen option, the invariant and the measurements; `node .tasks/tracker.mjs` accepts the decision reference.
- [x] The reproduction row fails on the pre-change runner (count of `died` iterations recorded) and passes 200 of 200 after, under per-module and per-call isolation; run it three times.
- [x] `pnpm exec vitest run packages/drt` exits 0, including the property test with the exact expectation (1000 generated sequences, no uncaught exception).
- [x] Mutation expectations, recorded with KILLED or SURVIVED and a reason for any survivor: (M1) attribute the fault to the head call again (queue position instead of the policy's rule) KILLED by the reproduction row; (M2) drop the fault surfacing KILLED by the faults assertion; (M3) drop the sequence check on an in-band fault KILLED by the rejection-during-next-call row; (M4) treat `process.exit` as a no-owner fault KILLED by the `died` rows; (M5) lose a reply when the fault arrives first KILLED by the reproduction row.
- [x] `ts-lean drt --profile pr` output is byte-identical to the committed `.reports/tsl/drt/pr.json` (`cmp`), and `.reports/tsl/drt/nightly.json` likewise if run.
- [x] If Amendment A1 changes normative text in `spec/components/009-drt-encoding.md` or `010-*`: a CCR reserved in the claim commit (`ccr:`) and `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0; otherwise `ccr: null` stays and the handoff says why none is needed.
- [ ] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **No double execution.** Any retry (option B) must never re-run a call whose side effects may have happened; the module state is the user's.
- **Channel ordering is the heart of the bug.** `worker.on("error")` and `worker.on("message")` are different channels; any fix that still compares an `error` event with a message by arrival time keeps the race. Order by a sequence number carried on the message channel.
- **Totality stays.** `run()` never rejects and resolves within `loadTimeoutMs + n * timeoutMs`; the new event path must not add an unbounded wait for a fault that never comes.
- **Do not hide real deaths.** A module that exits the process or crashes while a call runs is still `runner: died` for that call (T-RUN-01 pins it).
- **Shared file.** `packages/drt/src/tsrunner.ts` was last edited by T-RUN-01 (done) and is read by T-RUN-02/03/05 consumers only; if a later task adds it to `touches`, order the pair by `depends_on` in a plan commit.

## Out of scope
- Replay's decision about what to do with a surfaced fault (T-RUN-03 owns the replay report; this task only exposes the event).
- Changing `timeout` / `stack` semantics, the bigint violation text, or the oracle protocol (T-RUN-06).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T23:00Z · impl-RUN08 · claimed → review
- Did: D-06 Amendment A1 (option C, in-band faults, surfaced as `TsRunner.faults()`; plus optional per-call `TsCall.timeoutMs`). `tsrunner.ts`: worker installs `unhandledRejection`/`uncaughtException` handlers that post `{ fault }` on the reply channel (cap 64, 500 chars), yields one `setImmediate` before each reply (so a rejection of a call precedes its own reply, deterministic in both isolations), parent records `{ message, afterCall }` (cap 1000), never settles or kills on it; `process.exit`/OOM/termination stay `died`. Tests: reproduction rows x200 under both isolations, 14 variant rows (timer throw, rejection during the next call, two leaky in a row, leaky last then close, rejection of a call that times out, afterCall after a timeout, exit-after-leaky, exit in call, external terminate, rejection at load, flood and unprintable reason, emitUncaught), the asyncCrash row rewritten (timeout + fault), the lateReject "returned or runner" test deleted, `lateThrow` row folded. Property test: leaky rows added with exact expectation; timing made deterministic (150 ms budget only for rows that never complete via per-call `timeoutMs`, 120 s for the rest and for loading), run as 4 concurrent streams of 250 (same 1000 sequences count).
- Reproduction (old runner, 200 runs of `[count, leaky, count, count]`): per-module 0/200 correct (176 `1,9,died,1`, 19 `died,9,died,1`, 4 `died,died,1,2`, 1 `1,died,1,2`); per-call 169/200 (31 with `died`). New runner: 200/200 per-module (`1,9,2,3`, module counter) and 200/200 per-call (`1,9,1,1`); the committed test runs the loop in every full run (3 runs of tsrunner.test.ts green).
- Acceptance:
  - `pnpm exec vitest run packages/drt packages/smt/test/reify.test.ts packages/cli/test/analyze-bigint.test.ts` exit 0, 206 passed (9 files)
  - property test alone: exit 0, 30 s wall at load ~34 (was ~121 s); 20 consecutive runs with 8 busy loops, machine load average 107 at the end: 20/20 exit 0, 30-35 s each
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node .tasks/tracker.mjs` exit 0; `node scripts/check-plan.mjs` exit 0
  - `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out .tmp/drt-pr` exit 0, pr.json `cmp` identical; then `--profile nightly --out .tmp/drt-n` exit 0 (1000070 cases, 128 s), nightly.json and divergences.json `cmp` identical to `.reports/tsl/drt/` (the pr run's divergences.json differs only in `"profile"`, the committed one is nightly's, as before)
  - full `pnpm check`: not run (diff touches no scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, schema.ts); no CCR (no spec text changes; `ccr: null`); no new spawning test file (tsrunner tests already in SPAWNING_TESTS)
- Tree: see commit. Base 557f9bb6.
- Baseline-only: not applicable (reviewer's full run).
- Probes (mutations of tsrunner.ts, run against the 22 fault/exit/died rows of tsrunner.test.ts): M1 fault attributed to the head call as `died`: KILLED (13 failed). M2 drop fault surfacing: KILLED (12). M3 afterCall always -1: KILLED (7). M4 ignore the worker `exit` event (exit treated as no-owner): KILLED (7). M5 remove the yield before the reply: KILLED (6; per-call faults lost). M6 no handlers in the worker: KILLED (14). M7 timed-out call not counted as settled: KILLED (1). M8 a fault message pops the head call (loses its reply): KILLED by hanging (the suite never finished; I stopped it by pid after 13 min, so this is a detection by non-termination, not by an assertion). M9 no cap in the worker: KILLED (1). Not mutated: the cap of 1000 in the parent (log growth bound, no test floods 1000), and the per-call `timeoutMs` default (covered by the property test and the timeout rows only indirectly): survivors, accepted.
- Regenerated artifacts: unchanged (DRT pr/nightly cmp-identical).
- Flakes: none observed.
- Evidence: this entry; D-06 Amendment A1.
- Deviations: (1) `faults()` attributes nothing: the task's option C says a fault posted while call N+1 runs is "attributed by sequence number"; A1 instead never attributes (undecidable), it positions the fault (`afterCall`). Stated in A1 with the reason. (2) A call that never settles while an unrelated exception is raised is now `timeout` instead of `died` (A1 item 5; the test `asyncCrash` was rewritten). (3) Added optional `TsCall.timeoutMs` (coordinator's extra requirement: deterministic property test), recorded in A1. (4) Property test: 4 concurrent streams x 250 instead of 1 x 1000 (same count, faster).
- Open: consumers do not read `faults()`; DRT/replay reporting of it belongs to T-RUN-03 (suggest it cites A1; nothing filed). In per-call isolation a timer fault after the reply is unobservable by design. Test doubles of `TsRunner` need `faults()` (none exist in packages on main or on the T-RUN-02 branch). Not filed: a controllable-clock option for the runner (not needed after `timeoutMs`).
- Next: T-RUN-02's consumers (smt ReplayTarget, cli replay-target.ts, drt run.ts captureNode) compile and pass unchanged against this runner (typecheck + drt tests on this branch; the replay-target adapter itself was merged after my branch point and was not run against it: reviewer should rebase and run `packages/cli/test/replay-target.test.ts`).
