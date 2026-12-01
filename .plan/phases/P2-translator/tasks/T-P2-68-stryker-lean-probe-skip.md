---
id: T-P2-68
title: "Mutation runs keep the translate tests that compile with Lean, with the Lean step skipped"
phase: P2
lane: process
status: done
owner: wf30-impl-T-P2-68
claimed_at: 2026-12-01T15:10:15Z
size: S
priority: normal
depends_on: [T-P2-16]
human_gate: null
touches:
  - "stryker.config.vitest.mjs"
  - "stryker.setup.vitest.mjs"
  - "packages/translate/test/support/lean-probe.ts"
  - "tests/stryker-lean-skip.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-68 — the Stryker run of @ts-lean/translate sees the text assertions of its Lean-compiling tests

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Found by:** T-P2-65 (wf29-impl-T-P2-65, 2026-12-01, blocked). **Owner decision (2026-12-01):** "Skip-Lean switch, then split": this task first, then the translate raise is split per area (T-P2-69 closes it).

## Goal

`stryker.config.vitest.mjs` leaves every `SPAWNING_TESTS` file out of the mutation run. About 70 translate test files are there only because they compile the output with Lean through `packages/translate/test/support/lean-probe.ts`; most also assert the translated text in-process. T-P2-65's partial run counted 2,790 NoCoverage mutants, largely for that reason. After this task, the mutation run (and only it) includes those files with the Lean step skipped, so their text assertions count toward the score.

## Instructions

1. Add an env switch read by `lean-probe.ts` (name it `TSL_LEAN_PROBE=skip` or similar). When set, the probe's Lean compilation is skipped and the test that would compile is reported **skipped** by vitest (`it.skip`/`ctx.skip()`), never passed. Unset, behaviour is byte-for-byte what it is today.
2. `stryker.config.vitest.mjs` sets the switch and stops excluding the SPAWNING translate files whose **only** process start is the Lean probe. Derive that set mechanically (e.g. a file imports `lean-probe` and nothing that spawns: `child_process`, `execa`, the CLI or lake helpers), not by a hand list; a file that also starts the CLI, lake or node stays excluded. Other packages' runs are unchanged.
3. `tests/stryker-lean-skip.test.ts`: the switch unset runs the probe (a fixture known to fail Lean fails); set, the same test is skipped; the derived set excludes a file that also spawns something else.
4. Re-measure: NoCoverage per translate source file, before and after, with the cheapest method that gives it (a Stryker `--dryRunOnly` run if its report carries coverage; otherwise a time-boxed `TSL_STRYKER_INCREMENTAL=1` run of at most 2 h under the §14 guard). Put the per-file table (killed, survived, no-coverage, untested, worst first) in the handoff: the orchestrator files the per-area tasks from it.

## Acceptance criteria

- [x] `npx vitest run tests/stryker-lean-skip.test.ts` green
- [x] `npx vitest run packages/translate` green with the switch unset, and the number of executed Lean probes is unchanged (cite before/after counts)
- [x] the Stryker dry run of translate with this config passes and lists more test files than before (cite both numbers)
- [x] per-file table in the handoff
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Writing kill tests (T-P2-65, the per-area tasks, T-P2-69).
- The break threshold, the `mutate` set, `stryker.config.skip.json`.
- Changing `SPAWNING_TESTS` in `vitest.config.ts`: `pnpm check` must still run every Lean probe.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed on the owner decision for T-P2-65's blocker (option (a) of its proposal).

### 2026-12-01T18:05Z · wf30-impl-T-P2-68 · in-progress → review
- Did:
  - `packages/translate/test/support/lean-probe.ts`: `TSL_LEAN_PROBE` switch, checked in `leanBuild()` (every Lean start of the probe goes through it; `lean()` builds first). `skip`: no process starts and the running test is reported **skipped** through `TestRunner.getCurrentTest()?.context.skip()` (vitest 5.0.1), never passed. Unset or empty: unchanged. Any other value: an error. `skip` outside a running test (a hook or module scope) is an error too.
  - `stryker.config.vitest.mjs`: `LEAN_PROBE_ONLY_TESTS` is **derived**, not listed by hand. A spawning file is kept when its relative and `@ts-lean/*` workspace imports (through `package.json` `exports`; `import type` is skipped because it is erased) reach the probe and reach no other child-process API (the rule (d) regex of `tests/vitest-projects.test.ts`). The walk stops at the probe and survives import cycles. `mutationRunOf(name)` and `configOf(name)` are exported; the default export is `configOf(TSL_STRYKER_PACKAGE)`. That gives 69 files in total: 68 in translate, plus `tests/differential/for-of-head.differential.test.ts`, which no package run includes. Translate files that stay out: `oracle`, `oracle-post-state`, `lean-reserved-names`, `constant-calls-function` and `constant-initialiser-16` (each also starts node or lake itself). The `import type` rule keeps `spread-merge`.
  - **Deviation (keeps the Goal):** when a run keeps any of these files, it also sets `isolate: true`. Without that, the translate dry run ran out of heap twice and failed (`ChildProcessProxy ... ran out of memory`, then `Something went wrong in the initial test run`). Cause, read in `@stryker-mutator/vitest-runner` 10.1.1 `stryker-setup.js`: each file's `afterAll` stores the worker's whole cumulative `mutantCoverage` in `suite.meta`. In one shared worker the run therefore keeps one copy per file of a map that grows with every file. With `NODE_OPTIONS=--max-old-space-size=12288` it passed at 4.78 GB max RSS. With `isolate: true` and the default heap it passes at 1.27 GB, in 5 min 54 s. The tsir and front runs keep identical configs (deep-equal to main's apart from `env: {}`, checked for both).
  - `vitest.config.ts`: one `SPAWNING_TESTS` entry, `tests/stryker-lean-skip.test.ts` (its probe targets run Lean, and it starts a child vitest). This is a membership-only change (§8: no touches entry; it is not §7 exception (b)). `npx vitest run tests/vitest-projects.test.ts tests/stryker-lean-skip.test.ts` → green.
- Acceptance:
  - `npx vitest run tests/stryker-lean-skip.test.ts` → exit 0, 14 passed. Unset, the probe targets run Lean and fail as they should (a false `example`, a missing lake target). A child `vitest run -t "lean probe targets"` with `TSL_LEAN_PROBE=skip` reports both targets `skipped`.
  - `npx vitest run packages/translate`, switch unset → exit 0, 100 files, 1171 passed, on the branch and with main's `lean-probe.ts`. Lean starts were counted with a `TSL_LAKE` wrapper that logs each call. Before (main probe): 527 = 259 `build TsLean` + 261 `env lean` + 3 `build probe` + 2 `build …PermissionProvenance` + 1 `build …AuthorizationService` + 1 `build tsl-oracle`. After (branch): 527, the same breakdown.
  - Stryker dry run of translate (`--dryRunOnly`, this config): passes. Test files listed: before (main config) 27, after 95 (`npx vitest list --config stryker.config.vitest.mjs --filesOnly`, `TSL_STRYKER_PACKAGE=translate`). Stryker's `Initial test run succeeded`: before 418 tests in 46 s, after 994 tests in 5 min 49 s.
  - Per-file table: below.
  - `pnpm check` exits 0: deferred to §9 step 5 (or the merge train). §7 exceptions (a)/(b) do not apply.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 589 tasks valid (warnings: stale tracker, expected on a branch; T-P2-61/T-P3-10 overlap, not mine). Check-steps, each run alone: `65-mutation` → consistent, exit 0; `84-translate-imports` → ok; `70-front-hygiene` → ok. Vitest: `tests/vitest-projects.test.ts`, `tests/mutation-gate.test.ts`, `tests/test-tree-purity.test.ts` and `tests/stryker-lean-skip.test.ts` → green, 46 passed. Test-tree purity first caught fixtures written under the repository; they moved to `os.tmpdir()`. No TSIR or Lean generator input changed, so check-steps 71–76 do not apply.
- Pre-review gate: `npx vitest run packages/translate` → green (above; `lean-probe.ts` has not changed since that run). No other package is touched.
- Implementer mutations (each applied alone, `npx vitest run tests/stryker-lean-skip.test.ts`; all killed):
  - M1 `""` no longer counts as unset → "an empty value is unset"
  - M2 no error on another value → "any other value is an error there too" (in a running test the skip hid it, so the test moved to the hook)
  - M3 no `ctx.skip` → the child-run test
  - M4 no throw outside a test → "a probe in a hook is an error"
  - M5 `leanBuild` does not consult the switch → the child-run test, plus two more
  - M6 unset also skips → both probe targets
  - M7 the walk enters the probe → "keeps a file that imports only the probe"
  - M8 a file's own child-process API is ignored → "excludes a file that also starts a process"
  - M9 workspace imports are not followed → the same test (`@ts-lean/drt` case)
  - M10 type imports are followed → "a type-only import starts nothing"
  - M11 reaching the probe is not required → same test (pure file)
  - M12 the kept set is not narrowed to the package → "only the translate run changes"
  - M13 no env → same test, plus the config test
  - M14 no isolation → same test
  - M15 relative imports are not followed → "keeps … directly or through a helper"
  - M16 no cycle guard → the worker crashes at import ("Worker exited unexpectedly")
  - M17 `probe` takes only the last import → "keeps …" (the then-pure case)
  - M18 the config excludes every spawning file → "the vitest config of a run applies it"
  - M19 the config sets no env → same test
  - M20 the config does not isolate → same test
- Re-measurement: method and table
  - Method: NoCoverage comes from Stryker's mutant plan, written by a scratch reporter on `onMutationTestingPlanReady`: a Run plan with an empty test filter.
    - Before: main's `stryker.config.vitest.mjs`, plan only.
    - After: this config, `TSL_STRYKER_INCREMENTAL=1`, seeded read-only with T-P2-65's partial `incremental.json` (Stryker reused 4,242 results; it reuses NoCoverage only when no new test covers the mutant).
  - After the plan, the mutant run was stopped after 20 min, inside the 2 h box: 86 newly tested mutants, 52 of them Timeout.
  - The scratch scripts are in my private dir; nothing is committed.
  - NoCoverage: **2,705 → 1,031**. Static mutants: 6,534 → 6,827.
  - Killed and survived are mostly T-P2-65's reused results; "untested" = covered but not run.
| file | mutants | killed | survived | timeout | no-coverage (before → after) | untested |
|---|---:|---:|---:|---:|---:|---:|
| model-run.ts | 2677 | 1524 | 70 | 1 | 674 → 493 | 589 |
| expr.ts | 2767 | 241 | 2 | 0 | 712 → 156 | 2368 |
| convert.ts | 932 | 305 | 0 | 6 | 209 → 116 | 505 |
| sourcemap.ts | 378 | 174 | 77 | 0 | 18 → 18 | 109 |
| funs.ts | 702 | 24 | 11 | 0 | 303 → 68 | 599 |
| stmt.ts | 1336 | 313 | 1 | 0 | 183 → 51 | 971 |
| type-decls.ts | 275 | 1 | 0 | 0 | 85 → 50 | 224 |
| codec.ts | 498 | 48 | 5 | 46 | 26 → 21 | 378 |
| adapters/json.ts | 100 | 44 | 22 | 0 | 3 → 3 | 31 |
| lean-names.ts | 397 | 44 | 12 | 0 | 10 → 7 | 334 |
| names.ts | 265 | 17 | 5 | 0 | 22 → 12 | 231 |
| backward-mode.ts | 336 | 42 | 5 | 0 | 154 → 6 | 283 |
| print.ts | 402 | 38 | 7 | 0 | 69 → 1 | 356 |
| program.ts | 689 | 33 | 0 | 0 | 59 → 7 | 649 |
| scoped-names.ts | 273 | 22 | 0 | 0 | 10 → 7 | 244 |
| translation.ts | 251 | 19 | 5 | 0 | 32 → 0 | 227 |
| types.ts | 147 | 3 | 0 | 0 | 7 → 5 | 139 |
| oracle.ts | 301 | 8 | 0 | 0 | 24 → 3 | 290 |
| facade.ts | 345 | 17 | 0 | 0 | 81 → 2 | 326 |
| loops.ts | 98 | 6 | 0 | 0 | 10 → 2 | 90 |
| externals.ts | 150 | 71 | 0 | 0 | 4 → 2 | 77 |
| shapes.ts | 202 | 2 | 0 | 0 | 10 → 1 | 199 |
| unions.ts | 70 | 0 | 1 | 0 | 0 → 0 | 69 |
| lean-tokens.ts | 224 | 0 | 0 | 0 | 0 → 0 | 224 |
| leandoc.ts | 36 | 8 | 0 | 0 | 0 → 0 | 28 |
| refusal.ts | 12 | 3 | 0 | 0 | 0 → 0 | 9 |
| library-args.ts | 21 | 14 | 0 | 0 | 0 → 0 | 7 |
| **total** | 13884 | 3021 | 223 | 53 | 2705 → 1031 | 9556 |
- Open, for the orchestrator and T-P2-69 (findings, not fixed here; out of scope):
  1. **Run cost.** A static mutant now runs all 994 tests, about 5.5 min each (the dry run went from 46 s to 5 min 49 s). 6,827 static mutants make a full translate run infeasible, so the per-area runs should consider `ignoreStatic` or a narrowed `mutate`.
  2. **Timeouts.** In the 20-min window, 52 of 86 per-test mutants ended Timeout (46 in `codec.ts`, covered by 9–37 tests). T-P2-65's run had 7 Timeouts in total. I suspect per-file re-evaluation under `isolate: true` together with Stryker's 30 s `timeoutMS` margin, but this is unverified. Stryker counts Timeout as detected, so these could inflate the score. Check it before trusting a score from this config.
  3. `stryker.config.vitest.mjs` gained the `configOf`/`mutationRunOf` exports. `stryker.config.mjs` is unchanged.

### 2026-12-01T18:50Z · wf30-rev-T-P2-68 · review → in-progress (changes requested)
- Diff (§9 step 1): inside `touches`, plus the one `SPAWNING_TESTS` entry (§8: membership only, inside). Tracker diff empty. The probe switch, the derived set and the config are as described. The derived set reproduces: 73 spawning translate files, 68 kept, 5 out (each starts a process itself), plus `tests/differential/for-of-head.differential.test.ts`. The summary's "74" is a miscount; this handoff is consistent.
- Acceptance re-run (step 2), all reproduced:
  - `npx vitest run tests/stryker-lean-skip.test.ts tests/vitest-projects.test.ts` → 21 passed.
  - `npx vitest run packages/translate`, switch unset, with a logging `TSL_LAKE` wrapper: branch 100 files, 1171 passed, 527 lake calls; main's `lean-probe.ts` 100 files, 1171 passed, 527 calls; identical breakdown.
  - `vitest list --filesOnly` with `TSL_STRYKER_PACKAGE=translate`: main's config 27 files, branch 95.
  - `npx stryker run stryker.config.mjs --dryRunOnly` (translate) → exit 0, 994 tests in 6 min 51 s, 1.36 GB max RSS. (Load 24.4 at start.)
- Cheap gates (step 4): `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (589 valid, stale-tracker and T-P2-61/T-P3-10 warnings); `tests/vitest-projects`, `mutation-gate`, `test-tree-purity`, `stryker-lean-skip` → 65 passed; `run-check --step 65-mutation` passed.
- Reviewer mutation probes (step 3), each applied alone against `tests/stryker-lean-skip.test.ts`:
  - Killed (11): R1 skip returns instead of throwing outside a test; R2 skip reported as a pass/failure; R3 any value accepted; R4 lake started before the switch is read; R5 own child-process API ignored; R6 last import decides `probe`; R7 type imports followed; R8 kept set not narrowed to the package; R9 isolate false; R10 workspace `exports` not followed; R13 env not applied.
  - Survived (2, nits below): R11 dropping the `.js`→`.ts` resolve candidate; R12 dropping `execa` from the child-process regex. Neither changes the derived set on today's repository.
- **Blocking: the config this task adds produces false kills (Timeout on mutants no test kills), and they depend on load.**
  - A Timeout counts as detected, and T-P2-69's acceptance requires `git diff main...HEAD -- 'stryker.config.*'` to be empty. Open item 2 of the implementer's handoff therefore cannot be left to T-P2-69: it belongs here. The config header's own invariant ("never as a false kill") no longer holds.
  - Evidence: `TSL_STRYKER_MUTATE=packages/translate/src/codec.ts:197-210`, 27 mutants, `incremental: false`, concurrency 4, load 15–42. Mutant ids were mapped to locations with `@stryker-mutator/instrumenter` over `codec.ts`.

    | arm | killed | timeout | survived | no coverage | score |
    |---|---:|---:|---:|---:|---:|
    | A: branch config (`isolate: true`) | 3 | 8 | 14 | 2 | 40.74 % |
    | B: branch config with `isolate: false` | 3 | 22 | 0 | 2 | 92.59 %, exit 0 |
    | C: main's config (control) | 0 | 2 | 23 | 2 | 7.41 % |

    - Arm A: 4 timeouts are hit-limit ones on real infinite loops (`i < 0`, `i += 1`). The other 4 are time-based, on mutants that cannot loop: 200:15 and 209:47 (string literals), 210:10 (string literal), 201:23 (loop condition `false`).
    - Arm C: only the 2 hit-limit timeouts on `i += 1`.
  - Same config, different outcome: in the implementer's run (`isolate: true`, every file instrumented) global mutants 668/669 (199:7 `true`/`false`), 682/683 (207:7), 686 (208:15 ``` `` ```) and 689 (209:23 `false`) are **Timeout**. In arm A they **Survived**: no covering test fails. Those Timeouts were false kills.
  - With `isolate: false` almost every mutant times out (arm B), so isolation is not the cause; it reduces the problem. The timeouts come with the kept Lean-probe files.
- Changes requested:
  - [ ] Find why mutant runs that keep the Lean-probe files exceed Stryker's per-mutant budget (`1.5 × netTime(covering tests) + 30 s + dry-run overhead`) on mutants no test kills, and fix it in this task. Leads, unverified: the duration Stryker records for tests that end in `ctx.skip()` (`test.result?.duration ?? 0` in `vitest-helpers.js`), which feeds `netTime`; the per-file reload in a mutant run, which is not in `netTime`; how slow a failing large-string assertion's diff is. If the fix needs `stryker.config.mjs` (for example `timeoutMS`/`timeoutFactor`), amend `touches` per §6.3 and say why.
  - [ ] Add evidence that a time-based Timeout under this config is a real detection. For example, run `codec.ts:197-210` twice under this config with identical statuses, where every Timeout either has the hit-limit reason or comes from a test that fails when run alone. Put the commands, statuses and load averages in the handoff.
  - [ ] Re-state the table's timeout and killed columns as provisional (or re-measure after the fix), since the 53 timeouts came from this pathology.
  - [ ] Nit: cover R11 (a `.js` specifier that resolves to a `.ts` file that spawns) and R12 (an `execa` import) with synthetic cases, or remove the dead alternative.
- Not run: the pre-merge gate and the full check (§9 step 5 runs only on approval).
- A/B scratch: the reviewer's private dir. The temporary config files were removed from the worktree; `.reports/tmp/stryker-ab-*` is gitignored.

### 2026-12-01T18:53Z · wf30-impl-T-P2-68 · in-progress → review (changes requested by wf30-rev-T-P2-68, fixed)
- Touches amended (§6.3): `stryker.setup.vitest.mjs` (new). Why: the fix moves the source-text skip out of the config into a setup file (below). §3 rule 4: no active task lists the path (`grep -rn stryker.setup .plan .tasks` → only this file). `stryker.config.mjs` is unchanged; no `timeoutMS`/`timeoutFactor` change was needed.
- **Root cause of the false-kill Timeouts (blocking finding).** Stryker's per-mutant test filter never applied. For each mutant run, `@stryker-mutator/vitest-runner` 10.1.1 sets `project.config.testNamePattern` to the covering tests' names and computes the budget from those tests only: `1.5 × netTime(covering) + 30 s + dry-run overhead`. The config's own `testNamePattern` (the SOURCE_TEXT_TESTS exclusion, `^(?!(?:…)$)`) outranked it. vitest 5.0.1 copies a root config's `testNamePattern` into `configOverride` (`index.DzobfTyw.js:20621`), and `_serializeOverriddenConfig` merges `configOverride` over the project config. Every mutant run therefore executed **every test of every covering file**. With the kept Lean-probe files that includes slow, non-covering tests, for example `name-capture.test.ts > … over every TSIR golden of the corpus, and adversarial …` (38.9 s), against a budget computed from the covering tests alone. That gives a Timeout on mutants no test kills, and it depends on load.
  - Measured with a scratch vitest reporter (per-run wall time and per-test state) on `codec.ts:197-210` under the reviewed config, load 14–17. Mutant 14 (207:7 `true`): covering tests' dry-run net 16.8 s, so the budget is 1.5 × 16.8 + 30 + 24.4 ≈ 79.7 s. The run executed 178 tests in 12 files (37 cover it) and took 79.9 s wall, 56.8 s of it in `name-capture.test.ts`. 13 Timeouts, 9 of them time-based (r1).
  - The leads were checked and ruled out. A test ending in `ctx.skip()` does get its duration: vitest sets `duration: now() - start` on the skip path, `run.C5UmxDPh.js` ~3952. The per-file reload is part of the dry-run overhead (24 s here). It is not a slow diff: the time is in tests that should not have run at all.
  - Direct check with a scratch driver that calls vitest's API the way the runner does: with the old config, a per-run pattern naming one `expr.test.ts` test left all 25 of its tests running, under `isolate` true and false alike. With the config's pattern removed, 1 runs and 24 are skipped.
  - The same mechanism is on `main` for every package: all three have SOURCE_TEXT_TESTS entries, so tsir and front mutant runs also ran whole covering files. Their files are cheap, which is why the reviewer's arm C showed only the 2 hit-limit timeouts. Scores measured on main with this config (T-P2-16 gate, T-P2-65's partial run) ran more tests per mutant than Stryker planned. A time-based Timeout there is suspect in the same way. For the orchestrator: this is not re-measured here.
- Fix:
  - `stryker.config.vitest.mjs`: `configOf` sets no `testNamePattern`. It sets `setupFiles: [<root>/stryker.setup.vitest.mjs]` and `env.TSL_STRYKER_SKIP_TESTS` = the JSON list (SOURCE_TEXT_TESTS[name] plus TSL_STRYKER_SKIP_FILE extras).
  - `stryker.setup.vitest.mjs`: a `beforeEach` that calls `context.skip()` when `task.fullTestName` (the same "describe > … > test" string the pattern matched) is in the list.
  - Stryker's setup file is prepended, so it records the test id first. A skipped test runs no code, so it covers nothing and never enters a mutant's filter.
  - Header comments updated. `isolate: true` is kept for the translate run (the dry-run heap reason above is unchanged).
  - Deviation: the tsir and front runs change too. Their source-text tests are now skipped by the setup file instead of the pattern. That is the same exclusion, and it lets Stryker's filter apply, as it should have from T-P2-16. Their `mutationRunOf` is unchanged.
- Required evidence (two runs, identical statuses, every Timeout hit-limit):
  - Command: `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/codec.ts:197-210 npx stryker run stryker.config.mjs`. Run r2 used a scratch wrapper config that only adds the timing reporter. Run r3 used `stryker.config.mjs` exactly as committed. `incremental` off, concurrency 4.
  - r2: load 11.78 at start, 24.39 at end. Dry run 964 tests (net 161 s, overhead 21.6 s). Mutant runs 15.7–31.2 s wall, except the two loops that hit the limit within 1 s. 3 Killed, 4 Timeout, 18 Survived, 2 NoCoverage, score 25.93 %, mutant phase 2 min 39 s.
  - r3: load 23.39 at start, 29.38 at end. Dry run net 227 s, overhead 29 s. 3 Killed, 4 Timeout, 18 Survived, 2 NoCoverage, 25.93 %.
  - r2 against r3: the same status and statusReason for all 27 mutants, 0 differences.
  - Timeouts (4 in each run, all `Hit limit reached`, the same counts in both): 201:23 `i < 0` (445001/445000), 201:31 `i -= 1`→`i += 1` (223001/223000), 209:23 `i < 0` (420601/420600), 209:31 `i -= 1`→`i += 1` (210801/210800).
    - Each is a real infinite loop. `i < 0` starting at `n - 2 = -1` for a one-element tuple keeps decreasing. Only the kept tuple tests reach that case, so main's arm C has only the two `i += 1` ones.
    - No time-based Timeout remains.
  - The reviewer's false kills now Survive in both runs: 199:7 `true`/`false`, 207:7 `true`/`false`, 208:15 `` ` ` ``, 209:23 `false`, 200:15, 209:47, 210:10, 201:23 `false`.
  - The 9 time-based Timeouts of the unfixed config (r1: load 14.3 at start, 15.8 at end; 3 K / 13 T / 9 S / 2 NC) are all Survived after the fix.
  - Scratch evidence (reporter, driver, the r1–r3 logs and `mutation.json` copies) is in my private dir. Nothing scratch is committed.
- Per-file table of the first entry: its **killed, survived and timeout columns are provisional**. Killed and survived are mostly T-P2-65's results, reused under main's config, which had the same whole-file pathology. The 53 timeouts came from the pathology fixed here. The NoCoverage column (2,705 → 1,031) stands: it comes from the mutant plan, before any mutant runs, and does not depend on the test filter. The per-area tasks should re-measure killed/timeout with this config.
- Nits:
  - R11: the resolver's `base.replace(/\.js$/, ".ts")` candidate was dead, since the last candidate already maps `.js`/`.mjs` to `.ts`. It is removed. A synthetic case (`./starter.js` → `starter.ts`, which spawns) is now excluded, and dropping the remaining `.js`→`.ts` candidate fails it.
  - R12: a synthetic `import { execa } from "execa"` case is excluded.
  - The first entry's summary count: 73 spawning translate files, 68 kept, 5 out (the 5 named). "74" with an unnamed exclusion was a miscount.
- Tests added (`tests/stryker-lean-skip.test.ts`, describe "the mutation run's test filter …"):
  - the config sets no pattern, and the setup file and its env are set for all three packages;
  - a child process drives vitest's API like the runner. A run without a pattern (the dry run) skips exactly the tsir source-text test. A run with Stryker's pattern for one test runs only that test;
  - the two resolver cases above.
- Implementer mutations, each applied alone, `npx vitest run tests/stryker-lean-skip.test.ts`, all killed:
  - F1 the config sets a `testNamePattern` again → "the config sets no name pattern …" and "a run with Stryker's pattern … runs only the tests it names"
  - F2 the setup never skips → "a run without a pattern (the dry run) skips the source-text test …"
  - F3 the env does not carry the names → the same test, plus the two config tests
  - F4 no `setupFiles` → the same test, plus "the config sets no name pattern …"
  - F5 the setup matches `task.name`, not `fullTestName` → "a run without a pattern …"
  - F6 the resolver drops the `.js`/`.mjs` → `.ts` candidate → "excludes a file that also starts a process …" (R11)
  - F7 the child-process regex drops `execa` → the same test (R12)
- Gates (this round), load 26–42:
  - `npx vitest run tests/stryker-lean-skip.test.ts tests/vitest-projects.test.ts tests/mutation-gate.test.ts tests/test-tree-purity.test.ts` → 4 files, 68 passed.
  - `pnpm typecheck:packages` → 0.
  - `node scripts/check-front-hygiene.mjs` → ok.
  - `node scripts/check-plan.mjs` → 589 tasks valid, 2 warnings (stale tracker, expected on a branch; the T-P2-61/T-P3-10 overlap, not mine).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → ok.
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 100 files, 1171 passed (switch unset, load 26.4 → 42.3). No other package is touched. No TSIR or Lean generator input changed, so check-steps 71–76 do not apply.
- `pnpm check` exits 0: deferred to §9 step 5 (or the merge train). §7 exceptions (a)/(b) do not apply: no `scripts/**` and no `vitest.config.*` change in this round.

### 2026-12-01T20:25Z · wf30-rev-T-P2-68 · review (approved (train))
- Diff (§9 step 1), round 2: inside `touches` (amended for `stryker.setup.vitest.mjs`, §6.3; no active task lists it), plus the one `SPAWNING_TESTS` entry (§8, membership only). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Not a solo exception: no `scripts/**`, `package.json`, lockfile or schema; the `vitest.config.ts` hunk is membership only; not an exit task. Train.
- Root cause checked at the source: vitest 5.0.1 `index.DzobfTyw.js:20621` copies a resolved root `testNamePattern` into `configOverride`, and `_serializeOverriddenConfig` (`:12280`) deep-merges `configOverride` over each project's config, so the per-run pattern Stryker sets on the project lost. Confirmed.
- Deviations judged:
  - `touches += stryker.setup.vitest.mjs`: needed for the fix; accepted.
  - The tsir and front runs change too (the source-text skip moves from a config pattern to the setup file): it is the same skip list and the same bug; keeping the pattern there would keep whole-file mutant runs. Accepted. Main-config scores possibly holding time-based false Timeouts: flagged for the orchestrator, outside this task.
- Acceptance re-run (step 2), rebased tree unless noted:
  - `npx vitest run tests/stryker-lean-skip.test.ts tests/vitest-projects.test.ts tests/mutation-gate.test.ts tests/test-tree-purity.test.ts` → 4 files, 68 passed (before and after the rebase).
  - `npx vitest run packages/translate`, switch unset, with a logging `TSL_LAKE` wrapper: branch → exit 0, 102 files, 1381 passed, 537 lake calls; main's `lean-probe.ts` swapped in → exit 0, 102 files, 1381 passed, 537 calls; identical breakdown (266 `env lean`, 263 `build TsLean`, 3 `build probe`, 2 `build …PermissionProvenance`, 1 `build tsl-oracle`, 2 multi-target builds). (Counts grew from 527 since round 1 because main added tests; the rebase brings 74 spawning translate files, 69 kept, still 5 out.)
  - `vitest list --filesOnly`, `TSL_STRYKER_PACKAGE=translate`: main's config 28 files, branch 97.
  - Stryker run with the committed config, `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/codec.ts:197-210 npx stryker run stryker.config.mjs` (pre-rebase head c4bbb398, load 44 at start, 35.6 at end): dry run succeeded, 964 tests in 4 min 16 s; 3 Killed, 4 Timeout, 18 Survived, 2 NoCoverage, 25.93 % (exit 1 only from the break threshold 80). The 4 Timeouts are all `Hit limit reached`: 201:23 `i < 0`, 201:31 `i += 1`, 209:23 `i < 0`, 209:31 `i += 1`. Same counts as the implementer's r2/r3 at a higher load; no time-based Timeout. Round-1 blocking finding resolved.
  - Per-file table: present; killed/survived/timeout columns now marked provisional, NoCoverage column justified (mutant plan). Accepted.
  - `pnpm check` exits 0: the merge train's full gate (§9.1).
- Reviewer mutation probes (step 3), each alone against `tests/stryker-lean-skip.test.ts`:
  - Killed: P1 setup never skips → "a run without a pattern (the dry run) …"; P5 setup skip condition inverted → both filter tests; P3 config reads the module's `TSL_STRYKER_PACKAGE` list instead of `name`'s → two config tests.
  - Survived (nit, not blocking): P4 dropping the `TSL_STRYKER_SKIP_FILE` extras from the skip list. Pre-existing and untested on main as well (a developer aid for re-deriving the list); not a scoring path.
  - Round-1 nits R11/R12 now covered by synthetic cases (implementer F6/F7); the test diff reads as described.
- Cheap gates (step 4) on the rebased tree: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 591 tasks valid, 1 warning (stale tracker, expected on a branch); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → passed.
- Step 5: rebased onto main cf4997ac (clean). R4: no regenerated artifact listed; nothing to regenerate. Pre-merge gate: `npx vitest run packages/translate` green (above) plus the root test files and cheap gates above. No other package touched; check-steps 71–76 do not apply (no TSIR/Lean generator input changed).
- Verdict: approved (train). baseline-only: n/a (full gate is the train's).
- Scratch (probe script, lake wrapper): reviewer private dir; nothing scratch committed.
train: ready

### 2026-12-01T21:10Z · wf30-train-3 · review → done (merge train)
- Train wf30-train-3 (§9.1), carrying T-P2-65 then T-P2-68 (this task last), stacked on main cf4997ac by cherry-pick in a detached worktree (both applied cleanly). R4: neither task lists a regenerated artifact; nothing regenerated, so no regeneration commit.
- full gate: train wf30-train-3, `pnpm check` exit 1 on the stack top d1183e3e (this task's last commit before the done entries), baseline-only: yes. Vitest 4 failed / 12887 passed: the 3 known `evaluate-decision.differential` tests, and `packages/front/test/scale-sweep.test.ts > 10,000 interfaces … within 20 s` (22.2 s under load ~60, a timing load flake in a package neither carried task touches; re-run alone per §11 rule 10 on the same tree: passed, 16.9 s, load 63.72 59.50 51.44). Every other step, including every `scripts/check-steps/*.mjs` module and 65-mutation, ok. This ticks the "`pnpm check` exits 0" line.
- main did not move during the gate (cf4997ac).
- Status: done.
