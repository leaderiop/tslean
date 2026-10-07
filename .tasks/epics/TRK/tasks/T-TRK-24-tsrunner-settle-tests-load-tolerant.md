---
id: T-TRK-24
title: "The drt tsrunner settle and timer-chain tests have load-tolerant bounds that still fail on a real regression"
phase: TRK
lane: drt
status: done
owner: impl-T-TRK-24
claimed_at: 2026-10-07T13:41:58Z
size: S
priority: normal
depends_on: [T-TRK-06]
human_gate: null
touches:
  - "packages/drt/test/tsrunner.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T24]
fulfils: []
relates: [T-TRK-22, T-TRK-23, T-RUN-08]
---

# T-TRK-24 — Load-tolerant bounds for the tsrunner settle tests

> **Filed 2026-10-06 under PROTOCOL §6.5**, a sibling of T-TRK-22 (which covers only `packages/smt/test/replay-inputs.test.ts`; amending it would add a second file and a second concern). **Checked first:** no open task touches `packages/drt/test/tsrunner.test.ts`; T-TRK-23 (done) fixed only `probe.test.ts`. `depends_on` mirrors T-TRK-22's order for tasks that edit test timeouts; T-RUN-05 is listed in case it edits drt tests (drop the edge in the claim if `rg` shows it does not).

## Goal
The settle and timer-chain tests of `packages/drt/test/tsrunner.test.ts` (for example "a leaky call that then exits the process") pass at a 1-minute load of 190 or more, and still fail when the runner's settle logic regresses.

## Why
They pass alone and fail under extreme load (seen by the T-RUN-04 reviewer at load 38 once, and at 190 or more by later runs): their wall-clock bounds assume an idle host. T21/T23 are the same class (a bound that is on a hang is fine; a bound that races the machine is a flake).

## Findings addressed
- T24 (new): closed in full.

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result (T-TRK-02's pitfall).

## Read first
`packages/drt/test/tsrunner.test.ts` (every `setTimeout`, `settleMs`, sleep or elapsed-time assertion), `packages/drt/src/tsrunner.ts` (the settle bound and its option), T-TRK-22 and T-TRK-23 handoffs (event-driven fix over window widening).

## Deliverables
- For each load-sensitive test, prefer making the wait event-driven or scale the test's own timers by one named constant (for example `LOAD_FACTOR`, derived from the 1-minute load average at test start or fixed and generous) applied to the runner's settle option AND to the test's sleeps together, so the relative ordering the test depends on is preserved; no blanket `retry`. List in the handoff each test changed and why.
- The assertions stay: a test that proves "the runner settles within the bound" still fails when the bound is shrunk.

## Interface
Test-only; no `packages/drt/src` change.

## Instructions
1. Run the file 5 times at idle and record `uptime`; run it under induced load (a few busy-loop children YOU start and kill by pid, to a load of at least 100 if the machine allows; never pkill) and identify the failing tests.
2. Apply the change; rerun at idle (5 times) and under the same load.
3. Mutation (must fail the affected tests): shrink the runner's settle bound in `src/tsrunner.ts` to 1 ms in the working tree (revert afterwards); also make the runner skip waiting for the timer chain.

## Tests replaced (deleted / moved)
- **New:** none. **Deleted:** none. **Kept:** every assertion unchanged.

## Acceptance criteria
- [x] `pnpm vitest run packages/drt/test/tsrunner.test.ts` exit 0 at idle, 5 of 5 (cite `uptime`; the machine was never fully idle, see the handoff for the loads)
- [x] same file exit 0 under the induced load, with the load recorded
- [x] the shrunk-settle-bound mutation fails at least the settle tests (cite names), the unmutated tree passes
- [x] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Widening a window alone moves the flake to a higher load; prefer event-driven or scaled waits.
- Do not kill by pattern; kill only the pids the test run started.

## Out of scope
- `packages/smt/test/replay-inputs.test.ts` (T-TRK-22), `probe.test.ts` (T-TRK-23), any `packages/drt/src` change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T17:30Z · impl-T-TRK-24 · claimed → review
- Did: `packages/drt/test/tsrunner.test.ts` only (no `packages/drt/src`, no fixtures file, no tracker). One named constant `LOAD_FACTOR` (the 1-minute load per core at file start, floor 4, cap 16) with `scaled(ms)`; every runner budget, settle bound, sleep and timer of a test that depends on their ORDER is scaled together, so the order survives. Where a test can wait for an event it does (`until`, polling `faults()` or the runner's dropped worker, bounded by `HANG_BOUND_MS = scaled(20000)` as a hang bound only). No retry anywhere. Reproduced first: the unchanged file at load 184 to 237 (80 own `nice -n 19 yes` loaders) failed 6 tests (list below). Tests changed and why:
  - "a leaky call that then exits the process" (and "a process.exit from a later timer after the return is not lost"): a fixed `settle(300)` / `sleep(400)` guessed how long a 30 ms / 20 ms worker timer takes; at load the exit fired during the next call (`['runner']` instead of `[1]`). Now waits for the event: the runner has dropped the dead idle worker (`worker === null`), then runs the next call.
  - "a timer that throws after the call returned is a fault" (per-module): `settle(150)` before reading `faults()` is now `until(faults().length >= 1)` (a short extra grace for a duplicate remains, which can only pass vacuously).
  - Settle observed-timer tests (leakyTimerIn 15/50, leakyRejectIn 30/90, "chain of two timers (20 ms each)", "fault read after settle() only", per-call leakyTimer window, "a rejection that fires while the NEXT call is running", F6 exit/spin/nested/throwThenSpin/lateUnclone, F8, F9, pendingAtBound "within"): a timer must fire before the worker's settle bound, and a worker stalled by the host eats that margin (a chain arms its second timer only when the worker runs the first). Their runners now carry a scaled settle bound (`SETTLE_MS = scaled(100)`, `scaled(60)` for the F-group) so the margin grows with the load; the timers in the fixtures are unchanged. Reproduced failing before: the 20 ms chain at load 190+, and `leakyTimerIn(50)` (per-call) once during development at load about 170 with a 100 ms bound.
  - F7 chain cut ("60 + 60 ms against a 100 ms bound is not observed; 30 + 30 is"): failed at load (the settle started late, so a 60+60 chain was observed). Bound and links scaled together and the links are now 0.8 + 0.8 and 0.3 + 0.3 of the bound (0.6 of the bound to spare either side, not 0.2). Test name states the ratios.
  - LIMIT "a timer later than the settle bound is not observed", pendingAtBound "outlasts it": bound 40 and timer 300/400 both scaled.
  - LIMIT "an unref()ed timer ... is not observed": the shared fixture's `leakyUnref` is a fixed 5 ms, which a stalled worker can reach inside the settle; the test writes one extra fixture module (`scaled-behaviours.ts`, one export `leakyUnrefIn(ms)`) into its own temp dir with the timer at half of the scaled bound; a settle that counted the unref'ed timer would still wait for it and observe the fault.
  - Call budgets (`timeoutMs`) of 250/300/400/500 scaled in: "an uncaught exception raised while a call that never resolves is pending", "terminates a hang as timeout", "a call whose arguments cannot be cloned leaves no timer behind" (sleep scaled with its budget), "an uncloneable head ... hands the clock", the totality table's `fresh` rows, "a rejection created by a call that then times out", "afterCall counts a call that timed out as settled", "a per-call worker's settle is not the call's time" (budget, timer and settle scaled together). The first call of each of these must be answered inside the budget; at load it was not guaranteed.
  - "a second run joining a pending head does not restart the head's clock": replaced the elapsed-time assertion (`Date.now() - started < 1400`) by an ORDER check: a sleep that expires between the head's own deadline (budget) and the deadline a restarted clock would have (join + budget) asserts the head has already timed out. Node fires timers in expiry order however loaded the host is.
  - Elapsed assertions turned into bounds on a hang: load-timeout `< 4000` is now `< DEFAULT_LOAD_TIMEOUT_MS / 3`; "a pending interval", "a clean module settles at once", "per-call spin" run on a 60 s call budget (and a 60 s settle for the clean module) and assert `< 30 s`, so only a settle that ran on the budget or waited on the port fails.
  - Per-test vitest timeouts of the 200-iteration loops (90 000 ms, failed at load 184 to 237: that loop alone took 155 s at load about 130), the totality rows (60 000), and the settle tests that carried 30 000/40 000 are `scaled(...)`; `watched`'s default watchdog is `HANG_BOUND_MS`.
  - Added one test (the only addition): "the settle bound defaults to DEFAULT_SETTLE_MS (100 ms), in both isolations" (value plus the runner's field). Needed because, with every timing test on an explicit bound, the mutation `DEFAULT_SETTLE_MS = 1` survived; with it, killed.
  Left unchanged on purpose: every negative-proof sleep (700 ms "starts no worker", 50 ms uncaught-exception grace, 100 ms before `terminate()`): they can only pass vacuously under load, never fail. F8 "never" call keeps its 400 ms budget (it must stay below settle bound + the fixed 1000 ms slack in `src`).
- Acceptance:
  - `pnpm vitest run packages/drt/test/tsrunner.test.ts` x5 on the final tree, all exit 0 (131 passed each): pre-run `uptime` 1-min load 182.35, 24.62, 23.74, 13.72, 17.03 (durations 200, 100, 99, 111, 118 s). The machine was never idle for long (other agents); a previous batch of 5 on the tree before the default-pin test (130 tests) also all exit 0 at 19, 11, 21, 91, 25.
  - Under induced load: 60 own `nice -n 19 yes` loaders (pids 43945..44006, killed by pid, 0 alive afterwards), the file run `nice -n 19`: 3 of 3 exit 0 (131 passed) at 1-min load 122.60, 221.26, 238.94 before the runs (post-run 221, 239, 227; with other agents' load). Same method on the UNCHANGED file (80 loaders, load 184.40 to 236.91): exit 1, 6 failed ("[count, leaky, count, count] ... (per-call)" Test timed out in 90000 ms; "a chain of two timers (20 ms each) ... (per-module)" and "(per-call)": expected [] to equal ['chained']; "60 + 60 ms against a 100 ms bound ... (per-call)" and "(per-module)": expected ['chain 60+60'] to equal []; "a leaky call that then exits the process": expected ['runner'] to equal [1]). Dev runs of the changed tree under load that found the last two margins: exit 1 at about 220 ("a nested timer (20 ms then 20 ms) that exits ...", fixed by scaling its settle bound) and at 172 ("leakyTimerIn(50) is observed (per-call)", fixed by scaling the bound of the whole observed group); none after that.
  - `node scripts/check-plan.mjs` exit 0 (455 tasks valid, tracker stale warning only on the branch as expected).
  - Cheap gate: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `pnpm vitest run tests/vitest-projects.test.ts` exit 0 (7 passed). No generator `--check` (no translator, tsir or schema change; test-only diff), no full `pnpm check` (diff touches none of scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, schema.ts).
- Tree: see `git rev-parse HEAD^{tree}` of the review commit; base `1d01b306` (the claim commit on main).
- Baseline-only: not applicable (cheap gate; the full run is the reviewer's, §9).
- Probes: mutations in `packages/drt/src/tsrunner.ts` (working tree, reverted; `cmp` against a saved copy identical afterwards), run on `-t "a fault that belongs to no call"`: (1) settle bound shrunk to 1 ms at the use site (`this.settleMs = 1`): 29 failed, all the observed-timer settle tests (leakyTimerIn(15)/(50), leakyRejectIn(30)/(90), the 20 ms chain, "fault read after settle() only", "a pending interval ...", "a per-call worker's settle is not the call's time", the F6 group, F8, F9, "0.8 + 0.8 of a settle bound is not observed ..." x2, pendingAtBound "within", "a rejection that fires while the NEXT call is running"); KILLED. (2) settle skips waiting (worker `if (held === 0) return 0` replaced by `return held`): 30 failed, the same set plus "a timer that throws in a per-call worker is a fault of its call's window"; KILLED. (3) a second run restarts the head's clock (`if (wasIdle) this.armTimer()` made unconditional): "a second run joining a pending head does not restart the head's clock" fails; KILLED. (4) an idle worker's death not dropped (`died()` with an empty queue does not `stop()`): "a process.exit from a later timer after the return is not lost" and "a leaky call that then exits the process" fail; KILLED. (5) `DEFAULT_SETTLE_MS = 1`: first run on the 130-test version SURVIVED (no test used the default), which is why the pin test was added; after it, killed (also `options.settleMs ?? 1`). Unmutated tree passes. Survivors: none.
- Regenerated artifacts: unchanged (none touched; no DRT report moved).
- Flakes: none left in the final tree: 8 of 8 runs exit 0 on it (5 at 13 to 182, 3 at 123 to 239). Not seen: the T-TRK-15 purity race (the purity test was not run).
- Evidence: commit on branch `tsl/T-TRK-24-tsrunner-settle-load-tolerant`; logs under the worktree `.tmp/logs/` (untracked).
- Deviations: 1. One test added (the default pin), above; the task said "New: none". Accepted by the implementer; reviewer to confirm. 2. The claim dropped `T-RUN-05` from `depends_on` (the task allowed it): `rg` shows its `touches` list holds no `packages/drt` path. 3. The load factor is derived from the load at file start (floor 4, cap 16), not fixed: the file takes about 100 s at floor and about 260 s at the cap (its own timeout tests grow with the factor); a load that rises after the file started is covered by the floor and by the order-based changes only.
- Open: risks, not filed: (a) the explicit settle bound of the observed-timer tests means only `the settle bound defaults ...` pins the DEFAULT by value; no test observes a timer on the default bound any more (their margins to 100 ms were not load-safe); (b) `packages/drt/test/tsrunner.property.test.ts` and other users of `tsrunner.fixtures.ts` were not run under load and are out of this task's `touches`; (c) the fixed 5 ms `leakyUnref` and the 10 to 30 ms fixture timers stay in `tsrunner.fixtures.ts` (not in `touches`); the order-critical tests of tsrunner.test.ts that use them now carry a scaled settle bound, and the unref test uses its own fixture.
- Next: a reviewer can reproduce the old failures by running the unchanged file (`git show main:packages/drt/test/tsrunner.test.ts`) under 60 to 80 `nice -n 19 yes` loaders started and killed by pid.

### 2026-10-07T18:05Z · rev-T-TRK-24 · review → done
- Did: independent review of the one-file test diff (`packages/drt/test/tsrunner.test.ts`) against Deliverables, Out of scope and Pitfalls: no `packages/drt/src`, no fixtures, no tracker change; every assertion kept (the removed lines are budgets, sleeps and elapsed bounds only). Rebased onto main (no main commit touches packages/drt). One reviewer commit: the per-call spin test's elapsed bound was `< 30000` on a 60 s budget, which let a `SETTLE_SLACK_MS` grown to 20 s survive (main's `< 3500` caught it); it is now `scaled(50) + 1000 + scaled(1000)` (the 1000 is written out so the bound does not move with the constant); the mutation now fails it, the unmutated tree passes at load 190 to 285 (factor 16).
- Acceptance (reviewer, own runs): `pnpm vitest run packages/drt/test/tsrunner.test.ts` exit 0, 131 passed, on the final tree 3 of 3 (1-minute load at start 185.5, 70.3, 64.9; 218, 136, 140 s); on the implementer tree 1 run at 32 (118 s) and 3 of 3 under 70 own `nice -n 19 yes` loaders (1-minute load at start 249, 229, 166; 227 s each; the factor is capped at 16 from a load of 192). `pnpm vitest run packages/drt/test/tsrunner.property.test.ts packages/drt/test/rest-params.test.ts tests/vitest-projects.test.ts` exit 0 (3 files, 10 tests). `pnpm typecheck:packages` exit 0. `node scripts/check-front-hygiene.mjs` exit 0. `node scripts/check-plan.mjs` exit 0 (457 tasks valid; the two stale-tracker warnings are expected on a branch). No generator `--check` and no full `pnpm check` (test-only diff, none of scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, schema.ts; brief).
- Tree: see `git rev-parse HEAD^{tree}` of the review commit; base `1203ab3b`.
- Baseline-only: not applicable.
- Probes: 25 mutations of `packages/drt/src/tsrunner.ts` (working tree, reverted, `cmp` identical afterwards), each a full run of the file. Killed (exit 1, failed count): settle bound 1 ms at the use site (29); worker settle skips waiting `return held` (30); a join restarts the head's clock (1: "a second run joining a pending head does not restart the head's clock"); an idle worker's death not dropped (2: "a leaky call that then exits the process", "a process.exit from a later timer after the return is not lost"); DEFAULT_SETTLE_MS 1, 50 and 400 (1 each: the pin test); per-call worker not recycled (17); a per-module worker also settles (6); a per-call worker never settles (20); in-band fault attributed `afterCall + 1` (19); settle deadline tripled (2); settle bound halved (5) and quartered (5); a held reply timed on the call budget (2); stale held outcome kept after a settle death, `stop()` no longer clears it (1: F8); MessagePort counted as held (6); a per-module settle on the call budget instead of the settle bound (3); load timeout option ignored (1); `fault()` kills an idle worker (1); settle always waits the whole bound (3); the held outcome dropped (`done(outcome)`, 7); an in-band fault also settles the head call (38); `SETTLE_SLACK_MS` 20000 (killed only after the reviewer commit). Under 70 loaders (load 113 to 196): settle 1 ms (28), settle skip (29), join restarts the clock (1), idle death (2), DEFAULT 1 (1), stale held (1), held outcome dropped (7): all killed. With `LOAD_FACTOR` forced to 16 in a throwaway copy (the cap, so a bound that exceeds the thing it catches would show): join clock (1), tripled deadline (4), halved settle (5), held on budget (2), stale held (1), settle on budget (3), settle always full (3), idle death (2), settle 1 ms (29) all killed; the unmutated copy passes. Survivor: `this.held = null` removed from the reply handler (M11b) is equivalent: `held` is only set for a per-call worker, and a per-call reply path then calls `recycle()` -> `stop()`, which clears it. One survivor class found and closed by the reviewer commit: `SETTLE_SLACK_MS` (above). The old file reproduced a failure under 70 loaders (1-minute load 200 to 250): `leakyRejectIn(90) is observed (per-call)` expected [] to equal ['late rejection 90']; the new file passes 3 of 3 at the same loads.
- Regenerated artifacts: unchanged.
- Flakes: none. The T-TRK-15 purity race was not hit (not run). The machine was never idle (other agents, 1-minute load 25 to 285 during the review).
- Evidence: commits on branch `tsl/T-TRK-24-tsrunner-settle-load-tolerant`; logs under the review worktree `.tmp/rv/` (untracked, removed with the worktree).
- Deviations: (1) the added pin test "the settle bound defaults to DEFAULT_SETTLE_MS (100 ms), in both isolations" (task said New: none): ACCEPTED. With every timing test on an explicit scaled bound, `DEFAULT_SETTLE_MS` 1, 50 and 400 would survive; the three mutations are killed only by it; it reads the private `settleMs` field, a white-box read the file already uses (`worker`, `fault`). (2) the claim dropped `T-RUN-05` from `depends_on`: ACCEPTED, the task allowed it and T-RUN-05's `touches` holds no `packages/drt` path (and it is done). (3) the factor is derived from the load at file start (floor 4, cap 16), not fixed: ACCEPTED. It cannot hide a failure: the floor is 4 on any machine, every bound that carries a ratio (F7 0.8+0.8 vs 0.3+0.3, the per-call settle ordering, the join order check, the pin) is scaled together with what it is compared with so the ratio is independent of the factor, and the cap-16 copy kills the same mutations; the cost is a longer file at a high factor (about 220 to 260 s) and a run that starts at low load which then loads up is covered only by the floor and the order-based checks. (4) mutation at the use site (`this.settleMs = 1`): ACCEPTED, same effect as shrinking the option and a default mutation is covered separately.
- Open: risks, not filed. (a) "a rejection that fires while the NEXT call is running" keeps the fixture's unscaled 30 ms timer for the per-module case (the timer must fire after the first call's reply and during the 200 ms `slow` call): a worker stalled for more than 30 ms between the leaky call and its reply macrotask could place the fault after call 0, not call 1. Not seen in 4 full runs at load 165 to 250. (b) the negative-proof sleeps (700 ms, 50 ms, 100 ms) stay and can only pass vacuously under load. (c) `tsrunner.fixtures.ts` keeps the fixed 5 to 30 ms fixture timers (not in `touches`).
- Next: none; the merge is a fast-forward and both trackers are regenerated on main afterwards.
