---
id: T-P2-132
title: "Front mutation area specs-effects: 3 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 11 of 14)"
phase: P2
lane: front
status: in-progress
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

- [ ] the final **cold, non-incremental** run at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the command, the standard and the strict score, the Killed/Survived/NoCoverage/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
- [ ] every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)
- [ ] `npx vitest run packages/front` green
- [ ] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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
