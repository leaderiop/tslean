---
id: T-P6-114
title: "A Lean probe of a test whose inputs did not change reuses its recorded result"
phase: P6
lane: process
status: done
owner: wf138-impl-T-P6-114
claimed_at: 2026-12-23T19:30:35+01:00
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/support/lean-probe-cache.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-114 — A Lean probe of a test whose inputs did not change reuses its recorded result

> **Filed 2026-12-23 by the orchestrator** after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
Tests that ask the real Lean compiler about a text get the recorded answer when the text, the compiler and every imported library file are the ones of the recording, in any worktree.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

157 test sources under `packages` and `tests` name `lean-probe`. In the full check of train wf136-train-4 the first 130 finished spawning test files (of 257) summed to 6,862 s of file time, on an overloaded machine. Most of the texts are the same on every branch.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-TRK-02, T-P2-68.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- `packages/translate/test/support/lean-probe.ts` (`lean`, `leanBuild`), `packages/cli/src/lean/` (the port), T-P2-68 (`TSL_LEAN_PROBE`), `keptElaborations` in `packages/cli/test/verify.test.ts`

## Instructions
1. Measure first: the share of probe time in elaboration, in `lake build`, and in the rest; record it. If elaboration is not the main cost, say so and cache what is.
2. Key each result by a hash of: the probe text and file name, the Lean toolchain version, the options, and the content of every library file the text can import (sources and build configuration of the workspace). Anything unknown is a miss.
3. Store results outside the worktrees (`${XDG_CACHE_HOME:-~/.cache}/tslean/lean-probe`), written by rename so that parallel workers are safe, with a size bound. A damaged entry is a miss. Never record a timeout, a signal or a failure to start.
4. Only the test harness reads the cache: `ts-lean verify`, the audit, the oracle and every check-step keep running Lean.
5. A switch turns it off (`TSL_LEAN_PROBE_CACHE=off`). GitHub CI and `TSL_CHECK_PROFILE=local` run with it off, so a run without recordings happens regularly.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/lean-probe-cache.test.ts` → exit 0: hit, and a miss for each key part changed on its own (text, toolchain, options, one imported file); a timeout is not recorded; a damaged entry is a miss; two writers at once
- [x] `npx vitest run packages/translate` twice, second run with the cache: the same tests pass; both wall times and loads are in the handoff
- [x] Hand-applied mutants: each key part dropped, each killed
- [x] `node scripts/check-plan.mjs` exits 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A wrong hit hides a real failure: when in doubt, miss.
- `.lake` differs between worktrees; key by content, never by path or time.

## Out of scope
- Caching inside the product.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T19:14Z · wf138-impl-T-P6-114 · in-progress → review
- Did:
  - **Measurement first** (instruction 1; `packages/translate` with a timer around each probe, load 17.4 → 23.5, wall 657 s, 224 files, 3,406 tests). The files sum to 2,587 s: **elaboration 1,745 s (67 %, 452 runs, 450 distinct texts)**, `lake build TsLean` before each probe 95 s (4 %, 450 runs), the nine other builds 39 s (2 %), the rest 708 s (27 %: extraction, translation, the oracle processes). Elaboration is the main cost, so it is what is recorded; a hit also skips the build before it. 201 of the 452 elaborations exit 1 (the negative controls; `LongBodyControl` alone is 132 s), so a refusal is recorded too, when it is a verdict on the text (below).
  - `packages/translate/test/support/lean-probe-cache.ts` (new): the key, the entries, the size bound, the switch. `lean-probe.ts` `lean()` reads and writes it; `leanBuild()` never does (its callers use what the build leaves on disk). No other file imports it.
  - **Key** = hash of: text, name, build targets, both timeouts, `lean-toolchain`, what `lake env lean --version` reports at that moment (one start of about 70 ms per probe, so an elan override is seen), `lakefile.toml`, `lake-manifest.json`, the `LEAN*`/`LAKE*`/`ELAN*`/`LD_*` variables, the source of every module in the import closure of the build targets, and the harness code (the two probe files and `packages/cli/src/lean/*.ts`, because the recorded text is what they render). No worktree path and no time.
  - **No key, so Lean runs**: an import outside the closure of the build targets (its `.olean` may be stale), a module with no or two sources, an import name that is not plain, `lakefile.lean`, a `require`, options in the lakefile, no version, and a text or imported file that can run code while it elaborates (`#eval`, `include_str`, `elab`, `initialize`, …).
  - **Recorded only** after a successful build, for exit 0, or exit 1 with an error located in the probe file; never a crash code, a panic, an error about `.olean` files, an unlocated error, or a text holding the worktree's path. A timeout, a signal and a failure to start throw in the port. The key is computed again after the run: a source edited meanwhile means no recording.
  - Entries: `${XDG_CACHE_HOME:-~/.cache}/tslean/lean-probe/<key>.json` with a checksum over key, status and output, written by rename; at most 20,000 entries and 256 MiB, least recently used dropped first (checked at a process's first write and every 100 writes; `packages/translate` is 442 entries, 3.0 MB).
  - Off with `TSL_LEAN_PROBE_CACHE=off` (another value is an error), on GitHub Actions, and under `TSL_CHECK_PROFILE=local`. `TSL_LEAN_PROBE=skip` is judged before the cache.
- Acceptance:
  - `npx vitest run packages/translate/test/lean-probe-cache.test.ts` → exit 0, 72 passed
  - `npx vitest run packages/translate` twice, the first with an empty cache (`XDG_CACHE_HOME=$PWD/.tmp/xdg`) → exit 0 and exit 0, 225 files and 3,476 tests passed each, the same status for every test (and the same as the measurement run for its 3,406). **Wall 714 s → 244 s; CPU 3,210 s → 1,033 s; file time 2,802 s → 816 s.** Load 31.3 → 22.8 and 22.8 → 25.2. 442 entries for the 450 distinct texts; the others import what they do not build, or use `#eval`.
  - Hand-applied mutants → 63 of 64 killed, every key part among them, 1 equivalent; list under Probes
  - `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-114` → exit 0, 5 paths; `npx vitest run packages/drt/test/unknown-carrier.test.ts tests/vitest-projects.test.ts tests/differential/for-of-head.differential.test.ts tests/stryker-lean-skip.test.ts packages/translate/test/lean-probe-cache.test.ts` (the other users of the probe, and the classification) → exit 0, 101 passed. No generator or check-step reads a changed file.
- Tree: b98a30a052a71f5957b87a65285d57b5258ddf50 (c17feb055); base ca662e1f43c834d1393f5cf82b67fb32b1f21169. The two suite runs were made on the commit before; since then only two tests were added to `lean-probe-cache.test.ts`.
- Baseline-only: not run (no full check by the implementer; the only `vitest.config.ts` change is one `SPAWNING_TESTS` entry)
- Probes: mutation → killing test, all in `lean-probe-cache.test.ts`:
  - key parts dropped: text, name, build targets, build timeout, run timeout, version, `lean-toolchain`, variables, lakefile, manifest → the row of the same name under "one input changed on its own is a miss"; modules, module content → "an imported file"; transitive imports, nested comments → "a file imported by an imported file"; harness, each half of its file list → "the code that renders the result"; the worktree path added → "answers in another worktree with the same content"
  - unknown inputs: import outside the closure, toolchain root as target, source count, plain name, header modifiers, `import all`, line comments, `lakefile.lean`, requires, forbidden keys, no toolchain file, version form, probe runs code, library runs code → the matching row under "an unknown input is always a miss"
  - verdict: crash and panic text, worktree path, exit code, located error (dropped, any file), `.olean` errors, unlocated error → the matching row under "only a verdict on the text is recorded"; failures not recorded → "a refusal of the text is a result too"; second key dropped → "a source edited while Lean runs"; verdict check dropped in `lean()` → "a crash code is not"; build result unchecked → "a failed build is not"
  - entries: checksum unchecked, or without key, status or output → "a damaged entry is a miss" and "an entry copied to another key"; no rename, one shared temporary → "two writers at once"; no LRU touch, either limit, sweep order, no sweep → "both limits hold"; write failure thrown → "a directory that cannot be written"
  - switch: off, CI, local, typo, relative XDG, no HOME → the rows under "the switch"; `TSL_LEAN_PROBE` after the cache → "TSL_LEAN_PROBE is judged before the cache"; never reads → "answers the second time"
  - **Survivor, equivalent**: `lean()` calling `probeKey` with a null version. `probeKey` then throws on `null.startsWith` inside its own `try` and answers "no key", the same result; `tsc` rejects the mutant.
  - With the real compiler: `set-has.test.ts` recorded and passing; `JsSet.has` negated in `lean/TsLean/Set.lean` → 2 tests fail (Lean ran, nothing stale passed); file restored → 4 passed in 2.1 s from the recording.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry; commits on `tsl/T-P6-114-lean-probe-result-cache`
- Deviations: (1) the timeouts are in the key although they cannot change a finished result: they are options, and each test's are constant. (2) The suite ran three times: the measurement of instruction 1 and the two runs the acceptance asks for.
- Open: what is left in a warm `packages/translate` run is not elaboration: `name-capture` 243 s, `oracle` 94 s, `expression-chain-depth` 88 s, `long-function-body` 48 s (T-P6-119 is filed for the slowest files).
- Next: a change of `packages/cli/src/lean/*.ts` or of the two probe files empties the cache in effect, by design. To judge a result without recordings: `TSL_LEAN_PROBE_CACHE=off`. Worktree setup: `.lake/config` is tracked, so `cp -a <primary>/.lake ./.lake` nests into `.lake/.lake`; `cp -a <primary>/.lake/. ./.lake/` copies the warm build.

### 2026-12-23T19:36Z · wf138-rev-T-P6-114 · review → in-progress (changes requested)
Reviewed 0d5a0c772 (base ca662e1f4), not rebased. The design and the measured gain hold; F1 fails the full gate.
- [ ] **F1 (blocking): check-step 82 is red.** `node scripts/check-lean-seam.mjs` → exit 1 on the branch, exit 0 on `main`: `packages/translate/test/lean-probe-cache.test.ts:70` and `:234`, "L1 passes the literal lake/lean as a command" (the calls `write("lake", …)` in a file that also reaches `spawn`). It also fails `packages/cli/test/lean-toolchain.test.ts` > "the repository passes". Write the stand-in as `writeFileSync(join(dir, "lake"), …)` or behind a helper; do not touch the gate or its exemptions. The handoff line "No generator or check-step reads a changed file" is wrong: step 82 reads every source file. Cite step 82 and `npx vitest run packages/cli/test/lean-toolchain.test.ts` in the next handoff.
- [ ] **F2: a timeout can be recorded** (instruction 3: "Never record a timeout"). `bv_decide` has a wall-clock limit (10 s) and reports it as a located error with exit 1, so `probeKey` gives a key and `isVerdict` accepts it. Reproduced with `lean()`: `import Std.Tactic.BVDecide` + `example (a b c : BitVec 32) : a * (b + c) = a * b + a * c := by bv_decide` leaves an entry with "The SAT solver timed out while solving the problem". The outcome depends on speed: `a * b = b * a` passes in 4.7 s at 9 bits and times out at 10 bits, so a failure under load would stay in every worktree. No probe uses it today. Give no key to a text or library file with `bv_decide` (and its variants, `bv_check`, `bv_decide?`), and add "timed out" to `NOT_A_VERDICT`, with a test for each. Consider "deep recursion was detected" and "excessive memory consumption" there too: they depend on the stack and memory of the process.
- [ ] **F3: surviving mutants on key parts and guards** (§7; the acceptance line on mutants is unticked for this). Each needs a killing test:
  - `text: sha256(text)` → `text: text.length`: the only text row changes the length. Add a text of the same length (`two = 2` → `two = 3`).
  - `COMPILER_ENV` without `LD_`, and without `LAKE|ELAN`: only a `LEAN` variable is tested. One row per prefix.
  - `NOT_A_VERDICT` without `stack overflow`; `ABOUT_FILES` without `unknown module prefix|bad import|failed to …`: one row per alternative, or drop those that cannot occur.
  - Optional: the sort of the variables (a lost sort only costs hits), and the sweep at a process's first write.
- Acceptance re-run:
  - `npx vitest run packages/translate/test/lean-probe-cache.test.ts` → exit 0, 72 passed
  - `npx vitest run packages/translate` twice with an empty private `XDG_CACHE_HOME` → exit 0 and exit 0, 225 files and 3,478 tests each, the same status for every test. Wall 575 s → 254 s; load 15.4 → 22.9 and 22.9 → 26.2; 442 entries after each
  - `node scripts/check-plan.mjs` → exit 0; `TSL_CHECK_PROFILE=ci pnpm check` → not run (changes requested)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-114` → exit 0; check-steps 10, 83, 84, 85, 87 → exit 0; **82 → exit 1**. `npx vitest run tests/vitest-projects.test.ts tests/mutation-scope.test.ts tests/stryker-lean-skip.test.ts packages/cli/test/lean-toolchain.test.ts packages/drt/test/unknown-carrier.test.ts packages/front/test/adapter-effect.test.ts` → 137 passed, 1 failed (F1). Tracker diff empty.
- Mutations: 32 applied, 25 killed, 7 survivors (F3; the two optional ones included). With the real compiler and a warm cache, `JsSet.has` negated in `lean/TsLean/Set.lean` → 2 tests of `set-has.test.ts` fail, nothing stale passes; restored → 4 passed in 2.2 s.
- Deviations: all accepted (timeouts in the key, three suite runs, the `SPAWNING_TESTS` entry).
- Baseline-only: not run
- Next: fix F1 to F3 in the three touched files, then the pre-review gate with step 82. The next review repeats §9 steps 1 to 4 on the new diff and the pre-merge gate.

### 2026-12-23T20:00Z · wf138-impl-T-P6-114 · in-progress → review
- Did (commit 9f24086a6: `lean-probe-cache.ts` and `lean-probe-cache.test.ts`; `lean-probe.ts` unchanged this round):
  - **F1 fixed**: the test writes its stand-in with `writeLake()` (`writeFileSync(join(dir, "lake"), …)`). The gate and its exemptions are untouched. The earlier line "No generator or check-step reads a changed file" was wrong: step 82 reads every source file.
  - **F2 fixed**: a text or a library file with `bv_decide`, `bv_decide?` or `bv_check` (tactic or `grind` mode) has no key; `bv_normalize` and `bv_omega` do not call the solver and keep theirs. `NOT_A_VERDICT` gains `timed out`, `deep recursion (was )detected` (the kernel's and the elaborator's wording) and `excessive memory consumption`. Lean's counted limits (heartbeats, `maxRecDepth`) stay recorded, with a test.
  - **F3 fixed**: a text of the same length; one row per variable prefix (`LEAN`, `LAKE`, `ELAN`, `LD_`); one row per alternative of `NOT_A_VERDICT` and `ABOUT_FILES`, each message matching one alternative only (the old rows matched two at once). Dropped from `ABOUT_FILES`: `bad import` (printed by Lake during the build, which must succeed first) and `failed to load` (in 4.34.0 only the setup-file header and the `.ilean` loader say it). Both optional points have a test too: the order of the variables, the sweep at a process's first write.
- Acceptance:
  - `npx vitest run packages/translate/test/lean-probe-cache.test.ts` → exit 0, 94 passed
  - `npx vitest run packages/translate` twice, the first with an empty `XDG_CACHE_HOME` → exit 0 and exit 0, 225 files and 3,500 tests passed each; wall 742 s → 216 s; load at the start 34.4 and 30.3; 442 entries, as before F2, so no probe lost its recording
  - Hand-applied mutants → this round 33 applied, 33 killed (below)
  - `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → deferred to §9 step 5
- Cheap gates: `node scripts/check-lean-seam.mjs` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` for `10-plan-lint`, `82-lean-seam`, `83-builtin-ids`, `84-translate-imports`, `85-extract-callers`, `87-mutation-demo-copy` → exit 0 each; `npx vitest run packages/cli/test/lean-toolchain.test.ts tests/vitest-projects.test.ts tests/mutation-scope.test.ts tests/stryker-lean-skip.test.ts packages/drt/test/unknown-carrier.test.ts` → exit 0, 76 passed; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-114` → exit 0
- Tree: d3acadf056d79c174cc4a119cb21beb259b36ef3 (9f24086a6); base ca662e1f43c834d1393f5cf82b67fb32b1f21169, not rebased
- Baseline-only: not run (no full check by the implementer)
- Probes: mutation → killing test, all in `lean-probe-cache.test.ts`:
  - `text.length` for the text's hash → "the text, at the same length"; `toolchain.length` → "lean-toolchain"; each of the four prefixes dropped → its row; the sort dropped → "the order of the variables is not an input"
  - solver guard off, `decide` or `check` dropped, `bv_normalize`/`bv_omega` refused too → "a text / an imported file that asks the solver", "every tactic that asks the solver gives up the key"; the guard not called for the probe, or for a module → the same rows
  - each of the 9 alternatives of `NOT_A_VERDICT` and the 5 of `ABOUT_FILES` dropped, and either wording of "deep recursion" → the row of that message; `maximum` or `timeout` added → "the limits Lean counts are verdicts"
  - no sweep at the first write, a sweep at every write → "a process sweeps at its first write"
  - Real compiler, a scratch test since removed: the reviewer's `bv_decide` example through `lean()` answers "The SAT solver timed out" and leaves no entry; `example : 1 = 1 := rfl` under the same import leaves one.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry; commits on `tsl/T-P6-114-lean-probe-result-cache`
- Deviations: none new
- Open: none
- Next: review of the new diff, then the pre-merge gate after the rebase.

### 2026-12-23T20:24Z · wf138-rev-T-P6-114 · review, approved (train)
Second review: the diff since 973fb2b02, then the whole task on the rebased tree. The three findings are closed.
- [x] F1: `node scripts/check-lean-seam.mjs` → exit 0; the gate and its exemptions are not in the diff; `packages/cli/test/lean-toolchain.test.ts` passes.
- [x] F2: with the real compiler and an empty cache (scratch test, removed), the `bv_decide` example of the first review and a macro that expands to `bv_decide` leave no entry; `example : 1 = 1 := rfl` under the same import leaves one and is answered from it. In the 4.34.0 sources the SAT solver is the only wall-clock limit whose outcome reaches a message of an elaboration; the wording of the messages was checked there and in `libleanshared`. `bad import` is printed only by Lake's build, so dropping it is right.
- [x] F3: every survivor of the first review is killed (below).
- Tree: rebased onto bf8a5eb7a; 5b6d07823, tree 0d7275d5e6beb687eca9a14d0c2f49e03f3f3eb6. The suite runs were made on f93339b73 (base 6d2532125); after them only T-P6-117 landed (`scripts/lib/check-profile.mjs`, `tests/run-check.test.ts`), so the gates it can affect were run again.
- Acceptance re-run:
  - `npx vitest run packages/translate/test/lean-probe-cache.test.ts` → exit 0, 94 passed
  - `npx vitest run packages/translate` twice, the first with an empty private `XDG_CACHE_HOME` → exit 0 and exit 0, 225 files and 3,500 tests each, the same status for every test. Wall 699 s → 235 s; load 10.9 → 29.3 and 29.3 → 15.7; 442 entries after each
  - Mutants → below; `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → left to the merge train (§9.1)
- Mutations: 38 applied to the two probe files, 38 killed, no survivor: the text by its length, each variable prefix, the variables without their values or their order; the solver and the code guard off, narrowed, or not called for the probe or for a module; each alternative of `NOT_A_VERDICT` and `ABOUT_FILES`; `timeout` added; both sweep rules; the exit code, the worktree path, the module content, the second key, `isVerdict` and the build result. With a warm cache, `JsSet.has` negated in `lean/TsLean/Set.lean` → 2 tests of `set-has.test.ts` fail; restored → 4 passed in 1.8 s (6.3 s with `TSL_LEAN_PROBE_CACHE=off`).
- Pre-merge gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-114` → exit 0; check-steps 10, 82, 83, 84, 85, 87 → exit 0; the eight train-bounce files with `lean-toolchain`, `stryker-lean-skip` and `unknown-carrier` → exit 0, 377 passed; after the second rebase `vitest-projects`, `mutation-scope`, `stryker-lean-skip`, `lean-probe-cache`, `lean-toolchain`, `run-check` → exit 0, 194 passed. Tracker diff empty.
- R4: no regenerated artifact. No §8.1 hub held. The `vitest.config.ts` change is one `SPAWNING_TESTS` entry, so §7 exception (b) does not apply.
- Deviations: none new; the earlier ones stay accepted.
- Baseline-only: not run (no full check here)
- Flakes: none

train: ready

### 2026-12-24T02:01Z · wf138-train-1 · review → done (merge train §9.1)
- full gate: train wf138-train-1, `node scripts/heavy.mjs --kind full --train -- env TSL_CHECK_PROFILE=ci pnpm check` → exit 1, accepted as baseline plus one load flake: 97 of the 98 steps that ran are ok (step 68 is skipped by the profile), only `vitest` red with 18,325 of 18,329 tests passed. The four failures are the 3 known `evaluate-decision.differential` tests and the flake below. The acceptance line is ticked on that reading (§11 rule 10), not on an exit code of 0.
- Stack: this task alone, rebased onto 857653a00 without a conflict; the gate ran on 961d43077, whose tree is the one of the commit before this entry. `main` did not move during the gate.
- R4: no regenerated artifact listed or changed.
- Flakes: `packages/cli/test/scale-bound.test.ts` > "an ill-typed library argument is refused before the flow walk (T-CHK-16, C09.14)" > `Number.parseFloat([["a", 1]])`: "Hook timed out in 30000ms" in the `afterEach` that removes the temporary directories; no assertion failed. 1-minute load 55.4 at the last sample before the failure was seen in the log. Re-run alone once, whole file → exit 0, 10 passed, load 22.0 at the start and 88.3 at the end. The file does not use the Lean probe.
- Baseline-only: no (one load flake besides the baseline)
