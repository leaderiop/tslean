---
id: T-RUN-09
title: "The analyze oracle build is bounded, cleans its workspace on SIGINT/SIGTERM, and its argument-versus-refusal order and --root default are specified"
phase: RUN
lane: smt
status: done
owner: impl-run09
claimed_at: 2026-10-11T03:15Z
size: S
priority: normal
depends_on: [T-RUN-04, T-RUN-05, T-CLAIM-03, T-P3-13, T-PIPE-06, T-RUN-06, T-CLAIM-07, T-CHK-16]
human_gate: null
touches:
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "docs/cli.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
  # §6.3 amendment (impl-run09): the signal handler only runs if the build does not block the event loop (a probe showed a JS
  # handler never runs during spawnSync), so the build goes asynchronous: the toolchain adapter (async build, SIGKILL
  # escalation, process group), its typings, the probe's oracle thunk (may be a promise) and the replay target's type.
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/version.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/test/probe.test.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-234
decision: [D-06, D-07]
findings: [C06.9]
fulfils: []
relates: [T-RUN-04, T-RUN-03, T-PIPE-09]
---

# T-RUN-09 — The oracle build of `analyze` is bounded and cleans up after itself

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-RUN-04 review (merged), four items. **Checked first:** `rg --hidden "oracle build timed out|timeoutMs"` over `.tasks` and `.plan` finds no task covering the oracle build timeout; T-PIPE-09 hardens the DRT command, not `analyze`. The `depends_on` edges are V8 orders on `analyze.ts` (T-RUN-05, T-CLAIM-03, T-P3-13), spec 010 (T-CLAIM-03) and `packages/cli/src/lean/` (T-PIPE-06).

## Goal
A hung `lake build` cannot hang `analyze`; an interrupted `analyze` leaves no `tslean-*` workspace; spec 010 section 7 and `docs/cli.md` state the argument-before-refusal order and the `--root` requirement (or `--root` defaults sensibly).

## Why
T-RUN-04 added the oracle build to `analyze`. `pipeline/oracle-build.ts:73` creates `processToolchain(resolveLake())` with no `timeoutMs`; `corpusOracle` (`pipeline/drt-corpus.ts:101-104`) is the same. Workspace removal is in a `finally` only, which a SIGINT does not run. EL-COMP-010 section 7 is silent on the order in which `analyze` reports an unencodable argument and a translator refusal (T-RUN-04 deviation 6: analyze names the argument first, DRT 009 the refusal first). Corpus `analyze` from outside the repo root cannot build the oracle (matches `drt` and `verify`) and says so nowhere.

## Findings addressed
- C06.9 (a), (b), (c), (d): closed in full.

## Decision
- D-06 (the replay runs on the real TS and the Lean oracle; an unavailable oracle is a reported row, never a hang) and D-07 (the Lean toolchain behind the seam). No new decision.

## Read first
`packages/cli/src/pipeline/oracle-build.ts`, `pipeline/drt-corpus.ts` (`corpusOracle`), `packages/cli/src/lean/toolchain.ts` (`processToolchain`, its `timeoutMs` option), `commands/analyze.ts` (workspace `mkdtemp`, `finally`, `--root`, `--keep-workspace`), `docs/cli.md`, spec 010 section 7, T-RUN-04's handoff, T-PS-13 (the spec tempdir signal cleanup precedent) and `packages/smt` `installSignalCleanup`-style code if it exists (`rg -n "SIGINT" packages`).

## Deliverables
- (a) A bounded oracle build. A default timeout (name it in code and docs; pick a value from a measured cold build, with headroom) passed as `timeoutMs` to `processToolchain` in both `processProgramOracle` and `corpusOracle`; configurable by `--oracle-build-timeout <seconds>` (and the env var the code chooses, documented). On expiry the result is `{unavailable: "oracle build timed out after <N>s"}` (rows `oracle unavailable`, exit as for any other `unavailable`, report deterministic), never a throw, and the build process is killed (only the pid the toolchain started; never a pattern kill). Documented in `docs/cli.md` and spec 010 section 7.
- (b) Interrupt cleanup. `analyze` removes every `tslean-*` workspace it created on SIGINT and SIGTERM (a handler installed for the duration of the run, removed after, re-raising the signal's conventional exit), or, if that is judged unsafe, documents the leak and prunes stale `tslean-*` dirs of dead owners on startup; the choice is stated in the handoff. `--keep-workspace` still keeps.
- (c) Spec 010 section 7 states, via a CCR (reserve at claim; bump `spec/README.md` and keep every existing Change History entry), that `analyze` reports an unencodable argument BEFORE a translator refusal while DRT (009) reports the refusal first, and why (analyze's report is per-argument; DRT's is per-declaration). If the implementer prefers to align the two, the same CCR changes the other side and the tests of both.
- (d) Corpus `analyze` without `--root`: either default `--root` to the nearest ancestor of the working directory holding the repository `lakefile.toml`/`lakefile.lean` (and say so in `docs/cli.md`), or document in `docs/cli.md` that it must run from the repository root or pass `--root`, with the exact failure text. State the choice in the handoff.
- Tests: `analyze-lean-replay.test.ts` and `oracle-build.test.ts` gain (1) a fake `lake` that hangs (spawned through the real `processToolchain`, with the bound set small): the result is `oracle build timed out`, the fake's pid is gone afterwards, and the report is deterministic; the same for `corpusOracle`; (2) an `analyze` child process that is sent SIGINT (and one SIGTERM) while the fake `lake` hangs: the `tslean-*` directory under the test's `TMPDIR` is gone and the exit status is the signal's; (3) the (d) behaviour (run from a temp cwd). New process-spawning tests go in `SPAWNING_TESTS` only if a new test file is added (check the V8 order on `vitest.config.ts`). Tests write under `TMPDIR`, never in the repo tree.
- Mutation proof (report killed/survivors): drop `timeoutMs` in `processProgramOracle` (the timeout test must fail); drop it in `corpusOracle` (its test must fail); remove the signal handler (the SIGINT test must fail); change the message text (a test pins it).

## Interface
New CLI flag `--oracle-build-timeout <seconds>`; a new `unavailable` reason string `oracle build timed out after <N>s`. No other interface change.

## Instructions
1. Reproduce each of (a) and (b) with a fake `lake` before changing code.
2. Implement (a), then (b), then (c) and (d) docs/spec.
3. Run the spec gates (`check-ccr`, `check-registries`, `check-links`).

## Tests replaced (deleted / moved)
- **New:** as in Deliverables. **Deleted:** none. **Kept:** every existing `analyze` and `oracle-build` test passes untouched.

## Acceptance criteria
- [x] `pnpm vitest run packages/cli/test/oracle-build.test.ts packages/cli/test/analyze-lean-replay.test.ts` exit 0
- [x] each listed mutation fails at least one new test (cite them)
- [x] `rg -n "oracle build timed out" docs/cli.md spec/components/010-smt-analyzer.md packages/cli/src` shows all three
- [x] the spec CCR gates (`node spec/scripts/check-ccr.mjs`, `check-registries.mjs`, `check-links.mjs`) exit 0
- [x] every `scripts/gen-*.mjs --check` exit 0 if the diff touches the translator (it should not)
- [x] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Never `pkill`: the timeout kills the toolchain's own child pid only. A fake `lake` that ignores SIGTERM needs SIGKILL escalation inside the adapter; test it.
- A signal handler must not run user cleanup twice (the `finally` also runs on a normal exit); make the removal idempotent.
- Tests must not leave `tslean-*` dirs under the repo tree (purity tests).

## Out of scope
- Changing the DRT command's own timeouts (T-PIPE-09). Regenerating DRT reports (T-RUN-07).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-11T08:00Z · impl-run09 · in-progress → review
- Did: (a) every `lake` call of an oracle build has a bound: `ORACLE_BUILD_TIMEOUT_SECONDS = 1800` (about 25x the loaded cold build: PROTOCOL §14 puts a cold build at about 69 s wall idle; the default names the bound, it fires on a hung lake and never on a slow one), `--oracle-build-timeout <seconds>` (fractions allowed), env `TSL_ORACLE_BUILD_TIMEOUT`; the expiry is `oracle unavailable: oracle build timed out after <N>s` (data, never a throw) on `processProgramOracle`, `corpusOracle` and their async twins; the lake the adapter started is killed with its own process group (SIGKILL in the sync adapter, SIGTERM then SIGKILL after 2 s in the async one, never a pattern kill). (b) Interrupt cleanup, implemented (not the documented-leak alternative): SIGINT/SIGTERM during `analyze` abort the build in flight (lake group SIGKILL), close the replay target, remove every `tslean-analyze-*`/`tslean-bench-*` directory (kept ones stay with `--keep-workspace`; the bench scratch dir is always removed), remove the handlers and re-raise the signal (the process ends with it; no report is written); SIGKILL cannot be handled and leaks (documented). (c) Spec 010 §7 (rev 1.9, CCR-EL-234; README rev 1.235): the order of skip reasons (argument before refusal in `analyze`, per-argument report; DRT 009 refusal first, per-declaration), the bound, the interrupt behaviour, the root. The two orders are kept (no alignment). (d) `--root` default chosen: the nearest ancestor of the working directory with a `lakefile.toml`/`lakefile.lean`, else the working directory; a root without `lakefile.toml` is `oracle unavailable: --root <dir> has no lakefile.toml (it must be this repository, which provides TsLean)` on the corpus oracle too (it was an ENOENT text); the corpus itself is still read relative to the cwd (`fixtures/`), documented.
- Why the build became asynchronous (scope amendment, §6.3, task `touches` extended in this commit): a probe showed a JS signal handler never runs while `spawnSync` blocks the event loop (`node` with a SIGINT handler and `spawnSync("sleep 4")` exits 0 after 4 s and swallows the signal), so (b) is impossible with the synchronous port. `LeanToolchain` gains optional `buildAsync`/`versionAsync` (the process adapter implements them; recorded adapters fall back to the sync call); `drt` probe's `OracleSource` thunk and `ReplayTargetOptions.oracle` may return a promise (cached once; a probe closed while the build is pending starts no oracle process); `analyze`'s oracle seam is therefore a promise. Sync `processProgramOracle`/`corpusOracle`/`buildOracle` remain (drt/verify/tests). Extra files: `lean/toolchain.ts`, `lean/version.ts` (`checkToolchainVersionAsync`), `lean/index.ts`, `lean/node-lean.d.ts`, `node-cli.d.ts` (typings for the hand-written Node stubs), `replay-target.ts`, `packages/drt/src/probe.ts`, `packages/drt/test/probe.test.ts`. One existing test changed: the T-RUN-04 `--root` corpus test now awaits the oracle seam (`built = await built`), because the seam is a promise; no assertion changed. A real-lake run caught a bug of mine on the way (the async adapter interleaved stderr before the `Lean (version ...)` line: output is now stdout then stderr, as the sync adapter returns it).
- Acceptance:
  - `pnpm vitest run packages/cli/test/oracle-build.test.ts packages/cli/test/analyze-lean-replay.test.ts packages/drt/test/probe.test.ts` -> exit 0 (73 tests, incl. the real-lake builds), and again inside the full `pnpm check`
  - mutations (19, all killed; harness frees a fake lake that a mutant lets hang after 40 s so the timing assertions fail): M1 drop `timeoutMs` in `processProgramOracle` -> `processProgramOracle (synchronous...)`; M2 drop it in `corpusOracle` -> `corpusOracle and corpusOracleAsync...`, `the bound is the option...`; M3/M4 the async twins -> `processProgramOracleAsync...`, `corpusOracle and corpusOracleAsync...`; M5 remove the signal handlers -> `SIGINT while lake hangs`, `SIGTERM while lake hangs`; M6 change the message text -> `processProgramOracle (synchronous...)` and 4 more; M7 drop `killSignal: SIGKILL` in the sync adapter -> `processProgramOracle (synchronous...)` (the elapsed-time assertion); M8 drop the async SIGKILL escalation -> `processProgramOracleAsync (SIGTERM ignored...)`; M9 kill the pid, not its group -> `processProgramOracle (synchronous...)` (the child survives); M10 do not track workspaces -> SIGINT/SIGTERM tests; M11 handler does not re-raise -> SIGINT/SIGTERM tests (signal status); M12 interrupt does not abort the build -> SIGINT/SIGTERM tests; M13 probe thunk not cached -> `an asynchronous oracle thunk...`; M14 default root ignores ancestors -> `--root defaults...` test; M15 env var ignored -> `TSL_ORACLE_BUILD_TIMEOUT is the same bound`; M16 kept workspace tracked -> `--keep-workspace still keeps...`; M17 corpus oracle without the root reason -> `a root that holds no lakefile...`; M18 analyze default root `"."` -> `run from a subdirectory...`; M19 flag ignored -> `--oracle-build-timeout: every Lean side...`. Survivors: none.
  - `rg -n "oracle build timed out" docs/cli.md spec/components/010-smt-analyzer.md packages/cli/src` -> all three
  - `node spec/scripts/check-ccr.mjs`, `check-registries.mjs`, `check-links.mjs` -> exit 0
  - `scripts/gen-*.mjs --check` (corpus-lean, lean-grids, lean-tokens, loop-examples, tsir-goldens) -> exit 0; the translator is untouched, no regenerated artifact moves (D-11 order not needed)
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (tracker warnings only, branch)
  - full `pnpm check` on the branch -> exit 0 ("run-check: all steps passed"), exactly the 3 KNOWN-FAILURE evaluate-decision lines, no load-only timeout; 33 min wall, load 33-47 at the end (started at load 47).
- Open / next: filed T-RUN-13 (C06.13: `drt` and `verify` still run `lake` synchronously, unbounded, with no interrupt cleanup; depends on T-RUN-09 and T-CLAIM-09 for `docs/cli.md`). `spec/README.md` Change History will conflict with any CCR merged before this branch: keep both entries, re-bump the revision (this branch is 1.235 on 1.234). T-CLAIM-09/10 read `analyze.ts`: `runAnalyze` is now a wrapper (`analyzeRun` holds the old body) and the oracle seam is a promise. baseline-only: yes.

### 2026-10-11T07:45Z · reviewer (T-RUN-09 review) · review → done
- Verdict: approved, with six test gaps closed in this review (no source defect found).
- Rebased onto main (19 commits): `spec/README.md` conflicted as predicted; kept both entries (CCR-EL-236 stays 1.235, CCR-EL-237 (T-FLOW-22) 1.236, this task is re-bumped to 1.237 after the second rebase); CCR-EL-234 is unique across spec, `.tasks` and `.plan` (T-P3-13 only mentions it as "the next free" gap). Spec gates (check-ccr, check-registries, check-links), five `scripts/gen-*.mjs --check`, `pnpm typecheck:packages`, front hygiene and `check-plan` all ok after the rebase; the translator is untouched, so no regenerated artifact moved.
- Own probes with the real toolchain and fake lakes: (1) `analyze --project ... --oracle-build-timeout 3` against the real elan lake: every Lean side `oracle unavailable: oracle build timed out after 3s`, exit 0, workspace removed, no lake or lean left in my TMPDIR; (2) the real lake with `--bench`, SIGINT and SIGTERM sent to the whole process group of `analyze` (a terminal's Ctrl-C): ends by the signal, the `tslean-*` directories gone, no process left; (3) a lake that ignores SIGTERM with a grandchild, bounded by the sync and the async adapter beside an unrelated `sleep` decoy: the grandchild dies, the decoy lives (own group only); (4) 300 async runs of a lake that writes 30 KB and exits at once: no truncated tail (the `exit` event could in theory race the pipes; not reproducible, noted only).
- Mutations of my own (18, beyond the implementer's 19). Killed: N3 accept 0 as a bound; N4 handler keeps its listeners (re-raise recurses); N5 environment beats the flag; N6 default root ignores `lakefile.lean`; N7 fractional bound rounded in the reason; N8 async corpus oracle skips the no-lakefile check; N9 probe starts an oracle after close; N11 SIGKILL grace 30 s; N14 sync adapter not `detached`; N16 sync reason in ms; N17 kept workspaces tracked for removal. Survivors found, each now killed by a test added in this review: N1 bench scratch directory untracked (new: SIGINT while the bench build hangs); N10 no group kill after the lake exited on SIGTERM (new: a child that ignores SIGTERM); N12 async `maxBuffer` check disabled; N13 stderr before stdout in the async adapter (new: sync and async agree); N15 interrupt does not close the replay target (new: SIGINT with a hanging `--oracle`); N18 already-aborted signal starts a lake. Equivalent survivor: N2 (async abort kills the pid only; `finish` kills the group after the exit anyway). Control: the new tests fail on each of the mutants above, which are the "without the change" arm.
- Observation, not filed: the synchronous adapter on a `maxBuffer` overflow (256 MB) kills only the lake pid, not its group (pre-existing, `drt`/`verify` use their own unbounded toolchains); T-RUN-13 already covers the sync drt/verify paths.
- Checks on the rebased branch: the three test files 73 passed before my additions and 79 after; one full `pnpm check` (see the merge commit message).
