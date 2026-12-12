---
id: T-P2-120
title: "Front's mutation run completes its dry run on the committed config: classify the 45 failing tests, list the source-text ones in stryker.config.skip.json"
phase: P2
lane: process
status: done
owner: wf50-impl-T-P2-120
claimed_at: "2026-12-12T10:39:31Z"
size: S
priority: normal
depends_on: [T-P2-103, T-P2-136, T-P2-137]
human_gate: null
touches:
  - "stryker.config.skip.json"
kpis: []
adrs: []
evidence: []
---

# T-P2-120 — Front's mutation run completes its dry run on the committed config

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2 and 5 (the dry run must be green). Filed by wf49-impl-T-P2-64 (PROTOCOL §6 step 5) from T-P2-64's census (2026-12-12). T-P2-102's Finding 1a and T-P2-103's open item, never filed until now.

## Goal

`TSL_STRYKER_PACKAGE=front npx stryker run stryker.config.mjs` passes its initial (dry) test run on `main` with no `TSL_STRYKER_SKIP_FILE`, so the T-P2-101 runner, the T-P2-94 enumerator and every front area task can run front at all. Every test the skip list gains reads front's own source text (the rule `stryker.config.vitest.mjs` states for `SOURCE_TEXT_TESTS`); any other failing test is fixed, not skipped.

## Why

T-P2-102 (Finding 1a, `.reports/tsl/mutation-cost/raw/front-dry-run-failures.json`) found that 45 front tests fail in the instrumented sandbox and `stryker.config.skip.json` lists only 2 front names, so front's committed mutation run stops at its dry run. T-P2-103 fixed the out-of-heap half (Finding 1b) and left this half open. T-P2-64's census (2026-12-12, `main` c641b568) had to pass those 45 names through `TSL_STRYKER_SKIP_FILE` to get a plan; with them the dry run was green (7,762 tests, 22 min 51 s, net 1,321 s). By describe block: 28 "named kills: the wraps the sampled sweep does not pick (T-CHK-13)", 6 "the raw checker types are not exported by tsapi.ts", 3 "a panic in the type collection refuses one declaration (T-CHK-13)", 2 "a set-aside enum refuses its members (T-CHK-47)", and one each of the T-CHK-14/T-CHK-40/T-CHK-47 census survivors, the 17 reached survivors (T-CHK-13), front hygiene's self-test and "size: a wide module is a result (T-CHK-16)".

## Read first

- `stryker.config.vitest.mjs` (`SOURCE_TEXT_TESTS`, `TSL_STRYKER_SKIP_FILE`, `SKIP_SETUP`); `stryker.config.gate.mjs` (the skip-list consistency check of check-step 65: every listed name must still exist).
- T-P2-102's handoff and `.reports/tsl/mutation-cost/README.md` Finding 1; T-P2-68's handoff (why source-text tests are skipped by name).

## Instructions

1. Re-derive the list at the head: one front dry run with `disableBail` (T-P2-102's method, `.reports/tsl/mutation-cost/README.md` "Method" step 3), under the §14 load guard and the Stryker cap. Record the failing names.
2. For each failing test, show why it fails in the sandbox. A test that reads front's own source text (an import or call-site scan, a listed-site register, a source copy patched by text such as the panic-injection harness) goes into `stryker.config.skip.json` under `front`, by exact full name. A test that fails for any other reason is a finding: file it (§6 step 5) instead of skipping it.
3. Run the committed config's dry run once more without `TSL_STRYKER_SKIP_FILE` and show it green.

## Acceptance criteria

- [x] the classification table (name, reason, source-text yes/no) is in the handoff, and every name added to `stryker.config.skip.json` is a source-text test
- [x] `node scripts/mutation-enumerate.mjs --package front --json > .tmp/front-plan.json` exits 0 with `TSL_STRYKER_SKIP_FILE` unset (the dry run is green)
- [x] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` exits 0 (every skipped name still exists)
- [x] `npx vitest run tests/mutation-gate.test.ts` green
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Never skip a test that can tell mutants apart: D-15 Decision 13 forbids dropping or weakening tests. Only tests whose input is the instrumented source text (identical for every mutant of a file) qualify.
- The threshold, the `mutate` set and the profile table do not change here.

## Out of scope

- The cost of front's static mutants (T-P2-121); the score (T-P2-64 and its areas).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf49-impl-T-P2-64 · created
- Filed from T-P2-64's census: front's committed mutation run cannot pass its dry run without the 45 names of T-P2-102's skip file. Every front area task (T-P2-122..135) and the front attestation depend on this.

### 2026-12-12T12:25Z · wf50-impl-T-P2-120 · in-progress → blocked
- Did: step 1 (re-derived the list at the head) and step 2 (classified all 45). One front dry run of the committed config with `disableBail` and no `TSL_STRYKER_SKIP_FILE` (`TSL_PROFILE_OUT=.tmp/prof1 TSL_PROFILE_PLAN_ONLY=1 TSL_PROFILE_DISABLE_BAIL=1 TSL_PROFILE_DRYRUN_MINUTES=150 TSL_STRYKER_PACKAGE=front npx stryker run .reports/tsl/mutation-cost/method/stryker-profile.config.mjs`, base `main` 05cc9af3, 11:40 to 11:57 UTC, 1-min load 7 to 16, 1 other Stryker run on the machine): exit 1, "One or more tests failed in the initial test run", **45 failing names, set-equal to** `.reports/tsl/mutation-cost/raw/front-dry-run-failures.json` (no name only old, none only new). 44 are source-text tests and are now in `stryker.config.skip.json` under `front` (46 names with the 2 already there; commit 8be3f07e). One is not, and is filed (T-P2-137).
- Classification (the failure message is the dry run's own):

  | Names (file) | Count | Why it fails in the sandbox | Source text |
  |---|---:|---|---|
  | `named kills: the wraps the sampled sweep does not pick (T-CHK-13) > every entry names a wrap that still exists, once, in a fixture that reaches it` (lower-panic.test.ts) | 1 | scans front's src for the `certain(…)` wraps (`sites()`): "src/types.ts\|return certain(() => ctx.adapter.typeArguments(type)): the wrap moved, changed or was removed" | yes |
  | `named kills: … (T-CHK-13) > <site>: read <n> [recurring] in <fixture>` (lower-panic.test.ts) | 27 | each finds its wrap by its normalized line of front's src before injecting the fault: "the line moved or changed: update the entry: expected undefined to be defined" (every one of the 27) | yes |
  | `the 17 reached survivors of the bounded sweep each have a fixture or a proof (T-CHK-13) > every entry names wraps that still exist in the swept files` (lower-panic.test.ts) | 1 | listed-site register checked against src text: "call-flows.ts:91: … expected false to be true" | yes |
  | `every certain wrap of src/mono.ts is killed by name or argued (T-CHK-14) > each wrap is in exactly one of NAMED_KILLS and MONO_EQUIVALENT, …` | 1 | wraps of mono.ts counted in its text: "expected [ …(25) ] to deeply equal [ …(26) ]" | yes |
  | `every certain wrap of the relation's record walk is killed by name or argued (T-CHK-40) > …` | 1 | "src/lower/call-flows.ts\|const facts = …: the line moved, changed or was removed" | yes |
  | `every census survivor of the four files is killed by name or argued (T-CHK-47) > …` | 1 | "call-flows.ts:168: the line moved, changed or was removed" | yes |
  | `front hygiene: the rule tables and the self-test > the committed tree passes` (front-hygiene.test.ts) | 1 | runs the hygiene scan over the src text: 46 findings, all in the instrumented helpers | yes |
  | `the raw checker types are not exported by tsapi.ts > …` (front-hygiene.test.ts) | 6 | each compiles a planted file against `packages/front/src/tsapi.ts` with strict tsc; the instrumented text has ~1,007 type errors ("TS2630: Cannot assign to 'stryNS_9fa48' because it is a function", TS7006, TS2554 …) | yes (tsapi.ts's text is the compiler's input) |
  | `a set-aside enum refuses its members as a refused enum does (T-CHK-47, C09.50) > …` (panic-survivors.test.ts) | 2 | `readFileSync(src/types.ts)` finds the pass-3 read line by its text, then selects the fault by `types.ts:<line>:` on the stack: "expected 0 to be greater than 0" (the line is not found) | yes |
  | `a panic in the type collection refuses one declaration, not the project (T-CHK-13, C09.37) > the reproduction … / the retry sets aside … / a type alias that is set aside …` (panic-survivors.test.ts) | 3 | the fault selector reads function names off the call stack (`at (?:Object\.)?symbolAt `, `collectTypeDeclsOnce`) and `CheckerPanicError` names the query from the stack (`queryOfPanic`, tsapi.ts:325). The instrumenter puts each adapter arrow in a conditional (sandbox tsapi.ts: `symbolAt: stryMutAct_9fa48("23845") ? () => undefined : (stryCov_9fa48("23845"), …)`), so V8 no longer infers the name `symbolAt`: 0 faults ("expected [] to have a length of 1"), the wrong refusal ("expected 'typeOnly:' to be 'refused:TSL-E241'") or the generic query name ("expected 'The lowering failed on this declarati…' to contain 'the checker panicked on `symbolAt`'") | yes, indirectly: the names V8 infers from the instrumented text, identical for every mutant of the file. **Judgement call for the reviewer.** The control and "a recurring panic at one read site …" of the same block pass in the sandbox and stay. |
  | `size: a wide module is a result (T-CHK-16) > 10,000 interfaces, each with an object literal of its record, are extracted within 20 s` (scale-sweep.test.ts) | 1 | wall-clock bound: "expected 21592 to be less than 20000"; uninstrumented, alone, at load 8.2: passes in 7.95 s file time (`npx vitest run packages/front/test/scale-sweep.test.ts -t "10,000 interfaces, each with an object literal"`) | **no**: not skipped; filed as **T-P2-137** |

- Plan is wrong (§10), in two places, so this task is **blocked** with `depends_on: [T-P2-103, T-P2-136, T-P2-137]`:
  1. The Goal's green dry run needs the scale-sweep test fixed, which is outside `touches` and is a design question (a bound that holds instrumented without weakening it). Filed **T-P2-137** (plan commit 494fbc82), as Instruction 2 says.
  2. Acceptance 3 (step 65) cannot pass with the names the Goal requires: 27 of the 44 come from a template-literal title (`` `${kill.site}: read ${kill.read}…` ``), which `consistencyFailures` cannot find as a whole literal. Evidence: with this branch's list, step 65 exits 1 with exactly 27 "which no test of packages/front/test defines" lines; `npx vitest run tests/mutation-gate.test.ts` → 1 failed ("the committed skip list is consistent with the repository's tests") | 96 passed. Filed **T-P2-136** (same plan commit). I did not widen the skip mechanism to describe-level entries: that would skip tests added later without review (D-15 Decision 13).
- Acceptance (current state):
  - [x] classification table above; every added name is source text (the 3 T-CHK-13 stack-name ones by the argument in the table)
  - [ ] enumerate with the skip file unset: not run; needs T-P2-137 (the dry run above shows the 45th failure)
  - [ ] step 65: exits 1 (27 template names), needs T-P2-136
  - [ ] `tests/mutation-gate.test.ts`: 1 failed, same cause, needs T-P2-136
  - [ ] `pnpm check`: deferred to §9 step 5
- Cheap gates: `node scripts/check-plan.mjs` → 674 tasks valid (tracker-stale warning only, by design on a branch). No source, script or package change, so no typecheck, hygiene or package-suite change is in the diff. Implementer mutations: none (the diff is data; its test is the dry run: without the 44 names it fails on exactly these 44 plus the scale test).
- `git diff --stat main...HEAD`: `stryker.config.skip.json` and this task file only.
- Next (whoever resumes): after T-P2-136 and T-P2-137 are done, rebase, run `node scripts/mutation-enumerate.mjs --package front --json > .tmp/front-plan.json` with `TSL_STRYKER_SKIP_FILE` unset (Instruction 3), step 65 and the mutation-gate test, tick, review.

### 2026-12-12T14:40Z · wf50-impl-T-P2-120 (resumed by wf51-impl-T-P2-120) · blocked → in-progress → review
- Did: T-P2-136 and T-P2-137 are `done` on `main` (bdf2ebc7). Rebased onto `main` bdf2ebc7 (clean, no conflict), unblocked (305c7c89), ran Instruction 3 and the remaining acceptance. Owner and `claimed_at` unchanged (continuation, not a new claim). No change to `stryker.config.skip.json` since 8be3f07e (now e242db88 after the rebase): the 44 source-text names stand; the scale-sweep test is not in the list (fixed by T-P2-137).
- Acceptance:
  - [x] classification table: in the previous entry; every added name is source text (the 3 T-CHK-13 stack-name entries by the argument there; reviewer's judgement call stands).
  - [x] `node scripts/mutation-enumerate.mjs --package front --json > .tmp/front-plan.json` with `TSL_STRYKER_SKIP_FILE` unset (`env -u`): **exit 0**. "Initial test run succeeded. Ran 7807 tests in 24 minutes and 25 seconds"; plan counts `{"hybrid":24955,"onlyStatic":242,"static":25197,"total":29325}` over 41 files. Run 14:08:20 to 14:32:55 UTC, started under the §14 guard (1-min load 23.86, 1 other Stryker run); load during the run 39 → 9.
    - A first attempt (13:34 to 14:04 UTC) exited 1 with "Initial test run timed out!" (`dryRunTimeoutMinutes: 30`) and no failing test: the machine's 1-min load rose to 88 during it (other agents' work). Not a test failure; the retry above was started only once load ≤ 24 and fewer than 3 runs (the guard loop logged load 24.65, 33.78, 29.38, then 23.86). Recorded per §11.10. Note for the reviewer: the green dry run took 24 min 25 s against a 30-min Stryker dry-run timeout, so a run under heavy load can time out; that is the config's margin, not in this task's scope.
  - [x] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → exit 0, "mutation gate: consistent for tsir, front, translate" (the 27 template-titled names now pass via T-P2-136's `templateDefines`).
  - [x] `npx vitest run tests/mutation-gate.test.ts` → exit 0, 100 passed.
  - [ ] `pnpm check`: deferred to §9 step 5 (or the §9.1 train).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0, 675 tasks valid (tracker-stale warning only, by design on a branch). No generator output can change (the diff is the skip list and this file).
- Pre-review gate: no `packages/<pkg>/` file in `git diff --name-only main...HEAD`, so no package suite; the only check-step whose input changes is 65 (above).
- Implementer mutations (the diff is data; its main test is the dry run above, which without the 44 names fails on exactly those, previous entry):
  - one skip entry's static part renamed (`typeArguments(type)` → `typeArgumentz(type)` in the `src/types.ts|…: read 33 in panic` entry) → step 65 exit 1 (1 "which no test of packages/front/test defines" line) and `tests/mutation-gate.test.ts -t "the committed skip list is consistent"` 1 failed. Killed. Restored.
  - the same entry's read number changed (`read 33` → `read 34`) → step 65 exit 0: **survives**, by T-P2-136's documented design (`templateDefines` checks each share is *some* literal of the file, "not that a number is the one substituted"; 34 is a numeric literal of lower-panic.test.ts). Not this task's code; noted for the reviewer, not a finding against this diff.
- `git diff --stat main...HEAD`: `stryker.config.skip.json` and this task file only (inside `touches`).
- Next: review. Front's committed config now passes its dry run with no skip file; the T-P2-101 runner, T-P2-94 enumerator and the front area tasks (after T-P2-121) can run front.

### 2026-12-12T15:10Z · wf51-rev-T-P2-120 · review → review (approved (train))
- Rebased onto `main` fbd2099b (clean; the only new commit is a plan commit for T-P2-31). Reviewed `git diff main...HEAD`: `stryker.config.skip.json` (+44 `front` names, trailing newline added) and this task file, inside `touches`. Tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty. Not a solo exception: the diff does not match §7 (a)/(b), this is not an exit task, priority is `normal`.
- Acceptance, re-run by the reviewer on the rebased tree:
  - classification: the 44 added names are set-equal to T-P2-102's `.reports/tsl/mutation-cost/raw/front-dry-run-failures.json` minus the scale-sweep test (0 added names outside it, no duplicates). I read the tests behind the judgement call. The 3 T-CHK-13 `panic-survivors` tests choose their fault and name the query from function names on the call stack (`/at (?:Object\.)?symbolAt /`, `collectTypeDeclsOnce`, `queryOfPanic`). Those names come from the instrumented text, which is the same for every mutant, so these tests cannot tell mutants apart in the sandbox. The control and the "recurring panic" test in the same block are not skipped, and they pass in the dry run below. Accepted.
  - `env -u TSL_STRYKER_SKIP_FILE node scripts/mutation-enumerate.mjs --package front --json > .tmp/rev-front-plan.json` → **exit 0**, "Initial test run succeeded. Ran 7807 tests in 19 minutes and 5 seconds". It started at 15:34 local under the guard (1-min load 8.17, 2 Stryker/runner workers on the machine). The plan has `total` 29325, the same as the implementer's. `static` is 24840 against the implementer's 25197 (`hybrid` 24598 against 24955). Only the coverage-based static split differs; it is outside this task (T-P2-121 owns front's static cost) and is recorded here, not filed.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → exit 0.
  - `npx vitest run tests/mutation-gate.test.ts` → exit 0, 100 passed.
  - `pnpm check`: not run by the reviewer; the merge train runs it (§9.1).
- Reviewer mutation probes (independent; each mutates the skip list, runs step 65, then restores the file). The live Stryker run used its own sandbox copy, which I checked was byte-identical to the committed file:
  - suffix on a literal title (`… the committed tree passes` + `z`) → step 65 exit 1, killed
  - template entry's describe prefix `(T-CHK-13)` → `(T-CHK-12)` → exit 1, killed
  - template entry's fixture `in panic` → `in panix` → exit 1, killed
  - template entry's `recurring` → `recurrinq` → exit 1, killed
  - one `front` entry moved to `translate` → exit 1, killed
  - a non-existent test name added to `front` → exit 1, killed
  - (the implementer's surviving read-number probe is T-P2-136's documented limit; not a finding here)
- Observation (non-blocking, not filed): the skipped test `a set-aside enum refuses its members … > the default path …` fails in the sandbox only because of its first line, `expect(pass3).toBeGreaterThan(0)`, which looks for the source line. Its other three assertions check unfaulted outcomes (`refused:TSL-E114`) and could kill mutants. Skipping the test is consistent with Instruction 2, because the test does read front's source text. The T-CHK-26 refused-enum E114 behaviour is also covered by the unskipped `types.test.ts`/`types-detached.test.ts`. Moving that one assertion into the faulted test, so the default path can come off the list, would change `panic-survivors.test.ts`, which is outside this task's touches. A front area task (T-P2-122..135) may pick it up.
- Pre-review gate: `git diff --name-only main...HEAD` lists no `packages/<pkg>/` file, so no package suite runs. Step 65 (above) is the only check-step whose input changes.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0, 675 tasks valid (only a stale-tracker warning, which is expected on a branch). The diff changes no generator output and lists no regenerated artifact, so R4 has nothing to regenerate.
- baseline-only: n/a (no full run here; the train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-12T16:35Z · wf51-train-2 · review → done
- full gate: train wf51-train-2, pnpm check exit 0 ("run-check: all steps passed"), baseline-only: vitest 3 failed | 15767 passed (15770), the 3 failures being the KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` INV-QD-018 tests. Run 14:54 to ~16:30 UTC on the detached stack worktree `../tsl-train-wf51-2` at dfcb7a7d (main fbd2099b + this branch; the only carried task), started at 1-min load 11.60.
- R4: nothing to regenerate (no regenerated artifact listed; the diff is `stryker.config.skip.json` and this file).
- main did not move during the gate (fbd2099b before and after).
