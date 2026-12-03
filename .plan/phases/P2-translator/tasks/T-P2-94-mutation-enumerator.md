---
id: T-P2-94
title: "Mutation plan enumerator: committed onMutationTestingPlanReady reporter (mutant keys, static/hybrid counts, hunk overlap query)"
phase: P2
lane: process
status: done
owner: wf38-impl-T-P2-94
claimed_at: "2026-12-03T01:21:23Z"
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/mutation-enumerate.mjs"
  - "stryker.config.gate.mjs"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-enumerate.test.ts"
  - "tests/fixtures/mutation-enumerate/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-94 — Mutation plan enumerator

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 3. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

`scripts/mutation-enumerate.mjs` lists, per package and file, every mutant Stryker would run, keyed by (file, mutator, location, replacement), with the static / hybrid / only-static counts and the summed covering-test time, using the real run's exact options; and it answers an overlap query (the mutants whose location overlaps given line hunks).

## Why

D-15 makes every mutation claim rest on an exact mutant set: the merged evidence of an attestation must **equal** the enumeration at its commit, slices are weighted by enumerated mutants, step 65 PR mode selects mutants by hunk overlap (enclosing nodes included), and the front census (T-P2-64 step 0) reads the counts. T-P2-70 wrote a scratch `onMutationTestingPlanReady` reporter that was never committed. Without a committed enumerator, cut-spanning mutants (the `emitExprInner` body `BlockStatement`, 331-949) stay invisible: they fall in no line-range slice.

## Read first

- D-15 (Findings, Decision 3, 4, 11).
- T-P2-70's and T-P2-72's handoffs (the scratch reporter; the instrumenter count 3,054 at main 29a2620c).
- `stryker.config.mjs`, `stryker.config.gate.mjs`; Stryker 10.1.1 `@stryker-mutator/api` reporter `onMutationTestingPlanReady` and `MutantTestPlan` (`plan: "Run" | "EarlyResult"`, `mutant.static`, `netTime`, `testFilter`).

## Deliverables

- `scripts/mutation-enumerate.mjs`: a Stryker plugin reporter that captures the mutation testing plan and stops before any mutant runs, plus a CLI (`--package <pkg>`, optional `--mutate <spec>`, `--json`, `--overlap <file>:<l1>-<l2>[,…]`). Output is canonical JSON (sorted keys, no clock, no absolute path).
- Helper exports used by later tasks (T-P2-95, T-P2-96, T-P2-66, T-P2-109): `mutantKey(mutant)`, `enumerate(pkg, options)`, `overlapping(plan, hunks)`.
- Tests in `tests/mutation-enumerate.test.ts` (fixtures under `tests/fixtures/mutation-enumerate/`), and any shared gate assertion in `tests/mutation-gate.test.ts`.

## Instructions

1. Commit the reporter from T-P2-70's scratch work. It must take Stryker's options from `stryker.config.mjs` unchanged (same `mutate`, skip list, `ignoreStatic` per profile, `coverageAnalysis`), so its mutant set is the real run's.
2. Per file, emit: the sorted mutant keys; counts `{ total, static, hybrid, onlyStatic }` (hybrid = a mutant covered both at load time and by a test; only-static = covered only at load time); the summed covering-test `netTime`.
3. Implement the overlap query: a mutant overlaps a hunk when its `[start, end]` location range intersects the hunk's lines, so an enclosing `if`, block or function body containing a changed line is selected (unlike Stryker's `locationIncluded`, which needs full containment).
4. Measure at pinned commit **c6ec02b7**: run the enumerator for `packages/translate/src/expr.ts`, and run Stryker's own instrumenter (a dry run with identical options) at c6ec02b7. Record both counts in the handoff. T-P2-72's 3,054 came from an earlier commit and is not the target.
5. Using the T-P2-83..92 ranges re-derived at c6ec02b7, list the mutants that fall in no slice under `locationIncluded`; the `emitExprInner` body `BlockStatement` must be among them.

## Acceptance criteria

- [x] at pinned commit c6ec02b7, the enumerator's `expr.ts` mutant count equals the count from Stryker's own instrumenter in a dry run at c6ec02b7 with identical options; both numbers recorded in the handoff
- [x] the enumerator identifies the `emitExprInner` `BlockStatement` as in no T-P2-83..92 slice (the handoff lists every such cut-spanning mutant key)
- [x] the overlap query selects a mutant whose node encloses a one-line hunk (test)
- [x] its tests are mutation-tested: for every guard of the reporter, the key function and the overlap query, the handoff lists `mutation → killing test` (§7 implementer mutations)
- [x] two runs at the same commit give byte-identical JSON
- [x] `npx vitest run tests/mutation-enumerate.test.ts tests/mutation-gate.test.ts` green
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Pitfalls

- Stryker instruments before the dry run; the plan event fires after the dry run, so the enumeration needs a green dry run. Record its duration.
- A plan captured under `ignoreStatic` reports only-static mutants as `EarlyResult` Ignored: they still count in the enumeration.

## Out of scope

- Scoring (T-P2-95); the ledger and verifier (T-P2-96); PR-mode selection (T-P2-66).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-94"; record D-15.

### 2026-12-03T03:55Z · wf38-impl-T-P2-94 · in-progress → review
- Did:
  - `scripts/mutation-enumerate.mjs`: a Stryker reporter plugin (`tsl-mutation-plan`, declared in `declareClassPlugin`'s shape because `@stryker-mutator/api` is not a direct dependency; the shape is pinned to the installed api by a test) whose `onMutationTestingPlanReady` copies the plan and empties the announced array, so `MutationTestExecutor` runs nothing (`makePlan` returns the array it announced; the planner, executor and broadcast sources are pinned by a test). A worker (`--worker`) runs Stryker in-process with `configFile: "stryker.config.mjs"` (the same file and the same `TSL_STRYKER_PACKAGE` / `TSL_STRYKER_MUTATE` environment as the real run) plus only `ENUMERATION_OVERRIDES` = plugins (append), reporters, `incremental: false`, a separate `tempDirName`, `thresholds.break: null`, `concurrency: 1`; a test asserts none of them is a mutant-set option and that every mutant-set option of the merged options equals stryker.config.mjs's for tsir, front and translate. The worker fails if no plan was announced or any mutant was tested.
  - Output (canonical JSON, sorted keys, no clock, no absolute path): per file the mutants ordered by location with `key`, location (1-based schema positions), mutator, replacement, `static`, `tests` (covering-test count), `plan` (+ `status` for early results), and counts `{ total, static, hybrid, onlyStatic }`; package totals. Duplicate keys are refused.
  - Exports: `mutantKey(file, mutant)` (`<file>:<l>:<c>-<l>:<c> <mutator> <JSON replacement>`; a report mutant keyed with its `files` key gets the same key), `enumerate(pkg, { mutate, timing })`, `overlapping(plan, hunks)` (line-range intersection, so enclosing nodes are selected), `outside(plan, ranges)` (mutants of the ranges' files that no range includes under Stryker's `locationIncluded`), `parseHunks`, `buildPlan`, `canonicalJson`, `workerEnv`, `assertCaptured`. CLI: `--package`, `--mutate`, `--json`, `--timing`, `--overlap`, `--outside`, `--plan <saved enumeration>` (queries without a Stryker run).
  - `tests/mutation-enumerate.test.ts` (36 tests; fixtures `tests/fixtures/mutation-enumerate/plan-event.json`, a recorded-shape plan event, and `enumeration.json`, its canonical enumeration); two of them run the real enumerator on tsir (`ids.ts`, and a narrowing that matches nothing). Added to `SPAWNING_TESTS` (membership-only, §8: counted inside touches).
- Acceptance:
  - c6ec02b7 counts (detached worktree at c6ec02b7, the enumerator of commit 3e959b67 copied in untracked; Stryker configs are identical between c6ec02b7 and this branch): `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts --json` → exit 0, **3,054** mutants (`static` 1,632 = hybrid 1,609 + only-static 23; plans: 3,031 Run, 23 EarlyResult Ignored under translate's `ignoreStatic`); Stryker's own instrumenter, `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts npx stryker run stryker.config.mjs --dryRunOnly` at c6ec02b7 → exit 0, "Instrumented 1 source file(s) with **3054** mutant(s)". Equal.
  - Dry-run durations (pitfall 1): enumeration run 1: wall 307 s, dry run 5 min 3 s (1,854 tests, net 268 s), load 22-30; run 2: wall 470 s, dry run 7 min 46 s, load 19-25; instrumenter `--dryRunOnly`: wall 274 s, dry run 4 min 29 s, load 22-28.
  - Cut-spanning mutants: slice ranges re-derived from the T-P2-83..92 anchors at c6ec02b7: s01 1-330, s02 331-482, s03 483-638, s04 639-803, s05 804-949 (closing brace of `emitExprInner`), s06 951-1217, s07 1218-1438, s08 1439-1605, s09 1606-1777, s10 1778-1926. `node scripts/mutation-enumerate.mjs --plan <run 1> --outside "packages/translate/src/expr.ts:1-330,331-482,483-638,639-803,804-949,951-1217,1218-1438,1439-1605,1606-1777,1778-1926"` → exactly one key: `packages/translate/src/expr.ts:331:73-949:2 BlockStatement "{}"` (the `emitExprInner` body). Cross-checked with an independent Python count over the same JSON: same single key; per-slice counts 324, 280, 284, 313, 259, 369, 365, 320, 356, 183 (sum 3,053, + 1 cut-spanning = 3,054).
  - overlap selects an enclosing node for a one-line hunk: test "selects a mutant whose node encloses a one-line hunk" (hunk `src/a.ts:12` selects the body 10-21; line 15 selects body and condition) → pass.
  - determinism: the two translate runs at c6ec02b7 → `cmp` identical, sha256 `9db5755ddbd018b32d6aca6c7656a5f5d6fa676a39a0f1f313e5cbca2c58f39a` both; tsir `ids.ts` twice on the branch (before and after the final temp-dir change) → identical. `--timing` output (Stryker's `netTime`, a clock reading) is the documented exception and is not byte-stable.
  - `npx vitest run tests/mutation-enumerate.test.ts tests/mutation-gate.test.ts` (with `tests/vitest-projects.test.ts`, `tests/test-tree-purity.test.ts`) → 4 files, 95 passed.
  - `pnpm check` (§7 exception (a): `scripts/**` changed; detached, worktree). Run 1 at 29cc3908 → exit 1: besides the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, `tests/test-tree-purity.test.ts` "no script … creates a scratch directory outside the OS temp root" flagged the worker's hand-over dir under `.reports/tmp`; fixed (now under `os.tmpdir()`, e295e4d8). Run 2 at e295e4d8 (confirming the fix, as §7 allows) → exit 0, "run-check: all steps passed", 94 steps; vitest 1 failed | 424 passed files, 3 failed | 14,599 passed tests, the 3 = the KNOWN-FAILURE baseline. The acceptance tick is the reviewer's (solo, §9 step 5 under exception (a)).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → 0 (636 tasks valid; stale-tracker warning only, by design on a branch). No generator's output can change (no regenerated artifact listed or touched).
- Pre-review gate: no `packages/<pkg>/` in the diff (no package suite); no check-step consumes the new script or fixtures; the `SPAWNING_TESTS` membership change ran `npx vitest run tests/vitest-projects.test.ts tests/mutation-enumerate.test.ts` → pass.
- Implementer mutations (each applied alone to the script, `npx vitest run tests/mutation-enumerate.test.ts`), 56 run, 56 killed (5 survived round 1: M4, M10, M13, M25, M55; each got a test and was re-run killed):
  - reporter: M1 plan not emptied → "copies the announced plan and empties the array…" and the real tsir run; M2 double-announcement guard → same test; M3 `coveredBy ?? []` removed → counts/key tests; M4 `static === true` loosened → same capture test (bare plan without `static`); M5 early-result netTime not zeroed → timing test; M6 status kept for Run plans → ordering/canonical tests; M56 covering-test count zeroed → counts test.
  - key: M7 end column dropped → key test; M8 replacement not JSON → key test; M9 positions not 1-based → report-key test.
  - order and counts: M10 end ignored → "orders mutants at one start by end, then by key"; M11 no key tie-break → same; M12 non-static not skipped → counts test; M13 hybrid/only-static swapped → "tells hybrid from only-static…"; M14 duplicate guard → "refuses a duplicate key"; M15/M16/M17 timing and status fields → timing and ordering tests.
  - overlap: M18 start strict, M19 end strict, M20 file ignored, M21 containment instead of intersection → overlap tests. outside: M22, M23 strict ends, M24 all files, M25 range file ignored → outside tests.
  - hunks: M26 file not inherited, M27 no-file guard, M28 l1 ≥ 1, M29 l1 ≤ l2, M30 malformed guard, M31 single line → parseHunks/outside tests. M32 canonical JSON unsorted → canonical tests.
  - options: M33 plugins not appended, M34 reporters kept, M35 incremental, M36 sandbox, M37 break kept, M38 concurrency → options tests. Worker: M39-M41 `workerEnv` lines → "selects the package…"; M42/M43 `assertCaptured` guards → "fails when no plan was announced, or when a mutant ran anyway"; M44 worker exit unchecked → "fails, naming the worker's exit…"; M45 package check → "exits 1 … on an unknown package".
  - CLI: M46-M50 `parseArgs` guards → "parses its flags…"; M51 hunk pre-validation → "exits 2 with the usage … before any Stryker run"; M52 format check → "exits 1 on a file that is not an enumeration…"; M53/M54 query rendering → CLI tests; M55 timing not passed to `buildPlan` → the real tsir run (with `timing`).
- `git diff --stat main...HEAD`: 6 files: the script, the test, the two fixtures (all in touches), the own task file, and the one `SPAWNING_TESTS` line in `vitest.config.ts` (membership-only, §8). Tracker diff empty. `stryker.config.gate.mjs` and `tests/mutation-gate.test.ts` are in touches but unchanged (no shared gate assertion was needed).
- Tree: e295e4d8 (pre-handoff); base 749407e4.
- Baseline-only: yes (implementer run 2).
- Flakes: in run 1, the "Stryker fails" real test's worker died on `ENOENT, scandir .reports/tmp/ratchet-probe-*` inside Stryker's `Sandbox.symlinkNodeModulesIfNeeded` (it walks the whole repository for `node_modules`, ignoring `ignorePatterns`, while another test deletes its temp dir). That test expected a failure, so it passed, but the same race can hit the real `ids.ts` test under `pnpm check`: the two real-Stryker tests carry `retry: 2` with the reason in a comment. Load during the runs: 1-min 6-45.
- Evidence (gitignored, worktree): `.tmp/c6ec/expr-enum1.json`, `expr-enum2.json`, their Stryker logs, `expr-dryrun.log`, `cut-spanning.txt`, `measure.log`; mutation logs `.tmp/mutations-round1.txt`, `.tmp/mutations.txt`; full-check logs `.tmp/full-check-1.log`, `.tmp/full-check.log`.
- Deviations (for the reviewer):
  1. Instruction 1 says to commit T-P2-70's scratch reporter: it was never committed and is not on disk anywhere in the repository, so the reporter is written new to the same design (`onMutationTestingPlanReady`, plan only, real options).
  2. The summed covering-test `netTime` (instruction 2) is emitted only with `--timing` (per file and in total), because it is a clock reading from the dry run and the acceptance requires byte-identical JSON and "no clock" output. Everything else instruction 2 lists is in the default output.
  3. Additions beyond the deliverables, kept small: the `outside` query (what instruction 5 measures, reusable by T-P2-83..92 and T-P2-96), `--plan` (queries on a saved enumeration), and `concurrency: 1` in the overrides (only the dry run's runner works; it does not change the planner's input).
  4. "`ignoreStatic` per profile": the profile table does not exist yet (T-P2-100); the enumerator reads stryker.config.mjs as it is, so it follows whatever `ignoreStatic` the config sets.
- Open: none. Next: T-P2-95/96/66/109 can import `mutantKey`, `enumerate`, `overlapping`, `outside`; T-P2-83..92 can cite the c6ec02b7 ranges and per-slice counts above.

### 2026-12-03T04:40Z · wf38-rev-T-P2-94 · review → done (approved, solo)
- Solo: §7 exception (a) (`scripts/mutation-enumerate.mjs`), so §9 step 5 full gate run once by the reviewer and merged alone (train: solo).
- Step 1 (diff): 6 files, all in touches plus the own task file and one `SPAWNING_TESTS` line in `vitest.config.ts` (membership-only, §8). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables present (reporter plugin + CLI with `--package/--mutate/--json/--overlap`, exports `mutantKey`, `enumerate`, `overlapping`, tests and fixtures); out-of-scope items (scoring, ledger, PR-mode selection) untouched. Planner source read (`mutant-test-planner.js`): `coveredBy` is the per-test coverage in every branch, so hybrid = static ∧ tests > 0 is correct; `toSchemaPosition` (+1 line, +1 column) matches the key's 1-based positions, so report keys line up.
- Deviations judged: (1) confirmed: T-P2-70's reporter exists only as prose in its handoff (`git log --all -S onMutationTestingPlanReady`: only plan/handoff commits); (2) accepted: netTime is a clock reading and the acceptance demands clock-free byte-identical JSON, `--timing` keeps instruction 2 reachable; (3) accepted, small and tested; (4) accepted: the profile table is T-P2-100's; (5) accepted (§8 SPAWNING_TESTS rule); (6) fine; (7) accepted: `retry: 2` only on the two real-Stryker tests, the reason is Stryker's sandbox walk, a genuine failure fails every try; (8) claim commit 749407e4 on main seen.
- Step 2 (acceptance, re-run independently in a detached worktree at c6ec02b7, the branch script copied in untracked, worktree removed after):
  - `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts --json` → exit 0, wall 252 s (dry run 4 min 10 s): counts `{total 3054, static 1632, hybrid 1609, onlyStatic 23}`, plans 3031 Run + 23 EarlyResult Ignored, `ignoreStatic: true`, no absolute path.
  - `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts npx stryker run stryker.config.mjs --dryRunOnly` → exit 0, wall 241 s, "Instrumented 1 source file(s) with 3054 mutant(s)". Equal.
  - second enumeration run → exit 0, wall 262 s; `cmp` identical; sha256 `9db5755ddbd018b32d6aca6c7656a5f5d6fa676a39a0f1f313e5cbca2c58f39a` for both, equal to the implementer's (a different worktree path, so also no path leak).
  - `--plan <run A> --outside "packages/translate/src/expr.ts:1-330,331-482,483-638,639-803,804-949,951-1217,1218-1438,1439-1605,1606-1777,1778-1926"` → exactly `packages/translate/src/expr.ts:331:73-949:2 BlockStatement "{}"`. Ranges checked against the anchors at c6ec02b7 (331 `function emitExprInner`, 483 `case "logic"`, 639 `case "call"`, 804 `case "spreadUpdate"`, 949 its closing brace, 951 `type RecordDecl`); own per-slice count 324/280/284/313/259/369/365/320/356/183.
  - `npx vitest run tests/mutation-enumerate.test.ts tests/mutation-gate.test.ts tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 4 files, 95 passed (before and after rebase).
- Step 3 (independent probes, each alone, `npx vitest run tests/mutation-enumerate.test.ts`; 15 implementation + 4 test mutations):
  - killed: R1 absolute file in keys; R4 plan reassigned (`event.mutantPlans = []`) instead of emptied → real tsir run (worker refuses the tested mutants); R5 timing delete inverted; R6 hunk items untrimmed; R8 overlap end bound uses start line; R9 `TSL_STRYKER_INCREMENTAL` kept; R12 column not shifted; R13 `mutate` echoed from env; R15 base plugins dropped.
  - equivalent on reachable inputs: R10 `options.root` ignored (no caller passes it); R11 signal → 0 (the missing hand-over file still throws); R14 status kept on Run plans (Stryker sets no status on a Run plan).
  - survivors, non-blocking (recorded for T-P2-95/96, which read these fields): R2 start column dropped from `compareMutants` (order inside one start line by end/key; output stays deterministic, keys unchanged); R3 the worker's `ignoreStatic` echo forced to `false` (only tsir, where it is false, runs for real; verified `true` for translate by the c6ec02b7 run above); R7 the text summary's file sort removed (`--plan` inputs are already sorted). None affects the mutant set, keys, counts, overlap or the plan capture.
  - test mutations, all killed: TM1 outside expectation emptied; TM2 hybrid/only-static expectation swapped; TM3 real run expecting a status on Run plans; TM4 failing-worker test expecting success.
  - interface probe on the real enumeration: `--overlap packages/translate/src/expr.ts:500` → the `emitExprInner` body, the `case "logic"` block and its condition, and the enclosing inner block (enclosing nodes selected); `--package nope` → exit 1; `--overlap x.ts:0` → exit 2 with usage.
- Step 4 (cheap gates, branch): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → 0 (stale-tracker warning only, by design). No generator output can change; no regenerated artifact listed, so R4 is a no-op.
- Step 5: rebased onto main 029d446c (clean); pre-merge vitest set above → 95 passed; `node scripts/check-plan.mjs` → 0 (642 tasks). Full gate once, detached, at 1c886cea: `pnpm check` → exit 0, "run-check: all steps passed" (94 steps ok); vitest 1 failed | 424 passed files, 3 failed | 14,599 passed tests, the 3 failures = the KNOWN-FAILURE `evaluate-decision.differential` baseline; `tests/mutation-enumerate.test.ts` 36 passed, no retry needed. Load 1-min 5-10 during the run.
- Baseline-only: yes.
- Evidence (gitignored, worktree, removed with it): `.tmp/rev94/enumA.json`, `enumB.json`, `dry.log`, `full-check.log`.
