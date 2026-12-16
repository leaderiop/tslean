---
id: T-P2-124
title: "Front mutation area module-init (D-16 front-core): lower/module-init.ts reaches a strict full-denominator score ≥ 80 on a cold narrowed runner survey"
phase: P2
lane: front
status: claimed
owner: wf81-impl-T-P2-124
claimed_at: 2026-12-15T15:24Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121, T-P2-156]
human_gate: null
touches:
  - "packages/front/test/mutation-module-init*.test.ts"
  - "packages/front/test/fixtures/mutation-module-init*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-124 — Front mutation area `module-init`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.
> **Rescoped by [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (2026-12-14):** front-core area (binding). Its run is a runner **survey job** (T-P2-156), never an agent-started Stryker run; acceptance is progress evidence, the claim is T-P2-64's scoped front-core attestation.

## Goal

The area `packages/front/src/lower/module-init.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **2105 mutants, 1848 static** (1843 hybrid, 5 only-static), 257 non-static, 0 NoCoverage. Per file: `lower/module-init.ts` 2105 (1848 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 679 machine-h (survivor bound), about **529 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

Re-measured at `c98b4621` on 2026-12-13, after T-P2-121 (handoff log): **2,105 mutants, 81 static, 215 with no covering test** (10.2 % of the denominator, so the strict ceiling is 89.8 % until tests reach them); summed covering-test time 234.7 machine-h, about **183 machine-h** for one cold run at k = 0.78.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-module-init*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-module-init*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Request a **survey job** on the runner's spool (T-P2-156; D-16 decision 3; PROTOCOL §14): profile `iterate`, cold and non-incremental, mutate scope `packages/front/src/lower/module-init.ts`, at the branch head commit, stop line about **250 machine-h** (raised from 100 by D-16's Transition: the area is a single file, which cannot be split further, D-15 Findings; the 2026-12-13 projection is about 183 machine-h). The runner first enumerates at the head narrowed to the scope and projects the cost from covering-test time; above the stop line it publishes a projection record and does not run, and this task stops and reports (§10). No agent starts `stryker run` or `mutation-enumerate.mjs` (D-16). **Interim, only until T-P2-156 lands:** the orchestrator may start this task's run as the single interim agent-run PROTOCOL §14 allows (front-core only; `pgrep -fc "exec stryker run"` + `pgrep -fc "mutation-(ledger|enumerate)\.mjs --worker"` below 2; 1-minute load ≤ 24), with `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/module-init.ts --json --timing` (same stop line) and then `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/lower/module-init.ts npx stryker run stryker.config.mjs` (cold: `TSL_STRYKER_INCREMENTAL` unset, no `incremental.json`; detached with nohup, an exit file and repeated foreground `timeout 540` polls).
2. Take the survey report from `mutation-ledger` (marked non-attestation; cite the job and its sha256) or, for the interim run, copy the JSON report to `.tmp/` in the worktree and record its sha256.
3. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals step 1's enumeration.
4. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
5. If the strict score is below 80, kill survivors in the new files above (assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in or adapter table is killed by a test that reads that row's observable effect; spawn no process; check each kill by applying the mutant alone and restoring the source, and list it as `mutation -> killing test`), then request one more survey at the new head and repeat steps 2 to 4. The 215 uncovered mutants need tests that reach them before 80 is reachable (ceiling 89.8 %).

## Acceptance criteria

- [ ] the final **cold, non-incremental** runner survey (or the §14 interim run, instruction 1) at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the survey job (or the command), the standard and the strict score, the Killed/Survived/NoCoverage/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and its sha256
- [ ] every kill added by this task is verified by hand-applying the mutant alone and running the targeted vitest file, and is listed in the handoff as `mutation -> killing test`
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
- Filed by T-P2-64 instruction 1 from its census (area 3 of 14, by mutant count).

### 2026-12-13T17:22Z · wf73-impl-T-P2-124 · claimed → in-progress → blocked (instruction 1: projected cost above 100 machine-h, §10)
- Claim: plan commit `dc73e749` on `main` (§5 lock, script in this agent's private scratch dir). `check-plan` warned of an active touch overlap with T-P2-64 (`mutation-*` ⊇ `mutation-module-init*`): by design, T-P2-64 filed this task as a narrower part of its own globs, depends on it, is `blocked` on its branch (`a8fd0429`) and its branch changes no file under those globs (`git diff --name-only main...tsl/T-P2-64-stryker-score-front` → its task file only). T-P2-125 (same wave) was claimed under the same warning. Recorded as a deviation for the orchestrator.
- Worktree `../tsl-T-P2-124`, branch `tsl/T-P2-124-front-mutation-area-module-init` from `dc73e749`; `pnpm install --offline --frozen-lockfile` (Stryker patches applied from `patches/`); `.lake` copied, no `.lake/.lake`.
- **Instruction 1 (enumeration and cost projection), head `c98b4621`:** `TMPDIR=$PWD/.tmp node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/module-init.ts --json --timing` → exit 0 (started at load 4.9 with 1 Stryker run and 1 enumerate worker on the machine; the dry run ran at load 14 to 22): dry run 7,154 tests in 15 min 44 s (net 940.6 s). Output `.tmp/enum.json` (gitignored, sha256 `847b46330baa988e3c1e0c869b785bd387a8ab8bc49023530a83490794799df4`).
  - **2,105 mutants, 81 static (81 hybrid, 0 only-static)** (census: 1,848 static; T-P2-121 removed 1,767 of them). All 2,105 plan `Run`. Static mutants: the module-level tables (lines 97 to 123: `MUTATING_NAMES`, `FRESH_NAMES`, `ELEMENT_READS`, `CONTAINER_READS`, `STATIC_OWNERS`, `PRIMITIVE`) and `GLOBAL_OBJECTS` (line 1314); front runs without `ignoreStatic`, so each runs all 7,154 tests (940.6 s each, 21.2 machine-h together).
  - Covering tests per mutant: median 259, p90 1,365, max 1,623; 1,809 covered non-static mutants sum 967,765 test runs. **215 non-static mutants have no covering test** (empty `coveredBy`, plan `Run` with an empty filter: undetected, 10.2 % of the denominator): branch bodies no test reaches, e.g. `buildsCode`'s `==`/`!=` comparison of `constructor` (line 1346, 16), `instanceOfOperand` (1330, 13), `staticMember` (1317 to 1324, 33), `containerUse` push/unshift (623, 11), `primitiveRead` `++`/`--` (897, 8), `isInstantiatedNamespace`'s enum/ambient branches (164 to 169, 11).
  - **Summed covering-test time (`netTime`): 844,856 s = 234.7 machine-h** (survivor bound); with T-P2-99's k = 0.78, **about 183 machine-h** for one cold run, about 46 h wall at the config's concurrency 4. That is above instruction 1's "about 100 machine-h" bound, so **no Stryker run was started** (instruction 1: stop and report, §10). The `netTime` is a clock reading taken at load 14 to 22; even if an idle machine measured it 40 % lower, the projection (about 110 machine-h) stays above the bound, and two cold runs are expected (instruction 5 repeats steps 2 to 4).
- Not done: instructions 2 to 5; no test file written (the deliverable is conditional on the first cold run). `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty; the branch changes only this task file.
- **Blocked.** Unblocking condition: one of (a) an owner or owner-delegated panel decision that raises the per-area bound for this area (183 machine-h projected, two runs), with the concurrency and §14 slot it may use; (b) a cost-reduction task that brings the area's projected cold run under about 100 machine-h without dropping, sampling or weakening tests and without `ignoreStatic` (D-15 Decision 13), for example by lowering the per-test cost of the whole-extraction tests that cover nearly every mutant here (median 259 covering tests, about 0.87 s each at the dry run's load), then re-run instruction 1 at its head. Recommendation: (b), filed by the orchestrator against T-P2-64's area list, since every front area whose code runs inside the whole extraction (T-P2-125 `module.ts` measured in parallel by wf73-impl-T-P2-125) will hit the same bound. Either way, the 215 uncovered mutants need new in-process tests (instruction 5) before 80 is reachable: even with every covered mutant killed the ceiling is 89.8 %.
- Cheap gates: `node scripts/check-plan.mjs` → 690 tasks valid, exit 0 (warnings: the stale tracker, by design on a branch, and the T-P2-64 overlap above). No code changed, so typecheck, front hygiene and the front suite were not run.

### 2026-12-15 · orchestrator · claimed → todo (rescoped and released, D-16)
- The entry above is copied verbatim from the branch `tsl/T-P2-124-front-mutation-area-module-init` (commit 929f12268), where the agent set the task `blocked`; `main` still said `claimed`. The agent (wf73-impl-T-P2-124) has finished; this commit releases its claim (`owner: null`, `claimed_at: null`) because the task cannot proceed before T-P2-156.
- §6.3 amendment per [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) Transition: `lower/module-init.ts` is front-core (binding). The cold narrowed run is a T-P2-156 runner survey job (or the PROTOCOL §14 interim single front-core run until T-P2-156 lands), never an agent-started Stryker run; stop line raised to about 250 machine-h, which covers the measured 183 machine-h projection and unblocks the area (unblocking option (a) above); acceptance is strict ≥ 80 on the survey report at the head, with the report sha256 cited and each kill hand-applied and listed as `mutation -> killing test`. T-P2-156 added to depends_on.
- The branch carries no non-plan diff (`git diff main...tsl/T-P2-124-front-mutation-area-module-init -- . ':!.plan' ':!.tasks'` → empty); the next agent starts fresh from `main`, and the orchestrator may remove the worktree `../tsl-T-P2-124` and the branch.

### 2026-12-16 · orchestrator (plan-editor-d20) · plan amendment (D-20 decision 5; owner, status and touches unchanged)
- Plan amendment by the orchestrator under [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) (owner-delegated agent panel, 2026-12-16). It **adds** an acceptance path; it removes none. Owner, status, `depends_on` and `touches` are unchanged. It reaches the running agent only through the task's next spawned agent or a release and re-claim (never SendMessage); the §9 reviewer checks it is present.
- **Amended acceptance text.** The first acceptance criterion (final cold survey at the head ≥ 80) may instead be met by **area acceptance by hand-verified kills**:
  - [ ] after one cold, non-incremental runner survey at head H0 (cite the job id, H0, the report sha256, the standard and strict scores and the status counts), the area is accepted at the branch head H1 when: `git diff --name-only H0 H1 -- 'packages/*/src' 'stryker.config.*'` is empty; `git diff --name-status --diff-filter=a H0 H1 -- packages/front/test tests` is empty (existing test and fixture files byte-equal, test files only added); and the score (H0 detected + H0 undetected mutants each killed at H1 by a hand-applied mutant) ÷ (H0 denominator) is ≥ 80. Each counted kill names its mutant key from the H0 report and is listed as `mutation -> killing test` (§7 format), verified by applying that mutant alone at H1 and running the targeted vitest file; each mutant counts once; the denominator stays the H0 enumeration; equivalents count only if registered (D-15 decision 10). Label the result **progress evidence** (D-15 decision 1). The binding claim stays T-P2-64's cold front-core attestation at C; a shortfall there follows step 67 rule (a).
  - The other acceptance criteria (byte-equality and enumeration checks for the H0 report, `npx vitest run packages/front`, empty `stryker.config.*` / `packages/*/src` diff, `pnpm check`) still apply.
- This removes the expected second cold survey per area. Survey admission and cost: D-20 replaces the runner's factor of 2 with a calibrated model through T-P2-159; spool entries are not changed by this amendment.
- Pre-run: write tests for the enumeration's **215 NoCoverage** mutants (2026-12-13 handoff) before the survey runs, so H0 already counts them; they are reachable by static reading. Job `T-P2-124-survey-1` (stop 641) was refused at factor 2 (netTime 364.1 h); after T-P2-159 lands the orchestrator re-queues it under its existing stop line (third, after T-P2-150 and T-P2-152) and re-enumerates it in a low-load window (netTime moved from 234.7 h to 364.1 h on clock noise alone).
