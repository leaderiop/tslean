---
id: T-P2-64
title: "front mutation gate per D-16: front-core attestation ≥ 80, guard census 100 %, front-rest advisory"
phase: P2
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P2-16, T-P2-94, T-P2-96, T-P2-100, T-P2-101, T-P2-102, T-P2-109, T-P2-120, T-P2-121, T-P2-124, T-P2-132, T-P2-133, T-P2-134, T-P2-135, T-P2-146, T-P2-147, T-P2-150, T-P2-151, T-P2-152, T-P2-153, T-P2-154, T-P2-155, T-P2-156, T-P2-159, T-P2-160, T-P2-162]
human_gate: null
touches:
  - ".reports/tsl/mutation-audit/front-d16.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-64 — front mutation gate per D-16: front-core attestation ≥ 80, guard census 100 %, front-rest advisory

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Re-specified 2026-12-14** by [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (Transition), which amends [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) decisions 1, 11 and 12 for `@ts-lean/front` only. Re-scoped 2026-12-02 by the owner-delegated agent panel (wf_50afc3f3-c64), record D-15.
> **Found by:** T-P2-16 (wf19-impl-T-P2-16, 2026-12-01). **Owner decision (2026-12-01):** T-P2-16 lands the gate mechanics; the ≥ 80 acceptance moves to T-P2-63 (tsir), T-P2-64 (front) and T-P2-65 (translate). The 80 threshold stays.

## Goal

Front's part of merge-gate 45 holds at one attested commit C, as D-16 decision 2 defines it:

- **front-core** (binding): a verified **scoped audit attestation**, strict full-denominator ≥ 80, whose manifest records `scope = front-core`, whose recorded scope equals `.plan/mutation-scope.json#front-core` at C, and whose merged key set equals the enumeration at C restricted to that scope.
- **front refusal-guard census** (binding, KPI-GATES P2 row 11): 100 % of the selected guard mutants at C detected or listed in the committed equivalence register (T-P2-155).
- **front-rest** (advisory): measured by the runner in idle slots only, reported as "front-rest: N at `<sha>` (advisory, D-16)"; it never gates this task, a merge, an exit or a release.

## Why (measured)

T-P2-64's census (handoff log, 2026-12-12) projected about 7,194 machine-h for one full front attestation at the committed config; after T-P2-121 the area projections still came to about 960 machine-h of queued area work, with `types.ts`, `lower/expr.ts` and `lower/module.ts` the most expensive. D-16 keeps the verifier guarantee on the code that produces admission verdicts and analysis summaries (front-core), covers every TSL-E emission guard in all of front with the census, and leaves lowering-only code (front-rest) to its other backstops (Lean type-checking, TSIR goldens and determinism, DRT TSL-S3, §7 and §9 mutations).

## Read first

- [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) in full; D-15 decisions 1, 3, 9, 10, 13.
- T-P2-154 (`.plan/mutation-scope.json`, verifier scope enforcement, step 67 exit packages), T-P2-155 (guard census), T-P2-156 (runner job spool).
- This task's 2026-12-12 handoff entry (the census table and the area list).

## Instructions

1. Do not start Stryker or `mutation-enumerate.mjs` (D-16 decision 3): attestations, the census and front-rest surveys are runner work. Wait until T-P2-154, T-P2-155, T-P2-156 and the front-core area tasks in depends_on are `done`.
2. Pick C: a commit of `main` at which the runner has published a front-core scoped audit attestation (Phases A, B and C) and a guard-census record. Verify the attestation with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation` and check that its manifest scope equals `git show C:.plan/mutation-scope.json` `front-core`.
3. Write `.reports/tsl/mutation-audit/front-d16.md`: C; the front-core attestation (commit, input hash, scope, standard and strict score, report sha256); the census record (selected mutants, detected, registered equivalents, TSL-E sites with zero selected mutants = 0); and the census table of this task's 2026-12-12 handoff entry, kept, with a column marking each file front-core or front-rest, and for front-rest a section headed **advisory (D-16)** listing the last measured per-area scores with dates (seeded from this task's 2026-12-14 handoff entry, updated from runner front-rest surveys if any exist at C).
4. If the strict front-core score is below 80, or the census is below 100 %, stop and report (§10) naming the files and mutants; kills go through front-core area tasks (filed under the §5 lock), not through this task. More than 2 % registered equivalents in front (front-core counted as front) stops for an owner decision (D-15 decision 10).

## Acceptance criteria

- [ ] (1) a verified scoped audit attestation of front-core, strict full-denominator ≥ 80, whose scope equals `.plan/mutation-scope.json#front-core` at C — `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation` names C, the input hash, the scope, the score and the report sha256
- [ ] (2) a 100 % guard-census record at the same C (T-P2-155): selected, detected and registered-equivalent counts, and no TSL-E site with zero selected mutants
- [ ] (3) `.reports/tsl/mutation-audit/front-d16.md` keeps the census table, labels front-rest **advisory (D-16)**, and lists the last measured per-area front-rest scores with their commits and dates, including T-P2-123's 235 NoCoverage mutants of `lower/expr.ts` as an advisory note
- [ ] (4) `git diff main...HEAD -- 'stryker.config.*'` is empty (threshold 80, `mutate` set and skip list unchanged)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Changing the gate, its threshold or the front-core / front-rest lists (T-P2-154; moving a file needs a panel decision, D-16 promotion trigger).
- Writing kill tests (front-core area tasks); running Stryker (the runner, D-16 decision 3).
- Other packages (T-P2-63 tsir, T-P2-69 translate).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed on the owner decision that unblocks T-P2-16 (land the mechanics; the ≥ 80 acceptance moves here, per package).

### 2026-12-02 · orchestrator · re-scoped (agent panel)
- Decision: owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15. Step 0 is the T-P2-94 census plus the T-P2-102 profile; then per-file area tasks, worst first, each accepted on a cold narrowed run at strict full-denominator ≥ 80. No `ignoreStatic` for the authoritative score; the iterate profile is allowed inside areas. Package acceptance is an audit-profile attestation ≥ 80 in the ledger. Step 3 amended: equivalents count as undetected unless in the T-P2-109 committed register; handoff-only equivalence never adjusts a score.
- depends_on += T-P2-94, T-P2-96, T-P2-100, T-P2-101, T-P2-102, T-P2-109 (the census, the cost profile and the register for step 0 and the areas; the ledger, audit profile and runner for the package acceptance).

### 2026-12-12T09:10Z · wf49-impl-T-P2-64 · in-progress → blocked
- Did: instruction 0 (census) and instruction 1 (filing). No test, `src` or Stryker config file changed; the branch diff is this task file only.
- **Census (instruction 0).** `TSL_STRYKER_SKIP_FILE=$PWD/.tmp/skip45.json node scripts/mutation-enumerate.mjs --package front --json --timing > .tmp/census-front.json` at `main` c641b568 (this branch's base then), started at 1-minute load 1.8, ended at about 27 → exit 0. The dry run passed: 7,762 tests in 22 min 51 s (net 1,320,854 ms, overhead 50,275 ms). Plan: `tsl-mutation-plan/1`, `ignoreStatic: false`, 29,257 mutants in 39 files (`index.ts` has none), sha256 `ebe1be7a6c0b43d2b38f6b09a23fd51f34d7ed4cc786aa08895e10118231733c` (`.tmp/census-front.json` in this worktree, gitignored, 14.7 MB). **Deviation:** the committed config cannot pass front's dry run. T-P2-102 Finding 1a found 45 front tests failing in the instrumented sandbox, against 2 front names in `stryker.config.skip.json`; T-P2-103 left that half open, and nothing filed it. So the census passed T-P2-102's list (`.reports/tsl/mutation-cost/raw/front-dry-run-failures.json`, byte-identical copy) through `TSL_STRYKER_SKIP_FILE`. With those 45 names the dry run is green at c641b568. Filed as T-P2-120.
- Census table: per file, counts from the enumerator. "Static" = hybrid + only-static. The covering-test time is the plan's summed `netTime` of each Run plan: the survivor upper bound, because front runs without `ignoreStatic`, so every static mutant runs all 7,762 tests. The projection applies T-P2-99's k = 0.78 (`.reports/tsl/mutation-pilot/README.md`). T-P2-102's cost profile is beside it: rows 1 and 6 to 9, which give front 6,034 machine-h, measured at `acbd5c18` with `isolate: true` and 26,937 mutants.

| file | mutants | static | hybrid | only-static | non-static | NoCoverage | covering-test time, survivor bound (machine-h) | Phase A projection ×0.78 (machine-h) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `types.ts` | 4696 | 4208 | 4148 | 60 | 488 | 0 | 1545.4 | 1205.4 |
| `lower/expr.ts` | 3834 | 3458 | 3412 | 46 | 376 | 0 | 1269.2 | 990.0 |
| `lower/module-init.ts` | 2105 | 1848 | 1843 | 5 | 257 | 0 | 678.7 | 529.4 |
| `lower/module.ts` | 2090 | 1904 | 1865 | 39 | 186 | 0 | 698.7 | 545.0 |
| `adapters/effect.ts` | 1823 | 1519 | 1519 | 0 | 304 | 0 | 557.3 | 434.7 |
| `ownership/exact.ts` | 1681 | 1314 | 1311 | 3 | 367 | 0 | 483.2 | 376.9 |
| `lower/call-flows.ts` | 1668 | 1501 | 1501 | 0 | 167 | 0 | 551.0 | 429.7 |
| `lower/stmt.ts` | 1413 | 1181 | 1135 | 46 | 232 | 0 | 433.4 | 338.0 |
| `ownership/local.ts` | 1409 | 1230 | 1230 | 0 | 179 | 0 | 453.0 | 353.3 |
| `specs.ts` | 1030 | 605 | 605 | 0 | 425 | 0 | 222.1 | 173.2 |
| `mono.ts` | 947 | 814 | 808 | 6 | 133 | 0 | 298.8 | 233.0 |
| `tsapi.ts` | 868 | 796 | 796 | 0 | 72 | 0 | 292.1 | 227.8 |
| `ownership/params.ts` | 609 | 388 | 388 | 0 | 221 | 0 | 144.2 | 112.4 |
| `adapters/async.ts` | 570 | 548 | 548 | 0 | 22 | 0 | 201.1 | 156.8 |
| `value-sources.ts` | 400 | 364 | 364 | 0 | 36 | 0 | 133.5 | 104.2 |
| `ownership/external.ts` | 374 | 266 | 266 | 0 | 108 | 0 | 97.7 | 76.2 |
| `effects.ts` | 368 | 342 | 342 | 0 | 26 | 0 | 125.6 | 98.0 |
| `lower/unknown-uses.ts` | 344 | 326 | 314 | 12 | 18 | 0 | 119.6 | 93.3 |
| `project.ts` | 297 | 178 | 178 | 0 | 119 | 0 | 65.5 | 51.1 |
| `lower/receiver-mutation.ts` | 270 | 269 | 269 | 0 | 1 | 0 | 98.7 | 77.0 |
| `lower/literal-text.ts` | 258 | 235 | 235 | 0 | 23 | 0 | 86.2 | 67.3 |
| `extract.ts` | 249 | 199 | 199 | 0 | 50 | 0 | 73.2 | 57.1 |
| `ownership/captures.ts` | 244 | 144 | 134 | 10 | 100 | 0 | 52.8 | 41.2 |
| `tsir-scope.ts` | 204 | 165 | 165 | 0 | 39 | 0 | 60.5 | 47.2 |
| `origin.ts` | 198 | 182 | 182 | 0 | 16 | 0 | 66.8 | 52.1 |
| `throws.ts` | 197 | 166 | 166 | 0 | 31 | 0 | 60.9 | 47.5 |
| `lower/context.ts` | 178 | 168 | 162 | 6 | 10 | 0 | 61.6 | 48.1 |
| `trust.ts` | 151 | 150 | 150 | 0 | 1 | 0 | 55.0 | 42.9 |
| `lower/gen.ts` | 146 | 125 | 125 | 0 | 21 | 0 | 45.9 | 35.8 |
| `ownership/integrate.ts` | 135 | 119 | 119 | 0 | 16 | 0 | 43.7 | 34.1 |
| `registry/index.ts` | 118 | 86 | 86 | 0 | 32 | 0 | 31.6 | 24.6 |
| `literal-range.ts` | 85 | 80 | 80 | 0 | 5 | 0 | 29.4 | 22.9 |
| `registry/effect.ts` | 77 | 75 | 75 | 0 | 2 | 0 | 27.5 | 21.5 |
| `ownership/identity.ts` | 72 | 72 | 72 | 0 | 0 | 0 | 26.4 | 20.6 |
| `span.ts` | 71 | 47 | 47 | 0 | 24 | 0 | 17.2 | 13.5 |
| `ownership/realm.ts` | 29 | 12 | 12 | 0 | 17 | 0 | 4.4 | 3.4 |
| `nesting.ts` | 23 | 22 | 22 | 0 | 1 | 0 | 8.1 | 6.3 |
| `write.ts` | 16 | 0 | 0 | 0 | 16 | 0 | 0.0 | 0.0 |
| `diagnostics.ts` | 10 | 8 | 8 | 0 | 2 | 0 | 2.9 | 2.3 |
| **front (39 files)** | **29257** | **25114** | **24881** | **233** | **4143** | **0** | **9223** | **7194** |

- Compared with T-P2-102: the mutant count grew from 26,937 to 29,257. The static share is **85.8 %** (25,114) under the committed `isolate: false` (T-P2-103). T-P2-102 measured 86 % with `isolate: true` and called the `isolate: false` figure "unmeasured, may be lower": it is not lower. Per-mutant cost is also higher: the dry run's net is 1,321 s, against 882 s. No mutant is NoCoverage, so no file has a score bound below 100 % from coverage alone. **No front mutation run has ever completed**, so no per-file score exists. Every file is unmeasured, and every file group therefore gets an area.
- **Areas (instruction 1), filed on `main` in badb5b2d** (`plan(tasks)`, §5 lock, both trackers regenerated, `--check-trackers` → exit 0). "Worst first" cannot be ordered by score, because none exists. I ordered the areas by mutant count, largest first (that is also the survivor mass and the cost):

| task | area | files | mutants | static | only-static | Phase A projection ×0.78 (machine-h) |
|---|---|---|---:|---:|---:|---:|
| T-P2-122 | types | `types.ts` | 4696 | 4208 | 60 | 1205 |
| T-P2-123 | expr | `lower/expr.ts` | 3834 | 3458 | 46 | 990 |
| T-P2-124 | module-init | `lower/module-init.ts` | 2105 | 1848 | 5 | 529 |
| T-P2-125 | module-lower | `lower/module.ts` | 2090 | 1904 | 39 | 545 |
| T-P2-126 | adapters-effect | `adapters/effect.ts`, `registry/effect.ts`, `registry/index.ts` | 2018 | 1680 | 0 | 481 |
| T-P2-127 | mono-tsapi | `mono.ts`, `tsapi.ts` | 1815 | 1610 | 6 | 461 |
| T-P2-128 | stmt | `lower/stmt.ts`, `lower/context.ts`, `lower/gen.ts` | 1737 | 1474 | 52 | 422 |
| T-P2-129 | project-misc | `value-sources.ts`, `project.ts`, `extract.ts`, `tsir-scope.ts`, `origin.ts`, `trust.ts`, `literal-range.ts`, `span.ts`, `nesting.ts`, `write.ts`, `diagnostics.ts` | 1704 | 1395 | 0 | 400 |
| T-P2-130 | ownership-exact | `ownership/exact.ts` | 1681 | 1314 | 3 | 377 |
| T-P2-131 | call-flows | `lower/call-flows.ts` | 1668 | 1501 | 0 | 430 |
| T-P2-132 | specs-effects | `specs.ts`, `effects.ts`, `throws.ts` | 1595 | 1113 | 0 | 319 |
| T-P2-133 | ownership-params | `ownership/params.ts`, `ownership/external.ts`, `ownership/captures.ts`, `ownership/integrate.ts`, `ownership/identity.ts`, `ownership/realm.ts` | 1463 | 1001 | 10 | 288 |
| T-P2-134 | lower-uses | `adapters/async.ts`, `lower/unknown-uses.ts`, `lower/receiver-mutation.ts`, `lower/literal-text.ts` | 1442 | 1378 | 12 | 394 |
| T-P2-135 | ownership-local | `ownership/local.ts` | 1409 | 1230 | 0 | 353 |

- Each area gets a cold run narrowed to the area at its own head, with a strict full-denominator score ≥ 80, and its kills go in new `packages/front/test/mutation-<area>*.test.ts` files (D-15 Decision 1). Every area depends on T-P2-95, T-P2-109, T-P2-120 and T-P2-121. Each area's step 1 re-projects the cost from a narrowed enumeration, and stops under §10 if the projection is still above about 100 machine-h.
- **Why the areas cannot run now (blocking finding).** One front area costs 288 to 1,205 machine-h as the committed config stands. That is 3 to 12 wall-days of the whole machine at concurrency 4, before any test is written. One front attestation costs about 7,190 machine-h, about 75 wall-days at one runner slot. The cause is T-P2-102 row 1: front test files extract while vitest collects them, so the lowering code is covered outside any test, and Stryker makes those mutants static. T-P2-102 Finding 2 and T-P2-99 instruction 4 judged moving those extractions into the tests to be outside D-15 Decision 13's list, and sent it to the owner with **H-16** (open). Filed as **T-P2-121**, gated `human_gate: H-16`. **Recommendation for the orchestrator/panel (not decided here):** Decision 13 reads "only the changes the profile justifies", and T-P2-102 row 1 is the profile justifying this change. The change keeps every assertion, and it is gated on identical mutant statuses. A superseding decision, or an H-16 resolution, that admits it would lift the gate with a plan commit (`human_gate: null`). Without it, front cannot reach an attestation on this machine.
- `depends_on` += T-P2-120, T-P2-121, T-P2-122..135 (in the same plan commit on `main`, so main and this branch agree). Set `blocked` per instruction 1. **Unblocking condition:** T-P2-120, T-P2-121 and T-P2-122..135 are `done`; then the T-P2-101 runner attests front under the audit profile, and check-step 66 verifies it. For the areas to become eligible (§3.4), `main` must show this task `blocked`. The areas' `mutation-<area>*` globs overlap this task's `mutation-*.test.ts`. `main` still says `claimed`, because §11.9 keeps own-task status edits on the branch. The orchestrator flips it with a §5 status commit, or keeps the areas off the schedule until then.
- Acceptance:
  - [x] census recorded, and an area filed for every file group → table above; badb5b2d; `node scripts/check-plan.mjs` → 672 tasks valid
  - [ ] attestation ≥ 80 → not started: blocked on T-P2-120, T-P2-121 (H-16) and T-P2-122..135. `node scripts/mutation-runner.mjs status` → "front: no attestation"
  - [ ] `npx vitest run packages/front` → not run: no front file changed on this branch
  - [ ] `git diff main...HEAD -- 'stryker.config.*'` → empty (0 bytes); left unticked until review
  - [ ] `pnpm check` → deferred to §9 step 5
- Gates: `node scripts/check-plan.mjs` on the branch → exit 0 (stale-tracker warning only, by design on a branch). `git diff --stat main...HEAD` → this task file only. No Stryker run, mutation or test was started beyond the one enumeration. §14: the enumeration started at load 1.8 with no other Stryker run on the machine (`pgrep` count 0).

### 2026-12-15 · orchestrator · claimed → todo (re-specified per D-16 and released)
- The entry above is copied verbatim from the branch `tsl/T-P2-64-stryker-score-front` (commit a8fd04297), where wf49-impl-T-P2-64 set the task `blocked`; `main` still said `claimed`. That agent has no live session; this commit releases the claim (`owner: null`, `claimed_at: null`), because the task cannot proceed before T-P2-154, T-P2-155 and T-P2-156 land. The branch carries no non-plan diff (`git diff main...tsl/T-P2-64-stryker-score-front -- . ':!.plan' ':!.tasks'` → empty); the next agent starts fresh from `main`.
- Re-specified per the [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) Transition: retitled; acceptance is (1) a verified scoped front-core audit attestation strict ≥ 80 whose scope equals `.plan/mutation-scope.json#front-core` at C, (2) a 100 % guard-census record at the same C, (3) the census table kept with front-rest labelled advisory and its last per-area scores dated, (4) an empty `stryker.config*` diff. depends_on: removed T-P2-122, T-P2-123, T-P2-128, T-P2-145, T-P2-148, T-P2-149 (front-rest; dropped or test-only landings); added T-P2-154, T-P2-155, T-P2-156.
- `touches` narrowed from `packages/front/test/mutation-*.test.ts` and `packages/front/test/fixtures/mutation-*/**` to the one file this task writes, `.reports/tsl/mutation-audit/front-d16.md`. The old globs covered every area task's touches and raised the §3 rule 4 active-overlap warning in `check-plan` whenever this task and an area were both active; kill tests belong to the area tasks.
- Last measured per-area scores (seed for acceptance (3); progress evidence only, not package claims):
  - front-rest (advisory, D-16): `lower/stmt.ts` + `lower/context.ts` + `lower/gen.ts` (T-P2-128, done) strict **84.49** (1,465/1,734) at `2a84416c0`, 2026-12-14. `lower/expr.ts` (T-P2-123, dropped): no run; enumeration at `8f008a501`, 2026-12-13: 4,063 mutants, **235 NoCoverage** (strict ceiling 94.2 %), about 243 machine-h projected (advisory note). `mono.ts` (T-P2-148): test-only landing in progress, no score on `main` yet. `types.ts` (T-P2-122), `lower/module.ts` (T-P2-125, T-P2-145), `tsapi.ts` (T-P2-149): dropped, never measured. Every other front-rest file: never measured.
  - front-core (binding, for context): `specs.ts` + `effects.ts` + `throws.ts` (T-P2-132, done) strict **83.49** (1,365/1,635) at `7cd99c952`, 2026-12-14; the six `ownership/` files of T-P2-133 (done) strict **80.45** (1,177/1,463) at `ecd927cf6`, 2026-12-14; `registry/effect.ts` + `registry/index.ts` (T-P2-147, done) strict **97.98** (194/198) at `d963fbceb`, 2026-12-14. Open front-core areas: T-P2-124, T-P2-134, T-P2-135, T-P2-146, T-P2-150, T-P2-151, T-P2-152, T-P2-153.

### 2026-12-16 · orchestrator (plan-editor-d20) · todo → todo (depends_on += T-P2-159, T-P2-160; cost updated, binding unchanged)
- [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) (owner-delegated agent panel, 2026-12-16): no change in binding (front-core strict ≥ 80 at C, 100 % census, front-rest advisory). `depends_on` gains T-P2-159 (runner calibration and in-run budget, critical path) and T-P2-160 (per-test cost; D-20 decision 3: it must merge before the front-core attestation). T-P2-161 is optional and not a dependency.
- Calibrated cost (replaces D-16's "about 400 to 800 machine-h"): one front-core attestation per coalesced exit set (netTime about 1,520 h, σ about 0.10 after kill work) is about 340 worker-h calibrated, about 120 to 200 with T-P2-160 and T-P2-161; 1.3 to 4 wall days depending on concurrency. About 3 exit sets with D-16 coalescing.
- Area tasks may now be accepted by hand-verified kills (D-20 decision 5), labelled progress evidence; this task's cold attestation at C stays the binding claim, and a shortfall there follows step 67 rule (a).

### 2026-12-16 · wf89-impl-T-P2-155 · depends_on + T-P2-162
- The front refusal-guard census record (100 %) and its kills moved from T-P2-155 to [T-P2-162](T-P2-162-front-guard-census-record.md) (T-P2-155 reviewer F4); this task now depends on it.

- **2026-12-25, orchestrator note (not a claim).** `stryker.config.skip.json` lists 28 `named kills: …` titles of `packages/front/test/lower-panic.test.ts`; the test file defines 123 rows. The rows were added since T-P2-120 listed those that read front's own source text. Before the first run after D-21, check which of the unlisted rows fail under instrumentation, and prefer one rule for the family to one entry per row: each entry repeats a source line, so a rewrite of the line makes it stale (red sentinel of 4284993a1).
