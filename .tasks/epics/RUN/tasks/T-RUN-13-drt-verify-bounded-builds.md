---
id: T-RUN-13
title: "The drt and verify commands bound their lake builds and clean up on SIGINT/SIGTERM like analyze does"
phase: RUN
lane: smt
status: done
owner: wf2-impl-T-RUN-13
claimed_at: 2026-11-29T11:41:02Z
size: S
priority: normal
depends_on: [T-RUN-09, T-CLAIM-09]
human_gate: null
touches:
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/verify.ts"   # §6.3 amendment (T-RUN-13): the build step awaits buildAsync, a bounded lake call is a step failure
  - "packages/cli/src/pipeline/steps.ts"    # §6.3 amendment (T-RUN-13): StepPlan.build may be asynchronous
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "docs/cli.md"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: null                     # reserve in the claim commit only if a normative spec text changes (EL-COMP-009 or the verify spec)
decision: [D-07]
findings: [C06.13]
fulfils: []
relates: [T-RUN-09, T-PIPE-09, T-PIPE-11]
---

# T-RUN-13 — The drt and verify commands bound their lake builds and clean up on interrupt

> **Filed 2026-10-11 under PROTOCOL §6.5** from the T-RUN-09 implementation. T-RUN-09 bounded and made interruptible the oracle build of `analyze` only (a JavaScript signal handler never runs while `spawnSync` blocks the event loop, so the build had to become asynchronous; `lean/toolchain.ts` now has `buildAsync`/`versionAsync` with a process-group kill, `pipeline/drt-corpus.ts` has `buildOracleAsync`, `oracle-build.ts` has `installInterruptCleanup`, `removeTree`). `runDrtCommand` (`commands/drt.ts:169`, `buildOracle(processToolchain(resolveLake()), root)`) and `verify` (`commands/verify.ts:741`, `processToolchain(resolveLake())`) still call `lake` synchronously with no bound: a hung `lake build` hangs them, SIGINT during it leaves its `tsl-drt-shards-*` directory and any generated workspace, and a Ctrl-C only works because the terminal signals the whole foreground group.

## Goal
`ts-lean drt` and `ts-lean verify` bound each `lake` call (a default and a flag/env name chosen to match `--oracle-build-timeout` / `TSL_ORACLE_BUILD_TIMEOUT`, or the same ones), report an expired bound as the command's existing toolchain failure (`drt` exit 2 with `oracle build timed out after <N>s`), and on SIGINT/SIGTERM kill the lake they started, remove the directories they created and end with the signal, using the T-RUN-09 pieces (`buildOracleAsync`, `installInterruptCleanup`).

## Why
C06.9 closed `analyze` only. A CI gate (`drt`, `verify --gate`) that hangs on a stuck `lake` is the same defect the issue was filed for, in the commands that run unattended.

## Findings addressed
- C06.13: fully.

## Decision
- D-07 (the Lean toolchain behind the seam): the bound and the kill live in the adapter (`lean/toolchain.ts`), already done; this task only threads them through two commands.

## Read first
`packages/cli/src/commands/drt.ts` (`runDrtCommand`, the shard temp directory at `:261`), `commands/verify.ts` (`:741`), `pipeline/oracle-build.ts` (`installInterruptCleanup`), `pipeline/drt-corpus.ts` (`buildOracleAsync`, `oracleBuildTimeoutSeconds`), the T-RUN-09 handoff.

## Deliverables
- `drt` and `verify` build through the bounded toolchain (`boundedToolchain`) and, where they wait on a build, asynchronously; a handler removes `tsl-drt-shards-*` and generated workspaces on SIGINT/SIGTERM.
- Tests with a fake hanging `lake` (as `oracle-build.test.ts` of T-RUN-09): the expired bound is data (exit 2, the reason), the fake's pid is gone, and a child process sent SIGINT/SIGTERM leaves no directory under its `TMPDIR` and ends with the signal.
- Mutation proof: drop the bound in each command, drop the handler.

## Acceptance criteria
- [x] `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts` exit 0
- [x] each mutation fails a new test
- [x] `node scripts/check-plan.mjs` exit 0

## Out of scope
- `analyze` (T-RUN-09). DRT's own per-case timeouts.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-RUN-13-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-11-29T13:35Z · wf2-impl-T-RUN-13 · in-progress → review
- Did:
  - `drt` (`commands/drt.ts`): builds through `buildOracleAsync(boundedToolchain(t), root, { signal })`. New flag `--oracle-build-timeout <seconds>` and env `TSL_ORACLE_BUILD_TIMEOUT`, the same names as `analyze`. An invalid env value is exit 2. An expired bound is exit 2 with `drt: oracle build timed out after <N>s`. `installInterruptCleanup()` is installed for the whole run. On SIGINT/SIGTERM it kills the lake (through the signal), SIGKILLs the `--jobs` shard processes and removes `tsl-drt-shards-*`. The `finally` now uses `removeTree`.
  - `verify` (`commands/verify.ts`): new flag `--lake-timeout <seconds>`, env `TSL_LAKE_TIMEOUT`, default `LAKE_TIMEOUT_SECONDS` = `ORACLE_BUILD_TIMEOUT_SECONDS` (1800). The parse is `parseOracleBuildTimeout`'s. A new name because verify's bound covers every lake call (build, audit, introspection), not an oracle build; the Goal allows "a flag/env name chosen to match". The toolchain is `boundedToolchain(t)`, and the version check is `checkToolchainVersionAsync` with the guard's signal. A version-check timeout is the existing toolchain failure: exit 2, `verify: lake env lean --version timed out after <N>s (the lake it started was killed)`, no report. A `lake build` timeout fails the build step (`lake build <targets> timed out after <N>s (...)`): the report is written and the exit is 1, as for any failing build. A guard is installed for the run. It tracks the outermost directory that `--project`'s workspace creates (only when this run creates it; a reused `--workspace` is kept).
  - `pipeline/verify.ts`: the build step awaits `tc.buildAsync` when the adapter has one (recorded adapters still go through `build`). A `LeanToolchainError` from a build is a step failure (`lakeCallProblem`), never a crash; before this, a timed-out build threw out of verify. An aborted signal rethrows. `introspect` throwing a `LeanToolchainError` (a bounded elaborate) is an introspection failure. `runVerifyPipeline` deps gain an optional `signal`.
  - `pipeline/steps.ts`: `StepPlan.build` may return a Promise; `runSteps` awaits it.
  - `docs/cli.md`: a "Bounds and interrupts (verify, drt)" paragraph under the toolchain section.
- Deviations (for the reviewer):
  1. Scope amendment (§6.3): added `packages/cli/src/pipeline/verify.ts` and `packages/cli/src/pipeline/steps.ts` to `touches`. `runSteps` called `plan.build` synchronously, so verify's build could not be asynchronous without them, and without that a SIGINT handler cannot run while lake builds: the bounded sync adapter runs lake `detached`, so the terminal's Ctrl-C would not even reach it. Before the amendment I checked that no open task touches these two files: no V8 or §3.4 conflict, and `check-plan` stays valid.
  2. verify's kernel audit and theorem introspection (`elaborate`) stay synchronous, but bounded: `LeanToolchain.elaborate` has no async form and `lean/toolchain.ts` is outside touches. Deliverables ask for asynchrony "where they wait on a build". A signal during them is handled when they return (at the latest at the bound). This is documented in docs/cli.md.
  3. Interrupt cleanup of the DRT oracle processes and workers inside a shard is DRT's own (out of scope). The shard processes are SIGKILLed; their oracles end on stdin EOF.
- Acceptance:
  - `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts` → exit 0, 2 files, 57 passed (load 16.5)
  - mutations (script `mutate-T-RUN-13.py`, each run with `-t T-RUN-13` on the file; every mutant killed):
    - M1 drt, bound dropped (`processToolchain(resolveLake())`): 2 failed (the bound test hits the 120 s vitest timeout; the env test fails).
    - M2 drt, handler dropped (no-op guard): 3 failed (SIGINT, SIGTERM: the lake survives; shards: the directory is left).
    - M3 drt, `guard.track(tmp)` dropped: 1 failed (shards).
    - M4 verify, bound dropped: 2 failed (the build-timeout test and the version-timeout test).
    - M5 verify, handler dropped: 3 failed (SIGINT, SIGTERM, keep-workspace).
    - M6 verify, synchronous build (`true ? tc.build`): 3 failed (no signal handled while spawnSync blocks: 60 s hung).
    - M7 verify, workspace not tracked: 2 failed (SIGINT, SIGTERM: the workspace is left in TMPDIR).
    - Red before the fix: the first run of the new drt tests against the old code hung the whole vitest worker (spawnSync with no bound), killed by `timeout 500`.
  - `node scripts/check-plan.mjs` → exit 0, 520 tasks valid (2 warnings: stale trackers, expected on a branch)
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok")
  - generators: none of their inputs change (no TSIR, Lean, proof or report-format change). The corpus digest test in `verify.test.ts` passes, so the report is byte-identical.
  - affected vitest files: `drt.test.ts verify.test.ts pipeline.test.ts lean-scenarios.test.ts cast-assumption-report.test.ts drt-gate.test.ts oracle-build.test.ts` → 6 passed. `drt-gate.test.ts` failed in that run: its `beforeAll` `lake build tsl-oracle` hit a clang crash (exit 135) at load 25, while `verify.test.ts` built Lean in the same `.lake` in parallel. Re-run alone it passed (34 passed, load 20.7). It uses the unchanged sync `buildOracle`, so the failure is not from this diff.
  - `git diff --stat main...HEAD`: 8 files, all in touches (with the amendment); no tracker edits on the branch.
  - Full `pnpm check`: not required by §7 (no scripts/**, package.json, lockfile, lakefile, lean-toolchain or schema.ts change), and not run. baseline-only: not measured (the reviewer's run).
- Filed (§6.5, a plan commit on main 9d4cdc34): **T-RUN-14** / finding C06.14. `parseOracleBuildTimeout` accepts any positive number, and the async adapter passes `timeoutMs` to `setTimeout`, which Node sets to 1 ms above 2^31 - 1 ms. So `--oracle-build-timeout 3000000` (analyze, drt) or `--lake-timeout 3000000` (verify) kills every lake call at once. Found because a first "drop the bound" mutant (`1e9` s) killed the fake lake at once. T-RUN-14 depends on T-RUN-13 and is in T-RUN-EXIT's depends_on.
- Open: none for this task. Next: T-RUN-14.

### 2026-11-29T14:20Z · wf2-rev-T-RUN-13 · review → in-progress (changes requested)
- Review (PROTOCOL §9 steps 1-4, on the branch tip 14f111c9, not rebased; no full check, the outcome is a bounce):
  - Diff vs Deliverables / Out of scope: 8 files, all in touches (with the §6.3 amendment, which I accept: `runSteps` had to await the build). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
  - Acceptance: `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts` → exit 0, 2 files, 57 passed (load 21.3). `node scripts/check-plan.mjs` → exit 0, 520 tasks valid (2 stale-tracker warnings, expected on a branch).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0.
  - Reviewer mutations (`-t T-RUN-13` on the file): B verify tracks the leaf workspace instead of the outermost created dir → 2 failed (killed); C drt shard children not registered for kill → 1 failed (killed); D verify build rethrows every lake error → 1 failed (killed); E `TSL_LAKE_TIMEOUT` ignored → 1 failed (killed); F verify tracks an existing `--workspace` → 1 failed (killed); G drt build without the guard's signal → 2 failed (killed); **A introspection `LeanToolchainError` rethrown (the pre-branch crash) → 0 failed: SURVIVED**.
  - Probe (fake lake: version ok, `lake build` exits 0, `lake env lean <file>` hangs; `verify --project <p> --report <dir>/r.json`): with `--lake-timeout 4` and no signal the run is correct (exit 1, audit and theorems steps fail with the timeout, report written). With `--lake-timeout 15` and `kill -INT <node pid>` sent while the introspection hangs: **exit=1 about 30 s after the signal, the report written, the generated workspace left in place, the process did not end by SIGINT**.
- Findings:
  - [ ] **F1 (important): SIGINT/SIGTERM during verify's kernel audit or theorem introspection is lost, not deferred.** The bounded synchronous `elaborate` runs lake `detached` (so a terminal Ctrl-C does not reach it) and blocks the event loop; everything after it (the rest of `build`, `audit`, `theorems`, `finish`) runs in microtasks, so the loop never dispatches the pending signal before `guard.dispose()` removes the listeners, and the signal is dropped. The run then writes its report and exits with the verdict code (1 in the probe, 0 possible on a passing project, e.g. a CI job cancel with SIGTERM), and the generated workspace this run created stays. On main the same Ctrl-C ended verify at once (no listener: default disposition), so this is a regression, and `docs/cli.md` ("a signal that arrives during one is handled when it returns, at the latest at the bound") and deviation 2 describe behaviour the code does not have. Fix: after every blocking lake call in `pipeline/verify.ts` (the `introspect` call and each `auditLibrary`), yield to the event loop (e.g. `await new Promise((r) => setImmediate(r))`; `StepPlan.audit` may then return a Promise, as `build` does) and rethrow when `signal.aborted`, so the guard's handler runs and the process ends with the signal, no report written, the workspace removed (or make `elaborate` asynchronous, which needs `lean/toolchain.ts` added to touches). Add a test: fake lake as in the probe, SIGINT and SIGTERM while `lake env lean <file>` hangs (with a bound of a few seconds) → the child ends by the signal, no report, nothing left in its TMPDIR. Mutation proof: drop the yield/abort check.
  - [ ] **F2 (test gap): the introspection bound as data has no test** (mutant A survives). Add a test: the same fake lake with `--lake-timeout 1` and no signal → exit 1, the report written and valid, the theorems step detail `introspection failed: the theorem introspection (lake env lean) timed out after 1s (the lake it started was killed)`, the fake's pids gone.
  - [ ] Correct `docs/cli.md` and the `verify` header comment to the behaviour after F1.
- Note for the next review: the branch needs a rebase onto main (main has moved since the claim).

### 2026-11-29T12:55Z (date -u) · wf2-impl-T-RUN-13 · in-progress → review
- Did (the review's findings):
  - [x] **F1**: `pipeline/verify.ts` has `yieldForSignal(signal)`: two `setTimeout(0)` turns of the event loop (so it passes a poll phase, where a pending signal is dispatched), then a rethrow when the signal aborted the run. It runs after the theorem introspection and after each `auditLibrary` (success and error paths). `StepPlan.audit` may return a Promise and `runSteps` awaits it (`pipeline/steps.ts`). The guard's handler then runs as on a build: the process ends by the signal, no report, the created workspace removed. No call yields when no signal is passed (recorded adapters, unit tests). Elaborate stays synchronous (the yield fix; `lean/toolchain.ts` is not touched). `setTimeout`, not `setImmediate`: the cli package's local node typings have no `node:timers`, and a probe (`sigprobe.mjs`, a SIGINT sent during a blocking `spawnSync`) showed one `setTimeout(0)` turn is enough to dispatch it, and zero turns lose it, as the reviewer found.
  - [x] **F2**: new test, the fake lake from the probe (version ok, `lake build` exits 0, `lake env lean <file>` hangs) with `--lake-timeout 1` and no signal: exit 1, a valid report, verdict fail, build pass, theorems detail `introspection failed: the theorem introspection (lake env lean) timed out after 1s (the lake it started was killed)`, audit fail (its own `lake env lean` is bounded the same way), every recorded pid gone.
  - [x] F1 tests: SIGINT and SIGTERM while the introspection hangs (`--lake-timeout 6`): the child ends by the signal (code null), only the introspection's lake was started, its pids are gone, nothing left in TMPDIR. And SIGTERM while the kernel audit hangs (the fake fails `Introspect.lean` at once, hangs on `KernelAudit.lean`): the same.
  - [x] **F3**: `docs/cli.md` ("Bounds and interrupts"): the audit and introspection block and their lake has its own process group, so Ctrl-C does not reach it; a signal during one is handled as soon as the call returns (at the latest at the bound), and the run ends by the signal, no report, directories removed; lower `--lake-timeout` to shorten the wait. The `commands/verify.ts` header comment and the `--help` text say the same.
- Acceptance:
  - `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts packages/cli/test/pipeline.test.ts` → exit 0, 3 files, 121 passed (load 18.9 at start)
  - mutations (script `mutate-fix.py`, each with `-t T-RUN-13` on verify.test.ts; baseline 10 passed):
    - `yieldForSignal` returns at once → 2 failed (SIGINT, SIGTERM during introspection): killed
    - no yield after the introspection → 2 failed (the same): killed
    - no yield after `auditLibrary` → 1 failed (SIGTERM during the audit): killed
    - reviewer mutant A, the introspection's `LeanToolchainError` rethrown → 3 failed (the F2 test and both introspection signal tests): killed
  - `node scripts/check-plan.mjs` → exit 0, 520 tasks valid (2 warnings: stale trackers, expected on a branch)
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok")
  - generators: no input changes; the corpus digest test in `verify.test.ts` passes (report byte-identical).
  - other affected vitest files: `lean-scenarios.test.ts cast-assumption-report.test.ts oracle-build.test.ts` → exit 0, 3 files, 51 passed (load 7.4)
  - `git diff --stat main...HEAD`: the same 8 files, all in touches; no tracker edits on the branch.
  - Full `pnpm check`: not required by §7 and not run. baseline-only: not measured (the reviewer's run).
- Deviations: deviation 2 of the first entry is now true as written: the audit and introspection still block, and a signal during one ends the run when the call returns. Open (not filed): a Ctrl-C during introspection waits up to the bound (default 1800 s), because the detached lake does not get the terminal's signal; an async `elaborate` in `lean/toolchain.ts` would remove the wait. That is outside this task's touches, and it is documented in docs/cli.md.
- Note: the branch is not rebased onto main (main moved); the reviewer rebases per §9 step 5.

### 2026-11-29T12:59Z · wf2-rev-T-RUN-13 · review → in-progress (changes requested)
- Review (PROTOCOL §9 steps 1-4, on the branch tip 4ab7e598, not rebased; no full check, the outcome is a bounce):
  - Diff vs Deliverables / Out of scope / Pitfalls: the same 8 files, all in touches (with the accepted §6.3 amendment). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. The fix (`yieldForSignal` after the introspection and after each `auditLibrary`, `runSteps` awaiting `audit`) and the docs/help/header text match what I reproduced. Deviation "elaborate stays synchronous, a Ctrl-C during introspection can wait up to the bound" accepted: documented, `lean/toolchain.ts` outside touches.
  - Acceptance: `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts` → exit 0, 2 files, 61 passed (load 9.5). `node scripts/check-plan.mjs` → exit 0, 520 tasks valid (2 stale-tracker warnings, expected on a branch).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (load 25.5).
  - Reviewer mutations (`pnpm vitest run packages/cli/test/verify.test.ts -t T-RUN-13`, baseline 10 passed): R1 zero yield turns → 3 failed (killed); R4 no yield in the audit's catch path → 1 failed (killed); R6 `runSteps` does not await `audit` → 2 failed (killed); R7 no yield after the introspection → 2 failed (killed); R2 one turn instead of two → 0 failed (survived; equivalent per the implementer's probe, accepted); R3 no rethrow in `yieldForSignal` → 0 failed (survived; equivalent: the guard's handler ends the process itself, accepted); **R5 no yield after a `auditLibrary` that returns normally → 0 failed: SURVIVED**.
  - Probe for R5 (fake lake: version ok, `lake build` exits 0, Introspect.lean fails at once, KernelAudit.lean sleeps 4 s then exits 1, i.e. the audit returns normally with an incomplete finding; `--lake-timeout 30`; SIGTERM 0.5 s into the audit): branch code → exit 143, TMPDIR empty (correct). With R5 applied → **exit 1, the report written and the generated workspace left in TMPDIR**: the F1 defect is back, and no test sees it. Every new audit test reaches `auditLibrary` only through the bound (a thrown `LeanToolchainTimeout`, the catch path), never through the path a real interrupted audit takes (lake finishes, `auditLibrary` returns).
- Findings:
  - [ ] **F4 (test gap, the F1 fix's main path): a signal during a kernel audit that completes normally has no test** (mutant R5 survives). Add a test in the T-RUN-13 describe of `packages/cli/test/verify.test.ts`: a fake lake whose `KernelAudit.lean` call sleeps a few seconds and then exits (e.g. exit 1, so `auditLibrary` returns an incomplete finding, no throw), Introspect.lean failing at once as in `elaborateHangingLake(true)`, a bound well above the sleep (e.g. `--lake-timeout 30`); send SIGTERM (and/or SIGINT) after the audit has started → the child ends by the signal (code null), no report, nothing left in its TMPDIR, the fake's pids gone. Mutation proof: delete the `await yieldForSignal(signal)` after `audits.push`'s preceding `try`/`catch` (the success-path one) → the new test fails. Consider the same "returns normally" variant for the introspection (it shares one yield line, so it is optional).
- Note for the next review: the branch still needs a rebase onto main.

### 2026-11-29T13:03Z (date -u) · wf2-impl-T-RUN-13 · in-progress → review
- Did (the review's finding):
  - [x] **F4**: new fake `slowAuditLake(seconds)` in the T-RUN-13 describe of `packages/cli/test/verify.test.ts` (version ok, `lake build` exits 0, `Introspect.lean` fails at once, any other `lake env lean <file>` (the kernel audit) records its pid and its `sleep` child's pid, sleeps `seconds`, then exits 1, so `auditLibrary` returns normally). New tests, SIGINT and SIGTERM: `slowAuditLake(4)`, `--lake-timeout 30`, the signal 0.5 s after the audit's pids appear → the child ends by the signal (code null), no report file, exactly the first audit's 2 pids (no second audit started), both gone, TMPDIR empty. No source change. The optional "introspection returns normally" variant was not added: it shares the one post-introspection yield, which mutant R7 already kills.
- Acceptance:
  - `pnpm vitest run packages/cli/test/verify.test.ts -t "finishes on its own"` → exit 0, 2 passed (load ~10.9)
  - mutation R5 (delete the `await yieldForSignal(signal)` after a successful `auditLibrary`, source restored afterwards): the same command → 2 failed (`expected null to be 'SIGINT'` / `'SIGTERM'`): killed
  - `pnpm vitest run packages/cli/test/verify.test.ts packages/cli/test/drt.test.ts` → exit 0, 2 files, 63 passed (load 9.0 at start)
  - `node scripts/check-plan.mjs` → exit 0, 520 tasks valid (2 warnings: stale trackers, expected on a branch)
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0
  - generators: no input changes (test-only diff).
  - `git diff --stat main...HEAD`: the same 8 files, all in touches; no tracker edits on the branch.
  - Full `pnpm check`: not required by §7 and not run. baseline-only: not measured (the reviewer's run).
- Deviations: none new.
- Note: the branch is not rebased onto main; the reviewer rebases per §9 step 5.

### 2026-11-29T13:20Z · wf2-rev-T-RUN-13 · review → done (approved)
- Review (PROTOCOL §9 steps 1-5; steps 1-4 on the branch tip 7e94254c, step 5 on the tree rebased onto main c492c045, tip b7636a8d before this entry):
  - Diff vs Deliverables / Out of scope / Pitfalls: the F4 round is test-only (`packages/cli/test/verify.test.ts`: `slowAuditLake(seconds)` and the SIGINT/SIGTERM "finishes on its own" tests) plus this task file. The whole branch: the same 8 files, all in touches (with the §6.3 amendment accepted in the first review). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No deviation new; the not-added "introspection returns normally" variant is accepted (it shares the post-introspection yield that R7 kills).
  - Acceptance: `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts` → exit 0, 2 files, 63 passed (load 4.2). `node scripts/check-plan.mjs` → exit 0, 520 tasks valid (2 stale-tracker warnings, expected on a branch).
  - Reviewer mutations (`pnpm vitest run packages/cli/test/verify.test.ts -t "finishes on its own"`): R5 (delete the `await yieldForSignal(signal)` after a successful `auditLibrary`) → 2 failed (`expected null to be 'SIGINT'` / `'SIGTERM'`): killed. R5 plus the new tests' signal/code assertions removed → 2 failed (`expected true to be false`, the report exists): killed, so the no-report check alone also catches it. Source and test restored (`git status` clean).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok").
  - Rebase onto main c492c045: clean, no conflicts. Reviewer duty R4: the task lists no regenerated artifact, nothing to regenerate.
  - Full `pnpm check` once on the rebased tree (started detached, load 3.8 at start): exit 1; 89 of 90 steps ok (every check-step from 49 up included), vitest 10439 tests, 4 failed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)", which fails on main alone at low load (known, under diagnosis by another agent; not touched by this diff, which changes only packages/cli and docs). baseline-only: yes.
- Outcome: approved; status done; merged by ff-only from the primary checkout under the lock, then both trackers regenerated on main.
