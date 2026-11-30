---
id: T-TRK-37
title: "The async lake adapter returns everything lake wrote: oracle-build.test.ts 'processProgramOracleAsync (SIGTERM ignored ...)' and drt.test.ts 'the right version but lake build tsl-oracle fails' stop seeing an empty fake-lake output under load"
phase: TRK
lane: evidence
status: done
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
- [x] The regression test fails on `main` and passes with the fix; the mutation of Instructions 4 is killed (recorded in the handoff).
- [x] `pnpm vitest run packages/cli/test/oracle-build.test.ts` → 200 consecutive solo runs green, under load (load average recorded).
- [x] `pnpm vitest run packages/cli/test/drt.test.ts` → 200 consecutive solo runs green, under load (load average recorded).
- [x] 3 full `pnpm check` runs (load average recorded) with no failure of `oracle-build.test.ts` or `drt.test.ts`; baseline-only otherwise (the 3 KNOWN-FAILURE `evaluate-decision.differential` tests).
- [x] `pnpm typecheck:packages` exits 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-lean-seam.mjs` exits 0 (the adapter stays the only spawner of `lake`).
- [x] `node scripts/check-plan.mjs` exits 0.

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

### 2026-11-30T06:45Z · wf9-impl-T-TRK-37 · in-progress → review
- Did: hypothesis **confirmed** (Instructions 1). `packages/cli/src/lean/toolchain.ts`: `runAsync` settles on the child's `close` event (lake exited and both pipes ended), never on `exit`; a killed run (timeout, abort, maxBuffer) settles as soon as lake exited, its pipes destroyed as before (`settleIfKilled`, called from `exit` and from each kill path, so a child that holds the pipes after lake exited cannot keep a killed call open); the timer stays armed until the call settles; `LakeChild` gains `close`. Callers and the `LeanToolchain` port unchanged (D-07). `packages/cli/test/oracle-build.test.ts`: new describe "reads lake's output until the pipes close (T-TRK-37)", 4 cases at the adapter interface with a fake lake whose output is written by a background child 0.2 s after lake exited: `versionAsync` returns the version; `buildAsync` returns exit 1 and the build error diagnostic; the bound still fires (LeanToolchainTimeout, child killed) and an abort still rejects when a left-behind child holds the pipes after lake exited (Pitfall 1 guards). `drt.test.ts` unchanged (Deliverable 3: no change needed).
- Reproduction (Instructions 1, on main's adapter in this worktree, load 10.4 → 18.7): `pnpm vitest run packages/cli/test/oracle-build.test.ts -t 'SIGTERM ignored'` ×30 → **11 failures**, each `lake env lean --version reports ""` (the version-mismatch reason instead of the timeout). Probe (reverted; logged out/err lengths and how many pipes had ended at `exit`): 11 version calls `out=0 err=0 pipesEndedBeforeExit=0/2` (exactly the failures), 19 `out=63`; i.e. `exit` arrived before the version line was read, and `destroy()` dropped it.
- Acceptance:
  - regression red on main: `pnpm vitest run packages/cli/test/oracle-build.test.ts -t T-TRK-37` at c585d4af (old adapter) → exit 1, 4 failed (version `''`, diagnostics `[]`, timeout case resolved instead of rejecting, abort case `resolved`); with the fix → 4 passed; whole file → exit 0, 26 passed.
  - mutation (Instructions 4, `exit` back as the settling event: `finish(code, exitSignal, null)` in the `exit` listener) → 4/4 new tests fail; killed. Restored.
  - `pnpm vitest run packages/cli/test/drt.test.ts` ×200 consecutive solo → 200/200 green (2026-11-30T03:00Z–03:36Z; load at start 18.12, at 100: 38.38, end 22.47).
  - `pnpm vitest run packages/cli/test/oracle-build.test.ts` ×200 consecutive solo → 200/200 green (03:36Z–05:21Z; load at start 22.47, at 100: 28.84, end 56.39).
  - 3 full `pnpm check` (worktree, sequential): #1 05:22Z load 66.20 → exit 1; #2 05:52Z load 30.93 → exit 0 (ratchet OK, baseline-only); #3 06:16Z load 33.35 → exit 1. `oracle-build.test.ts` (26) and `drt.test.ts` (30) passed in all three. The only unexpected failures of #1 and #3 were `packages/translate/test/scale-translate.test.ts` timing cases ("5,000 methods of one class" in #1; "5,000 top-level functions" in #3: `ratio 3.44 ≥ 3`) — not in this diff (translate package); re-run alone → exit 0, 5/5 passed, load 30.21 (§11.10).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-lean-seam.mjs` → exit 0 `ok (1254 source files; 1 frozen exemptions)`.
  - `node scripts/check-plan.mjs` → exit 0 (527 tasks valid; stale-tracker warnings by design on a branch).
  - affected vitest: `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/lean-toolchain.test.ts packages/cli/test/analyze-lean-replay.test.ts` → exit 0, 105 passed.
- Tree: db60cb29 (before this entry); base 2d193c25.
- Baseline-only: yes for full check #2; #1 and #3 baseline + one `scale-translate` timing flake each (passes alone at load 30).
- Probes: mutation `exit` as settling event → killed (4/4). Survivors, noted: removing `settleIfKilled()` from the timer or abort path survives, because the group SIGKILL closes every pipe a group member holds and `close` follows; those calls only matter for a pipe held by a process outside lake's group (setsid), which a portable POSIX-sh fake cannot create (`setsid` is not on macOS).
- Regenerated artifacts: none touched.
- Flakes: `scale-translate.test.ts` timing ratio (outside this diff) in full checks #1/#3, passed alone, load 30.21.
- Evidence: commits c585d4af (red tests), 9e587e7c (fix); logs in the worktree `.tmp/` (stability.log, full-checks.summary, full-check-{1,2,3}.log, probe.log).
- Deviations: none for the task. Process note: the orchestrator's prompt said up to 10 agents share the machine, while PROTOCOL §14 caps concurrent agents at 5 (protocol wins; reported, not acted on); load reached 56–66 during this run.
- Open: the orchestrator's baseline list should drop "oracle-build.test.ts / drt.test.ts fake-lake empty output" as a known load flake once this merges. `scale-translate.test.ts`'s ratio bound flakes under load ~30–60 (not filed here; outside touches).
- Next: reviewer re-runs the `-t T-TRK-37` red/green against main's `toolchain.ts` and the mutation; the 200-run loops take ~35 min (drt) and ~105 min (oracle-build) at load 20–55.


### 2026-11-30T08:20Z · wf9-rev-T-TRK-37 · review → in-progress (changes requested)
- Reviewed: diff `main...2e8c858b` (base 916e7dfc); 3 files, all in `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables 1–3 met in substance; the diagnosis is sound and the fix is correct (every production `processToolchain` is bounded through `boundedToolchain`, so settling on `close` cannot hang a production call without a bound).
- Re-run (§9 step 2, from the branch): `pnpm vitest run packages/cli/test/oracle-build.test.ts` → 26 passed (load 30.5). Red on main: main's `toolchain.ts` swapped in, `-t T-TRK-37` → 4 failed (restored). `-t 'SIGTERM ignored'` ×20 on the branch → 0/20 failures (load 31.9 → 25.0). The 200-run loops and the full checks are deferred to the re-review (the next review repeats steps 1–4 anyway; §9).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-lean-seam.mjs` → ok (1254 files, 1 frozen exemption); `node scripts/check-plan.mjs` → 0; `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/lean-toolchain.test.ts packages/cli/test/analyze-lean-replay.test.ts` → 105 passed.
- Mutations of `runAsync` (whole `oracle-build.test.ts`): M1 `exit` settles (`finish` in the exit listener) → killed (4 failed); M6 `settleIfKilled` settles on any exit → killed (4); M5 timer cleared on `exit` → killed (1); M7 no group SIGKILL in `finish` → killed (2); M9 `close` ignored → killed (8). **Survivors:** M2 no `settleIfKilled()` in the timer, M3 none in `onAbort`, M4 none in the `exit` listener, M8 none on the `maxBuffer` path.
- Survivor justification refuted: the handoff says a pipe held outside lake's process group "a portable sh fake cannot create". It can: the fake lake runs `node -e` with `spawn("sleep", ["30"], { detached: true, stdio: ["ignore", 1, 2] })` (Node is always present where the tests run; `detached` makes a new session on POSIX, macOS included). Reviewer probe (throwaway test, removed): with that fake, the fix settles the timeout (LeanToolchainTimeout, <15 s) and the abort ("lake was interrupted"); with M2 the timeout case fails, with M3 the abort case fails. So the guarantee of Deliverable 1 / Pitfall 1 ("a grandchild that inherited the pipe must not keep the promise open forever: the bound still fires"), which the new doc comment also states, has no test for the case where it is load-bearing.
- Findings (fix, then back to review):
  - [ ] F1: add interface tests in `packages/cli/test/oracle-build.test.ts` with a fake lake whose pipe holder is outside lake's process group (the `node -e ... detached: true` shape above; record and SIGKILL the holder's pid in the test's cleanup, since the adapter cannot reach it): (a) lake already exited, the timer fires → rejects `LeanToolchainTimeout` within the bound (kills M2); (b) lake already exited, abort → rejects "lake was interrupted" promptly (kills M3); (c) lake still running when the timer fires (e.g. `trap "" TERM; sleep 1000` after starting the holder) → rejects once SIGKILL ends lake, not later (kills M4); (d) optional, a small `maxBuffer` with a holder outside the group → rejects with the `maxBuffer` error (kills M8), or record why not.
  - [ ] F2: re-run the M2/M3/M4/M8 mutations and record them killed; correct the "cannot create portably" sentence in the handoff.
- Baseline-only: not reached (no full check on a bounce, §9).

### 2026-11-30T07:15Z · wf9-impl-T-TRK-37 · in-progress → review
- Did (F1): `packages/cli/test/oracle-build.test.ts`, new nested describe "a pipe holder outside lake's process group cannot keep a killed call open" (4 cases) in the T-TRK-37 block. The fake lake runs `node holder.cjs <pids>`, which spawns `sh -c '<holder>'` with `{ detached: true, stdio: ["ignore", 1, 2] }` (its own session, so lake's group SIGKILL never reaches it; it holds lake's stdout/stderr for 30 s), writes the holder pid and unrefs; an `afterEach` SIGKILLs every recorded holder (group, then pid). Each case also asserts the holder was still alive when the call settled, so it really exercised the out-of-group pipe. Cases: (a) lake exited, the 1 s bound fires → `LeanToolchainTimeout` in < 10 s; (b) lake exited, abort → "lake was interrupted" < 5 s after the abort; (c) lake still running (`trap '' TERM; sleep 1000`) when the bound fires → `LeanToolchainTimeout` in < 12 s (1 s bound + 2 s grace, then SIGKILL ends lake); (d) lake exited, the holder writes 4096 bytes 1 s later with `maxBuffer: 1024` → "lake wrote more than 1024 bytes" in < 10 s. `toolchain.ts` and `drt.test.ts` unchanged; `afterEach` added to the vitest import. All in `touches`.
- Did (F2): the previous entry's survivor note is **wrong**: "a portable POSIX-sh fake cannot create" a pipe holder outside lake's group. It can, with Node's `detached` spawn (a new session via setsid(2) on Linux and macOS; Node is present wherever the tests run), as the reviewer's probe showed and the tests above now do. With these tests M2, M3, M4 and M8 are killed (below).
- Acceptance / commands (worktree, `TMPDIR=$PWD/.tmp`):
  - `pnpm vitest run packages/cli/test/oracle-build.test.ts -t "outside lake"` → 4 passed (load 44.14).
  - Mutations (each `settleIfKilled()` replaced by `void 0` in `toolchain.ts`, whole `oracle-build.test.ts`, restored after; script in the session scratchpad): M2 timer (line 168) → exit 1, 1 failed: (a) at 30059 ms (load 44.34); M3 `onAbort` (173) → exit 1, 1 failed: (b) at 30059 ms (41.48); M8 `maxBuffer` path (183) → exit 1, 1 failed: (d) at 31139 ms (50.26); M4 `exit` listener (208) → exit 1, 1 failed: (c) at 30044 ms (43.73). All four **killed**, each by exactly its target case (the call settled only when the holder exited at 30 s). `git diff -- packages/cli/src/lean/toolchain.ts` → empty after.
  - `pnpm vitest run packages/cli/test/oracle-build.test.ts` ×5 consecutive → 5/5 exit 0, 30 passed each (load 34.85 → 35.53); no holder left afterwards (`ps -eo pid,sid,etimes,args`: no `sleep 30` session leader).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-lean-seam.mjs` → exit 0 `ok (1254 source files; 1 frozen exemptions)`; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warnings by design on a branch).
  - `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/lean-toolchain.test.ts packages/cli/test/analyze-lean-replay.test.ts` → exit 0, 105 passed (load 34.92).
- Tree: 36097f52 + this commit; base 2d193c25 (main is at ac7cd803; not rebased, the reviewer rebases per §9 step 5).
- Baseline-only: not run (no full check needed for a test-only change; §7). The earlier full checks and 200-run loops stand for the adapter, which did not change.
- Findings: [x] F1 · [x] F2.
- Deviations: the holder script is a `.cjs` file run by `node` rather than an inline `node -e` (same detached spawn; avoids shell quoting, and `.cjs` because the repository's `package.json` is `type: module`).
- Open: none. Next: reviewer re-runs `-t "outside lake"` and the M2/M3/M4/M8 mutations.

### 2026-11-30T11:10Z · wf9-rev-T-TRK-37 · review → done (approved)
- Reviewed (§9 step 1): diff `main...HEAD` = 3 files, all in `touches` (`toolchain.ts`, `oracle-build.test.ts`, this task file); `drt.test.ts` unchanged; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables 1–2 met (settle on `close`; a killed run settles once lake exited; timer armed until settled; `LakeChild` gains `close`), Deliverable 3 no change (justified), Pitfalls respected (no timeout raised, no retry, no sleep added to the old fakes). Review F1/F2 closed: 4 out-of-group holder cases present and each asserts the holder outlived the call. Deviation (holder in a `.cjs` file run by `node`, not `node -e`): accepted, same detached spawn, `type: module` makes `.cjs` necessary for `require`.
- Re-run (§9 step 2, worktree, `TMPDIR=$PWD/.tmp`):
  - `pnpm vitest run packages/cli/test/oracle-build.test.ts` → exit 0, 30 passed (load 36.79).
  - red on main: main's `toolchain.ts` swapped in, `-t T-TRK-37` → 7 failed, 1 passed (case (c) passes on main, which settles on `exit` after SIGKILL; it guards M4 on the fixed adapter); restored.
  - `pnpm vitest run packages/cli/test/drt.test.ts` ×200 consecutive solo (rebased tree on 4c8950a0) → **200/200** green (07:24Z–07:59Z; load 30.54 → at 100: 38.48 → end 22.28).
  - `pnpm vitest run packages/cli/test/oracle-build.test.ts` ×200 consecutive solo (same tree) → **199/200**: run 196 was killed by the reviewer's own 400 s wall-clock cap with no test result printed (vitest prints a file's result only at its end), at load **199.01** on 32 cores (end of loop: 46.47 113.47 104.79); no assertion failed. Re-run alone after the loop → exit 0, 30 passed, 35.9 s (load 22.18) (§11.10). Not attributable to this diff from the evidence; recorded, not hidden. The implementer's earlier 200/200 (adapter unchanged since) stands beside it.
  - `-t T-TRK-37` ×15 consecutive → 15/15 green (load 35.00 at end).
- Mutations (§9 step 3, whole `oracle-build.test.ts`, each restored, scripts in the reviewer's private scratchpad): M2 (no `settleIfKilled()` in the timer) → killed by (a) at 30044 ms; M3 (`onAbort`) → killed by (b) 30052 ms; M8 (`maxBuffer` path) → killed by (d) 31037 ms; M4 (`exit` listener) → killed by (c) 30041 ms; T2 (no `close` listener) → killed (2 failed: version/build cases time out at 20 s); test mutation T1 (holder `detached: false`) → 3 of 4 holder cases fail on their "holder still running" self-check (the self-check works; (b) still passes since abort settles either way). **Survivor M10** (`settleIfKilled` settles on `failure` without waiting for `exited`): 30/30 pass. Effect: on timeout the call settles at once and `finish` SIGKILLs the group immediately, skipping the 2 s SIGTERM grace. This is the T-RUN-09 grace contract, already unpinned on main (main's equivalent mutation, settling in the timer, also survives); not introduced by this task, so not a bounce. Noted under Open.
- Cheap gates (§9 step 4, pre-rebase tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-lean-seam.mjs` → `ok (1254 source files; 1 frozen exemptions)`; `node scripts/check-plan.mjs` → 0; `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/lean-toolchain.test.ts packages/cli/test/analyze-lean-replay.test.ts` → 105 passed (load 37.60).
- Rebase + full gate (§9 step 5): rebased onto 4c8950a0, full `pnpm check` #1 (10:13Z, load 46.47) → exit 1: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests + `scale-translate.test.ts` "20,000 locals in one function" (ratio 3.20 ≥ 3; translate package, not in this diff) → re-run alone exit 0, 5/5 (load 22.98). `oracle-build.test.ts` 30 passed, `drt.test.ts` 30 passed. `main` then moved 93 commits (incl. `vitest.config.ts` and `packages/cli/test/golden/corpus.report.digest.json`, same package), so the reviewer rebased again onto 8588c7c3 (tree d39743e0) and ran the full gate once more: `pnpm check` #2 (10:40Z–11:04Z, load 17.04 → 36.49) → **exit 0**, `ratchet: 12092 tests, 0 unexpected failure(s), 3 known failure(s)`, `run-check: all steps passed`; `oracle-build.test.ts` (30) and `drt.test.ts` (30) passed. Then `main` moved by c00361c7 only (a plan commit: T-CHK-47 touches amendment), which no code depends on.
- R4: the task lists no regenerated artifact; none changed on the branch.
- Baseline-only: **yes** (full check #2 on the final tree).
- Process conflict (reported, not acted on): the orchestrator's prompt allows up to 10 agents on the machine; PROTOCOL §14 caps it at 5 (protocol wins). Load reached 199 during this review.
- Open: (1) the SIGTERM grace of the async bound (T-RUN-09) has no test: M10 above survives on main and on this branch; a test with a lake that traps TERM, records it and exits within the grace would pin it. (2) The holder cases read the pids file without a guard: if `node holder.cjs` started more than 1 s late (extreme load), case (a)/(c) would fail on ENOENT rather than hang; not seen in 230+ runs. (3) The orchestrator's baseline can drop "oracle-build / drt fake-lake empty output" as a known load flake.
