---
id: T-P2-102
title: "Mutation cost profile for translate and front: per-test duration, per-file setup cost, per-mutant worker overhead"
phase: P2
lane: process
status: done
owner: wf38-impl-T-P2-102
claimed_at: 2026-12-03T01:21:16Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - ".reports/tsl/mutation-cost/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-102 — Mutation cost profile

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 13 ("profile first").

## Goal

A ranked table of the dominant cost sources of a mutation run of translate and front, from enumerator and dry-run data, so that every cost fix (T-P2-103..106) is justified by a measurement.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4. D-15 cuts cost only at the root, never by sampling, dropping or weakening tests, and only where a profile justifies it. The audit-cycle projection (T-P2-99) and the staleness bound (T-P2-108) also use these figures.

## Read first

- D-15 Decision 13; T-P2-68/70/72 handoffs; `stryker.config.mjs`, `stryker.config.vitest.mjs`; `packages/translate/test/support/translate-one.ts`, `packages/front/test/support/extract-cache.ts`.

## Deliverables

- `.reports/tsl/mutation-cost/README.md`: the ranked table (cost source, measured share, method), plus raw figures as canonical JSON beside it.

## Instructions

1. Measure per-test duration across covering sets (dry-run per-test timings), per-file setup cost (front extraction, TypeScript program creation, vitest isolation), and per-mutant worker overhead, for translate and front.
2. Grep-verify the number of test files referencing front (extraction) and `translate-one`; record the commands.
3. Rank the sources; say which of T-P2-103..106 each would address. Run nothing that changes `src`, tests or configs.

## Acceptance criteria

- [x] a ranked table of dominant cost sources at `.reports/tsl/mutation-cost/README.md`
- [x] grep-verified counts of the test files referencing front or `translate-one`, with the commands
- [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test'` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Any fix (T-P2-103..106).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-102"; record D-15.

### 2026-12-03T04:05Z · wf38-impl-T-P2-102 · in-progress → review
- Did: measured the mutation cost of translate and front at `acbd5c18` and wrote `.reports/tsl/mutation-cost/README.md`
  (the ranked table: cost source, machine-hours, measured share, method, which of T-P2-103..106 addresses it), the canonical
  figures `figures-translate.json` / `figures-front.json`, the evidence under `raw/`, and the measurement scripts under
  `method/` (a Stryker reporter plugin on `onDryRunCompleted` / `onMutationTestingPlanReady` / `onMutantTested`, wrapper
  configs that import the committed `stryker.config.mjs` / `stryker.config.vitest.mjs` unchanged, a vitest timing reporter,
  a V8 CPU-profile summariser, a tsgo micro-benchmark, and the analysis). Runs: vitest timing and CPU profiles of each
  package's mutation suite; a full-package plan per package; concurrency-1 slices (translate bail-on 34 mutants,
  translate `disableBail` 9, front `disableBail` 18); a collection probe per package. Loads, walls and results are in the
  README's "Runs".
- Headline (survivor upper bound): translate 672 machine-h: front extraction inside covering tests and hooks 306 h
  (45.5 %, T-P2-105), translate/tsir code 304 h (45 %; two `name-capture` corpus tests alone 48 %), isolation re-import
  30 h (4.5 %, T-P2-103), per-run constant about 0. Front 6,034 machine-h: 93.8 % is 23,107 static mutants each running
  all 7,419 tests, caused by extraction at collection time in 46 of 111 test files (addressed by none of T-P2-103..106);
  tsgo IPC is 66.6 % of front's covering-test time, and 18 % is `project.ts` fetching default-library SourceFiles over the
  pipe only to discard them. The model matches complete runs within 8 to 20 % (from above).
- Acceptance:
  - ranked table: `.reports/tsl/mutation-cost/README.md` "The ranked table" (10 rows, two packages) → present
  - grep-verified counts: README "Grep-verified counts", 9 commands with outputs (translate: 142 test files, 81 reference
    front, 79 import `front/src/extract.ts`, 47 reference `translate-one`, 114 either, 77 / 46 of the 137 mutation-run files;
    front: 118 test files, 96 call the extraction, 23 through `extract-cache.ts`) → re-run, same counts
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test' | wc -c` → 0
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the diff touches only `.reports/tsl/mutation-cost/**`
    and this task file)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok");
  `node scripts/check-extract-callers.mjs` → 0 (1281 files, 8 allowlisted; `method/tsgo-bench.mjs` imports only the typed
  door `extractTypeValid`); `node scripts/check-plan.mjs` → 0 (636 valid; stale-tracker warning, by design on a branch).
  Generators: none can change (no TSIR, corpus, digest or census input in the diff). Affected vitest files: none.
- Pre-review gate: no `packages/<pkg>/` in the diff, so no package suite applies; check-steps run one module each with
  `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`: `10-plan-lint`, `13-idiom-freeze`, `65-mutation`,
  `85-extract-callers` → each "all steps passed". 71–76 do not apply (no refusal, TSIR, translator or Lean input).
- Determinism: `analyse.mjs` and `cpuprofile-summary.mjs` re-run over the same raw data → byte-identical to the committed
  `figures-*.json` and `raw/*-cpu-summary.json` (analyse's output is already canonical).
- Implementer mutations (the method scripts are not tested code; each mutant re-run over the raw data and compared with
  the committed file):
  - M1 isolation default inverted → killed (translate figures)
  - M2 per-run constant over all complete rows instead of the one-file rows → killed (translate); front equivalent (every
    front complete row has one covering file)
  - M3 per-file extraction share ignored → killed (translate)
  - M4 hook time not clamped at 0 → survived, equivalent on both datasets: no module's duration is below its tests' sum
  - M5 an unfiltered (static) plan runs no test instead of all → killed (front)
  - M6 isolated collect not charged per file → killed (translate)
  - M7 tsgo-api bucket removed → killed (front CPU summary)
  - M8 per-file attribution also for profiles naming several test files → survived, equivalent: the one unmapped
    translate profile names no test file
  - M9 inclusive front flag dropped → killed (front CPU summary)
  - Not mutated: the reporter plugin (needs a Stryker run per mutant); its output is checked by consistency instead
    (front: 23,107 unfiltered plans = the static count; translate: 14,497 Run + 662 Ignored = 15,159 instrumented mutants).
- `git diff --stat main...HEAD`: 18 files, all under `.reports/tsl/mutation-cost/**` plus this task file; tracker diff
  empty.
- Deviations (each keeps the Goal and D-15; for the reviewer):
  1. **Front was measured with `isolate: true`**, through a method-only vitest config (`method/stryker-profile.vitest.mjs`,
     selected by `TSL_PROFILE_ISOLATE=1`), not front's committed `isolate: false`. The committed front run cannot finish a
     dry run on `main` (README Finding 1): the worker died at 5.6 GB at the default heap, and at a 16 GB heap it reached
     14.5 GB in 10 min and was still growing (I stopped it). Isolation changes how often module graphs load (row 6, which
     is labelled), not coverage or per-test times.
  2. **45 front tests skipped in front's plan** through the config's own `TSL_STRYKER_SKIP_FILE`: they fail the
     instrumented dry run on `main` (list in `raw/front-dry-run-failures.json`, collected in one `disableBail` dry run).
  3. **Measurement scripts committed under `.reports/tsl/mutation-cost/method/`** (inside touches), so the figures can be
     reproduced; they are not gates and nothing in `pnpm check` reads them. `TSL_PROFILE_DRYRUN_MINUTES` (dry-run timeout)
     and `TSL_PROFILE_DISABLE_BAIL` exist only in the measurement wrapper; the committed configs are untouched.
- Open, for the orchestrator (not filed: 2 and 3 need a D-15 / panel decision, 1 is a defect for a new task):
  1. Front's committed mutation run is broken on `main`: 45 tests fail in the instrumented sandbox (`stryker.config.skip.json`
     lists 2 front names), and with them past the failure the shared worker runs out of heap (T-P2-103's mechanism).
  2. Front's row 1 (94 % of front): collection-time extraction makes 86 % of front mutants static; moving it into tests
     keeps every assertion but is not on D-15 Decision 13's list.
  3. T-P2-106 as written (compiler-host lib cache) does not fit TypeScript 7.0.2; the measured lib cost is in
     `packages/front/src/project.ts:395-401` (`src`, outside its touches). Re-scope before claiming.
  4. Translate without `ignoreStatic` would add about 954 machine-h (8,176 static mutants × all 2,568 tests): input to T-P2-99.

### 2026-12-03T04:10Z · wf38-rev-T-P2-102 · review → in-progress (changes requested)
- Reviewed `e2c00d9e` (base `acbd5c18`; main at `8bc33769`, not rebased: outcome is not approve).
- §9.1 diff: 18 files, all under `.reports/tsl/mutation-cost/**` plus this task file; tracker diff empty
  (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → nothing); no §7 exception.
- Acceptance re-run:
  - ranked table present (10 rows) → ok; row totals re-added: translate 304+246+93+30+0.13 = 673 ≈ 672, front
    5,662+357+8+6.5+0.43 = 6,034 → consistent
  - the 9 grep commands re-run → 142 / 81 / 79 / 47 / 114 / 118 / 96 / 23, identical; `support/translate-one.ts` does not
    import front (checked), so the translate split is sound
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test' | wc -c` → 0
  - `pnpm check` → not run (outcome is not approve)
- Independent probes:
  - figures reproduced: `node method/analyse.mjs translate .tmp/prof/translate` and `... front .tmp/prof/front isolate`
    (the implementer's raw data, read-only) → byte-identical to both committed `figures-*.json`
  - plan raw data recounted: front 26,937 Run plans = 23,107 `static, tests=null` + 3,830 filtered; translate 15,159 =
    662 EarlyResult + 7,514 static-with-filter + 6,983 → matches the README
  - `method/tsgo-bench.mjs` on `lambda` (n=10, load ~10) → 63 lib files, lib fetch 40.3 ms of 123 ms (33 %), matches
    `raw/tsgo-bench.json` (45.4 / 136.6)
  - deviation 1 evidence: `fr-failures-oom/log` has Stryker's "Child process … ran out of memory" (RSS 5.6 GB, run then
    SIGTERMed, exit 143) → supports the claim; deviation 2: `raw/front-dry-run-failures.json` (45) = the skip file used
    in the plan run; `project.ts:395-401` and T-P2-106's touches checked → Finding 3 holds
  - reviewer mutations of `analyse.mjs` (copies, compared with the committed figures): setup time dropped → killed
    (both); per-file extraction fallback → 0 → killed (both); missing-file fixed cost → hooks only → killed (both);
    quantile floor → ceil → survived on both datasets (equivalent on these data: no reported p50/p90/max changes)
  - collection probe recount (`raw/front-collection-cpu-summary.json`, `raw/translate-collection-cpu-summary.json`,
    `perFile[*].tsgoApiMs`): see finding 1
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-extract-callers.mjs`
  → ok (1281, 8 allowlisted); `node scripts/check-plan.mjs` → 636 valid (stale-tracker warning, by design on a branch);
  `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 13-idiom-freeze|14-determinism|85-extract-callers` → each passed.
- baseline-only: n/a (no full gate).
- Findings (fix, then back to review):
  - [ ] 1. **The collection-time extraction count is wrong: 27 front files, not 46; 1 translate file, not 6.** The count
    takes every file whose collection CPU profile has any `tsgo-api` time. 19 of the 46 front files (`adapter-json`,
    `scale-sweep`, `throws`, `origin`, `front-hygiene`, … ) and 5 of the 6 translate files show `tsgoApiMs: 1`: one
    sample of loading `typescript/dist/api` at import, not an extraction (`scale-sweep`, `throws`, `adapter-json`
    extract inside `it`, verifiable in their source). The files that do extract while collected show 108 to 7,956 ms
    (front: 27, the largest `lower-panic` 7,956, `receiver-mutation` 2,563, `panic-survivors` 1,749; translate:
    `collection-constructors-annotated` 89 ms). Fix README row 1 ("Cause: 46 of 111 …") and the "Measured counterparts"
    sentence (line 180) with a stated threshold (e.g. `tsgoApiMs` ≥ 10 ms, or front `src` inclusive time of an
    extraction), list the files (or commit the list in `raw/`), and note that not all of them use the
    `describe(…, async)` form (e.g. `lower-panic.test.ts` awaits its `run()` helper outside any test; 30 front files
    have an async `describe` body). The static count (23,107) is measured from the plan and stays; only the cause
    count and the remedy's size change. Correct the handoff headline too.
  - [ ] 2. **Row 1's static figure is for `isolate: true`; say so and do not claim isolation leaves coverage unchanged.**
    README deviation text and `method/stryker-profile.vitest.mjs:5` assert isolation changes "not which tests cover which
    mutant". Under `isolate: false` module-level caches (`support/extract-cache.ts`'s `extractCached`, the
    `cached ??=` memos) persist across files in one worker, so whether lowering code runs at collection (static) or
    inside an earlier file's test (per-test) can differ: the static count under the committed config is unmeasured and
    may be lower. State it as an assumption/unmeasured in row 1 and in "Where it is an upper bound or approximate",
    and in the comment.
  - [ ] 3. (minor) README "Method" says raw outputs live in a gitignored scratch directory: after the worktree is removed
    the committed figures cannot be re-derived. Either say where the raw data went (and that it is not kept), or commit
    the analyse inputs (`time/`, `cpu/summary.json`, `plan/`, `slice/`, `complete/`: about 25 MB, of which `tr-plan/plan.json`
    13 MB) if the owner wants them; your call, record which.

### 2026-12-03T04:14Z · wf38-impl-T-P2-102 · in-progress → review
- Did (the three review findings):
  1. **Collection-time extraction count corrected: 27 front files (not 46), 1 translate file (not 6).** New method script
     `method/collection-extractors.mjs` derives the list from the committed collection summaries with a stated threshold
     (≥ 10 ms of `tsgo-api` per file; below it the probe shows only 0 or 1 ms, one sample of loading `typescript/dist/api`
     at import), committed as `raw/collection-extractors.json`: front 27 of the 92 files the probe attributes (111
     profiles), 108 to 7,956 ms (`lower-panic` 7,956, `receiver-mutation` 2,563, `panic-survivors` 1,749); 19 front files
     at 1 ms listed as below threshold; translate 1 of 91 (`collection-constructors-annotated`, 89 ms), 5 at 1 ms. 26 of
     the 27 front files have a `describe(…, async)` body; `lower-panic.test.ts` extracts in a top-level loop awaiting
     `run()`; 30 front files have an async `describe` (`git grep -lE 'describe(\.\w+)*\(.*async' acbd5c18 --
     'packages/front/test/**.test.ts' | wc -l` → 30). Fixed in README row 1, "Measured counterparts", "What the table
     says" (Row 1 bullet) and Finding 2. The 23,107 static mutants are unchanged (measured from the plan).
     **Corrected headline:** front 6,034 machine-h: 93.8 % is 23,107 static mutants each running all 7,419 tests (measured
     with `isolate: true`), caused by extraction at collection time in **27** front test files (addressed by none of
     T-P2-103..106). The rest of the earlier headline stands.
  2. **Isolation caveat:** row 1, "Where it is an upper bound or approximate", the Row 1 bullet, Finding 2 and the
     comment in `method/stryker-profile.vitest.mjs` now say the static count is for `isolate: true` and is unmeasured
     (may be lower) under the committed `isolate: false`, because module-level caches persist across files in one
     worker; the claim that isolation leaves coverage unchanged is removed. This also corrects my deviation 1 above
     ("not coverage" was unsupported).
  3. **Raw data: not kept** (my call). README "Method" now says the `analyse.mjs` inputs (about 25 MB) live in the
     measuring worktree's gitignored `.tmp/` and leave with it, so the figures can only be re-measured, not re-derived;
     the committed evidence is the figures and the `raw/` summaries, and the review reproduced both figures files
     byte-identical before removal. Reason: 25 MB of machine- and load-specific timings in git history for a one-off
     profile; the method scripts make the measurement repeatable.
- Acceptance: unchanged from the previous entry (ranked table present; grep counts unchanged; `git diff main...HEAD --
  'stryker.config.*' 'packages/*/src' 'packages/*/test' | wc -c` → 0); `pnpm check` exits 0 → deferred to §9 step 5.
- Determinism: `node .reports/tsl/mutation-cost/method/collection-extractors.mjs | cmp - .reports/tsl/mutation-cost/raw/collection-extractors.json` → identical.
- Implementer mutations of `collection-extractors.mjs` (each output compared with the committed JSON): N1 threshold 10 → 1
  → killed; N2 threshold × 100 → killed; N3 async-describe test inverted → killed; N4 below-threshold list keeps zeros →
  killed; N5 sort by `tsgoApiMs` dropped → killed.
- Cheap gates (load 10.5): `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-extract-callers.mjs` → ok (1282,
  8 allowlisted); `node scripts/check-plan.mjs` → 636 valid (stale-tracker warning, by design on a branch);
  `pnpm typecheck:packages` → 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` `10-plan-lint`, `13-idiom-freeze`,
  `14-determinism`, `65-mutation`, `85-extract-callers`, `90-report-claims` → each "all steps passed". No package suite
  applies (no `packages/` in the diff).
- Diff: still only `.reports/tsl/mutation-cost/**` and this task file; tracker untouched.

### 2026-12-03T04:30Z · wf38-rev-T-P2-102 · review (approved, train)
- Re-reviewed `50c24ba7` (the fixes of the 2026-12-03T04:10Z findings), then rebased onto `main` `8bc33769` (clean; head
  `4cde0979` before this entry). Not a solo exception: the diff is only `.reports/tsl/mutation-cost/**` and this task file
  (no §7 (a)/(b) path), priority normal, not an exit task.
- §9.1 diff: `git diff --name-only main...HEAD` → this task file plus `.reports/tsl/mutation-cost/**` (21 files, all inside
  touches); tracker diff (`-- .plan/TRACKER.md .tasks/TRACKER.md`) → empty. The untracked `.lake/.lake/` is not committed.
- Findings re-checked:
  - [x] 1. `node .reports/tsl/mutation-cost/method/collection-extractors.mjs | cmp - raw/collection-extractors.json` →
    identical (also after the rebase; front/translate tests unchanged `acbd5c18..main`). Recount from the committed
    collection summaries: front tsgo-api per file is 0 (46 files), 1 (19), then 108..7,956 (27): a clean gap, so the
    10 ms threshold is not arbitrary; translate 1 ×5 then 89 (1 file). 26 of 27 `asyncDescribe`, the exception
    `lower-panic.test.ts` (top-level `for … await run(…)` at line 436, verified in source); `git grep -lE
    'describe(\.\w+)*\(.*async' acbd5c18 -- 'packages/front/test/**.test.ts' | wc -l` → 30. README row 1, Row 1 bullet,
    Finding 2 and "Measured counterparts" say 27 / 1; no stale "46 of 111" or "6 of 137" left (grep).
  - [x] 2. Row 1, "Where it is an upper bound or approximate", Row 1 bullet, Finding 2 and the comment in
    `method/stryker-profile.vitest.mjs` state the static count is for `isolate: true` and unmeasured (may be lower) under
    `isolate: false`; the "not which tests cover which mutant" claim is gone (grep).
  - [x] 3. README "Method" states the raw inputs are not kept and the figures can only be re-measured; reason in the
    implementer handoff. Accepted: the figures were reproduced byte-identical by the first review, and the method is
    committed.
- Acceptance re-run: ranked table present; `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test'
  | wc -c` → 0; grep counts unchanged since the first review (inputs unchanged). `pnpm check` exits 0 → the merge train's
  full gate (§9.1), not run here.
- Reviewer mutations of `collection-extractors.mjs` (output compared with the committed JSON): threshold 10 → 50 → killed;
  10 → 100 → killed; below-threshold `> 0` → `>= 0` → killed; sort order inverted → killed; `>=` → `>` survived
  (equivalent on these data: no file at exactly 10 ms); async regex without `(\.\w+)*` survived (equivalent on these
  data: no extracting file uses `describe.each`/`.skip` with an async body).
- Pre-merge gate (rebased tree, load 8.6): no `packages/<pkg>/` in the diff, so no package suite applies; `TSL_PARTIAL_OK=1
  node scripts/run-check.mjs --step` `10-plan-lint`, `13-idiom-freeze`, `14-determinism`, `65-mutation`,
  `85-extract-callers`, `90-report-claims` → each "all steps passed".
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-extract-callers.mjs`
  → ok (1285, 8 allowlisted); `node scripts/check-plan.mjs` → 642 valid (stale-tracker warning, by design on a branch).
  Generators: none applies (no regenerated artifact in touches; R4: nothing to regenerate).
- baseline-only: n/a (full gate is the train's).
- Verdict: approved (train)
train: ready

### 2026-12-03T04:55Z · wf38-train-2 · review → done
- Train wf38-train-2 (PROTOCOL §9.1): carried T-P2-102 alone; cherry-picked cleanly onto `main` 17fc573b in a detached
  worktree; R4: nothing to regenerate (no regenerated artifact in touches).
- full gate: train wf38-train-2, `pnpm check` → exit 0 ("run-check: all steps passed"); vitest 3 failed | 14622 passed
  (14625), 1 failed | 424 passed files, the 3 failures being the KNOWN-FAILURE `evaluate-decision.differential` tests;
  baseline-only: yes. Load at start 2.37, at end 4.81. `main` did not move during the gate.
- Ticks "`pnpm check` exits 0". Status done.
