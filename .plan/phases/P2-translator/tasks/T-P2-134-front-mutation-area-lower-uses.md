---
id: T-P2-134
title: "Front mutation area lower-uses (D-16 front-core): lower/receiver-mutation.ts and lower/unknown-uses.ts reach a strict full-denominator score ≥ 80 on a cold narrowed runner survey"
phase: P2
lane: front
status: blocked
owner: wf82-impl-T-P2-134
claimed_at: 2026-12-15T16:39:38Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121, T-P2-156]
human_gate: null
touches:
  - "packages/front/test/mutation-lower-uses*.test.ts"
  - "packages/front/test/fixtures/mutation-lower-uses*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-134 — Front mutation area `lower-uses`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.
> **Rescoped by [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (2026-12-14):** front-core area (binding). Its run is a runner **survey job** (T-P2-156), never an agent-started Stryker run; acceptance is progress evidence, the claim is T-P2-64's scoped front-core attestation.

## Goal

The area `packages/front/src/lower/receiver-mutation.ts`, `packages/front/src/lower/unknown-uses.ts` (D-16 front-core; narrowed 2026-12-14, see the handoff log) reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **1442 mutants, 1378 static** (1366 hybrid, 12 only-static), 64 non-static, 0 NoCoverage. Per file: `adapters/async.ts` 570 (548 static); `lower/unknown-uses.ts` 344 (326 static); `lower/receiver-mutation.ts` 270 (269 static); `lower/literal-text.ts` 258 (235 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 506 machine-h (survivor bound), about **394 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-lower-uses*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-lower-uses*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Request a **survey job** on the runner's spool (T-P2-156; D-16 decision 3; PROTOCOL §14): profile `iterate`, cold and non-incremental, mutate scope `packages/front/src/lower/receiver-mutation.ts,packages/front/src/lower/unknown-uses.ts`, at the branch head commit, stop line about **130 machine-h**. The runner first enumerates at the head narrowed to the scope and projects the cost from covering-test time; above the stop line it publishes a projection record and does not run, and this task stops and reports (§10). No agent starts `stryker run` or `mutation-enumerate.mjs` (D-16). **Interim, only until T-P2-156 lands:** the orchestrator may start this task's run as the single interim agent-run PROTOCOL §14 allows (front-core only; `pgrep -fc "exec stryker run"` + `pgrep -fc "mutation-(ledger|enumerate)\.mjs --worker"` below 2; 1-minute load ≤ 24), with `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/receiver-mutation.ts,packages/front/src/lower/unknown-uses.ts --json --timing` (same stop line) and then `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/lower/receiver-mutation.ts,packages/front/src/lower/unknown-uses.ts npx stryker run stryker.config.mjs` (cold: `TSL_STRYKER_INCREMENTAL` unset, no `incremental.json`; detached with nohup, an exit file and repeated foreground `timeout 540` polls).
2. Take the survey report from `mutation-ledger` (marked non-attestation; cite the job and its sha256) or, for the interim run, copy the JSON report to `.tmp/` in the worktree and record its sha256.
3. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals step 1's enumeration.
4. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
5. If the strict score is below 80, kill survivors in the new files above (assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in or adapter table is killed by a test that reads that row's observable effect; spawn no process; check each kill by applying the mutant alone and restoring the source, and list it as `mutation -> killing test`), then request one more survey at the new head and repeat steps 2 to 4.

## Acceptance criteria

- [ ] the final **cold, non-incremental** runner survey (or the §14 interim run, instruction 1) at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the survey job (or the command), the standard and the strict score, the Killed/Survived/NoCoverage/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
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
- Filed by T-P2-64 instruction 1 from its census (area 13 of 14, by mutant count).

### 2026-12-14T03:55Z · wf73-impl-T-P2-134 · in-progress → blocked
- Did: claimed on `main` (`987b42669`, at 1-minute load 21.80 after waiting about 25 min for the load guard; load had been 47-78, mostly another user's `tsc`/`tsgolint` processes); worktree `../tsl-T-P2-134`, branch `tsl/T-P2-134-front-mutation-area-lower-uses` (`0810271fa`, the `in-progress` flip only). Ran instruction 1 and stopped there, as it requires (projection above about 100 machine-h). No code, test or config change: front `src`, tests and `stryker.config.*` equal `main` `987b42669`.
- Instruction 1 (cost projection): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/adapters/async.ts,packages/front/src/lower/unknown-uses.ts,packages/front/src/lower/receiver-mutation.ts,packages/front/src/lower/literal-text.ts --json --timing` at `0810271fa0118aea3dae0e3b1c48eec27975e5c0` → **exit 0** (started 03:28Z at 1-minute load 20.61, 0 Stryker runs live; dry run green, 7,330 tests in 16 min 44 s, net 988 s).
  - **2,438 mutants** (census at `c641b568`: 1,442), **75 static** (75 hybrid, 0 only-static; census 1,378, so T-P2-121's reduction holds), plan `Run` for all 2,438. The area grew since the census: `receiver-mutation.ts` +491 lines and `unknown-uses.ts` +238/-110 (T-P2-31, T-P0-79, T-P6-20 on `main`).
  - Per file (mutants / static / no covering test / median covering tests / netTime / ×0.78): `receiver-mutation.ts` 1,129 / 35 / 78 / 148 / **101.8 h** / 79.4 h; `async.ts` 570 / 15 / 22 / 49 / 35.6 h / 27.8 h; `unknown-uses.ts` 481 / 17 / 10 / 626 / 58.9 h / 46.0 h; `literal-text.ts` 258 / 8 / 17 / 105 / 24.5 h / 19.1 h.
  - Covering tests per mutant: median 107, p90 1,415, max 1,613; 507 mutants covered by more than 1,000 tests; 1,093,363 (mutant, test) pairs. **127 mutants have no covering test** (NoCoverage in a run), so the strict score is bounded at 94.8 % before any new test.
  - Summed covering-test time `netTime` 795,210,387 ms = **220.9 machine-h** (survivor bound); with T-P2-99's k = 0.78, **about 172 machine-h** (low k = 0.36: about 80). **Above the 100 machine-h stop line**: instruction 2 was not started.
  - Output: `.tmp/enum1/enumeration.json` in the worktree (scratch), sha256 `a390135bf996ade2fdd174a91474e01328a788aa51ce5ee691e5001a7636a1b6`; log `.tmp/enum1/log.txt`.
- Acceptance: none ticked (no run). `pnpm check`: not run (deferred to §9 step 5). Implementer mutations: none (no implementation). `node scripts/check-plan.mjs` on the branch → exit 0, `702 tasks valid (8 warning(s))` (the warnings are active touch overlaps of the T-P2-64 area children and T-P6-05/07, none new from this branch).
- Probes: none. Flakes: none. Regenerated artifacts: unchanged.
- Deviations: the orchestration prompt framed this as a reviewer change request on an existing branch; no branch, worktree or finding existed and the task was `todo`, so this was a fresh claim (the prompt's own "NEW CLAIM" line), as for T-P2-133.
- **Blocked** (§10, instruction 1): the plan's area is no longer one affordable work unit. Proposed correction (for T-P2-64's owner or the orchestrator; I did not edit T-P2-64, a claimed task, D-15 / §11.9): split this area by whole files (D-15 forbids line-range slices) into **three** area tasks, each well under the stop line at k = 0.78: (1) `lower/receiver-mutation.ts` alone, 1,129 mutants, 101.8 h raw / about 79 h; (2) `lower/unknown-uses.ts`, 481 mutants, 58.9 h / about 46 h; (3) `adapters/async.ts` + `lower/literal-text.ts`, 828 mutants, 60.2 h / about 47 h. A two-way split (receiver-mutation alone; the other three together at 119.1 h raw / about 93 h) sits at the stop line and is not recommended. T-P2-134 would then be dropped (reason: superseded by the split) and T-P2-64's `depends_on` re-pointed to the three new tasks in one plan commit.
- Unblocking condition: either that split is filed (this task then becomes `dropped`), or an owner decision raises the stop line for this area. In both cases re-run instruction 1 at the new head first (the projection above holds only while front `src` and tests are unchanged), and budget about 20-45 h wall per area run at concurrency 4 under the §14 load guard.
- Next: the worktree and branch stay (scratch in `.tmp/enum1/`).

### 2026-12-14 · orchestrator · blocked → todo (rescoped, D-16)
- Area narrowed from 4 files to the 2 front-core files (`lower/receiver-mutation.ts`, `lower/unknown-uses.ts`; about 79 + 46 machine-h projected); `adapters/async.ts` and `lower/literal-text.ts` are front-rest (advisory, covered by the T-P2-155 refusal-guard census). Stop line about 130 machine-h, which unblocks it (blocked → todo, unowned; the old projection above was for the 4-file area). The branch `tsl/T-P2-134-front-mutation-area-lower-uses` and worktree `../tsl-T-P2-134` carry no non-plan diff (checked `git diff main...<branch> -- . ':!.plan' ':!.tasks'` empty); the next agent starts fresh from `main`, and the orchestrator may remove them. The run is a T-P2-156 runner survey job (or the PROTOCOL §14 interim single front-core run until T-P2-156 lands); T-P2-156 added to depends_on; kills are listed as `mutation -> killing test` (hand-applied). [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md).

### 2026-12-15T17:10Z · wf82-impl-T-P2-134 · in-progress → blocked (waiting on runner survey T-P2-134-survey-1)
- Did: claimed on `main` (`e6a77b9f6`, 1-minute load 10.97 at claim); fresh worktree `../tsl-T-P2-134`, branch `tsl/T-P2-134-lower-uses-tests` from `main` (the old branch `tsl/T-P2-134-front-mutation-area-lower-uses` carries only its 2026-12-14 status flip and handoff; left in place, not deleted). Started no Stryker-class process (§14, D-16). Wrote kills from static reading while the spool is busy (7 jobs ahead): two in-process test files, two fixtures, no `src`/config change.
  - `packages/front/test/mutation-lower-uses-unknown.test.ts` over `fixtures/mutation-lower-uses-unknown/` (31 tests): `unknown-uses.ts` positions no earlier test names, each pinned by outcome and the whole located TSL-E101 message: assignment value, `switch` scrutinee, loop condition, `&&` operand, an external's argument (`JSON.stringify`) and receiver (`indexOf`, `at`), a library call's argument (`concat`), the property read `.length` of `Object.entries(v)`, a call argument holding a holder record (literal and local), a spread literal's field, a `for…of` over a list of holder records, a discarded expression statement, the parameter/result/local shapes, a `let` without initialiser (located at the declaration's span), a conditional's arm located at the arm; and the admitted inspections (`includes`, `some`, `every`, `Object.values`, `length`, element read, `for…of`, `!==` nil tests on both sides, a holder-list `push`/discarded `shift`).
  - `packages/front/test/mutation-lower-uses-builders.test.ts` over `fixtures/mutation-lower-uses-builders/` (38 tests): `desugarMapWriteBacks` one condition per declaration (seeded map, rebound map, shared stored value, a `get` kept elsewhere, `forEach`, iteration, no `set`, rebound key, computed key, entry read or captured, two pushes, push after a map write, push in a loop, a push after another entry's write-back, a write in a condition), the rewritten `Map#set` (key, `[...e, x]` for `push`, `[x, ...e]` for `unshift`, located at the push), and `admittedLocalBuilders` (push in `finally`, `for…of` updating the builder vs reading it, read calls/spread/element reads, a callback read, a live view `m.values()`, a builder in a lambda, in a block, captured, assigned, not fresh, `pop` taken vs `push` result kept, a `Set` builder, `sort`), each refusal pinned by the whole TSL-E313 message at the call's line.
- Survey job (spool `.plan/mutation-jobs.json`, §5-locked plan commit `eac2457c6`, validated with the runner's own `jobProblem` and `parseJobs`; `node scripts/check-plan.mjs --check-trackers` exit 0): `T-P2-134-survey-1`, kind `survey`, package `front`, commit **`b3fc1981216f061bc4ed9b34503bca6d9b16a076`** (the test head), requester `T-P2-134`, stopLine 130, scope `packages/front/src/lower/receiver-mutation.ts`, `packages/front/src/lower/unknown-uses.ts`. `node scripts/mutation-runner.mjs status` → `job T-P2-134-survey-1: queued (survey front at b3fc1981216f for T-P2-134)`, behind `T-P2-151-survey-1` (running) and 6 queued jobs. This handoff commit changes only this task file, so the survey head's sources and tests equal the branch head's.
- Pre-review gate (§7) at `b3fc19812`:
  - `npx vitest run packages/front` → exit 0, 155 files, 8602 tests passed (load 14-20)
  - `npx vitest run tests/vitest-projects.test.ts tests/check-fixture-types.test.ts` → exit 0, 2 files, 13 tests (the new files start no process: no `SPAWNING_TESTS` entry)
  - `npx tsc -p packages/front/test/fixtures/mutation-lower-uses-{unknown,builders}/tsconfig.json` → exit 0 each
  - check-steps: none applies (no refusal code, corpus extraction outcome, TSIR, translator or Lean input changes; the fixtures are package test fixtures outside `fixtures/`).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (710 tasks valid; the stale-tracker warning is the branch's by design). `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → 0 lines.
- Kills, each hand-applied alone to the source, the two new files run, the source restored (`mutation -> killing test`; scratch script `mutate.py`, private dir):
  - unknown-uses: assign value → ADMITTED -> `assigned is refused…`; switch scrutinee → ADMITTED -> `switched…`; loop cond `if (false)` -> `looped…`; for…of iterable always ADMITTED -> `holderListFor…`; `first.span.file === ""` → false -> `a local without an initialiser is refused at its declaration's own span`; drop `e.k !== "cond"` -> `a conditional is transparent…`; INSPECTING_FORMS minus `Array.some` / `Array.every` / `Array.includes:unknown` / `Object.values:unknown` -> `someCallback` / `everyCallback` / `includesList` / `valuesOf extracts`; external receiver ADMITTED -> `indexOfList…`, `atOf…`; expr-statement holder update → refused -> `listUpdateArg extracts`; call argument always ADMITTED -> `holderArg…`, `holderPassedOn…`; `isNil` without `undef` -> `nilNotEq extracts`; without `null` -> `unknownListFor extracts`; `isNil(e.l) || isNil(e.r)` → `isNil(e.l)` -> `unknownListFor extracts`; `.length` admission off -> `listUpdateArg extracts`, `concatOf…`; list element read off -> `unknownListIndex extracts`; local shape check off -> `localShape…`; result shape check off -> `resultShape…`.
  - receiver-mutation: shared stored value admitted -> `wbSharedValue…`; any `get` admitted -> `wbGetKept…`; `sets === 0` check off -> `wbNoSet…`; key-assigned check off -> `wbKeyRebound…`; entry-use check off -> `wbEntryRead…`; entry-capture check off -> `wbEntryCaptured…`; `written || pushed` → `written` -> `wbTwoPushes…`; → `pushed` -> `wbPushAfterWrite…`; loop region `continue` -> `wbPushInLoop…`; another entry's write-back not a map write -> `wbOtherEntryPushed…`; `unshift ? … : …` → false and `const unshift = false` -> `an \`unshift\` write-back puts the new elements first`; `inFinally` off -> `lbPushInFinally…`; live-iteration check off -> `lbIteratedUpdated…`; callback check off -> `lbCallbackRead…`; `isReceiverRead` result → true -> `lbLiveView…`; `declared.get(c.local) === root` → `declared.has` -> `lbInLambda…`; TAKING_MEMBERS without `pop` -> `lbTaken extracts`; declared without `isFreshStorage` -> `lbNotFresh…`.
  - Survived, equivalent at the `extractProgram` interface (no test): `s.init.args.length === 0` → true (the form `Map.new` takes 0 arguments, `packages/tsir/src/builtins/forms.ts` `"Map.new": { args: { min: 0, max: 0 } }`; a seeded map is `Map.new:entries`); `!assigned.has(map)`, the `if` condition's `writesMap` and the push argument's `writesMap`: each shape (a rebound map, a write in a condition or an argument) already makes the map no owned builder (`admittedLocalBuilders`: a non-statement write or an assignment), so its own `Map#set` stays TSL-E313 and the declaration's outcome and first message are the same with or without the write-back. The survey will tell whether any is reported; a registered equivalent needs T-P2-109's register, not this note (D-15 Decision 10).
- Observation (not fixed, `src` out of scope): `desugarMapWriteBacks`'s comment lists `m.size` among the uses that hand out no stored value, but a `m.size` read (a field read of the bare map local) rejects the write-back (probe: `const m = new Map(); m.set(k, [...xs]); const e = m.get(k); if (e !== undefined) e.push(k); return m.size` is TSL-E313 at the push, `return m` extracts). Conservative (it refuses more), so no soundness issue; the fixtures avoid `m.size`, and no test pins either way. For the orchestrator to file if wanted.
- Acceptance: none ticked yet (all but the vitest and diff lines depend on the survey report). `npx vitest run packages/front` green (above); `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` empty (above); `pnpm check` exits 0: deferred to §9 step 5.
- Blocked (§10): waiting on `T-P2-134-survey-1`. Unblocking condition: `node scripts/mutation-runner.mjs status` shows it finished. Next (this or the next agent): take `jobs/T-P2-134-survey-1/` from `mutation-ledger` (manifest, report sha256), run instructions 3 and 4; if strict < 80, add kills in `packages/front/test/mutation-lower-uses*.test.ts` against the published survivors and queue `T-P2-134-survey-2` at the new head. If the projection is above the stop line (130 machine-h; the 2026-12-14 projection for these two files was about 125 at k = 0.78), stop and report.

### 2026-12-16 · orchestrator (plan-editor-d20) · plan amendment (D-20 decision 5; owner, status and touches unchanged)
- Plan amendment by the orchestrator under [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) (owner-delegated agent panel, 2026-12-16). It **adds** an acceptance path; it removes none. Owner, status, `depends_on` and `touches` are unchanged. It reaches the running agent only through the task's next spawned agent or a release and re-claim (never SendMessage); the §9 reviewer checks it is present.
- **Amended acceptance text.** The first acceptance criterion (final cold survey at the head ≥ 80) may instead be met by **area acceptance by hand-verified kills**:
  - [ ] after one cold, non-incremental runner survey at head H0 (cite the job id, H0, the report sha256, the standard and strict scores and the status counts), the area is accepted at the branch head H1 when: `git diff --name-only H0 H1 -- 'packages/*/src' 'stryker.config.*'` is empty; `git diff --name-status --diff-filter=a H0 H1 -- packages/front/test tests` is empty (existing test and fixture files byte-equal, test files only added); and the score (H0 detected + H0 undetected mutants each killed at H1 by a hand-applied mutant) ÷ (H0 denominator) is ≥ 80. Each counted kill names its mutant key from the H0 report and is listed as `mutation -> killing test` (§7 format), verified by applying that mutant alone at H1 and running the targeted vitest file; each mutant counts once; the denominator stays the H0 enumeration; equivalents count only if registered (D-15 decision 10). Label the result **progress evidence** (D-15 decision 1). The binding claim stays T-P2-64's cold front-core attestation at C; a shortfall there follows step 67 rule (a).
  - The other acceptance criteria (byte-equality and enumeration checks for the H0 report, `npx vitest run packages/front`, empty `stryker.config.*` / `packages/*/src` diff, `pnpm check`) still apply.
- This removes the expected second cold survey per area. Survey admission and cost: D-20 replaces the runner's factor of 2 with a calibrated model through T-P2-159; spool entries are not changed by this amendment.
- Job `T-P2-134-survey-1` stays queued as a further calibration point.
