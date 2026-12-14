---
id: T-P2-133
title: "Front mutation area ownership-params: 6 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 12 of 14)"
phase: P2
lane: front
status: in-progress
owner: wf73-impl-T-P2-133
claimed_at: "2026-12-14T02:28:04Z"
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-ownership-params*.test.ts"
  - "packages/front/test/fixtures/mutation-ownership-params*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-133 — Front mutation area `ownership-params`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.

## Goal

The area `packages/front/src/ownership/params.ts`, `packages/front/src/ownership/external.ts`, `packages/front/src/ownership/captures.ts`, `packages/front/src/ownership/integrate.ts`, `packages/front/src/ownership/identity.ts`, `packages/front/src/ownership/realm.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **1463 mutants, 1001 static** (991 hybrid, 10 only-static), 462 non-static, 0 NoCoverage. Per file: `ownership/params.ts` 609 (388 static); `ownership/external.ts` 374 (266 static); `ownership/captures.ts` 244 (144 static); `ownership/integrate.ts` 135 (119 static); `ownership/identity.ts` 72 (72 static); `ownership/realm.ts` 29 (12 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 369 machine-h (survivor bound), about **288 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-ownership-params*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-ownership-params*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/ownership/params.ts,packages/front/src/ownership/external.ts,packages/front/src/ownership/captures.ts,packages/front/src/ownership/integrate.ts,packages/front/src/ownership/identity.ts,packages/front/src/ownership/realm.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is still above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/ownership/params.ts,packages/front/src/ownership/external.ts,packages/front/src/ownership/captures.ts,packages/front/src/ownership/integrate.ts,packages/front/src/ownership/identity.ts,packages/front/src/ownership/realm.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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
- Filed by T-P2-64 instruction 1 from its census (area 12 of 14, by mutant count).

### 2026-12-13T20:25Z · wf73-impl-T-P2-133 · in-progress → blocked
- Did: claimed (`b2f784c20`); worktree `../tsl-T-P2-133`, branch `tsl/T-P2-133-front-mutation-area-ownership-params` (`7fb30efbc`, the `in-progress` flip only; no code, test or config change; front `src`, tests and `stryker.config.*` equal to `main` `b2f784c20`). Ran instruction 1, then started instruction 2 and stopped it (§14 disk rule, below).
- Instruction 1 (cost projection): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/ownership/params.ts,packages/front/src/ownership/external.ts,packages/front/src/ownership/captures.ts,packages/front/src/ownership/integrate.ts,packages/front/src/ownership/identity.ts,packages/front/src/ownership/realm.ts --json --timing` at `7fb30efbc06ca3a89f22e4cb5338d86fbb365347` → **exit 0** (started 19:04:31Z at 1-minute load 21.34; dry run green, 7,347 tests in 14 min 40 s, net 876 s).
  - **1,463 mutants** (census: 1,463), **22 static** (22 hybrid, 0 only-static; census 1,001, T-P2-121's reduction confirmed; each covered by 2 tests: captures.ts 137/147/155, external.ts 106/150, identity.ts 53-62, realm.ts 20-26), plan `Run` for all 1,463; **157 with no covering test** (NoCoverage in a run: captures.ts 100, external.ts 26, params.ts 15, realm.ts 10, integrate.ts 6), so the strict score is bounded above by 89.3 % before any new test.
  - Covering tests per mutant: median 324, p90 1,588, max 2,427; 252 mutants covered by more than 1,000 tests; 827,261 (mutant, test) pairs. Per file (mutants / median tests / netTime): params.ts 609 / 610 / 30.5 h; external.ts 374 / 277 / 22.8 h; integrate.ts 135 / 1,307 / 18.3 h; captures.ts 244 / 26 / 13.6 h; identity.ts 72 / 256 / 6.1 h; realm.ts 29 / 2 / 2.4 h.
  - Summed covering-test time `netTime` 337,056,627 ms = **93.6 machine-h** (survivor bound); with T-P2-99's k = 0.78, **about 73 machine-h** (low k = 0.36: about 34). **Below the 100 machine-h stop line**, so instruction 2 was started.
  - Output: `.tmp/enum1/enumeration.json` in the worktree (scratch), sha256 `028c17ed01c6acfb4f29aaf862b3eae40fda5e27519cff898eac03d275be2045`; log `.tmp/enum1/log.txt`.
- Instruction 2 (cold run, **stopped, not evidence**): `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=<the 6 files> npx stryker run stryker.config.mjs`, `TSL_STRYKER_INCREMENTAL` unset, no `.reports/tmp/stryker/front/incremental.json`, at `7fb30efbc`, clean tree; started 19:20:48Z at 1-minute load 19.73 with 2 other Stryker-class runs live (the mutation runner's ledger worker and T-P2-128's run; this was the third). Dry run green: 7,347 tests in 18 min 15 s; 1,463 mutants instrumented (equals the enumeration). Default concurrency 4: Stryker's first estimate was about 8 h wall.
  - From about 19:40Z the machine load rose to 137, then 250-260 (1-minute), driven mostly by processes outside this wave (another user's `tsc` workers) plus the live front Stryker runs; progress stalled (221 → 222 of 1,463 in 10 min), 7 time-based Timeouts had appeared (D-15 counts them undetected until re-confirmed at load ≤ 24), and `df -h /home` showed **3.9 GiB free (100 %)**, under §14's 5 GiB stop line for long runs. I stopped my own run at 20:15Z (SIGTERM to its `stryker` process and its two orphaned workers; no other process touched): last progress line `222/1463 tested (10 survived, 7 timed out)`. No report was written; no score is claimed.
- Acceptance: none ticked. `pnpm check`: not run (deferred to §9 step 5). Implementer mutations: none (no implementation).
- Probes: none. Flakes: none. Regenerated artifacts: unchanged.
- Deviations: 1. The orchestration prompt framed this as a reviewer change request on an existing branch; no branch, worktree or reviewer finding existed, so this was a fresh claim (the prompt's own "NEW CLAIM" line). 2. My launch script counted Stryker runs with `pgrep -f 'node[^ ]* [^ ]*stryker[^ ]* run'`, which misses a run whose process title is `stryker` (Stryker renames itself); at my start the real count was 2 (ledger worker + T-P2-128's `stryker`), so the cap of 3 held, but the count printed in the start line (`runs=1`) understated it. The protocol's own `pgrep -fc 'exec stryker run'` also misses these and matches waiting shell wrappers instead; `pgrep -xc stryker` plus the worker pattern counts them. Recommendation: amend §14's counting command (T-P2-64 or the runner task's scope).
- **Blocked** (§10/§14): unblocking condition: (a) at least 5 GiB free on `/home` (currently 3.9 GiB; an owner action, outside this task), and (b) the 1-minute load back at or below 24 with fewer than 3 Stryker runs live at start. Then re-run instruction 1 at the new head (cheap check of the mutant set; the projection above stays valid only if front `src` and tests are unchanged) and instructions 2 to 5. Budget about 8-10 h wall per cold run at concurrency 4.
- Next: the worktree and branch stay for the next agent (scratch in `.tmp/enum1/` and `.tmp/run1/`).

### 2026-12-14T02:28Z · wf73-impl-T-P2-133 · blocked → claimed
- Unblocked by the owner of the block: condition (a) holds (`df -h /home`: 574G free, at least 5 GiB) and (b) the 1-minute load is 20.05 (at most 24) with no Stryker run live (`pgrep -xc stryker` 0). Re-claimed by the same owner; front `src`, tests and `stryker.config.*` are unchanged between `b2f784c20` and `main` (`git diff --stat` empty), so the instruction-1 projection stands.

### 2026-12-14T02:24Z · wf73-impl-T-P2-133 (continued by wf75-impl-T-P2-133) · blocked → in-progress
- Unblocked: both conditions of the block entry are met after the 2026-12-14 01:56Z reboot: `df -h /home` → 547 GiB free; no Stryker run live (`ps` shows no `stryker` or `mutation-(ledger|enumerate)` worker). Branch rebased onto `main` `2e7334a2b` (fast-forward; front `src`, tests and `stryker.config.*` unchanged since `7fb30efbc`: `git diff --stat 7fb30efbc HEAD -- packages/front stryker.config.mjs stryker.config.gate.mjs` empty). Owner and `claimed_at` kept (continuation, not a new claim). Removed the stale sandbox of the stopped run (`.reports/tmp/stryker/front/sandbox`, ignored scratch). Next: instruction 1 at the head (mutant set), then instructions 2 to 5 from a fresh cold run, under the §14 load guard.
