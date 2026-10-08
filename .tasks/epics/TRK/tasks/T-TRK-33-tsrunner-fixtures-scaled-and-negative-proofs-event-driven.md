---
id: T-TRK-33
title: "The tsrunner test fixtures take a scale factor or wait for events, and the negative-proof sleeps become event-based or ratio proofs that cannot pass vacuously under load"
phase: TRK
lane: drt
status: claimed
owner: impl-T-TRK-33
claimed_at: 2026-10-08T00:05:54Z
size: S
priority: normal
depends_on: [T-TRK-24]
human_gate: null
touches:
  - "packages/drt/test/tsrunner.fixtures.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/tsrunner.property.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T33]
fulfils: []
relates: [T-TRK-22, T-TRK-23, T-TRK-24, T-RUN-08]
---

# T-TRK-33 — Scaled or event-driven tsrunner fixtures; no vacuous negative-proof sleeps (T-TRK-24 reviewer)

> **Filed 2026-10-07 under PROTOCOL §6 step 5 / §10** from the T-TRK-24 reviewer handoff, "Open" items (a) to (c) (`.tasks/epics/TRK/tasks/T-TRK-24-tsrunner-settle-tests-load-tolerant.md`, merged on `main` @ abaae225) (`[claude-gapfiller]`). **Checked first:** `rg -n "tsrunner.fixtures|packages/drt/test/tsrunner" .tasks .plan` lists only done tasks and tasks that read the file; the open tasks that mention a drt test path are T-CHK-25 (`packages/drt/test/rest-params.test.ts`, a different file) and T-RUN-EXIT (an acceptance line that RUNS `tsrunner.property.test.ts`, no edit). No open task touches the three files below, so `depends_on` is the done T-TRK-24 only and no V8 edge is needed (V8 is re-run at filing; see the commit).

## Goal
`packages/drt/test/tsrunner.test.ts`, `tsrunner.property.test.ts` and every other importer of `tsrunner.fixtures.ts` pass at a 1-minute load of 190 or more AND every test that proves a negative ("starts no worker", "no fault is recorded", "the exit does not touch the next call") can fail, not only pass vacuously, when the runner regresses; every one of the 25 mutations of `packages/drt/src/tsrunner.ts` listed in the T-TRK-24 handoff stays killed.

## Why
T-TRK-24 scaled every budget and sleep of `tsrunner.test.ts` but left, on purpose (its `touches` was the one test file), three classes of residue; the reviewer recorded them as risks:
1. **A fixed fixture timer outside the test.** `packages/drt/test/tsrunner.fixtures.ts` holds fixed 5 to 30 ms timers (`leakyIn(ms)` is a parameter but `exitLater` 20, `lateThrow` 20, `leakyChain` 20+20, `leakyUnref` 5, `exitT` 10, `spinT` 10, `lateUnclone` 10, `exitThenThrow` 10, `exitNested` 20+20, `exitAsync` 10, `throwThenSpin` 30+30, `leakyThenExit` 30, `leakyInterval` 10, the `throws-during-load.ts` 5 and 60 ms module). The test "a rejection that fires while the NEXT call is running" (`tsrunner.test.ts:825`) calls `leakyIn` with a fixed 30 ms in the per-module case: the timer must fire AFTER the leaky call's reply and DURING the 200 ms `slow` call; a worker stalled for more than 30 ms between the leaky call and its reply (the load of this host reaches hundreds of ms) puts the fault after call 0 instead of call 1. Not seen in 4 full runs at load 165 to 250, but reachable.
2. **Negative-proof sleeps.** `tsrunner.test.ts:225` ("run([]) resolves to [] and starts no worker", 700 ms), `:318` and `:331` (a closed runner starts no worker, 700 ms), the 50 ms uncaught-exception grace and the 100 ms before `terminate()` assert that something did NOT happen after a fixed wait. Under load a stalled host reaches the assertion before a regressed runner would have acted, so the test passes whatever the runner does (vacuous): the proof exists only on an idle machine.
3. **Importers not run under load.** `tsrunner.property.test.ts` (and any other importer; `rg -l tsrunner.fixtures packages tests` lists two) was not run under the induced load.

## Findings addressed
- T33 (new): the T-TRK-24 reviewer's open risks (a) to (c), closed in full.

## Decision
- D-01: a bound is on a hang, never a way to hide a wrong result (T-TRK-02 pitfall). The T-TRK-24 method stands: scale a runner AND the timers it is compared with by one factor, or wait for an event; never widen a window alone.
- **Fixtures take the scale.** Every fixed-delay export of `tsrunner.fixtures.ts` that a test orders against a bound becomes a factory or a function with the delay as a parameter (`exitLaterIn(ms)`, `chainOf(a, b)` already is one), or reads the delay from the call's own arguments; the test passes `scaled(ms)`. The fixture file does NOT read the load itself (it is also written into the temp dir and imported by the worker: it must stay pure); the factor stays computed once in the test file (`LOAD_FACTOR`, `scaled`) and passed in. Where a fixture timer exists to be observed "while the next call runs", the fixture signals the event instead of timing it: the leaky call arms its timer, and the next call (`slow`) is released by the timer's own firing (a shared `MessageChannel`/file marker/`Atomics.wait` on a `SharedArrayBuffer`, whichever the existing fixtures already use, else a counter passed through the call's arguments), so the order "reply of call 0, then fault, then end of call 1" holds by construction, not by a 30 ms guess.
- **Negative proofs.** For each negative-proof sleep the test chooses one of: (i) an EVENT proof: the runner's own observable (the dropped worker, `restarts`, a `run()` that must resolve, a marker file written by a loaded module, the worker count) is read after a positive control that is known to complete after the thing that would have regressed (for "starts no worker": a second `run([call("ping")])` on a runner the test creates, whose completion proves the event loop turned over; then assert the first runner's marker is absent); (ii) a RATIO proof: scale the wait by `LOAD_FACTOR` and assert on an ordered pair of events, never on an absolute elapsed time. A plain `sleep(N)` followed by an absence assertion is removed unless it is preceded by a positive control proving the process under test had the time to act (state the control in a comment next to it). The reviewer's mutations of "the runner starts a worker on `run([])`", "a closed runner loads the module" must fail the rewritten tests.
- **No `packages/drt/src` change** (test-only); if a rewritten test needs a runner observable that does not exist, the task stops and files a finding (PROTOCOL §10), it does not add an accessor to `src`.

## Read first
- The T-TRK-24 handoff (implementer "Open" and reviewer "Probes", "Open"): the 25 mutations and the method.
- `packages/drt/test/tsrunner.fixtures.ts` (131 lines; every `setTimeout`/`setInterval`), the importers (`tsrunner.test.ts`, `tsrunner.property.test.ts`), `LOAD_FACTOR`/`scaled`/`HANG_BOUND_MS`/`until` at the top of `tsrunner.test.ts`.
- `packages/drt/src/tsrunner.ts` (settle, `held`, `died`, `armTimer`, the faults attribution): read, not edited.

## Deliverables
1. `packages/drt/test/tsrunner.fixtures.ts`: every timer that a test orders against a bound is parameterised (delay argument) or event-driven; the remaining fixed 0 ms timers (`asyncCrash`, `leakyTimer`) stay (0 is not an ordering assumption). A header comment lists which exports are scaled by the caller and why the file does not read the load.
2. `packages/drt/test/tsrunner.test.ts`: every call site of a changed fixture passes the scaled delay; "a rejection that fires while the NEXT call is running" is event-ordered in BOTH isolations (the per-call expectation `afterCall: 0` and the per-module `afterCall: 1` unchanged); the three 700 ms sleeps, the 50 ms and the 100 ms become event or ratio proofs per Decision. No assertion is deleted; a replaced absence-after-sleep assertion keeps its expectation value.
3. `packages/drt/test/tsrunner.property.test.ts` (and any other importer): the call sites of changed fixtures follow; the property's sequence bounds that depend on a fixture delay are scaled the same way.

## Interface
Test-only; no `packages/drt/src` change. The fixture exports that change signature (`exitLater` etc.) are listed in the handoff with their new delay parameter.

## Instructions
1. Reproduce first: run the three importer files under 70 own `nice -n 19 yes` loaders (started and killed by PID; never `pkill`), record the 1-minute load, list failures on the unchanged tree, and prove the vacuity: with a throwaway mutation of `src/tsrunner.ts` ("`run([])` starts a worker"; "a closed runner still loads the module"), run the three negative-proof tests under the same load and record that they PASS on the mutant (the bug this task closes).
2. Parameterise the fixtures, event-order the NEXT-call test, rewrite the negative proofs. After each class, run the importers at idle.
3. Re-run the vacuity probe of step 1: the rewritten tests now FAIL on the mutants, at idle and under load.
4. Run the full 25-mutation list of the T-TRK-24 reviewer "Probes" paragraph against `tsrunner.test.ts` (each a full run, `src` reverted and `cmp` identical afterwards) and the new two; record each as killed with the failing test names.

## Tests replaced (deleted / moved)
- **New:** none beyond the rewritten cases; a rewritten negative proof may add one positive-control assertion inside its own test. If an event-ordered NEXT-call test needs a helper fixture, it lives in `tsrunner.fixtures.ts` (or a per-test temp module like `scaled-behaviours.ts`, which T-TRK-24 introduced and this task keeps or folds into the fixtures file).
- **Deleted:** the fixed-delay fixture exports once every call site passes a delay (no export is left with an unused fixed twin: `rg 'leakyUnref\b' packages/drt/test` finds only the parameterised form). **Kept unchanged:** the assertions and expected values of every test.

## Acceptance criteria
- [ ] `pnpm vitest run packages/drt/test/tsrunner.test.ts packages/drt/test/tsrunner.property.test.ts` exit 0, 5 of 5 at the machine's own load (cite `uptime` before each) and 3 of 3 under 70 `nice -n 19 yes` loaders started and killed by PID (record the pids, the 1-minute load at the start of each run, and that 0 are alive afterwards)
- [ ] every other file that imports `tsrunner.fixtures.ts` passes under the same loaders: `rg -l "tsrunner.fixtures" packages tests` is listed in the handoff and each is run (today `tsrunner.test.ts` and `tsrunner.property.test.ts`); also `pnpm vitest run packages/drt/test/rest-params.test.ts tests/vitest-projects.test.ts` exit 0
- [ ] the reproduction of Instructions 1 is recorded: the unchanged tree fails or passes vacuously under load as described; the rewritten tree fails the two vacuity mutants (names of the failing tests recorded), at idle and under load
- [ ] all 25 T-TRK-24 mutations of `packages/drt/src/tsrunner.ts` are killed, plus the two vacuity mutants (27, 0 survivors; the one equivalent mutant of the T-TRK-24 review, `this.held = null` removed from the reply handler, stays recorded as equivalent); each run on a copy or with `cmp` proving `src` identical afterwards
- [ ] `rg -n "setTimeout\(resolve, (700|50|100)\)|sleep\((700|50|100)\)" packages/drt/test/tsrunner.test.ts` prints nothing, or each remaining line is followed by a positive control named in a comment (list them)
- [ ] `rg -n "setTimeout\(\(\) => [^)]*\), [0-9]" packages/drt/test/tsrunner.fixtures.ts` prints only 0 ms timers and parameterised ones
- [ ] `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `git diff main...HEAD --stat` lists the three test files and this task file only (no `packages/drt/src`)

## Pitfalls
- Widening a window alone moves the flake to a higher load. A factor that is read in the worker module changes the module's text between runs: keep it a call argument.
- The cap-16 factor makes the file take about 260 s; a rewritten negative proof must not add a wait that grows with the factor beyond what the positive control needs.
- Do not kill by pattern; kill only the PIDs the run started (the loaders are children you spawned; verify `kill -0` fails afterwards).
- `tsrunner.property.test.ts` is a property run (T-RUN-EXIT cites "1000 sequences, no uncaught exception"): keep its sequence count and its shrink behaviour; scale only delays.
- A negative proof whose positive control completes BEFORE the thing that would regress proves nothing: the control must be sequenced after the point at which a regressed runner would already have acted (state the ordering in the comment).

## Out of scope
- `packages/drt/src/tsrunner.ts` and every other drt, cli or smt test (T-TRK-22, T-TRK-25, T-TRK-26 own those); the probe tests (T-TRK-23); changing `LOAD_FACTOR` derivation.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
