---
id: T-P2-132
title: "Front mutation area specs-effects: 3 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 11 of 14)"
phase: P2
lane: front
status: done
owner: wf73-impl-T-P2-132
claimed_at: 2026-12-13T18:48:07Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-specs-effects*.test.ts"
  - "packages/front/test/fixtures/mutation-specs-effects*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-132 — Front mutation area `specs-effects`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.

## Goal

The area `packages/front/src/specs.ts`, `packages/front/src/effects.ts`, `packages/front/src/throws.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **1595 mutants, 1113 static** (1113 hybrid, 0 only-static), 482 non-static, 0 NoCoverage. Per file: `specs.ts` 1030 (605 static); `effects.ts` 368 (342 static); `throws.ts` 197 (166 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 409 machine-h (survivor bound), about **319 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-specs-effects*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-specs-effects*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/specs.ts,packages/front/src/effects.ts,packages/front/src/throws.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is still above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/specs.ts,packages/front/src/effects.ts,packages/front/src/throws.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
3. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals step 1's enumeration.
4. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
5. If the strict score is below 80, kill survivors in the new files above (assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in or adapter table is killed by a test that reads that row's observable effect; spawn no process; check each kill by applying the mutant alone and restoring the source), then repeat steps 2 to 4 once at the new head.

## Acceptance criteria

- [x] the final **cold, non-incremental** run at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the command, the standard and the strict score, the Killed/Survived/NoCoverage/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
- [x] every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)
- [x] `npx vitest run packages/front` green
- [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- An incremental run, a run at another commit, or a report copied from another worktree is not acceptance evidence (D-15 Decisions 1 and 7). Line-range slices of a file are not an area (cut-spanning mutants, D-15 Findings).
- A handoff-only equivalent never adjusts the score (D-15 Decision 10); more than 2 % registered equivalents in front stops for an owner decision. `// Stryker disable` stays forbidden.
- Without T-P2-120 the committed config's dry run fails (45 source-text tests); a run with a private `TSL_STRYKER_SKIP_FILE` is not acceptance evidence.
- New test files that spawn processes must be classified (`vitest.config.ts` `SPAWNING_TESTS`, `tests/vitest-projects.test.ts` rule (d)); prefer in-process tests.

## Out of scope

- `src` and Stryker config changes; the other areas; the package attestation (T-P2-64).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf49-impl-T-P2-64 · created
- Filed by T-P2-64 instruction 1 from its census (area 11 of 14, by mutant count).

### 2026-12-13T19:45Z · wf73-impl-T-P2-132 · in-progress → blocked
- Did: claimed (`15845e55a`); worktree `../tsl-T-P2-132`, branch `tsl/T-P2-132-front-mutation-area-specs-effects`. No `src` or Stryker config change (`git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` empty).
- Instruction 1 (cost projection): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/specs.ts,packages/front/src/effects.ts,packages/front/src/throws.ts --json --timing` at `16c4a3606` → **exit 0** (started 19:06Z at 1-minute load 19.6; dry run 7,201 tests, 14 min 21 s, net 858 s).
  - **1,635 mutants** (census 1,595: `throws.ts` grew 197 → 236, `specs.ts` 1,030 → 1,031), **40 static** (40 hybrid, 0 only-static; census 1,113: T-P2-121's reduction confirmed), plan `Run` for all; **267 with no covering test** (8 `effects.ts`, 242 `specs.ts`, 17 `throws.ts`).
  - Covering tests per mutant: median 22, p90 2,105, max 3,000; 398 mutants over 1,000 tests; 916,673 (mutant, test) pairs.
  - Summed covering-test time: 435,931,566 ms = **121.1 machine-h** (survivor bound; `effects.ts` 54.9, `specs.ts` 39.7, `throws.ts` 26.5); with T-P2-99's k = 0.78 **about 94 machine-h** (k = 0.36: about 44), so under instruction 1's stop line of about 100 machine-h: the run is admissible (about 12 h wall at concurrency 8).
  - Output `.tmp/enum1/enumeration.json` in the worktree (scratch), sha256 `62534deb62a147ba5f7518c3fc7682f5fbd9cddbf7296f005895997d72b0ecb6`.
  - The 267 NoCoverage mutants alone cap the strict score at (1635 − 267) / 1635 = 83.7 %: almost all of them are the failure paths of the `//@` spec pass, the spec directory lifetime and the sweep in `specs.ts` (lines 650–1032), whose only tests are in `specs-wiring.test.ts`, a `SPAWNING_TESTS` file the mutation run leaves out entirely.
- Tests added (instruction 5 brought forward for the NoCoverage mutants, which no run can kill without them; in process, no fixture directory, no process start):
  - `packages/front/test/mutation-specs-effects-specs.test.ts` (27 tests): the spec pass through `extractProgram` (attach, relocation of every sub-span, refusal, every diagnostic's code/message/hint/span, per-wrapper failure, project-level error outside the synthetic file via `emitDeclarationOnly`, a type only the wrapper declares, assumption ids, two modules, `types` under the root, listener counts after concurrent passes), the sweep (both name layouts, legacy owner files, invalid pids/threads, the 60 s ownerless boundary, symlinks, unreadable root), and `scanSpecAnnotations` (offsets, declaration forms, every malformed shape).
  - `packages/front/test/mutation-specs-effects-throws.test.ts` (3 tests): `programTypeResolver` `resolve` and `declares` (alias chains across modules, enum, structural alias, unknown id, alias cycle, empty program).
  - `packages/front/test/mutation-specs-effects-effects.test.ts` (4 tests): every branch of `functionValueThrows`.
  - `npx vitest run <each file>` → 27 / 3 / 4 passed.
  - Kill checks (mutant applied alone, file restored): `> OWNERLESS_STALE_MS` → `>=` killed (boundary test); `typeof thread !== "number"` → `false` killed; `named[1] !== hostTag` guard removed killed; `owner === undefined` → `false` killed (project-error test); `includes(synthetic)` guard → `false` killed. Equivalent on every reachable input: `pid <= 0` → `pid < 0` (`kill(0, 0)` signals the caller's process group and succeeds, so pid 0 is "alive" either way) and `tsCode < 2000` → `<= 2000` (no TypeScript diagnostic has code 2000). `effects.ts` lines 41–46 (the `callsExternal` branch of the throw fixpoint) are unreachable: a function with an `extCall` already has `hasThrow` set by `directVisitor`, so the loop `continue`s before it (8 mutants, never killable; not registered, so they count undetected).
- Instruction 2 (the cold run), **not completed**:
  - A first run at `16c4a3606` was started 19:21Z and **stopped by me** at 19:47Z during its mutant phase (272/1,635 tested, all NoCoverage, no report): my slot guard matched no `stryker run` process (their title is `stryker`; the launcher is `npm exec stryker run`), so it started as the **fourth** Stryker run on the machine (the ledger runner, T-P2-128 and T-P2-133 were live), a §14 cap violation; the load was then 134 and rising. Its orphaned workers were killed and its sandbox removed. The corrected guard counts `pgrep -f '^npm exec stryker run'` plus `pgrep -fc 'mutation-(ledger|enumerate)\.mjs --worker'`.
  - The second attempt (at `f5ec5bd40`, with the tests above) waited for a slot from 19:49Z to 20:29Z (3 runs live, 1-minute load 87 → 365) and was cancelled when the disk check failed.
- Acceptance: none ticked (no completed cold run). `pnpm check`: deferred to §9 step 5.
- **Blocked** (§14): `df -h /` → **3.9 GiB free (100 % used)** at 20:30Z, under the 5 GiB stop line, with 1-minute load 280–365 and 24 processes in D state (I/O stall: other users' postgres recovery and test databases, plus the T-P2-128 / T-P2-133 Stryker runs). Unblocking condition: at least 5 GiB free on `/`, then the normal guards (1-minute load ≤ 24, fewer than 3 Stryker-class runs counted as above).
- Next: re-run instruction 1 at the branch head only if `packages/front/src` changed on `main` (the mutant set depends on `src` alone; the tests above change coverage and time, so re-project if in doubt), then instruction 2 at the branch head (`TSL_STRYKER_CONCURRENCY=8 TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/specs.ts,packages/front/src/effects.ts,packages/front/src/throws.ts npx stryker run stryker.config.mjs`, cold, detached, with the corrected slot guard), steps 3–4, and step 5 for the survivors it lists. The worktree and branch stay.

### 2026-12-14 · wf73-impl-T-P2-132 · blocked → in-progress
- Unblocked: `df -h /` → 507 GiB free (73 % used), over the 5 GiB stop line. Branch rebased onto `main` `0c1c8221e` (no `packages/front/src`, `stryker.config.*` or lockfile change since the claim base `15845e55a`; only a `vitest.config.ts` line), so instruction 1's enumeration (mutant set) still holds.

### 2026-12-14T16:10Z · wf73-impl-T-P2-132 · in-progress → review
- Scope note: the orchestration prompt framed this round as "a reviewer requested changes" and "new claim"; neither applied. No reviewer entry exists, and the task was already claimed by this owner on `main` (`15845e55a`, `status: claimed`), so I did not claim it again. This round resumed the `blocked` work (disk) under the same claim.
- Branch rebased onto `main` `0c1c8221e`. No `packages/front/src`, `stryker.config.*` or lockfile change since the claim base.
- Guards before each Stryker-class run (script `run-cold.sh` / `run-enum.sh` in the agent's scratch directory): 1-minute load ≤ 24; fewer than 3 runs, counted as `ps` args matching `^(npm exec|npx) stryker run` plus `pgrep -fc 'mutation-(ledger|enumerate)\.mjs --worker'`; ≥ 5 GiB free on `/`. Each run waited until all three held.
- **Run 1** (instruction 2, cold, at `094a48d3a`): `TSL_STRYKER_CONCURRENCY=8 TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/specs.ts,packages/front/src/effects.ts,packages/front/src/throws.ts npx stryker run stryker.config.mjs`, with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json`. Ran 02:53Z–09:07Z at 1-minute load 23–77; exit 1 (under break). Report `.tmp/cold/mutation-run1.json`, sha256 `62534deb62a147ba5f7518c3fc7682f5fbd9cddbf7296f005895997d72b0ecb6`. Result: standard 79.80, **strict 79.69** (1,303/1,635). Killed 1,273 · Survived 252 · NoCoverage 78 · RuntimeError 1 · Timeout 31 (30 hit limit, 1 time-based, unconfirmed). Strict was under 80, so I did instruction 5.
- Instruction 5 (the survivors, in process, no process start, no fixture):
  - New file `packages/front/test/mutation-specs-effects-params.test.ts` (12 tests). It covers `paramMutationFacts`: the alias fixpoint needing a second pass, a whole-local assignment, a slot store with a deeper write versus an own-slot write, a write-call store (`xs.push(p)`) read through `for…of`, direct callbacks under each host kind (same-program call, extCall, libCall) plus a non-operand lambda, mutation sites, and call edges. It also covers `refineMutationEffects`: a caller-first chain f → g → h, and forwarding to a read-only callee.
  - `mutation-specs-effects-throws.test.ts` gained 4 tests. `applyThrownTypes`: a violation refuses and removes its function; a violation for a declaration no module keeps is appended once, never duplicated; the full TSL-E240 message covers every `thrownTypeText` branch. `analyzeThrownTypes`: a package model the registry does not know throws nothing. `declares` is now read through a guard, which fixes 9 `TS2722` errors `pnpm typecheck:packages` reported in this file.
  - Kill checks (each mutant applied alone to the source, the new test file run, the source restored, `git status` clean afterwards), mutation → killing test file:
    - `effects.ts`: 251 `changed = true`→`false` · 316 `while (changed)`→`false` · 290 `statement.k === "assign"`→`false` / `""` · 293 `depth === 0`→`!==` / `true` / `false`, `bind(…)` removed · 294 `add(holds, …)` removed · 302 guard→`false`, `operand !== null`→`===`, block emptied · 307 `add(holds, root, stored)` removed · 279 return guard→`true`, each `&&`→`||`, each `!==`→`===` / `true`, each kind string→`""` · 280 `!Array.isArray`→`Array.isArray`, the condition→`false`, `=== "lambda"`→`!==` / `""`, `directCallbacks.set` removed · 311 `host === undefined`→`true` · 322 `reached.size === 0`→`false` · 326 `edges = []`→`["Stryker was here"]` · 340 `startsWith("v:")`→`("")`, condition→`true`, `&&`→`||` · 380 `changed = true`→`false`: **36/36 killed** by `mutation-specs-effects-params.test.ts`.
    - `throws.ts`: 122 `?.`→`!.` · 201 `origin.k === "lib"`→`true` · 204 `/^es\//`→`/es\//` · 224 `find` predicate→`() => undefined` / `false` · 225 guard→`false`, block emptied · 226 object→`{}` · 242 loop body skipped · 243 `!some`→`some`, condition→`false` / `true`, `some`→`every`, predicate→`() => undefined` / `false` / `true` / `!==` · 244 object→`{}`: **18/18 killed** by `mutation-specs-effects-throws.test.ts`.
  - I judged these equivalent on every reachable input and did not register them, so they still count as undetected:
    - `effects.ts` 31/41–46/77/84: an extCall already sets `hasThrow`, and the `callsExternal` branch is its backstop.
    - `effects.ts` 240 (`changed` initialised `true`), 242 (a parameter's own maps), 298 `true` variants (an `undefined`/`null` key), 321 `[...values]` (resolved sets hold parameters only).
    - `throws.ts` 58, 77, 101, 104, 112, 119, 150, 162–170: unused or the fixpoint guard.
    - `specs.ts` 896–928 NoCoverage: `holdSignalCleanup` returns at `!isMainThread`, and the mutation run executes tests in worker threads.
- **Run 2** (instruction 5's repeat, cold, at the head **`7cd99c95232c8ab7a65b57fd18c276f165162d77`**): the same command (same environment, cold, no `incremental.json`). Ran 09:13Z–14:28Z (315 min) at 1-minute load 21–75; **exit 0**.
  - Report `.reports/tmp/stryker/front/mutation.json`, copied to `.tmp/cold/mutation-run2.json` in the worktree, sha256 **`08bd983a7da503e00eb397d34bbe69bbde4d38377982cb4c1f9d5316965a19b0`**. Log `.tmp/cold/run2.log`.
  - Counts: 1,635 mutants. Killed 1,335 · Survived 195 · NoCoverage 75 · Ignored 0 · RuntimeError 0 · CompileError 0 · Timeout 30 (**30 hit limit, 0 time-based**). Per file: `effects.ts` 321 K / 25 S / 6 NC / 16 T; `specs.ts` 797 / 153 / 68 / 13; `throws.ts` 217 / 17 / 1 / 1.
  - Scores: `fullDenominatorScore(report, { enumerated, register })` from `stryker.config.gate.mjs` (script `.tmp/cold/score.mjs`; register `.plan/mutation-equivalents.json`; no confirmed timeouts needed). **Standard 83.49, strict full-denominator 83.49** (1,365/1,635; missing 0, extra 0, equivalent 0). ≥ 80: **yes**.
  - Byte-equality: all 122 report entries (3 `files[*].source` + 119 `testFiles[*].source`) equal `git show 7cd99c952:<path>`, 0 mismatches.
  - Enumeration at the head: `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/specs.ts,packages/front/src/effects.ts,packages/front/src/throws.ts --json` at `7cd99c952` exited 0 (dry run 7,251 tests). Output `.tmp/enum2/enumeration.json`, sha256 `d1ac98e9c194c61360456541a99adf976dac6e3fe594e2c20d7c43623ddea192`, counts total 1,635, static 45 (hybrid 45). Scored against it: missing 0, extra 0, total 1,635, so the report's mutant set **equals** the enumeration. Its key set is also identical to run 1's enumeration (`.tmp/enum1`).
- Acceptance:
  - [x] cold run strict ≥ 80: run 2 above (83.49).
  - [x] byte-equality and enumeration: above.
  - [x] `npx vitest run packages/front` → exit 0, 141 files, 8,300 passed (439 s, load ≈ 21).
  - [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty (0 lines).
  - [ ] `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates and pre-review gate:
  - `pnpm typecheck:packages` → exit 0, after the fix above.
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
  - `node scripts/check-plan.mjs` → exit 0, 693 tasks valid, 6 warnings: the trackers are stale on the branch by design, plus pre-existing active-overlap warnings.
  - Check-step `68-test-time-budget` is the only step whose input the diff changes (the front tests; no source, TSIR, Lean or census input). Run one module at a time → exit 0: "13111 tests judged, 0 over budget: OK". It re-ran one excess alone (`scale-sweep.test.ts`, 14,730 ms ≤ 20,020 ms at load1 18.53, §11.10).
  - No generator output can change. No `spec/` change.
  - The new test files start no process, so there is no `SPAWNING_TESTS` change.
- Open: none. Reviewer: please cite run 2's commit `7cd99c952` and both scores, either by re-running or by confirming its sources equal the head. Commits after `7cd99c952` touch only this task file.

### 2026-12-14T15:28Z · wf73-rev-T-P2-132 · review → review (approved (train))
- Verdict: **approved (train)**. I checked everything below myself and did not rely on the implementer's log. Branch rebased onto main `f27cd7877` with no conflict; new head `365cba796` before this entry. Not a solo exception: the diff is test-only, touches no §7 (a)/(b) path, is not an exit task and has priority normal. So the reviewer runs no full gate and does not merge.
- §9 step 1:
  - `git diff --name-only main...HEAD` → the task file and the 4 `packages/front/test/mutation-specs-effects-*.test.ts` files, all inside `touches`.
  - `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → 0 bytes.
  - The new files start no process (no `child_process`, spawn or exec). `npx vitest run tests/vitest-projects.test.ts` → 7/7, so rule (d) holds and no `SPAWNING_TESTS` entry is needed.
  - Temporary directories go under `TMPDIR`, are removed in `afterEach`, and the assertions state behaviour, not mutant text.
  - Deviations:
    - (1) Resumed under the existing claim, with no re-claim. Accepted: `15845e55a` on main holds the claim by the same owner.
    - (2) Stryker runs counted with `ps` rather than `pgrep -fc 'exec stryker run'`. Accepted as a count, with one process note. `.tmp/cold/guard.log` shows run 2 started at 09:13Z with `runs=2` already live. The §14 cap had been lowered from 3 to 2 at 07:29Z (`ace99e9ac`), so this start was over the new cap. The implementer's prompt still named 3. This does not affect the evidence: run 2 has 0 time-based timeouts, and all 30 timeouts hit the limit.
    - (3) Rebase onto main before run 1. Accepted: no `packages/front/src`, Stryker config or lockfile change between `15845e55a` and `7cd99c952`.
  - Handoff correction: the implementer's entry gives run 1's report sha256 as `62534deb…`, but that is the sha256 of `.tmp/enum1/enumeration.json`. The actual run-1 report `.tmp/cold/mutation-run1.json` has sha256 `62ad78b6ba98128b08fd3b4f0da4f6a4f630ec01bca3caef6e2f148bdae8c26b`. Run 1 is not the acceptance evidence, so this changes no verdict.
- §9 step 2, acceptance re-checked:
  - Cold run: **confirmed, not re-run**, as the T-P2-147 precedent did. A re-run is 5 h of Stryker, and `pgrep -fc 'exec stryker run'` was 3 at load 39, above the §14 cap of 2.
    - `.tmp/cold/head` = `7cd99c95232c8ab7a65b57fd18c276f165162d77`, `.tmp/cold/exit` = 0.
    - `run2.log` has 0 `incremental` mentions, `Instrumented 3 source file(s) with 1635 mutant(s)`, and ends `Done in 315 minutes and 27 seconds`. No `incremental.json` is present.
    - The report `.tmp/cold/mutation-run2.json` has sha256 `08bd983a7da503e00eb397d34bbe69bbde4d38377982cb4c1f9d5316965a19b0`, equal to `.reports/tmp/stryker/front/mutation.json`.
  - Scores, recomputed by a reviewer script that calls `fullDenominatorScore` from `stryker.config.gate.mjs`, with the register read by `git show <head>:.plan/mutation-equivalents.json`:
    - standard **83.49**, strict **83.49** (1,365/1,635) ≥ 80;
    - Killed 1,335 · Survived 195 · NoCoverage 75 · Timeout 30 (hit limit 30, time-based 0) · RuntimeError 0 · CompileError 0 · Ignored 0;
    - missing 0, extra 0, equivalent 0.
  - Byte-equality: 122/122 report sources and test files equal `git show` at `7cd99c952` and again at the rebased head `365cba796`, with 0 mismatches. Between those commits main added only `packages/front/test/mutation-registry.test.ts` (T-P2-147), which is not a run input at the branch head and changes no source.
  - Mutant set: report vs `.tmp/enum2/enumeration.json` → missing 0, extra 0. Report vs `.tmp/enum1/enumeration.json` → also 0/0.
  - `npx vitest run packages/front` on the rebased tree → exit 1: 141/142 files, 8,314/8,315 tests, 521 s at load about 24 to 31.
    - The 1 failure is `lower-panic.test.ts` "every contained read and certain wrap of the swept files is reached by the fixtures", a 30 s test timeout. It is the same load timeout T-P2-147's reviewer and train found reproducing on main.
    - §11.10 re-run alone with `-t` → passed (1 passed, 314 skipped; load 24.47 at the start, 24.60 at the end).
    - The diff changes nothing this test reads. Recorded as a load flake.
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty.
  - `pnpm check` exits 0 → left for the merge train (§9.1).
- §9 step 3, independent probes. Each mutant was applied alone, the matching new test file was run, and the source was restored with `git checkout`; `git status` was clean afterwards.
  - Source mutants: 17 killed, 4 survived.
    - Killed in `effects.ts`:
      - the `l:` callee guard removed;
      - the constant-callee edge replaced by unknown;
      - the `isPrimitiveType` branch removed;
      - the unknown `v:` read made unconditional;
      - the `depth === 1 ? isParams : reachParams` split made always `reachParams`;
      - the `forOf` element bound as `same` instead of `part`;
      - `direct` left unfiltered.
    - Killed in `throws.ts`:
      - the `?? { k: "alias" }` default changed to `record`;
      - `thrown.length > 1` changed to `>= 1`;
      - `throws = null`;
      - the `functions = kept` write dropped.
    - Killed in `specs.ts`:
      - the `isDirectory` guard removed;
      - the foreign-file guard removed;
      - the `owner.host !== host` check removed;
      - `ownerGone` returning `true` for this pid on any thread;
      - the `files.length === 0` condition removed.
    - Survivors, each equivalent on every reachable input. All 4 are also undetected in run 2, so the score already counts them.
      - `effects.ts:321` and `:341`, the `params.has` filters removed: every value in the `is`/`holds` maps is a parameter id.
      - `throws.ts:77`, `resolved.k === "ref" &&` removed: a non-ref has no `decl`, so the lookup falls to `{ k: "alias" }` and the result is `false` either way.
      - `specs.ts:998`, the `liveSpecDirs` guard removed: sweep, create, body and remove run synchronously within one thread, so no sweep in the same thread can see a live directory, and another thread's directory is kept by the thread check.
  - Test mutants: 5 of 5 made their file fail, so the probed assertions are not vacuous. They covered the params own-slot result, the throws refusal order, the specs 60 s boundary, the listener count after concurrent passes, and the effects `l:` callee.
- §9 step 4 / pre-merge gate, on the rebased tree:
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
  - `node scripts/check-plan.mjs` → exit 0. 702 tasks valid, 8 warnings: the stale trackers on a branch (by design) and existing active overlaps.
  - Check-step `68-test-time-budget`, run alone → exit 0, "13126 tests judged, 0 over budget: OK". One excess (`scale-sweep.test.ts`) was within budget when re-run alone at load1 25.08 (§11.10).
  - No check-step 71 to 76 runs, because a test-only diff changes none of their inputs. No generator output can change, and there is no `spec/` change.
- R4: the task lists no regenerated artifact, so there was nothing to regenerate.
- baseline-only: yes (the one failure is the load timeout explained above).
- Full gate: not run by the reviewer (merge train §9.1).
train: ready

### 2026-12-14T22:57Z · wf73-train-3 · review → done
- full gate: train wf73-train-3, pnpm check exit 0 (baseline-only: ratchet 16412 tests, 0 unexpected, the 3 KNOWN-FAILURE evaluate-decision.differential tests) on stack top ff1fb7616 over main ceb80b05f. Train: T-P2-132, T-P2-128 (stack order).
- First full run on the same stack top aborted at check-step 14-determinism (`fixtures/apps/volume-quote.ts extraction diagnostic: first differing byte offset 0`; run-check is fail-fast, 5 steps run); that step re-run alone → exit 0, 51 fixtures passed (load 18.80 at start, 20.43 at end): load flake per §11.10, the test-only diff does not reach its input. The second full run is the gate (load 19.91 at start).
- R4: no carried task lists a regenerated artifact; nothing regenerated.
- Main moved during the gate by `da4e131b5` (plan-only: files T-P6-48, `.plan/TRACKER.md`); per §9.1 step 6 the stack was re-applied onto it (tree = gated tree + that commit) and `node scripts/check-plan.mjs` → exit 0 (707 tasks valid, warnings only).
- Status: done; merged `--ff-only` by the train under the §5 lock.
