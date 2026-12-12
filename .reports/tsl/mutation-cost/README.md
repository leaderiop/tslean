# Mutation cost profile: translate and front (T-P2-102)

> **Evidence for:** D-15 Decision 13 ("profile first"), and the cost fixes it gates (T-P2-103..106), the audit-cycle
> projection (T-P2-99) and the staleness bound (T-P2-108).
> **Measured at:** `main` `acbd5c18`, 2026-12-03, on the shared 32-core machine (1-minute load 6 to 30 during the runs; each
> run's load is in "Runs"). Stryker 10.1.1, `@stryker-mutator/vitest-runner` 10.1.1, vitest 5.0.1, TypeScript 7.0.2, Node 26.13.0.
> **Raw figures:** [`figures-translate.json`](figures-translate.json), [`figures-front.json`](figures-front.json) (canonical
> JSON from [`method/analyse.mjs`](method/analyse.mjs)); [`raw/`](raw/) holds the CPU-profile summaries, the list of test files that
> extract while collected (`collection-extractors.json`) and the list of front tests that fail the instrumented dry run. No `src`, test or config file changed; the method scripts are under
> [`method/`](method/) and run against the committed configs.

## The ranked table

Machine-hours are summed worker time over every mutant with a Run plan, if every mutant survived (a survivor runs all
its covering tests; the model is described in "Method"). The real cost is lower: a killed mutant stops at its first failing
test. Shares are of the package's modelled total. "Addressed by" names the task of T-P2-103..106 whose change removes that
cost, or says that none does.

| # | Package | Cost source | Machine-h | Share | How it was measured | Addressed by |
|---|---|---|---:|---:|---|---|
| 1 | front | **Static mutants run the whole suite.** 23,107 of 26,937 front mutants (86 %) are static, and front runs without `ignoreStatic`, so each one runs all 7,419 tests (882 s net). Cause: 27 of the 92 front test files the collection probe attributes extract (call tsgo for 108 to 7,956 ms) while vitest *collects* them, so outside any test; the largest are `lower-panic` (7,956 ms), `receiver-mutation` (2,563 ms) and `panic-survivors` (1,749 ms). 26 of the 27 do it in a `describe(…, async () => { const … = await …extract…(…) })` body; `lower-panic.test.ts` awaits its `run()` helper in a top-level loop outside any test. The list, and the threshold (≥ 10 ms of `tsgo-api` time; below it the probe shows only 0 or 1 ms, one sample of loading `typescript/dist/api` at import), are in [`raw/collection-extractors.json`](raw/collection-extractors.json). Stryker's per-test coverage counts any code that runs outside a test as static, so every lowering mutant those extractions reach becomes static. **Measured with `isolate: true`** (front's committed config is `isolate: false`, which cannot finish a dry run, Finding 1): with module-level caches (`support/extract-cache.ts`'s `extractCached`, the `cached ??=` memos) shared across files in one worker, some lowering may run inside an earlier file's test instead of at collection, so the static count under the committed config is **unmeasured and may be lower**. | 5,662 | 93.8 % | plan (`onMutationTestingPlanReady`, isolated run): 23,107 Run plans without a test filter; collection probe: CPU profile of a run that collects every file and runs no test ([`method/collection-extractors.mjs`](method/collection-extractors.mjs)) | **none** (T-P2-103..106 cut per-test cost, not the number of tests a static mutant runs) |
| 2 | front | **TypeScript 7 API time inside front's tests** (overlaps 1): the worker blocked on tsgo's pipe. 19.3 % of front's test time is `program.getSourceFile` from `project.ts:395-401`, which fetches every SourceFile, including every default-library `.d.ts` file (63 for a one-file fixture), and only then filters the library files out; project open (`updateSnapshot`, tsgo spawn) 14.8 %; `getGlobalDiagnostics` 11.0 %; checker queries most of the rest. | 4,019 | 66.6 % | CPU profile of front's suite (`tsgo-api` bucket and `tsgoApiByEntry`), weighted by covering-test time | **T-P2-106 in part, not as specified**: its compiler-host lib cache does not exist in TS 7 (see "Findings"); the measured lib cost (about 1,090 h, 18 %) is the pipe fetch in `project.ts`, a `src` change |
| 3 | translate | **The rest of translate's covering-test time**: the translate and tsir code under test (27 % and 11 % of test-worker time, inclusive), plus test code, vitest and GC. The two `name-capture.test.ts` corpus tests ("over every TSIR golden of the corpus, and adversarially respelled", 146 s; "over every translator fixture", 26 s) cover 6,139 and 9,858 of the 14,497 Run plans and carry **48.0 %** of translate's total by themselves (mostly translate code: that file is 36 % extraction). | 304 | 45.2 % | plan `netTime` minus row 4's extraction share | **none** reduces it; T-P2-104 caps its regrowth |
| 4 | translate | **Front extraction inside translate's covering tests**: translate tests that build their input by extracting a TypeScript fixture through front (77 of 137 files in the mutation run). Of it, tsgo IPC is 188 h (27.9 %). | 246 | 36.5 % | CPU profile per test file (one process per file under `isolate: true`), front-inclusive share applied to each covering test's `netTime` | **T-P2-105** |
| 5 | translate | **Per-file hooks re-run on every mutant run**: each covering file's `beforeAll`/`afterAll` work, mostly extractions (60 h of it). | 93 | 13.8 % | vitest module duration minus test durations (uninstrumented run), summed over each Run plan's covering files | **T-P2-105** for the 60 h of extraction; none for the remaining 32 h |
| 6 | front | **Per-file module re-import under isolation**: each covering file's module graph loaded again per mutant run (front's measured run isolates; Finding 1). | 357 | 5.9 % | vitest `collectDuration` + setup (uninstrumented, isolated), summed over covering files | **T-P2-103** (makes `isolate: false` possible) |
| 7 | translate | **Per-file module re-import under `isolate: true`** (translate's committed config). | 30 | 4.5 % | as row 6 | **T-P2-103** |
| 8 | front | Per-file hooks (one front file has a `beforeAll`). | 8 | 0.1 % | as row 5 | none needed |
| 8b | front | Covering tests of the 3,830 non-static front mutants (they run only their covering tests). | 6.5 | 0.1 % | plan `netTime` | none needed |
| 9 | both | **Per-mutant-run constant** (vitest restart, Stryker's IPC and hit counting): median 32 ms (translate) and 57 ms (front) over complete runs of one covering file. | 0.13 + 0.43 | ≈ 0 % | concurrency-1 slices: time between two `onMutantTested` events, minus the run's tests and files | none needed |

Totals (survivor upper bound): translate **672 machine-h** (168 h of wall time at the committed concurrency 4); front
**6,034 machine-h** (1,508 h at concurrency 4): rows 1, 6, 8, 8b and 9 (row 2 is inside row 1).

Not in the table, because the committed configs do not pay it today:

- **Translate without `ignoreStatic`.** D-15 rejects `ignoreStatic` as a score definition. Without it, translate's 8,176
  static mutants (7,514 hybrid, 662 only-static) would each run all 2,568 tests (420 s net): about **+954 machine-h**,
  more than the whole table above. That is T-P2-99's question.
- **The dry run.** Paid once per run: translate 7 min 39 s (2,568 tests, net 420 s, overhead 39 s); front 15 min 44 s
  (7,419 tests, net 882 s, overhead 63 s), measured with isolation.

## What the table says for T-P2-103..106

- **T-P2-103 (vitest-runner coverage copy → `isolate: false`)**: rows 6 and 7, 5.9 % of front and 4.5 % of translate, and
  it is also what front's **committed** config needs to complete a dry run at all (Finding 1). Its speed-up
  should be measured against these two figures.
- **T-P2-104 (per-test time budget)**: removes no cost by itself; it stops rows 3 and 4 from regrowing. Budgets should
  come from the per-test figures (`heaviestTests` in each figures file): translate's two `name-capture` corpus tests are
  48 % of translate on their own; front's heaviest are `scale-sweep.test.ts`'s 20,000-function and 50,000-field cases
  (5.9 % and 2.8 % of front) and the `panic-survivors`/`lower-panic` sweeps (about 2 % each).
- **T-P2-105 (TSIR-JSON fixtures for translate)**: rows 4 and 5's extraction part: 306 machine-h, **45.5 % of translate**.
  This is the largest translate saving any of the four tasks offers.
- **T-P2-106 (front lib SourceFile cache)**: the premise (each program re-parses the standard library in the worker) does
  not hold on TypeScript 7: the library is parsed inside tsgo, and front has no compiler host to cache it in. The
  measurable library cost is row 2's `getSourceFile` share (about 1,090 front machine-h, 18 %; about 58 translate
  machine-h, 8.6 %): `project.ts` pulls every default-library SourceFile across the pipe and then discards it. Removing
  that is a `src` change, outside T-P2-106's touches (`packages/front/test/support/**`).
- **Row 1 (front's static mutants, 94 % of front)** is addressed by **none** of them. Only moving the collection-time
  extractions of 27 test files into tests (or into a per-test-attributed fixture), or a decision on static mutants for
  front, changes it. Both are outside D-15 Decision 13's list and need a decision (see "Findings"). The 94 % is measured
  with `isolate: true`; under the committed `isolate: false` it is unmeasured and may be lower (row 1).

## Per-test and per-file figures

| | translate | front (isolated) |
|---|---:|---:|
| test files in the mutation run | 137 | 114 |
| tests (uninstrumented run) | 2,627 | 7,455 |
| summed test time, uninstrumented | 181 s | 726 s |
| summed hook time | 74 s | 1.2 s |
| summed collect time | 30 s | 55 s |
| per-file fixed cost (collect + setup + hooks): p50 / p90 / max | 418 / 911 / 13,249 ms | 235 / 477 / 18,657 ms |
| dry-run tests (instrumented, Stryker) / net | 2,568 / 420 s | 7,419 / 882 s |
| covering tests per Run plan: p50 / p90 / max | 32 / 628 / 1,545 | 7,419 / 7,419 / 7,419 (the 86 % static plans run every test) |
| covering files per Run plan: p50 / p90 / max | 8 / 106 / 120 | 113 / 113 / 113 |

Where a test worker's time goes (CPU profile of the package's suite):

| share of test-worker time | translate | front |
|---|---:|---:|
| tsgo API (spawn, pipe waits, project load, queries) | 38.3 % | 76.3 % |
| front `src`, inclusive (extraction, including tsgo) | 50.7 % | 95.2 % |
| translate `src`, inclusive | 27.3 % | 0 % |
| tsir `src`, inclusive | 10.9 % | 2.9 % |
| vitest | 3.3 % | 8.3 % |
| GC | 3.3 % | 2.1 % |

One extraction of a one-file fixture (`packages/translate/test/fixtures/lambda`), median of 10 in one process
(`method/tsgo-bench.mjs`, [`raw/tsgo-bench.json`](raw/tsgo-bench.json)): 137 ms in all; project open 30 ms; fetching the
63 default-library SourceFiles 45.4 ms (33 %), all of it discarded; fetching the project's one file 0.1 ms. (An earlier
run, load 9: 121 ms, 27 ms, 43.6 ms.)

## Per-mutant worker cost, measured

Concurrency 1, time between two `onMutantTested` events, against the model's prediction for the same mutant
(`slice` and `complete` in the figures files):

| slice | config | mutants | measured | model (tests + files) | measured / model |
|---|---|---:|---:|---:|---:|
| translate `expr.ts:1226-1249`, `:334` | committed (bail on), all 34 Killed | 34 | 799 s (23.5 s each) | 5,376 s | 0.149 |
| translate `expr.ts:334` | `disableBail` (every covering test runs, as for a survivor) | 9 | 977 s | 1,214 s | 0.805 |
| front `ownership/exact.ts:327`, `lower/call-flows.ts:360` | `disableBail`, isolated | 18 | 171 s | 186 s | 0.922 |

The model holds on complete runs, within 8 to 20 % and from above (it over-counts hooks: a `describe` whose tests are all
filtered out runs no hooks). With bail on, a killed mutant costs about 15 % of its survivor cost in this slice, because it stops at its
first failing test. T-P2-72's 11.5 to 31 s per mutant at concurrency 4 and load 20 to 82 is consistent with this
(23.5 s each here at concurrency 1, load 9 to 16).

## Findings for the orchestrator (not fixed here)

1. **Front's committed mutation run cannot complete a dry run on `main`.** (a) With bail on it stops in 5 minutes: 45
   front tests fail in the instrumented sandbox, most of them reading front's own source text (`lower-panic.test.ts`'s
   T-CHK-13/14/40/47 named kills and census tests, the `tsapi.ts` export scans, front hygiene's self-test), and
   `stryker.config.skip.json` lists only 2 front names. The 45 names are in [`raw/front-dry-run-failures.json`](raw/front-dry-run-failures.json).
   (b) With them running past the failure (`disableBail`), the single `isolate: false` Stryker worker grows past 14 GB
   and runs out of heap: at the default heap the worker died at 5.6 GB RSS; at `--max-old-space-size=16384` it was at
   14.5 GB after 10 minutes and still growing when the run was stopped. That is the per-file coverage-copy growth T-P2-68
   diagnosed in translate. With `isolate: true` the same dry run
   peaks at 2.0 GB and passes. T-P2-103 covers (b); nothing covers (a).
2. **Row 1 needs a decision.** Front's static mutants (94 % of front's cost) come from extraction during collection, a
   test-structure property of 27 front test files ([`raw/collection-extractors.json`](raw/collection-extractors.json)).
   D-15 Decision 13 lists the allowed cost changes; moving those extractions into the tests keeps every assertion
   (nothing is sampled, dropped or weakened), but it is not on the list. The static count should be re-measured under
   front's committed `isolate: false` once T-P2-103 lets that config finish a dry run.
3. **T-P2-106's deliverable does not fit TypeScript 7.0.2.** There is no compiler host and no worker-side lib parse
   (`typescript/unstable/sync` spawns tsgo per `new API()`; `tsapi.ts` `withApi`). The measured library cost is the pipe
   fetch in `packages/front/src/project.ts:395-401`, outside its touches. Re-scope it before it is claimed.
4. **Translate's growth.** The plan grew from 13,383 Run plans (T-P2-70) to 14,497, and the dry run from 994 tests to 2,568.

## Method

Everything runs from the repository root of a worktree at the measured commit, with `TMPDIR=$PWD/.tmp`, one run at a
time. Raw outputs go to a gitignored scratch directory (`.tmp/` of the measuring worktree) and **are not kept**: the
inputs of `analyse.mjs` (`time/`, `cpu/summary.json`, `plan/`, `slice/`, `complete/`, about 25 MB) left with the worktree,
so the committed `figures-*.json` cannot be re-derived from the repository; they can only be re-measured with the commands
below. What is committed is the analysed figures and the small summaries under [`raw/`](raw/). Before the raw data went,
the review re-ran `analyse.mjs` over it and got both `figures-*.json` byte-identical.

```sh
M=.reports/tsl/mutation-cost/method
# 1. per-test and per-file timings of the mutation run's vitest config, uninstrumented (front also with isolation)
TSL_PROFILE_OUT=<raw>/time TSL_STRYKER_PACKAGE=<pkg> [TSL_PROFILE_ISOLATE=1] npx vitest run --config $M/vitest-profile.config.mjs --maxWorkers=4
# 2. the same with one V8 CPU profile per worker, summarised by stack
TSL_PROFILE_CPU=<raw>/cpu/prof TSL_PROFILE_OUT=<raw>/cpu TSL_STRYKER_PACKAGE=<pkg> npx vitest run --config $M/vitest-profile.config.mjs --maxWorkers=4
node $M/cpuprofile-summary.mjs <raw>/cpu/prof > <raw>/cpu/summary.json
# 3. the full-package mutant plan and dry-run timings (stops after the plan)
TSL_PROFILE_OUT=<raw>/plan TSL_PROFILE_PLAN_ONLY=1 TSL_STRYKER_PACKAGE=<pkg> npx stryker run $M/stryker-profile.config.mjs
#    front also: TSL_PROFILE_ISOLATE=1 TSL_PROFILE_DRYRUN_MINUTES=150 TSL_STRYKER_SKIP_FILE=<raw/front-dry-run-failures.json>
# 4. slices at concurrency 1, run to the end (complete: add TSL_PROFILE_DISABLE_BAIL=1)
TSL_PROFILE_OUT=<raw>/slice TSL_STRYKER_CONCURRENCY=1 TSL_STRYKER_MUTATE=<file:lines,…> TSL_STRYKER_PACKAGE=<pkg> npx stryker run $M/stryker-profile.config.mjs
# 5. collection probe: every file collected, no test run, one CPU profile per file
TSL_PROFILE_ISOLATE=1 TSL_PROFILE_CPU=<dir> TSL_PROFILE_OUT=<dir> TSL_STRYKER_PACKAGE=front npx vitest run --config $M/vitest-profile.config.mjs -t zz-no-such-test-zz --passWithNoTests
# 6. figures (step 5's two summaries are committed as raw/<pkg>-collection-cpu-summary.json)
node $M/collection-extractors.mjs > .reports/tsl/mutation-cost/raw/collection-extractors.json
node $M/analyse.mjs translate <raw> > figures-translate.json
node $M/analyse.mjs front <raw> isolate > figures-front.json
node $M/tsgo-bench.mjs packages/translate/test/fixtures/lambda/tsconfig.json 10
```

**The model** (`method/analyse.mjs`). A mutant with a Run plan costs, in one worker: its covering tests' net time
(Stryker's own `netTime`, from the instrumented dry run); for each covering file, the file's fixed cost, paid again per
run: hooks (module duration minus test durations), and under isolation the collect time (the file's module graph), or
without it only the test file's own import; and a per-run constant (the median residual of complete one-file runs).
Covering-test time is split by the CPU profile: per test file when the run isolates (translate: 135 of 136 profiles name
one test file; the unmapped one falls back to the package share), by the package share otherwise (front).

**Where it is an upper bound or approximate.** It sums survivor cost; per-file hooks are counted even when the filter
leaves a `describe` without tests; the CPU shares come from an uninstrumented run and are applied to instrumented
`netTime`; front's absolute figures are for `isolate: true`, which front's committed config does not use (it cannot
finish a dry run, Finding 1); this includes row 1's static count (23,107): isolation can change which code runs at
collection and which inside a test (module-level caches persist across files without it), so the static count under
`isolate: false` is unmeasured and may be lower; front's 45 failing tests are skipped in its plan (they would fail every run).

**Grep-verified counts** (at `acbd5c18`; each count is the command's output):

| count | command |
|---:|---|
| 142 | `find packages/translate/test -name '*.test.ts' \| wc -l` |
| 81 | `grep -rlE 'from "(\.\./)+front/src/\|from "@ts-lean/front' packages/translate/test --include='*.test.ts' \| wc -l` (translate tests referencing front) |
| 79 | `grep -rlE 'from "(\.\./)+front/src/extract\.ts"' packages/translate/test --include='*.test.ts' \| wc -l` (of them, importing the extraction entry point) |
| 47 | `grep -rlE 'support/translate-one(\.ts)?"' packages/translate/test --include='*.test.ts' \| wc -l` (referencing `translate-one`) |
| 114 | `grep -rlE 'from "(\.\./)+front/src/\|from "@ts-lean/front\|support/translate-one(\.ts)?"' packages/translate/test --include='*.test.ts' \| wc -l` (either; 14 reference both) |
| 77 / 46 | the same front / `translate-one` lists intersected with `TSL_STRYKER_PACKAGE=translate npx vitest list --config stryker.config.vitest.mjs --filesOnly` (137 files: the mutation run) |
| 118 | `find packages/front/test -name '*.test.ts' \| wc -l` |
| 96 | `grep -rlE '\bextract(Program\|TypeValid)\b\|extractCached' packages/front/test --include='*.test.ts' \| wc -l` (front tests calling the extraction) |
| 23 | `grep -rlE 'extract-cache' packages/front/test --include='*.test.ts' \| wc -l` (of them, through `support/extract-cache.ts`) |

Measured counterparts: in translate's CPU profile, 74 of 135 test files spend time in tsgo and 75 in front `src`; in the
collection probe (`raw/collection-extractors.json`, threshold ≥ 10 ms of `tsgo-api` time per file), 27 of the 92 front files
it attributes (111 profiles) and 1 of the 91 translate files it attributes (137 profiles; `collection-constructors-annotated`,
89 ms, in an async `describe`) extract while being collected. Below the threshold the probe shows 0 or 1 ms only (19 front
and 5 translate files at 1 ms: one sample of loading `typescript/dist/api` at import; `scale-sweep`, `throws` and
`adapter-json`, for example, extract inside `it`). 30 front files have an async `describe` body; 26 of them are among the
27, and the 27th, `lower-panic.test.ts`, extracts in a top-level loop instead.

## Runs

| run | 1-min load start → end | wall | result |
|---|---|---:|---|
| translate vitest timing (threads, 4 workers) | 19.5 → 12.9 | 81 s | 2,416 passed, 211 skipped |
| translate CPU profile (forks, 4) | 11.8 → 12.5 | 72 s | passed |
| translate plan (Stryker, plan only) | 13.9 → 14.5 | 463 s | 15,159 mutants |
| translate slice, bail on, concurrency 1 | 11.1 → 8.8 | 1,068 s | 34 Killed |
| translate slice, `disableBail`, concurrency 1 | 8.5 → 10.3 | 1,213 s | 9 Killed |
| front vitest timing (threads, 4) | 11.0 → 26.1 | 540 s | 7,453 passed, 2 skipped |
| front CPU profile (forks, 4) | 25.5 → 15.3 | 291 s | passed |
| front vitest timing, isolated (threads, 4) | 7.2 → 6.0 | 288 s | passed |
| front plan, committed config | 10.3 → 14.6 | 320 s | dry run failed (Finding 1a) |
| front dry run, `disableBail`, committed config | 11.1 → 14.6 | 641 s | worker out of heap at 5.6 GB (Finding 1b); stopped |
| front dry run, `disableBail`, 16 GB heap | 13.9 → n/a | about 600 s | stopped at 14.5 GB RSS, growing |
| front dry run, `disableBail`, isolated | 7.9 → 6.9 | 904 s | 45 failing tests listed |
| front plan, isolated, the 45 skipped | 7.2 → 5.8 | 952 s | 26,937 mutants |
| front slice, `disableBail`, isolated, concurrency 1 | 6.2 → 12.0 | 824 s | 7 Killed, 11 Survived (exit 1: the slice score is under the break threshold) |

## Dry-run coverage hand-over (T-P2-141)

> **Measured at:** `main` `3cd05e1b` ("before", unpatched) and branch `tsl/T-P2-141-front-dry-run-coverage-transport`
> `504bba46` ("after", the core patch; `src`, tests and configs identical to `3cd05e1b`), 2026-12-12, Stryker 10.1.1,
> Node 26.13.0, whole-package front enumerations (`scripts/mutation-enumerate.mjs`'s options, reporter and output, with a
> scratch reporter added that records each mutant's covering tests, test filter and hit limit as hashes). Patch and
> re-run rule: [`patches/README.md`](../../../../patches/README.md).

**The cost.** Stryker's test-runner child returned the dry run's result to the parent as one IPC message: one
`JSON.stringify` of the whole result, which node's IPC channel then stringifies again. Measured on `main` with a
temporary `process.send` hook in the child (no file under `node_modules` changed):

| | `main` `3cd05e1b` |
|---|---:|
| dry-run tests / tests with per-test coverage | 7,850 / 5,706 |
| per-test coverage entries (test, mutant) / static entries | 10,384,961 / 26,328 |
| the result message, characters (two-byte: test names outside Latin-1) | 114,321,656 (about 229 MB) |
| of it: `perTest` / `static` / `tests` | 109,448,058 / 295,829 / 4,577,661 |
| the same message after node's IPC re-stringification | 135,330,666 |
| V8's longest string (`buffer.constants.MAX_STRING_LENGTH`) | 536,870,888 |

`main`'s message is 21 % of the longest string V8 can build (25 % after re-stringification). T-P2-121's branch, which adds
about 5.0 million per-test entries, aborted in the stringifier's buffer (`Zone Allocation failed`) after a complete dry
run, so the limit that binds first is the JSON stringifier's buffer, which V8 does not state as a number, not the string
length. Any single string that grows with the coverage would stay at risk.

**The fix.** The patched child writes the coverage to a temp file, one line per test, and the parent rebuilds the same
object. The largest string is now one test's line: 198,716 characters on `main` (0.04 % of V8's longest string), and
267,609 bytes on T-P2-121's code, whose whole spill file is 157,263,392 bytes over 6,103 lines.

**Equivalence (Decision 13).** Before against after, whole-package front plan, 30,532 mutants by `mutantKey`:

- plan kind (all `Run`), static flag (26,328 static) and test filter (4,204 filtered runs, compared as the sorted set
  of test ids): **identical for every mutant**. The enumeration JSON is identical except `tests` (the covering-test
  count) for static mutants.
- covering tests and hit limit: different for 18,185 **static** mutants (one test more covers them in the after run:
  5,707 tests with coverage against 5,706), identical for every non-static mutant. A static mutant runs every test
  whatever its covering tests. These two fields are not stable between two unpatched runs either: a
  second unpatched enumeration at `3cd05e1b` (from a fresh worktree) differs from the first in the covering tests of 34
  mutants, the hit limit of 49 and even the static flag and test filter of 1 (26,327 static against 26,328), with a
  different coverage hash (10,385,101 per-test entries against 10,384,961). Front's dry run itself varies from run to
  run in which test first runs code shared between tests (memoised extractions, under `isolate: false`), so no two runs
  agree exactly on these fields, with or without the patch. That the hand-over itself loses nothing is shown by
  `tests/stryker-coverage-copy.test.ts`: the parent's object equals the runner's, key order included, for 1.6 million
  entries and test names that JSON must escape (U+2028 included, which `readline` would have split). Why the after run
  differs by one whole test (5,707 tests with coverage, adding coverage of about 18,000 static mutants) rather than by
  the 34 mutants of the baseline pair is not established: the three runs started from different vitest results caches
  (none, the before run's, and a failed first attempt's), and that cache orders the test files.

**T-P2-121's code on top of the fix** (its two code commits cherry-picked onto `504bba46`, `cd187c80`/`89ed9be2`):
`node scripts/mutation-enumerate.mjs --package front --json --timing` exits 0. 7,716 tests in 21 min 0 s; 30,532
mutants, 15,558 static (15,472 hybrid, 86 only-static), against 26,328 static on `main`; summed covering-test time
24,439,157 s (6,789 machine-h) against 36,318,224 s (10,088 machine-h) on `main`. The 1-minute load was 8 to 27 during
the run.
