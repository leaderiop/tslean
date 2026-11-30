---
id: T-TRK-37
title: "The async lake adapter returns everything lake wrote: oracle-build.test.ts 'processProgramOracleAsync (SIGTERM ignored ...)' and drt.test.ts 'the right version but lake build tsl-oracle fails' stop seeing an empty fake-lake output under load"
phase: TRK
lane: evidence
status: in-progress
owner: wf9-impl-T-TRK-37
claimed_at: "2026-11-30T02:52:47Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/drt.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01, D-07]
findings: [T37]
fulfils: []
relates: [T-RUN-09, T-RUN-14, T-PIPE-03, T-PIPE-11, T-TRK-36]
---

# T-TRK-37 — The async lake adapter reads lake's output until the pipes close

> **Filed 2026-11-30 under PROTOCOL §6 step 5** by the plan-hygiene agent (`[wf8-hygiene]`) on `main` @ 1fb62405, from the full `pnpm check` reports of this session's reviews. **Checked first (V8/V10):** no open `.tasks` task and no claimed, in-progress or in-review `.plan` task lists `packages/cli/src/lean/toolchain.ts`, `packages/cli/test/oracle-build.test.ts` or `packages/cli/test/drt.test.ts` (T-PIPE-11 lists `packages/cli/test/lean-toolchain.test.ts`, which this task does not touch; T-P4-13 lists `packages/cli/src/commands/drt.ts`, not touched either), so no ordering edge is needed. T-TRK-EXIT depends on this task. The diagnosis below is a hypothesis from reading the code (read only) plus a scratch probe outside the repository; the implementer confirms or refutes it first (Instructions 1).

## Goal
`packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored: the adapter escalates to SIGKILL): the same reason, nothing left running" and `packages/cli/test/drt.test.ts` "the right version but `lake build tsl-oracle` fails: exit 2, stderr carries the build's first error" are deterministic: **200 solo runs of each file green, and 3 full `pnpm check` runs with no failure of either file, under load** (load average recorded for each). The fix is in the adapter, if the hypothesis holds: the async `lake` adapter returns all of lake's stdout and stderr, never an empty or truncated output because the process exited before its pipes were drained.

## Why
Observed this session (all on `main` or on rebased task trees, the failing test not in the diff):
- `oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored ...)" failed in **4 of the last 5** full `pnpm check` runs (the T-FLOW-23, T-FLOW-27, T-FLOW-28 re-review and T-P5-05 reviews), including at load average about 5 and **once on a solo re-run** of the file; then 22/22 re-runs passed. The failure: the fake lake's `lake env lean --version` comes back as an empty string, so the version check fails instead of the build timing out (`toEqual({ unavailable: "oracle unavailable: oracle build timed out after 1s" })` gets a version-mismatch reason). The T-CLAIM-10 and T-TRK-35 reviews saw two cases of the same file fail; T-TRK-36's handoff recorded the same test failing once inside a full check (passing alone, load 17-18).
- `drt.test.ts` "the right version but `lake build tsl-oracle` fails": the fake lake's build error is missing from stderr under load (the `stderr` assertion `toContain("error: TsLean/A.lean:3:4: unknown identifier 'frobnicate'")` fails with an empty build output).
- These are recorded as "load flakes, re-run alone per §11.10" in the orchestrator's baseline, which hides a real defect if the hypothesis holds: a real `lake` whose output is lost turns a build failure into a reasonless one, or a correct toolchain into a spurious "not the pinned version".

**Diagnosis hypothesis (evidence).**
1. Both failing tests go through the **asynchronous** adapter: `processProgramOracleAsync` → `buildProgramOracleAsync` → `buildOracleAsync` → `checkToolchainVersionAsync` → `tc.versionAsync` (`packages/cli/src/pipeline/drt-corpus.ts:161-176`, `packages/cli/src/lean/version.ts:36-40`), and `runDrtCommand` → `buildOracleAsync(boundedToolchain(...))` (`packages/cli/src/commands/drt.ts:211`). Both reach `runAsync` of `processToolchain` (`packages/cli/src/lean/toolchain.ts:134-191`). The synchronous sibling test ("processProgramOracle (synchronous ...)", `spawnSync`) has not been reported failing.
2. `runAsync` settles on the child's **`exit`** event (`toolchain.ts:190`, `child.on("exit", (code, exitSignal) => finish(code, exitSignal, null))`), and `finish` immediately calls `child.stdout.destroy()` / `child.stderr.destroy()` and resolves with `[...out, ...err].join("")` (`toolchain.ts:170-188`). Node documents that when `exit` fires the child's stdio streams may still be open: data the child wrote can still be in the pipe, not yet delivered as a `data` event. Under load the event loop can see `exit` before the last `data` chunk; `destroy()` then discards it, and the output is empty or truncated. The `close` event (all stdio ended and the process exited) is the one that guarantees the output is complete.
3. The fake lakes write one short line and exit at once (`hangingLake`, `oracle-build.test.ts:211-219`: `if [ "$1" = "env" ]; then echo "Lean (version 4.34.0, ...)"; exit 0; fi`; `stubLake` in `drt.test.ts:157-162` and the build stub at :195-196), which is the shape most exposed to this race: the write and the exit are microseconds apart.
4. Scratch probe (outside the repository, not committed): a Node script that settles on `exit` and destroys stdout as `runAsync` does. With a fake lake that prints its version from a background subshell and exits (`(sleep 0.2; echo "Lean (version 4.34.0, ...)") & exit 0`), settling on `exit` returned an **empty** output **20 of 20** times, settling on `close` 0 of 20. With the plain `echo; exit 0` fake, 400 concurrent spawns at load average 3.9 gave 0 empties for both events: the race needs real load to show, which matches the record (mostly in full checks, once solo).
5. Ruled out by reading: a shared temp path (each test makes its own `mkdtempSync` dir; `pids` and `lake` are per test), and signal handling (the version call is never signalled: the 1 s bound is far from a shell's `echo`, and a timed-out version call would give `oracle build timed out`, not an empty version). Not ruled out: the `--version` call itself taking more than the 1 s `timeoutSeconds` under heavy load (that would give the timed-out reason, i.e. a pass, so it does not explain an empty version).

## Findings addressed
- T37 (new): closed in full.

## Decision
- D-07 (the Lean toolchain behind one seam): the fix stays inside the adapter `packages/cli/src/lean/toolchain.ts`; callers and the `LeanToolchain` port do not change.
- D-01: a bound is on a hang, never a way to hide a wrong result. Raising a test timeout, retrying the call, or adding the tests to a known-flake list does not close this finding.

## Read first
- `packages/cli/src/lean/toolchain.ts:80-230` (`LakeChild`, `killGroup`, `processToolchain`, `runAsync`, `finish`, `versionAsync`, `buildAsync`).
- `packages/cli/src/lean/version.ts:36-40` (`checkToolchainVersionAsync`), `packages/cli/src/pipeline/drt-corpus.ts:129-176` (`boundedToolchain`, `buildOracleAsync`).
- `packages/cli/test/oracle-build.test.ts:204-319` (`hangingLake`, `withLake`, the T-RUN-09 describe block).
- `packages/cli/test/drt.test.ts:145-215` (`stubLake`, the toolchain-failure cases).
- Node's `child_process` docs: the `'exit'` event ("the child process stdio streams might still be open") versus `'close'`.

## Deliverables
1. If Instructions 1 confirms the hypothesis: `packages/cli/src/lean/toolchain.ts` only, `runAsync` resolves after the child has exited **and** both pipes have ended (the `close` event, or `exit` plus both streams' `end`), never destroying a pipe that still holds data on the success path. The timeout, the SIGTERM-then-SIGKILL escalation, the abort path and the `maxBuffer` cap keep their behaviour: a group killed on timeout or abort still settles (a grandchild that inherited the pipe must not keep the promise open forever: the bound still fires, and on a killed run the pipes may be destroyed as today). The `LakeChild` stub interface gains the event it now uses.
2. A deterministic regression test at the adapter's interface, in `packages/cli/test/oracle-build.test.ts` (already a spawning test, so `vitest.config.ts` does not change): a fake lake whose version line is written by a background child after the lake itself exited (as in *Why* 4) must give the version through `versionAsync` (and a build failure's line through `buildAsync`); on today's code it fails every time.
3. `packages/cli/test/drt.test.ts`: no change expected; listed in case the implementer needs to tighten the stub. Any change is justified in the handoff.
4. If Instructions 1 refutes the hypothesis: record the evidence in the handoff, find the actual cause (a race between the fake script and its reader, signal handling, a shared path) and fix it within `touches`; if the fix needs another file, amend `touches` (§6.3) after checking V8/V10.

## Instructions
1. Reproduce first, on `main` in a worktree: run `pnpm vitest run packages/cli/test/oracle-build.test.ts -t 'SIGTERM ignored'` in a loop under load (for example beside a niced CPU hog, started and killed by pid) until it fails, and capture the actual received value. Then apply a one-line probe (log the `out`/`err` lengths and whether `exit` fired before the last `data`) to confirm the order of events; revert the probe.
2. Write the regression test of Deliverable 2 and show it red on `main`.
3. Fix `runAsync` (Deliverable 1). Show the regression test green.
4. Mutation: put back `exit` as the settling event; the regression test must fail. Record it.
5. Stability: 200 solo runs of `oracle-build.test.ts` and 200 of `drt.test.ts` under load (a loop with a counter; record failures, load average at start and end), then the acceptance's full checks.

## Tests replaced (deleted / moved)
- **New at the interface:** the pipe-drain regression case of Deliverable 2.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every T-RUN-09 case of `oracle-build.test.ts` (bounded build, SIGKILL escalation, abort, `LeanToolchainTimeout`), the T-RUN-14 clamp case, and every toolchain case of `drt.test.ts`.

## Acceptance criteria
- [ ] The regression test fails on `main` and passes with the fix; the mutation of Instructions 4 is killed (recorded in the handoff).
- [ ] `pnpm vitest run packages/cli/test/oracle-build.test.ts` → 200 consecutive solo runs green, under load (load average recorded).
- [ ] `pnpm vitest run packages/cli/test/drt.test.ts` → 200 consecutive solo runs green, under load (load average recorded).
- [ ] 3 full `pnpm check` runs (load average recorded) with no failure of `oracle-build.test.ts` or `drt.test.ts`; baseline-only otherwise (the 3 KNOWN-FAILURE `evaluate-decision.differential` tests).
- [ ] `pnpm typecheck:packages` exits 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-lean-seam.mjs` exits 0 (the adapter stays the only spawner of `lake`).
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- Settling on `close` alone can hang when a process the lake left behind holds the pipe open (a `lean` server, a backgrounded child): the timeout and abort paths must still settle, so keep the timer armed until the promise settles and let a killed group's pipes be destroyed as today.
- Do not "fix" the test by raising `timeoutSeconds`, retrying, or sleeping in the fake lake: the defect, if confirmed, is in the adapter and affects the real `lake` too (a lost build error, a spurious version mismatch).
- The fake lakes are POSIX `sh` scripts; keep the new fake portable (the docs record macOS paths, the machine is Linux).

## Out of scope
- The synchronous adapter (`spawnSync` returns complete output).
- T-PIPE-11 (scripts through the port; it owns `packages/cli/test/lean-toolchain.test.ts`).
- The 3 KNOWN-FAILURE `evaluate-decision.differential` tests (T3).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
