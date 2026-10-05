---
id: T-RUN-08
title: "Decide and implement what a runner fault with no owning call becomes (an unhandled rejection after a call returned must not turn the next call into `runner: died`)"
phase: RUN
lane: drt
status: done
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
- [x] `pnpm check` exits 0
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

### 2026-10-05T02:30Z · reviewer-RUN08 · review → in-progress (changes requested)
- Did: independent review of c0bf8d9f (rebased onto main e09260f7 as af6ce7c1, nothing conflicted). Read A1, the runner diff and all new rows; hostile probes; 21 mutations. No spec/009/010 normative text changes (009 §8.1 already says "a Node call that does not finish while Lean answers" is a divergence; no §8.3 observation names an unhandled rejection), so `ccr: null` is right. The design (option C, in-band, deterministic position, never an outcome) is sound and I would approve it; the findings below are small but real, and cheap, so not deferred.
- Acceptance (real exit codes, rebased tree, load 25 to 150):
  - `pnpm exec vitest run packages/drt packages/smt packages/cli/test/replay-target.test.ts packages/cli/test/analyze-bigint.test.ts` exit 0, 387 passed
  - property test alone x12 under 8 busy loops (load 87 to 157): 12/12 exit 0, 31 to 63 s
  - 200-batch [count, leaky, count, count] myself: old runner per-module 0/200, per-call 180/200; new 200/200 and 200/200
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node .tasks/tracker.mjs` exit 1 only because TRACKER.md is regenerated at merge (status review/in-progress is not in it yet; `--write` changes exactly the RUN row; expected)
  - `drt --profile pr` exit 0, pr.json cmp identical; `--profile nightly` (LAST) exit 0, nightly.json and divergences.json cmp identical
  - full `pnpm check`: not run (outcome is changes-requested)
- Probes: M1 to M9 reproduced: M1..M7 and M9 KILLED (12, 11, 7, 3, 6, 12, 1, 1 failures); M8 (fault pops head) NOT killed by an assertion: the suite hangs (300 s wall cut by my `timeout`), because the 200-iteration rows carry an explicit 300000 ms test timeout and no per-iteration bound. Own: N1 yield after reply KILLED (6); N2 afterCall off by one KILLED (6); N3 a fault bumps lastReplied SURVIVED (two faults between the same replies are never asserted to share afterCall); N4a cap 65 KILLED; N4b cap 63 SURVIVED (flood test asserts <=64 and >0, not ==64); N6 faults cleared on restart KILLED (5); N9 drop the unhandledRejection handler SURVIVED (equivalent for Error reasons: Node 'throw' mode turns it into uncaughtException with the same message; differs only for non-Error reasons, whose message becomes the ERR_UNHANDLED_REJECTION text); N10 drop the uncaughtException handler KILLED (2); N11 ignore per-call timeoutMs: survives the fault rows, KILLED by the property test by hang (>200 s, cut by `timeout`); N12 faults() returns the live array SURVIVED (harmless unless a consumer mutates it); N13 drop faults that arrive before ready SURVIVED (rejects-on-load only asserts the call returns).
  - Probes at the public interface (logging, watchdog 60 s, close() each): removeAllListeners of both events then a leaky call: the leaky call is `died` (per-module) and in per-call even the earlier removeAll call was `died` once (the pipelined next call runs speculatively in the worker whose reply was just posted, an `error` event can overtake the reply): total, but the invariant is broken by hostile code. User handlers installed on top of ours: fine. `process.exit` patched to a no-op: fine. Timer throw while a long async call runs: call returns, fault recorded. Non-Error throw, forged `{fault}` message from user code (existing forgeability, as `{id}` replies were): fine. FINDING F1: a call that does `globalThis.setImmediate = () => 0` (or `= undefined`, or replaces `Promise`) now gets `timeout` (and a worker restart) instead of its value, because the new yield runs on the user-patchable globals; the pre-change runner returned the value. A fake-timer library in the module under test does exactly this. Under DRT it becomes `timeout/ok` (a false divergence); in replay `failed` (unconfirmed, safe).
  - speculative execution: with per-call isolation the worker keeps executing the next pipelined call after posting a reply until `terminate()` lands (T-RUN-01 design, not new). A1 item 6 says the worker "ends with its call"; the fault rows hide this only because replies and faults of the stale generation are dropped. Statement should be exact.
- Rulings requested by the coordinator:
  - died to timeout for an async call that never settles while an unrelated exception fires: sound. DRT: 009 §8.1 already makes "does not finish while Lean answers" a divergence, so `timeout/ok` is the correct classification of the call's own behaviour; before it was `harness` only by accident of the exception; replay: `timeout` and `died` both map to `failed`, unconfirmed. Accepted.
  - `faults()` ignored by DRT/replay: nothing that confirmed or refuted before can now be wrongly confirmed or refuted. But one behaviour DID change silently: a module whose function leaves an unhandled rejection used to fail the DRT gate sometimes as `harness` (by accident, scheduling dependent) and now passes silently. 009 does not list it as an observation, so the spec does not require a failure, but real Node would crash the process on it. T-RUN-03 (which owns the report) should decide whether a fault is a DRT §8.3-style observation (that would need a CCR) or a warning, and replay should at least print it; do not file, A1 already says T-RUN-03 owns it.
  - no CCR: correct.
  - M8 hang: not acceptable detection. CI would burn 5 minutes per looping row (2 rows, plus the property test by hang for N11) before reporting, and the failure message is "timed out", not the assertion. A bounded per-iteration race (see requests) fixes it.
- Requested changes:
  1. (F1) In the worker capture `setImmediate`, `Promise` and `parentPort.postMessage` (and `process.on`) once at start and use only the captured references in `drain`, so patching a global in a call cannot change that call's outcome. Test: calls that set `globalThis.setImmediate = () => 0`, `= undefined` and replace `Promise` return their value, neighbours unaffected, both isolations.
  2. (F2) Tests that kill the survivors: two rejections in one call give two faults with the same `afterCall` (N3); the flood leaves exactly 64 faults (N4b); `rejects-on-load` asserts `faults()` equals `[{ message: "at load", afterCall: -1 }]` (N13).
  3. (F3) Bound the 200-iteration rows and the repro tests: wrap each `runner.run` in a race against a short watchdog (for example 30 s) that fails the assertion with the iteration number, and lower the 300000 ms test timeouts to a value calibrated to the measured time (about 30 to 60 s). The property test likewise should fail within one test timeout, not hang (N11). Re-run M8 and N11 to show they now fail an assertion in under a minute.
  4. (F4) A1 text: state the limits (user code that removes the worker's handlers or calls the process APIs turns a later rejection into a death of the call then running; per-call workers run the next pipelined call speculatively until terminated, their output is discarded by generation), and replace "the same 1000 sequences" (the property test now draws 4 x 250 from four seeds, not the original 1000).
- Flakes: none. Load average 25 to 157 during my runs.
- Deviations: the implementer's 4 deviations accepted (unattributed faults, died to timeout, `TsCall.timeoutMs`, 4 x 250 streams).
- Next: after F1 to F4, I re-run steps 1 to 4 on the new diff (fault rows, M8/N11/N3/N4b/N13 plus the F1 probe), then the full gate once and merge.

### 2026-10-05T04:00Z · impl-RUN08 · in-progress → review (round 2: F1 to F4)
- Did: F1 `tsrunner.ts` worker captures `Promise`, `setImmediate`, `postMessage` (bound), `process.on` and `process.listeners` once before the import and uses only those; the two handlers are re-installed after every call and after the import (`ensureHandlers`), so `process.removeAllListeners` inside a call no longer costs the rejection. Rows: `patchImmediateUndefined/Noop`, `patchPromise`, `patchProcessOn`, `patchPostMessage` (both isolations, values and no restart), `removeAllThenReject` (20 iterations x 2 isolations). F2 rows for N3 (two rejections share `afterCall`), N4b (exactly 64), N13 (`rejects-on-load` asserts `[{ message: "at load", afterCall: -1 }]`), N9 (non-Error reason `"plain string"`), N12 (`faults()` copy), N14 (500-char cut), per-call `timeoutMs`. F3 every run in the 200-iteration rows and in the property test is raced against a watchdog (20 s / 30 s) naming the iteration or sequence, the loop tests' timeout is 90 s (measured 12 s per-module, 49 s per-call at load 40), the property test 180 s with `endOnFailure`; the per-call budget row is first in its describe. F4 A1: limits section, exact per-call wording (terminate lands later, stale generation dropped), 4 x 250 streams, item 7 (captured globals), behaviour change.
- Behaviour change (recorded in A1): a module that leaves an unhandled rejection used to fail the DRT gate sometimes as `harness` (scheduling accident) and now passes silently; EL-COMP-009 lists no unhandled-rejection observation. T-RUN-03 decides between a 009 section 8.3 style observation (needs a CCR) and a warning; `faults()` is the data for it. Not edited here.
- Acceptance (rebased onto main 0619aac2):
  - `pnpm exec vitest run packages/drt packages/smt packages/cli/test/replay-target.test.ts packages/cli/test/analyze-bigint.test.ts` exit 0, 399 passed (24 files)
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (`node .tasks/tracker.mjs` only reports TRACKER stale until the merge regenerates it, as the reviewer noted)
  - property test x6 under 8 busy loops (load 41 to 68; loops killed by pid): 6/6 exit 0, 32 to 46 s
  - `drt --profile pr` exit 0, pr.json cmp identical; then `--profile nightly` exit 0, nightly.json and divergences.json cmp identical
  - full `pnpm check`: not run (reviewer does it)
- Probes (26 mutants of tsrunner.ts, each under `timeout 120`; filter `no call|exit|died`, `--bail 1` from here on): KILLED M1 fault attributed to head (18 failed), M2 drop surfacing (18), M3 afterCall -1 (8), M4 ignore exit event (bail: 6 s), M5 no yield (10), M6 no handlers (19), M7 timed-out call not settled (1), M8 fault pops head (bail: 32 s, by the iteration watchdog; also the property test, 31 s), M9 no worker cap (2), N1 yield after reply (10), N2 afterCall off by one (14), N3 fault bumps lastReplied (1), N4 cap 63 (1), N4c cap 65 (2), N9 no unhandledRejection handler (1), N10 no uncaughtException handler (4), N11 ignore call timeoutMs (19 s on the table, 31 s on the property test), N12 live array (1), F1a raw setImmediate (2), F1b raw Promise (1), F1c raw postMessage (1), F1d no re-install after a call (1), N14 no 500 cut (1), N15 stale-generation fault recorded (8). SURVIVED, equivalent: N13 (`reply.fault` ignored before `ready`) and N16 (no handler install before the import): both survive because a rejection raised by module top level is processed after the import promise settles, so the handler installed after the import (kept in both paths) does the work; the initial install is defence in depth for a rejection processed earlier, not observable here. Without `--bail`, M4/M8 still ended in the 120 s external timeout in the first batch because vitest runs the other 59 tests (each up to its 5 s default) after the first failure; with `--bail 1` they fail in 6 to 32 s, and the first failing assertion appears within 20 s even without bail.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: (1) handlers are re-installed after each call (beyond the review's ask), which makes `removeAllListeners` inside a call harmless; the residual case (removal from a later turn) is stated in A1 Limits. (2) N13 and N16 accepted as equivalent.
- Open: none new; T-RUN-03 decision above.
- Next: reviewer re-runs steps 1 to 4 and the full gate.

### 2026-10-05T03:45Z · reviewer-RUN08 · review → done (approved, round 2)
- Did: re-reviewed ae248fce (F1 to F4) rebased onto main a58d6326. Added one row of my own (fixtures `throws-during-load.ts` plus a test in tsrunner.test.ts: a timer that throws during a top-level await is a fault before ready) to kill N13/N16, which were not equivalent (without the initial handler install the worker dies at load: `runner: died`, verified by probe). Re-install of the handlers after every call: no attribution change (it runs before the yield, in the same turn as the call's synchronous part; a rejection raised by an async call that removed the handlers mid-await is still the stated limit), cost is two `listeners()` copies per call; accepted.
- Acceptance (exit codes, no tails):
  - `pnpm exec vitest run packages/drt packages/smt packages/cli/test/replay-target.test.ts packages/cli/test/analyze-bigint.test.ts` exit 0, 400 passed (24 files)
  - property test x9 under 8 busy loops (load 32 to 57): 9/9 exit 0, 33 to 34 s; my loops killed by pid
  - 200-batch myself: new per-module 200/200, per-call 200/200 (old: 0/200, 180/200)
  - `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0; `drt --profile pr` 0 cmp identical; `--profile nightly` (last) 0, nightly.json and divergences.json cmp identical
  - full `pnpm check` on the rebased tree: exit 0, exactly the 3 evaluate-decision KNOWN-FAILURE lines (plus the control test line), load 36 to 48. baseline-only: yes
- Probes: F1 and 17 broader patch probes (delete/replace Promise.prototype.then, setTimeout, clearTimeout, queueMicrotask, structuredClone, JSON, MessageChannel, process.exit, process.on/listeners, freeze globalThis, freeze prototypes, Set/Map/Object undefined, Error.prototype.message, remove handlers then reject in the same call, async patch of setImmediate and Promise) x both isolations, compared against the old runner: every value outcome exact; nothing worse than the old runner. Residual (pre-existing, user breaks the worker's own machinery): patching Array.prototype methods or Set/Map/Object makes later replies `uncloneable`/`timeout` (old: `uncloneable`/`died`); a later call whose own drain throws is now `timeout` instead of `died` (still loud in DRT as `timeout/ok`, `failed` in replay).
  - Mutations round 2 (external timeout 120, --bail 1): M8 KILLED in 30 s by assertion (was a hang), N11 KILLED in 30 s, N3 KILLED, N4b KILLED, M5 KILLED, R1 (defer through the patchable global) KILLED, R2 (no re-install per call) KILLED, R3 (no re-install of unhandledRejection) KILLED; N13 and N16 survived the implementer's rows, KILLED by the reviewer's new row. Round 1 survivors left: N9 equivalent for Error reasons (now has a non-Error row), N12 killed by the copy test. 31 mutations total over both rounds, 0 unexplained survivors.
- Tree: see merge commit. Deviations: none beyond round 1 (accepted). Open: T-RUN-03 to decide whether a fault is a DRT observation (CCR) or a warning, and replay to print it (coordinator extends T-RUN-03).
