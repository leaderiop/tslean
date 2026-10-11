---
id: T-RUN-09
title: "The analyze oracle build is bounded, cleans its workspace on SIGINT/SIGTERM, and its argument-versus-refusal order and --root default are specified"
phase: RUN
lane: smt
status: in-progress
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
- [ ] `pnpm vitest run packages/cli/test/oracle-build.test.ts packages/cli/test/analyze-lean-replay.test.ts` exit 0
- [ ] each listed mutation fails at least one new test (cite them)
- [ ] `rg -n "oracle build timed out" docs/cli.md spec/components/010-smt-analyzer.md packages/cli/src` shows all three
- [ ] the spec CCR gates (`node spec/scripts/check-ccr.mjs`, `check-registries.mjs`, `check-links.mjs`) exit 0
- [ ] every `scripts/gen-*.mjs --check` exit 0 if the diff touches the translator (it should not)
- [ ] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- Never `pkill`: the timeout kills the toolchain's own child pid only. A fake `lake` that ignores SIGTERM needs SIGKILL escalation inside the adapter; test it.
- A signal handler must not run user cleanup twice (the `finally` also runs on a normal exit); make the removal idempotent.
- Tests must not leave `tslean-*` dirs under the repo tree (purity tests).

## Out of scope
- Changing the DRT command's own timeouts (T-PIPE-09). Regenerating DRT reports (T-RUN-07).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
