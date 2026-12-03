# Vitest-runner coverage-copy fix: equivalence and speed-up (T-P2-103)

> **Evidence for:** D-15 clause 13 ("cost at the root", each change gated on identical mutant statuses at the same commit),
> T-P2-102 rows 6 and 7 (per-file module re-import under isolation: 5.9 % of front, 4.5 % of translate) and Finding 1(b).
> **Measured at:** branch `tsl/T-P2-103-coverage-copy` at f259f1f2 (config) / 72deefb0 (amended patch), `src` and tests
> identical to `main` bd26bcad, 2026-12-03, on the shared 32-core machine. The 1-minute load was 15 to 95 during the
> runs because other waves were running Stryker at the same time. Each run's load is in its row. Stryker 10.1.1,
> `@stryker-mutator/vitest-runner` 10.1.1, vitest 5.0.1, Node 26.13.0.
> **Patch:** [`patches/@stryker-mutator__vitest-runner@10.1.1.patch`](../../../../patches/@stryker-mutator__vitest-runner@10.1.1.patch),
> what it changes and the re-run rule: [`patches/README.md`](../../../../patches/README.md).

## Result

| Package | Area compared (complete, cold, non-incremental) | Mutants | Statuses identical by mutant key | Covering-test sets identical | Whole-package mutant plan identical | Committed isolation after this task |
|---|---|---:|---|---|---|---|
| translate | `packages/translate/src/type-decls.ts` (the T-P2-65/T-P2-112 area) | 279 | **yes** (218 K, 50 S, 11 NC) | yes (279/279) | **yes**: 15,211 mutants, plan kind, static flag and test filter | `isolate: false` (was `true`) |
| tsir | `packages/tsir/src/groups.ts` | 108 | **yes** (88 K, 12 S, 4 NC, 4 Timeout, all "Hit limit") | yes (108/108) | **no**: 52 of 8,098 differ (45 static flags), see "tsir" | `isolate: false` (unchanged from `main`) |
| front | `packages/front/src/write.ts` | 16 | **yes** (12 K, 4 S) | yes (16/16) | **yes** for what each mutant runs: 26,955 mutants, plan kind, static flag (23,125) and test filter. The coverage *count* of 15,206 static mutants differs, and a static mutant runs every test whatever its count. | `isolate: false` (unchanged; it can now finish a dry run) |

"Baseline" is the unpatched runner with `isolate: true`, the only configuration that completes for all three packages
on `main`. "Fixed" is the patched runner with the committed config, which isolates no package (`ISOLATED_PACKAGES = []`).
Both sides ran from separate worktrees at the same source commit, one run at a time, with the same time budget.

### One status change found and fixed

The first fixed run of the translate area used the patch's first version, which only changed the coverage copy. It
differed from the baseline in exactly 1 of 279 mutants:

- mutant: `packages/translate/src/type-decls.ts:39:57-39:76 ArrayDeclaration "[]"`;
- with isolation it was **Killed** by `mutation-stmt-backward-emit.test.ts` "is deterministic";
- without isolation it **Survived**.

**Cause.** The runner sets a runtime-activated mutant in each file's `beforeAll` and never clears it. In a shared worker
the mutant was still active when the next covering file was collected. That test file computes its `translation` in its
`describe` body, at collection. With isolation the collection-time result is unmutated and the in-test call is
mutated: they differ and the test fails. Without isolation, a file collected after another covering file got two
mutated results, which agree.

**Fix.** The patch now also clears the mutant in a file-level `afterAll`. The fixed side was re-run with the amended
patch: 279/279 identical, and that mutant is Killed again. The tsir and front comparisons above use the amended patch.

### tsir: a coverage difference that predates this task

tsir's mutation run already used `isolate: false` on `main`. The patch does not change which code runs in which test.
It changes only where each file's coverage is stored and the double-counted hit counts, so it moves no tsir coverage
relative to `main`.

Against the isolated baseline, the whole-package plan differs for 52 of 8,098 tsir mutants:

- the first examples are in `schema.ts` around line 118;
- with isolation they are static and covered by 5 tests; shared, 1 test covers them;
- a module-level value is built once per worker instead of once per file, so only the first test that builds it covers it.

The groups.ts area is identical. A whole-package tsir status comparison was started, then stopped at 4,124 of 8,098
mutants to keep the task short. It is not evidence, and no status claim is made from it. Whether those 52 coverage
differences change any status is open. Whether tsir should isolate is a scoring decision outside this task, because it
changes the basis of the tsir area that T-P2-111 re-runs. It is reported, not changed.

## Speed-up

T-P2-102's measured share for this cost was 5.9 % of front and 4.5 % of translate (rows 6 and 7). The cost is
the per-file module re-import that isolation adds. Wall times on this machine are dominated by the other waves' load, so
the figures below are given with their load. CPU time and Stryker's dry-run "overhead" are the less load-sensitive
measures.

**Translate area (type-decls.ts, 279 mutants, concurrency 4)**

| Run | Dry run (tests / wall / Stryker overhead) | Whole run (wall) | CPU, user + sys, all processes | 1-min load |
|---|---|---|---|---|
| baseline (isolated) | 2,152 / 10 min 46 s / 79.7 s | 70 min 01 s | 14,164 s | 59 at start, 25 at end, up to 95 in between |
| fixed, first patch | 2,152 / 4 min 41 s / 3.9 s | 54 min 23 s | 12,349 s (**−12.8 %**) | 15 to 55 |
| fixed, amended patch | 2,152 / 4 min 29 s / 4.9 s | 36 min 30 s | (not recorded) | 23 to 33 |

**Whole-package dry runs (the plan runs, one runner)**

| Package | Isolated: wall / overhead / peak worker RSS | Shared + patch: wall / overhead / peak worker RSS | Load |
|---|---|---|---|
| translate (2,572 tests) | 658 s / 52.6 s / 1.34 GB | 608 s / 6.7 s / 1.38 GB | 22 to 32 |
| front (7,423 tests) | 1,442 s / 114.6 s / 1.72 GB | 1,266 s / 46.0 s / 2.26 GB | 22 to 43 |
| tsir (1,915 tests) | 24 s / 8.6 s / 0.52 GB | 21 s / 3.9 s / 2.51 GB | 18 to 26 |

What this shows:

- The isolation overhead is the part of the dry run outside the tests. It falls by 87 % in translate, 60 % in front and
  55 % in tsir.
- On the translate area the whole run's CPU fell 12.8 %. That is more than T-P2-102's 4.5 %, which was modelled from
  file collect and setup times only. The figure is one pair of runs under different loads, so it is an estimate, not a
  bound.
- **Front's committed configuration works for the first time.** Before the patch, front's `isolate: false` dry run grew
  one worker past 14 GB and died (T-P2-102, Finding 1(b)). With the patch it completes, at a peak worker RSS of 2.26 GB.
  It is 12 % faster than the isolated run, whose figures T-P2-102 had to use.
- A shared worker holds one file's coverage at a time, but it keeps every module it has loaded. tsir's peak worker RSS is
  higher shared (2.51 GB) than isolated (0.52 GB): one worker runs all files instead of one per file. That is far below
  the machine's limit, and it is the same for front and translate.

## Method

Scratch files only. They are not committed: the two vitest/Stryker wrapper configs below, and the comparison scripts
in the implementer's scratch directory.

- **Baseline worktree:** `git worktree add --detach ../tsl-T-P2-103-base bd26bcad`, `pnpm install --offline --frozen-lockfile`
  (unpatched runner). It uses a wrapper config that spreads `stryker.config.mjs` and sets
  `vitest.configFile` to a wrapper that spreads `configOf(TSL_STRYKER_PACKAGE)` with `test.isolate: true`.
- **Fixed worktree:** the task branch (patched runner) with a wrapper that spreads `stryker.config.mjs` unchanged.
- **Both sides:** `timeoutMS: 300000, timeoutFactor: 5, dryRunTimeoutMinutes: 120`. The time budget is the same on
  both sides, so a load spike does not turn a mutant into a time-based Timeout on one side only. The first attempt used
  the committed 30 s budget at load 80 to 95, and 12 mutants were already time-based Timeouts within 18 minutes. That
  attempt was abandoned and is not used.
- **Front:** both sides set `TSL_STRYKER_SKIP_FILE=.reports/tsl/mutation-cost/raw/front-dry-run-failures.json`. Without it,
  the dry run stops on the source-text tests (T-P2-102, Finding 1(a)), and nothing in this task covers that.
- **Area runs:** `TSL_STRYKER_PACKAGE=<pkg> TSL_STRYKER_MUTATE=<file> TSL_STRYKER_BREAK=0 npx stryker run <wrapper>`.
  The reports are compared by T-P2-94's `mutantKey`. The comparison covers the status (a Timeout split into "Hit limit" and
  time-based), the static flag and the set of covering tests by name.
- **Whole-package plans:** T-P2-102's `method/stryker-profile.config.mjs` with `TSL_PROFILE_PLAN_ONLY=1` (`TSL_PROFILE_ISOLATE=1` on the
  baseline). The comparison covers each mutant's plan kind, static flag, covering-test count and test filter. The test
  filter is resolved to test ids through each side's `dry-run.json`.
- **Front area choice:** every front file that extraction reaches is almost all static: 80 of `literal-range.ts`'s 85
  mutants. A static mutant runs all 6,666 related tests, and none of the 80 finished within 10 minutes at load 45. A full
  file area would have taken an estimated 5 or more hours per side. `write.ts` is a complete front file whose mutants
  run only their covering tests. The whole-package plan comparison above covers the static mutants' plans.
- **CPU:** `/usr/bin/time -v` around `npx stryker run`. User and system time include all waited-for descendants: the
  Stryker workers, the vitest workers and tsgo.

## Re-run rule

This comparison is re-run on every Stryker bump, before the patch moves to the new version or is dropped. The rule is
stated beside the patch registration ([`patches/README.md`](../../../../patches/README.md)) and in
`stryker.config.vitest.mjs` (`ISOLATED_PACKAGES`). `tests/stryker-coverage-copy.test.ts` fails while the registered
patch names a runner version other than the installed one.

## Upstream

No upstream issue has been filed. Filing one acts on a public repository, so it is left to the owner. The issue text
is ready in [`patches/README.md`](../../../../patches/README.md).
