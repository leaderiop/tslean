---
id: T-P6-391
title: "A helper program never outlives the test or command that started it"
phase: P6
lane: drt
status: done
owner: wf199-impl-T-P6-391
claimed_at: 2026-12-26T23:52Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/support/oracle-process.ts"
  - "packages/drt/src/run.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/drt/test/helper-ends.test.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/translate/test/oracle-process.test.ts"
  - "packages/drt/src/helper-watch.ts"
  - "packages/drt/src/index.ts"
  - "packages/cli/src/lean/helper-watch.ts"
  - "tests/helper-watch-copy.test.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/translate/test/support/node-oracle.d.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/translate/test/oracle-post-state.test.ts"
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/translate/test/effect-data-channel.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-391 — A helper program never outlives the test or command that started it

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
When the parent ends in any way, a kill included, every oracle, `lean` and `lake` it started ends within seconds.

## Why
On 2026-12-26 a compiled oracle used one full core for 5 h 28 min after its agent was stopped. A program that is busy in an endless request never looks at its closed input, and `afterAll` does not run when the test process is killed.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. Look at every place in `packages/*/src`, `packages/*/test/support` and `scripts/` that starts a long-lived program. `scripts/heavy.mjs` has a watchdog that ends a process group; judge whether that design can be shared.
2. Prefer a guarantee of the system over a clean-up handler: the helper must end also when its parent gets SIGKILL and also while it computes.
3. Keep the order of ends of T-TRK-03 (a watched, divergent request).

## Acceptance criteria
- [x] Kill the parent with SIGKILL while the helper is in an endless loop: the helper is gone within 5 s, for each kind of helper
- [x] The same for a normal end, a thrown error and a time-out
- [x] No extra process per request
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:32Z · wf199-impl-T-P6-391 · in-progress → review
- Did: `helper-watch.ts`: one small shell per process (per thread, vitest runs threads) waits on a pipe that only the process holds. The system closes it when the process is gone, SIGKILL included; the shell then stops and kills every helper on its list with its descendants and its process group. It leads its own session, so killing the parent's whole group does not take it along. It sleeps in `read`, and requests never touch it.
  - `lake`/`lean` (`toolchain.ts`, blocking and not blocking): a `/bin/sh` puts its own pid on the list and becomes lake by `exec`, so there is no moment without a guard and no extra process. A blocking call without a limit stays in the caller's group, so Ctrl-C still reaches it. A lake that cannot be started still gives the system's error with lake's name.
  - Oracles: `drt/src/run.ts`, and `startOracle` in `translate/test/support/oracle-process.ts`, now also used by the three tests that had a spawn of their own (`oracle-post-state`, `effect-oracle`, `effect-data-channel`). They are listed before their first request. The order of ends of T-TRK-03 is unchanged.
  - The shard processes of `drt --jobs` are listed too.
- Instruction 1, `scripts/heavy.mjs`: its idea (a shell on a pipe) is used, its code is not shared. It guards one command per shell with TERM and 10 s of grace, learns the pid after the start, and cannot serve `spawnSync`. The scripts reach lake through the toolchain port, so they are covered. Left as they are, because they end by themselves: the one fixed smoke request of check-step 80-lake-oracle and the child Node of `zones.ts`.
- Two copies of the file: the Lean module imports nothing outside itself (D-12 L2) and `drt` must not import it (ADR-EL-002). `tests/helper-watch-copy.test.ts` keeps them equal.
- Acceptance:
  - SIGKILL, normal end, thrown error, time-out, for each kind of helper, bound 5 s: `npx vitest run --maxWorkers=4 packages/cli/test/helper-ends.test.ts packages/cli/test/lean-toolchain.test.ts tests/vitest-projects.test.ts` → exit 0, 72 passed; `packages/drt/test/helper-ends.test.ts` and `packages/translate/test/oracle-process.test.ts` → green in the run of affected files below. A blocking lake call has no normal end or thrown error of its parent (the parent is blocked): SIGKILL and time-out there.
  - No extra process per request: test "one watchdog for all helpers of a process", and "it is a child of this process, no shell between them". Measured: 1.0 to 1.3 ms for a plain start, 2.0 to 2.4 ms for a watched one (500 starts each, twice).
  - `pnpm check` exits 0: deferred to the sentinel (§9.2), not ticked.
- Affected test files (34 files: the toolchain, oracle-build, drt, analyze, verify-interrupt, effect and native-oracle tests, pipe-11/12, vitest-projects, copy): 693 passed, 1 failed, exit 1. The failure was the seam gate on the new cli test, whose file-writing helper took the literal `"lake"` as first argument. Fixed (`fakeLake`), then the run of three files above → exit 0. The other 32 files were not run again: only that test file changed.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; `--touches-diff T-P6-391` → 0, 18 paths; `gen-lean-tokens.mjs --check` → 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 82-lean-seam 60-typecheck-packages 10-plan-lint 70-front-hygiene 84-translate-imports 85-extract-callers 80-lake-oracle` → 0; `--step 80-drt-pr` → 0.
- Repeats: 20 runs of `-t SIGKILL` over the drt and cli files, 4 at a time, 1-minute load 37 at the end: 20 of 20 green.
- Tree: 83534fc561552cd6b001c95ee48763ff4ff1db55 (code, before this entry); base 3dcb8ac7b
- Baseline-only: yes for what was run (no failure left); no whole suite was run (§9.2 rule 1).
- Probes: 34 hand mutants, 34 killed. `helper-ends` of cli and drt unless named:
  - no watchdog; no walk of the children; not listed before `exec`; no `exec`; descriptor 3 left open → "SIGKILL during a blocking build" and others
  - watchdog in the parent's group → "SIGKILL of the whole process group"; no group kill at the end → "SIGKILL when lake itself is gone"; no PATH fallback → "PATH names no system directory"
  - an ended helper stays listed; the removal drops the entries before, after; `dog.unref` removed; a new watchdog each time → "a helper that ended is off the list"
  - a lost watchdog not replaced → "one watchdog for all helpers"; its write error unhandled, no PIPE handler → "a build works after the watchdog was killed"; PIPE ignored instead → "a signal still ends it"
  - no guard for pid 0 → "a helper that could not be started has no pid"; `helperEnded` without the group kill → "a time-out"
  - toolchain: not ended (blocking, not blocking) → "what lake leaves in its process group"; 126/127 not looked at (blocking, not blocking), only 126, only 127, pid 0 not looked at, the shell's error kept → "a lake that cannot be started"; a probe time-out taken as a failure → "does not answer the question"; plain start → "SIGKILL during a build that does not block"
  - oracle not listed, not ended, no group (`run.ts`); shard not listed (`drt.ts`); oracle not listed (translate support) → the tests of that place
  - One more mutant survived, `stdin.unref()` removed: the line did nothing and is deleted.
  - Not covered by a mutant: the branches without a watchdog (Windows, no pipe number), unreachable here; `helperEnded` of a shard and in `startOracle`, which there only takes a dead pid off the list (the list itself is tested).
  - WARNING for the reviewer: the pid 0 mutant sends SIGKILL to the caller's own process group. Run it in a session of its own (`setsid`); it ended my mutation script once, and the source was restored from git.
- Regenerated artifacts: unchanged (no input of a generator but the tokens, checked above).
- Flakes: none
- Evidence: this entry; the tests named above
- Deviations: 1. ten paths added to `touches` by two plan commits on main (54a24fbd9 and the one for `packages/drt/src/index.ts`), an estimate miss: the other places that start an oracle, the second copy, two type stubs. 2. `vitest.config.ts`: three rows of `SPAWNING_TESTS` only (§8). 3. The first try of the claim script stopped before its commit and left my own claim edit uncommitted in the primary checkout for a few minutes, lock released; finished under the lock.
- Open: none
- Next: reviewer: package suites of cli, drt and translate.

### 2026-12-27T01:19Z · wf199-rev-T-P6-391 · review → done
- Did: independent review, approved. Two test rows added by the reviewer (§9.2 rule 2), in `packages/drt/test/helper-ends.test.ts`: "a descendant of any depth is killed" and "a helper that keeps starting children leaves none". Their two mutants survived the implementer's tests: `STOP` replaced by signal 0, and the walk of the descendants cut to one level.
- Diff: inside `touches` plus three `SPAWNING_TESTS` rows (§8); no tracker edit. Every place that starts a program was looked at again: no other one starts an oracle, lake or lean that can run without end.
- Acceptance:
  - each kind of helper, each end, bound 5 s: `npx vitest run packages/cli/test/helper-ends.test.ts packages/drt/test/helper-ends.test.ts packages/translate/test/oracle-process.test.ts tests/helper-watch-copy.test.ts tests/vitest-projects.test.ts packages/cli/test/lean-toolchain.test.ts` → exit 0, 86 passed (before the two new rows)
  - by hand with the real toolchain: `lake env lean` on an endless `#eval`, SIGKILL of the parent: lake and lean (99.5 % of a core) gone at the look 1.5 s later
  - reviewer sampled 48 runs of the SIGKILL rows and the two new rows of the drt file, 8 at a time, load 33: 48 green
  - no extra process per request: the two tests the implementer names, read and run
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Mutations, 16 by the reviewer over `helper-watch.ts` (both copies), `toolchain.ts`, `run.ts`, `drt.ts` and the translate support: 12 killed by a failing test; no pid 0 guard → the run is killed (its own group, under `setsid`); a start probe without its limit → the run hangs until its limit; the two survivors above, killed by the new rows.
- Gate on the tree rebased onto bddb3f475: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/cli packages/drt packages/translate` → exit 0, 432 files, 6447 passed (record e527f4e86b0e318d); static steps of §9.2 rule 3 → exit 3 (its pass); source guards → 273 passed; the listed cross-package files with the copy test → 315 passed; steps 75, 76, 80-lake-oracle, 80-drt-pr, 81 → ok. 81 alone failed twice (3 scenarios) while the corpus library was not built in this worktree; it runs after 75 and 76, and is green after them.
- Then rebased onto a main that has T-P6-293; what was run again there is in the next line.
- Baseline-only: yes (no failure)
- Regenerated artifacts: unchanged (R4: no input of a generator in the diff)
- Known limit, not a finding: when the watchdog itself is killed, the helpers already on its list are not put on the list of the next one; that takes two kills, and only helpers started before the first one.
- Deviations of the implementer: 1 to 5 accepted. The claim edit left uncommitted for minutes was its own and is finished on main.
- Open: none
- After the rebase onto 8038e9004: the helper, oracle, toolchain and pipeline tests, the source guards, test-tree-purity and unsound-programs-open-tasks (status done) → exit 0, 30 files, 534 passed; the digest of the corpus report → 1 passed; static steps → exit 3 (pass). The three suites were not run again: T-P6-293 changes no start of a process, and this diff changes nothing else.
