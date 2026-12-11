# Static and hybrid mutant pilot: audit Phases B and C, and the audit-cycle projection (T-P2-99)

> **Evidence for:** D-15 Decisions 8 and 12 (the audit profile's Phases B and C; the staleness bound), T-P2-100 (audit
> profile), T-P2-108 (staleness bound and exit binding) and owner gate **H-16**.
> **Measured at:** branch `tsl/T-P2-99-mutation-static-hybrid-pilot`, `src`, tests and Stryker configs identical to `main`
> 8dcbb31b, 2026-12-11, on the shared 32-core, 62 GB machine. Stryker 10.1.1 with the T-P2-103 vitest-runner patch,
> vitest 5.0.1, TypeScript 7.0.2, Node 26.13.0. Every run at the committed concurrency 4, `timeoutMS` 30,000, with no
> other Stryker run on the machine at its start and the 1-minute load below 24 (each run's load is in its row).
> **Figures:** [`runs.json`](runs.json) (one row per run), [`reversals.json`](reversals.json),
> [`counts-translate.json`](counts-translate.json) (translate's mutant classes per file), [`plan-model.json`](plan-model.json)
> (the iterate plan's modelled net time per file), [`projection.json`](projection.json). All canonical JSON, produced by
> the scripts in [`method/`](method/) from raw outputs that stay in the measuring worktree's `.tmp/` (the full Stryker
> reports are not kept here, D-15 Decision 6).

## Result in one paragraph

A Phase B (only-static) translate mutant costs **372 worker-seconds** (93 s of wall time at concurrency 4; 463 CPU-seconds), because it runs the whole
suite with a full reload. 215 of `lean-tokens.ts`'s 224 only-static mutants **survive** the whole suite. A Phase C (hybrid
re-confirmation) mutant costs **150 worker-seconds** on a uniform translate sample and 31 on the cheapest file
(`scope.ts`). Phase C reversed **one** Phase A kill: `scope.ts:114:49-114:68 ConditionalExpression "true"`. Phase A credited it to a
determinism test that compares a collection-time result with an in-test result; under static activation no test of
Stryker's in-process set fails. The repository's Lean-compiling tests, which that set skips by design, do kill it. The
same reversal showed up in two independent run pairs. A full audit cycle of tsir, front and translate at one runner slot is about **4,960 machine-hours**:
**52 wall-days** at load up to 32 and **113 wall-days** at load 70 (central). Front is **89 %** of it. The cycle does not fit the
7-day staleness target at any load from 20 to 70, even on the low bracket (23 to 51 wall-days). Translate alone takes 5.4
to 11.9 wall-days (central). This is the H-16 input: see "For H-16".

## Measurement table

Phase A = the iterate profile (`ignoreStatic` on). Phases B and C run with `ignoreStatic` off, so every static or hybrid mutant runs **all**
tests with static activation and a full environment reload (`mutant-test-planner.js` `planMutant`). Every run is
`scripts/mutation-ledger.mjs` `seededRerun(seed, R)` at full translate scope (30 files, 15,348 mutants instrumented, no
`TSL_STRYKER_MUTATE`): exactly R executed in every run (0 extra, 0 missing).

"Mutant phase" is the time after the dry run. Worker-s = mutant-phase wall × 4 (one worker is one test-runner slot). CPU is
the cgroup CPU of the whole process tree (Stryker, runners, vitest, tsgo), sampled every 30 s.

| Run | Phase | Mutants (R) | Statuses | Wall: total / dry run / mutant phase | CPU: total / mutant phase | Per mutant: wall / worker / CPU | 1-min load min / median / max |
|---|---|---:|---|---|---|---|---|
| `phaseB-lean-tokens`: every only-static mutant of `lean-tokens.ts` | B | 224 | 9 Killed, **215 Survived** | 21,342 s / 482 s / 20,857 s (5 h 48 min) | 104,094 s / 103,620 s ¹ | **93.1 s / 372.4 s / 462.6 s** | 4.4 / 9.6 / 26.7 |
| `phaseA-scope`: every mutant of `scope.ts` | A | 83 | 81 Killed, 2 Survived | 779 s / 413 s / 362 s | 1,650 s / 1,184 s | 4.4 s / 17.5 s / 14.3 s | 2.9 / 6.9 / 8.8 |
| `phaseC-scope`: every hybrid of `scope.ts` that `phaseA-scope` reported Killed or Timeout | C | 78 | 77 Killed, **1 Survived (reversal)** | 1,005 s / 400 s / 602 s | 2,652 s / 2,170 s | **7.7 s / 30.9 s / 27.8 s** | 1.8 / 4.5 / 11.3 |
| `phaseA-sample`: 120 translate mutants drawn uniformly from the 14,686 iterate Run plans ² | A | 120 | 110 Killed, 6 Survived, 4 NoCoverage | 1,481 s / 412 s / 1,066 s | 5,516 s / 5,051 s | 8.9 s / 35.5 s / 42.1 s | 3.4 / 7.6 / 12.0 |
| `phaseC-sample`: every hybrid of the sample that `phaseA-sample` reported Killed or Timeout | C | 60 | 59 Killed, **1 Survived (the same reversal)** | 2,674 s / 425 s / 2,246 s | 10,882 s / 10,372 s | **37.4 s / 149.7 s / 172.9 s** | 4.7 / 9.4 / 25.5 |

¹ The Phase B CPU sampler was attached after its dry run. Its dry-run CPU (474 s) is the median of the four sampled dry runs (464 to 511 s), and `runs.json` marks it `cpuDryRunEstimated`.
² The first 120 keys by `sha256("T-P2-99" + key)`: 62 hybrid, 54 runtime-only, 4 uncovered, from 24 files, 28 of them in `expr.ts` and 22 in `model-run.ts`.

Fixed cost per phase run (setup and a dry run of 2,947 tests at concurrency 1): 400 to 482 s of wall time and 464 to 511 CPU-s.

What the rows show:

- **Phase B is a whole-suite run per mutant.** A survivor completes all 2,619 runnable tests. The 9 kills came late too:
  they completed 342 to 2,600 tests first. So the per-mutant cost is close to the survivor cost whatever the outcome,
  which matches the T-P2-68/70 figure of about 5.5 min per static mutant (6.2 worker-min here).
- **`lean-tokens.ts` is 96 % survivors under Phase B.** The file is the generated `LEAN_IDENT_TOKENS` set (224 strings). A
  mutant that empties one string survives unless a test escapes that exact keyword. The killing tests checked `let`, `match`,
  `at`, `def`, `do`, `end`, `from` and `fun`, and the empty-set mutant. Under the strict full-denominator score these 224 were
  already undetected (Ignored). Phase B confirms that 215 of them are survivors of Stryker's in-process test set. That is
  input for T-P2-69 and T-P2-114: translate's audit score carries them, and the file's `--check` generator test (the
  only test that notices an emptied keyword such as `"then"`) is not a Stryker test.
- **Phase C is cheap when it kills early.** A killed hybrid stops at its first failing test: on `scope.ts` that was a median
  of 4 completed tests, on the sample a median of 138 (range 1 to 2,323). The one survivor ran the whole suite.
  Vitest reorders files after a failure, so the cost of a kill depends on where the killing test runs.
- **Phase A per mutant** on the uniform sample is 35.5 worker-s, 0.316 of Stryker's modelled survivor cost for the same
  mutants (`plan-model.json`). On `scope.ts` it is 17.5 worker-s (ratio 0.070).

## Phase A kills reversed by Phase C

| Mutant key | Phase A (iterate) | Phase C (full activation) | Seen in |
|---|---|---|---|
| `packages/translate/src/scope.ts:114:49-114:68 ConditionalExpression "true"` | Killed, by `backward-mode.test.ts` "backward mode: which functions, and what is emitted > is deterministic" (`expected { …(6) } to deeply equal { …(6) }`) | **Survived**, 2,357 tests completed, none failed | `phaseA-scope` → `phaseC-scope`, and again `phaseA-sample` → `phaseC-sample` (the sample drew this key independently) |

**What the mutant does.** Line 114 builds a backward-mode function's post-state type: for each mutated parameter id it
looks the parameter up with `fn.params.find((p) => String(p.id) === id)` and translates its type. The mutant replaces
the predicate `String(p.id) === id` with `true`, so `find` always returns the **first** parameter, and every mutated
parameter's post-state type becomes the first parameter's type. The output changes only for a function with a mutated
parameter that is not first and whose type differs from the first parameter's. (Line 115, which parenthesises a
component that contains a space, is untouched.)

**Why Phase A killed it.** The killing test, "is deterministic", compares a translation computed at collection time
(`const translation = translate([MODULE])`, module scope of `backward-mode.test.ts`) with one computed inside the test.
Under runtime activation (Phase A) the mutant is active only inside the test, so the in-test translation carries the
wrong post-state type and the collection-time one does not. The two differ and the test fails. That is the cross-file
effect T-P2-103 described for `type-decls.ts`: the test does not check the post-state type, it only notices that the two
translations disagree.

**Why Phase C does not.** Under static activation both translations are mutated, so they agree. No other test of
Stryker's in-process set checks the post-state type of a non-first mutated parameter whose type differs from the first
one's, so 2,357 tests completed and none failed.

**It is not a survivor of the repository's suite.** Applied statically by hand, with the whole `packages/translate`
suite run normally, it fails four Lean-compiling tests of `backward-mode.test.ts` ("rows 1-4 and 8 …", "post-state on
the throw path …", "rows 23-27 and 28 …" and "rows 30 and 32 (review): mutated parameters not first and not adjacent
…") and the `oracle-post-state.test.ts` suite (its Lean build fails). Stryker's in-process set does not run them: the
mutation config (`stryker.config.vitest.mjs`, header) excludes the spawning test files and runs the Lean-probe-only
files with `TSL_LEAN_PROBE=skip`, which reports every Lean-compiling test as skipped. With `TSL_LEAN_PROBE=skip` the same
mutated `backward-mode.test.ts` passes (27 passed, 5 skipped). So the mutant survives only Stryker's in-process test
set, which by design reports Lean-only kills as survivors. Phase A's kill was right about the mutant but for the wrong
reason, and Phase C, restricted to that set, cannot confirm it.

**Rate.** Over 137 distinct Phase C targets (78 + 60 − 1 shared), this is 1 reversal (0.7 %). Applied to translate's
7,362 projected Phase C targets, that would be about 50 reversals: Phase A kills that the in-process set cannot confirm
under static activation. They are not mutants that no repository test detects; this one is killed by the Lean-compiling
tests. The sample is small and this is an order of magnitude only.

## Translate's mutant classes (at 8dcbb31b)

From the plan capture ([`counts-translate.json`](counts-translate.json)). hybrid = static and covered by tests at runtime;
only-static = static with no runtime coverage.

| | Mutants | Static | Hybrid | Only-static | Runtime-only | Uncovered |
|---|---:|---:|---:|---:|---:|---:|
| translate (30 files) | 15,348 | 8,237 | 7,575 | 662 | 6,995 | 116 |

The iterate plan holds 14,686 Run plans (the 662 only-static ones are Ignored). Their modelled survivor cost (the
summed duration of each plan's covering tests) is 542 machine-h. Under iterate, the 7,575 hybrids run only their
covering tests with runtime activation: Phase C re-runs the detected ones.

**Choice of the Phase C file.** `scope.ts` has the highest hybrid share of any translate file: 80 of its 83 mutants
(96 %). `shapes.ts` (94 %), `oracle.ts` (93 %) and `backward-mode.ts` (91 %) come next. It is also small enough for a
complete Phase A and Phase C in one sitting. A file's Phase C cost depends on where its killing tests run, so one file
is not a basis for the package. The uniform sample (`phaseA-sample`, `phaseC-sample`) adds that basis, at the cost of
two more runs.

## Projection: one full audit cycle at one runner slot

From [`projection.json`](projection.json) (`method/project.mjs`). One runner slot is one Stryker run at concurrency 4.
Machine-h = worker-hours. Wall-days include each phase run's fixed setup and dry run.

| Package · phase | Mutants run | Basis | Machine-h (central) | Bracket | Wall-days at load ≤ 32 / 40 / 50 / 60 / 70 (central) |
|---|---:|---|---:|---|---|
| translate · A | 14,686 | sample, 35.5 worker-s each | 144.8 | 71.4 (scope.ts rate) to 171.4 (model ratio) | 1.51 / 1.89 / 2.36 / 2.84 / 3.31 |
| translate · B | 662 | lean-tokens.ts, 372.4 worker-s each | 68.5 | (close to the full-suite cost, so an upper-side figure) | 0.72 / 0.90 / 1.12 / 1.35 / 1.57 |
| translate · C | 7,362 (7,575 hybrids × 0.97 detected in Phase A) | sample, 149.7 worker-s each | 306.1 | 63.2 (scope.ts rate) to 761.6 (every target runs the whole suite) | 3.19 / 3.99 / 4.99 / 5.99 / 6.99 |
| **translate, cycle** | | | **519.4** | 203.1 to 974.9 | **5.43 / 6.78 / 8.48 / 10.17 / 11.87** |
| tsir (one full run; B and C empty) | 8,098 | T-P2-111's cold run, 51 min 34 s | 3.4 | | 0.04 / 0.04 / 0.06 / 0.07 / 0.08 |
| front (one full run; B and C empty) | 26,955 (23,125 static) | static mutant = front dry-run net 882 s × k; k = 0.78 (translate Phase B) | **4,439** | 2,026 (k = 0.36, translate Phase C sample) | **46.25 / 57.82 / 72.27 / 86.73 / 101.18** |
| **cycle, all three** | | | **4,961.9** | low 2,232.4 · high 5,417.3 | **51.72 / 64.65 / 80.81 / 96.97 / 113.13** |

Low bracket: 23.28 / 29.11 / 36.38 / 43.66 / 50.93 wall-days. High: 56.46 / 70.58 / 88.22 / 105.86 / 123.51. CPU-hours
differ from machine-hours by the measured CPU per worker-second: 1.15 to 1.24 on the three long runs and 0.82 to 0.90 on
the two short `scope.ts` runs. The extra CPU comes from tsgo and the Stryker parent. The central cycle is about 6,100
CPU-h (`projection.json` per phase; tsir has no CPU measurement and is left out of that sum).

**Assumptions** (also in `projection.json`):

1. The profile table is the committed one (`IGNORE_STATIC = [translate]`). tsir and front run without `ignoreStatic`, so
   their iterate run already activates every static and hybrid mutant fully. Their Phases B and C are empty, and the cycle
   for each is one full run. If T-P2-100 gives them an iterate run with `ignoreStatic`, their cycle becomes A + B + C, and
   for front that costs at least as much as the single run.
2. Translate counts are measured at 8dcbb31b. tsir comes from T-P2-111's complete cold run (8,098 mutants, concurrency 4,
   load 26 to 45). Front's counts come from T-P2-103's plan (26,955 mutants, 23,125 static) and its dry-run net from
   T-P2-102 (882 s).
3. **Front is modelled, not measured.** No complete front mutation run exists. Before T-P2-103 the committed config
   could not finish a dry run, and 45 sandbox-failing tests still need the skip file (T-P2-102 Finding 1(a)). A static
   front mutant runs every front test. Its cost is taken as the front dry-run net (882 s) × k, with k the translate
   ratio of measured static per-mutant worker-s to dry-run net: 0.78 for Phase B (survivor-like) and 0.36 for the
   Phase C sample (kills early). T-P2-103 saw none of 80 static `literal-range.ts` mutants finish within 10 minutes at
   load 45, which supports the high k.
4. Translate Phase B uses the `lean-tokens.ts` cost for all 662 only-static mutants. Phase C uses 97 % of the 7,575
   hybrids as targets: 138 of the 142 hybrids in the two Phase A runs were detected.
5. **Load.** Wall time scales by f(L) = max(1, L / 32) at 1-minute load L, which is a fair CPU share once 32 cores are
   oversubscribed. The pilot ran at load 2 to 27 (medians 4.5 to 9.6), where f = 1, so the figures at 40 to 70 are
   modelled. The model leaves out memory pressure, I/O, and timeouts caused by load. Those timeouts count as undetected
   until they are re-confirmed (D-15 Decision 9), which adds re-runs this table does not include.
6. One slot runs everything in sequence: nothing is sampled, dropped or skipped (D-15 Decision 13). k slots in parallel
   divide wall time by k at best, but each slot adds about 5 busy cores and raises L.

## For H-16

- **Can the audit cycle run on this machine?** It can run, but it cannot meet the 7-day staleness target. At one slot it
  takes 52 to 113 wall-days (central) and 23 to 51 wall-days even on the low bracket, at loads 20 to 70.
- **Front is 89 % of the cycle.** 23,125 static front mutants each run the whole front suite. No cost fix in T-P2-103..106
  addresses this: T-P2-102 row 1 said so, and T-P2-105 and T-P2-106 are dropped. Front alone needs 21 to 101 wall-days.
- **Translate alone fits the 7-day target only at load ≤ 40** (central 5.4 to 6.8 days). It misses at load 50 to 70
  (8.5 to 11.9 days) and on the high bracket (10 to 22 days). **tsir** takes about an hour.
- **What would fit.** Four parallel slots on a dedicated host with enough cores (about 20 busy cores, load ≤ 32) bring
  the central cycle to about 13 wall-days, which is still over 7. Meeting 7 days needs about 8 slots of dedicated capacity,
  or a front cost change outside D-15 Decision 13's list (T-P2-102 Finding 2: moving the 27 front files' collection-time
  extractions into tests). Otherwise the frozen-input exit procedure applies. This is the owner's choice (H-16). No phase
  is dropped, and nothing is sampled for an attestation.

## Method

From the repository root of a worktree at the measured commit, `TMPDIR=$PWD/.tmp`, one run at a time, each started
only while `pgrep` showed no other Stryker run and the 1-minute load was below 24.

```sh
M=.reports/tsl/mutation-pilot/method
# 1. plan captures at full translate scope (plan only, nothing runs): coverage for the seed, and the iterate model
TSL_PILOT_IGNORE_STATIC=0 TSL_STRYKER_PACKAGE=translate node $M/capture.mjs .tmp/pilot/capture.json
TSL_PILOT_IGNORE_STATIC=1 TSL_STRYKER_PACKAGE=translate node $M/capture.mjs .tmp/pilot/capture-iterate.json
# 2. the cost-only seed and the class counts
node $M/build-seed.mjs .tmp/pilot/capture.json .tmp/pilot/seed.json .tmp/pilot/counts.json
# 3. (check) a seeded capture shows exactly R would run: 224 Run plans, all in R, 15,124 reused
TSL_PILOT_IGNORE_STATIC=0 TSL_STRYKER_PACKAGE=translate node $M/capture.mjs .tmp/pilot/probe-B.json <seed minus R>
# 4. each phase: seededRerun(seed, R) in its own systemd --user scope (cgroup CPU), R as a JSON list of mutant keys
bash $M/run-scoped.sh phaseB-lean-tokens .tmp/pilot/seed.json .tmp/pilot/R-phaseB.json 0 .tmp/pilot/runs
bash $M/run-scoped.sh phaseA-scope       .tmp/pilot/seed.json .tmp/pilot/R-phaseA.json 1 .tmp/pilot/runs
bash $M/run-scoped.sh phaseC-scope       .tmp/pilot/seed.json .tmp/pilot/R-phaseC.json 0 .tmp/pilot/runs   # R = phaseA-scope's detected hybrids
bash $M/run-scoped.sh phaseA-sample      .tmp/pilot/seed.json .tmp/pilot/R-phaseA-sample.json 1 .tmp/pilot/runs
bash $M/run-scoped.sh phaseC-sample      .tmp/pilot/seed.json .tmp/pilot/R-phaseC-sample.json 0 .tmp/pilot/runs
# 5. figures
node $M/plan-model.mjs .tmp/pilot/capture-iterate.json .tmp/pilot/plan-model.json phaseA-scope=.tmp/pilot/R-phaseA.json phaseA-sample=.tmp/pilot/R-phaseA-sample.json
node $M/analyse.mjs .tmp/pilot <out>        # runs.json, reversals.json, counts-translate.json
cp .tmp/pilot/plan-model.json <out>/ && node $M/project.mjs <out>   # projection.json
```

- **The seeded primitive and the seed.** D-15 Decision 4's primitive needs a seed: a report at C holding every
  non-target mutant, so that only R executes. No Phase A report of the whole of translate exists at C. Making one is a
  full iterate run, about 145 machine-h by this pilot's own figure. The pilot therefore seeds a **cost-only** report built
  from the plan capture at C (`build-seed.mjs`). Every mutant with runtime coverage gets the status "Killed" by its first
  covering test, and every mutant without runtime coverage gets "Survived" with no covering test. Those are exactly the
  results Stryker's incremental differ reuses at an unchanged commit (`incremental-differ.js` `mutantCanBeReused`).
  These statuses are synthetic and are never cited. Only the fresh results of R are, and every run executed exactly R.
  The seeded run keeps everything that makes the cost real: full-scope instrumentation of all 15,348 mutants, the full
  dry run, and the ledger worker. **This is not attestation evidence**: a cost-only seed fails `verify` by design.
- **`ignoreStatic` per phase** comes from `method/stryker-pilot.config.mjs`, which spreads the committed
  `stryker.config.mjs` and sets only `ignoreStatic` (`TSL_PILOT_IGNORE_STATIC`). No `stryker.config.*` and no
  `packages/*/src` file changed.
- **CPU.** `/usr/bin/time` misses descendants whose parent exits without reaping them: it reported 4 s of CPU for a
  7-minute dry run. Each phase therefore runs in its own `systemd-run --user --scope`, and the CPU is read from the scope's
  cgroup `cpu.stat`.
- **Process naming.** Each run's top process is named `exec stryker run T-P2-99 <id>` (`exec -a`), so the §14 count
  `pgrep -fc 'exec stryker run'` sees it. The ledger worker underneath it does not carry that string.
- **Determinism.** `analyse.mjs`, `plan-model.mjs` and `project.mjs` were each run twice over the same raw files. All
  five JSON outputs were byte-identical. Wall and CPU figures are clock readings of the measured runs, recorded once.
