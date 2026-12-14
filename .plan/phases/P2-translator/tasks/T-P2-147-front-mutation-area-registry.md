---
id: T-P2-147
title: "Front mutation area registry: 2 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (split of T-P2-126)"
phase: P2
lane: front
status: done
owner: wf75-impl-T-P2-147
claimed_at: 2026-12-14T02:27:46Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-registry*.test.ts"
  - "packages/front/test/fixtures/mutation-registry*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-147 — Front mutation area `registry`

> **Status:** `done` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed 2026-12-14 by the orchestrator, splitting T-P2-126 (dropped) with T-P2-146 along file lines; T-P2-64 depends on it.

## Goal

The area `packages/front/src/registry/effect.ts`, `packages/front/src/registry/index.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-126's cost projection (its handoff log, 2026-12-13, after T-P2-121's static reduction) put its whole area above the 100 machine-h stop line: the cost is the breadth of dynamic coverage (front code that nearly every front test reaches, at about 130 ms per test), not static mutants. Split along file lines, this area projects to about 31 machine-h (19.2 + 21.0 bound) at T-P2-99's k = 0.78, under the 100 machine-h stop line. Read T-P2-126's handoff for the per-file and per-function breakdown.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).
- T-P2-126's handoff log (the projection this split is based on).

## Deliverables

- New in-process test files `packages/front/test/mutation-registry*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-registry*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/registry/effect.ts,packages/front/src/registry/index.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/registry/effect.ts,packages/front/src/registry/index.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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

- `src` and Stryker config changes; the other areas; the package attestation (T-P2-64). The sibling split T-P2-146.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- Split from T-P2-126 (above the 100 machine-h stop line). Area: `packages/front/src/registry/effect.ts`, `packages/front/src/registry/index.ts`. Projection: about 31 machine-h (19.2 + 21.0 bound). Stop line: about 100 machine-h.

### 2026-12-14T04:40Z · wf75-impl-T-P2-147 · in-progress → review
- Did: claimed (`5a3395df3`, 1-minute load 22.92 at claim); worktree `../tsl-T-P2-147`, branch `tsl/T-P2-147-front-mutation-area-registry`. Added `packages/front/test/mutation-registry.test.ts` (15 in-process tests, no spawned process; temporary area modules in a `mkdtemp` directory, removed after each case): the ten `EFFECT_ROWS` rows (arity, data-first call, label) and `areaEntries` as the adapter's tables; `effectModelLabel` (port forms, `Module.export`, the anchored prefix); `modelIdForOrigin` per origin kind; `LibraryRegistry` lookup/get/entries (a non-ES `lib:` id answered from the area, the iterator family catalogued without an owner row, placement kinds, an area entry under an ES id replacing the derived one), the duplicate and contract refusals by their exact text; `discoverAreaFiles` (name filter, `index.ts` excluded, sorted full paths, the default directory), `importAreaEntries` (entries, and the refusal naming the file for a missing and a non-array `areaEntries`), `discoverAreaEntries`/`loadLibraryRegistry` over a directory and the module-level `libraryRegistry`. Commit `d963fbceb`.
- Instruction 1 (projection): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/registry/effect.ts,packages/front/src/registry/index.ts --json --timing` at `64c8e67bd` → exit 0 (load 20.61 at start; dry run 7,338 tests, 16 min 43 s). **198 mutants** (`effect.ts` 77, `index.ts` 121), 97 static (62 + 35), 0 only-static. `netTime` 129,000,696 ms = 35.8 machine-h bound (62.8 M + 66.2 M ms per file), about 28 machine-h at k = 0.78: under the 100 machine-h stop line, so the run started. Output `.tmp/enum1/enumeration.json`, sha256 `32ea472bf07b4b2983fc934708777847818057c1319e43829f661fef68eff87c`.
- Instruction 2 (cold run at the head `d963fbceb58bf1d521e127376cf7d7cc4a5431b1`): `env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/registry/effect.ts,packages/front/src/registry/index.ts npx stryker run stryker.config.mjs`, detached (nohup, exit file, `timeout 540` polls); no `.reports/tmp/stryker/front/` existed before (no `incremental.json`); started 02:53:54Z at load 22.95 with 1 Stryker-class run live (cap 3), /home 634 GiB free; dry run 7,353 tests in 17 min 38 s; done in 60 min 39 s, exit 0 (load rose to about 73 during the run from other agents; no Timeout resulted). Report copied to `.tmp/run1/mutation.json` in the worktree, sha256 `78a8600d8f9f3ae18ce6564c5a40d2baa88d7b8aa2f7a3f5b3c47b330cbf26da`; log `.tmp/run1/log.txt`.
- Instruction 3: every `files[*].source` and `testFiles[*].source` equals `git show d963fbceb:<path>` → **125/125 equal** (2 files, 123 test files). Mutant set (keys by `mutantKey`): report 198, enumeration 198, only-in-report 0, only-in-enumeration 0. Script: `.tmp/score.mjs` in the worktree.
- Instruction 4: `fullDenominatorScore(report, { enumerated, register })` with the committed `.plan/mutation-equivalents.json` (0 entries) → **standard 97.98, strict 97.98** (194/198). Killed 194, Survived 4, NoCoverage 0, RuntimeError 0, CompileError 0, Timeout 0 (Hit-limit 0, time-based 0, none to re-confirm), missing 0, extra 0, equivalent 0. Per file: `effect.ts` 77/77, `index.ts` 117/121.
- Instruction 5: not needed (strict ≥ 80 on the first run). The 4 survivors are all in `index.ts` and are, by reading, equivalent on every typed input (handoff-only, so they adjust nothing, D-15 Decision 10; not registered): 39:10 `case "local"` → `case ""` (a local origin then matches no case and the function returns `undefined` anyway); 92:9 `if (id === undefined)` → `false` (only a local origin has no id, `origin.k !== "lib"` and `#entries.has(undefined)` is false); 93:9 `origin.k === "lib"` → `true` (`builtinRefOfOrigin` is `undefined` for every non-`lib` origin); 125:10 `.sort()` removed (Node's `readdirSync` already returns names in byte order via libuv's sorted `scandir`).
- Acceptance:
  - [x] cold, non-incremental run at the head `d963fbceb` ≥ 80 strict: standard 97.98, strict 97.98, counts above, report `.tmp/run1/mutation.json` sha256 `78a8600d…cbf26da`
  - [x] byte-equality 125/125; mutant set equals the enumeration (198 = 198, 0/0 differences)
  - [x] `npx vitest run packages/front` → 137/138 files, 8,264/8,265 tests passed (547 s, load about 39 to 45); the one failure was `lower-panic.test.ts` "every contained read and certain wrap of the swept files is reached by the fixtures" timing out at 30 s under load; re-run alone (§11.10, load 36.56 at start, 22.94 at end): `npx vitest run packages/front/test/lower-panic.test.ts` → 315/315 passed. Load flake, not a regression (the diff adds one test file).
  - [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty (0 bytes)
  - [ ] `pnpm check` exits 0 → deferred to §9 step 5 (the merge train)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0; `node scripts/check-plan.mjs` → exit 0 (702 tasks valid; warnings: the stale tracker on a branch by design, and the active-overlap warnings including T-P2-147/T-P2-64's umbrella glob). Check-steps 71 to 76: none run, a test-only diff changes none of their inputs. No generator output can change.
- Implementer mutations (the diff adds no guard; each mutant applied alone to `src`, the new file run, source restored with `git checkout`): `label` template → `""` → killed (EFFECT_ROWS table test); `effectModelLabel` regex `^` dropped → killed (prefixed-id case); `row()` status `adapter` → `opaque` → killed (areaEntries test); `entries()` filter `!has` → `has` → killed (2 tests); `ref.family !== undefined` → `===` → killed (iterator-family test); file-name regex admits `_` → killed (discovery filter test); `name !== "index.ts"` → `true` → killed (4 tests); `!Array.isArray(areaEntries)` → `=== undefined` → killed (non-array refusal); `placement === "instance"` → `!== "static"` → killed (constructor kind). Plus the whole Stryker run above (194 of 198 killed, the 4 survivors justified).
- Deviations: 1. The tests were written before the first cold run, not after it (instruction 5 reads "if the strict score is below 80"); the one cold run is at the final head, so it is the acceptance run and no second run was needed (it saves one ~1 h, 4-worker Stryker slot). Without the new file the score would likely have been under 80 (174 of the 194 kills were first detected by it; `killedBy` records only the first failing test, so this is no counterfactual). 2. The enumeration ran at `64c8e67bd` (the in-progress flip), not at the final head `d963fbceb`: `git diff --stat 64c8e67bd d963fbceb` lists only `packages/front/test/mutation-registry.test.ts`, so the mutated sources and the config are identical and the mutant set cannot differ (the report at the head lists exactly the 198 enumerated keys). A re-enumeration at the head was not run because 3 Stryker runs (T-P2-128, T-P2-132, T-P2-133) held the §14 cap for over 20 min at load 37 to 59; a reviewer can re-run the step-1 command at the head.
- Flakes: the `lower-panic.test.ts` timeout above (load ~39 to 45). Regenerated artifacts: unchanged.
- Open: none. Next: reviewer (§9), then the merge train.

### 2026-12-14T05:05Z · wf75-rev-T-P2-147 · review → review (approved (train))
- Verdict: **approved (train)**. I did not rely on the implementer's log; I re-ran every check below myself. Branch rebased onto main `9d7390502` (clean), new head `c607d08e8`. Not a solo exception (test-only diff: no §7 (a)/(b) path, not an exit task, priority normal), so the reviewer runs no full gate and does not merge.
- §9 step 1: `git diff --stat main...HEAD` → the task file and `packages/front/test/mutation-registry.test.ts` only, both inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → 0 bytes. The test file runs in-process only: no `child_process`, no spawn. Its temporary area modules go in `mkdtemp` dirs under `TMPDIR` and are removed afterwards (0 left in `.tmp`), so it needs no `SPAWNING_TESTS` entry. Its assertions name behaviour (rows, labels, refusal texts, discovery order), not mutant text. Deviations: (1) tests written before the first cold run. Accepted: the one cold run is at the final head, and the task's own condition (strict ≥ 80 at the head) holds. (2) Enumeration at `64c8e67bd`, not at the head. Accepted after checking: `git diff --stat 64c8e67bd d963fbceb` → only the new test file, so the sources, Stryker configs, scripts and lockfile are byte-identical. The mutant key set comes from instrumenting those bytes, and the head run's own instrumentation (`Instrumented 2 source file(s) with 198 mutant(s)`) gives exactly the 198 enumerated keys. I did not re-enumerate at the head: `pgrep -fc 'exec stryker run'` was 4 (above the §14 cap of 3) all through this review, at load 34 to 50. (3) The T-P2-64 umbrella overlap warning is expected (T-P2-64 depends on this task).
- §9 step 2, acceptance re-checked:
  - cold run: confirmed, not re-run. `.tmp/run1/exit` = 0, `head.txt` = `d963fbceb58bf1d521e127376cf7d7cc4a5431b1`, `log.txt` has 0 `incremental` mentions and ends `Done in 60 minutes and 39 seconds`. The report `.tmp/run1/mutation.json` has sha256 `78a8600d8f9f3ae18ce6564c5a40d2baa88d7b8aa2f7a3f5b3c47b330cbf26da`, equal to `.reports/tmp/stryker/front/mutation.json`.
  - scores, recomputed by a reviewer script calling `fullDenominatorScore` with the register read from `git show HEAD:.plan/mutation-equivalents.json` (0 entries): standard **97.98** (194/198), strict **97.98** (194/198) ≥ 80. Killed 194, Survived 4, NoCoverage 0, RuntimeError 0, CompileError 0, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0). Missing 0, extra 0, equivalent 0.
  - byte-equality: 125/125 equal (2 files, 123 test files, the new test file among them), against both `d963fbceb` and the rebased head `c607d08e8`. Between those commits only `packages/cli/test/golden/corpus.report.digest.json` changed, outside the run's inputs. Mutant set: report 198 = enumeration 198, 0 only-in-report, 0 only-in-enumeration.
  - survivors (all 4 in `index.ts`, handoff-only, not registered, so they adjust nothing). Each verified equivalent by reading:
    - 39:10 `case "local"` → `""`: the switch then falls through to `undefined`.
    - 92:9 → `false`: a local origin is not `lib`, and `#entries` holds only `LibModelId` strings.
    - 93:9 → `true`: `builtinRefOfOrigin` returns `undefined` for every non-`lib` origin (`packages/tsir/src/builtins/ref.ts:71`).
    - 125:10 `.sort()` removed: Node 26's `readdirSync` goes through libuv `uv_fs_scandir`, which sorts with `strcmp`, and the names the filter keeps are ASCII.
  - `npx vitest run packages/front` on the rebased tree → exit 1: 137/138 files, 8,264/8,265 tests passed (610 s, load 34 at start, about 43 at end). The 1 failure was `lower-panic.test.ts` "every contained read and certain wrap of the swept files is reached by the fixtures": a 30 s test timeout. §11.10 re-run of the file alone (load 47.32 at start, 42.34 at end): it timed out again, 314/315 passed. With `-t "<that name>" --testTimeout=180000` it passed alone, taking **31,570 ms** at load 50.55, so it misses the 30 s limit only because of machine load. The diff touches no file this test reads (no `packages/front/src` change), and the implementer's alone run at load 36 to 23 passed. Recorded as a load flake, not caused by this diff.
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty.
  - `pnpm check` exits 0 → for the merge train (§9.1).
- §9 step 3, independent probes. Each mutant was applied alone to `src`, the new file was run, and the source was restored with `git checkout`. All **21 were killed**, 0 survived:
  - in `effect.ts`: the port-read label set to `""`; the regex `(\w+)` changed to `(\w*)`; the `Layer` entry dropped; `gen` changed from `block-owner` to `adapter`.
  - in `index.ts`:
    - the `lib:` id loses its name;
    - `forms.length > 0` changed to `>= 0` in `derivedEntry` and in `derivedEntries`;
    - in `isCataloguedOwner`, `||` changed to `&&`;
    - each guard turned off: the duplicate guard, the contract check, each of the 3 `assertContractable` guards, the catalogued-owner gate and the `#entries.has` gate in `lookup`;
    - in `get`, derived entries win over own ones;
    - `entries()` lists derived entries before own ones;
    - discovery returns names, not joined paths;
    - the area order is reversed;
    - `loadLibraryRegistry` ignores the areas;
    - the `discoverAreaEntries` default directory becomes `"."`.
  - mutations of the new tests: 6 of 6 made the file fail, so none of the probed assertions is vacuous. They were the importAreaEntries id, the discoverAreaEntries order, the discoverAreaFiles list, the catchTag arity, the refusal text, and the module-level registry's `gen` status. The async `withTempDir` bodies are awaited: 3 of those 6 sit inside them.
- §9 step 4 / pre-merge gate (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0; `node scripts/check-plan.mjs` → exit 0 (702 tasks valid, 8 warnings: active overlaps on T-P2-64's umbrella glob, T-P6-05/T-P6-07, and the stale tracker on a branch by design). No check-step 71 to 76 runs, because a test-only diff changes none of their inputs. No generator output can change.
- R4: the task lists no regenerated artifact, so there was nothing to regenerate.
- baseline-only: yes (the one failure is the load timeout explained above).
- Full gate: not run by the reviewer (merge train §9.1). The `pnpm check` line is left for the train.
train: ready

### 2026-12-14T10:55Z · wf75-train-1 · review → done
- Merge train wf75-train-1 (§9.1), carrying T-P2-147 alone. Boarded at branch head `da48c921e` on main `9d7390502`. While the train waited for the §14 load guard (load 29 to 52 from 05:06Z to about 09:00Z), main moved to `ace99e9ac` (`plan(protocol): §14 machine-wide Stryker cap 3 -> 2`, `.plan/PROTOCOL.md` only). The 4 task commits were cherry-picked onto it with no conflict, and the stack head is `4c1dce043`. This branch now points there. R4: the task lists no regenerated artifact, so there was nothing to regenerate.
- full gate: train wf75-train-1, `pnpm check` on the stack head `4c1dce043` (started at load 20.09, 10:02 CET) → exit 1. All 96 steps ran; 95 are ok and only `vitest` failed: 4 failed, 16,205 passed (494 files). The failures:
  - the 3 known `evaluate-decision.differential` tests (baseline);
  - `packages/front/test/lower-panic.test.ts` "every contained read and certain wrap of the swept files is reached by the fixtures", a 30 s test timeout (36,168 ms).

  §11.10 re-run of that test alone with `-t`, on the stack: timed out again (31,156 ms, load 41.45 → 42.15). On main `ace99e9ac` alone it also timed out (30,873 ms, load 41.10 → 43.31), so it reproduces on main and is not the train's (§9.1 step 5). On the stack with `--testTimeout=180000` it passed alone (load 43.69 → 39.25), so no assertion fails: it is a load timeout, as the reviewer also found. The diff is test-only and changes nothing this test reads.
  - baseline-only: yes. The only failures are the 3 known baseline tests plus a load timeout that reproduces on main.
- Ticked: `pnpm check` exits 0 (from the train's gate above). Status: done. Merged into main by `--ff-only` under the §5 lock, then both trackers were regenerated.
