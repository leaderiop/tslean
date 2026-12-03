---
id: T-P2-76
title: "Translate Stryker raise, area emit: print.ts, program.ts, facade.ts, translation.ts, types.ts, oracle.ts, externals.ts, shapes.ts, unions.ts, refusal.ts, library-args.ts ≥ 80 (ignoreStatic)"
phase: P2
lane: translate
status: done
owner: wf35-impl-T-P2-76
claimed_at: 2026-12-02T12:48:53Z
size: M
priority: normal
depends_on: [T-P2-70]
human_gate: null
touches:
  - "packages/translate/test/mutation-emit*.test.ts"
  - "packages/translate/test/fixtures/mutation-emit*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-76 — translate area `emit` reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> Part of the split of T-P2-65's package goal; T-P2-69 closes the package. Read T-P2-68's handoff (the per-file table, the probe switch) and T-P2-65's (`mutation-type-decls.test.ts`, the model for these tests).

## Goal

`TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/print.ts,packages/translate/src/program.ts,packages/translate/src/facade.ts,packages/translate/src/translation.ts,packages/translate/src/types.ts,packages/translate/src/oracle.ts,packages/translate/src/externals.ts,packages/translate/src/shapes.ts,packages/translate/src/unions.ts,packages/translate/src/refusal.ts,packages/translate/src/library-args.ts npx stryker run stryker.config.mjs` exits 0 (score ≥ 80, static mutants ignored per T-P2-70).

## Instructions

1. Measure the area with the narrowed run above (`TSL_STRYKER_INCREMENTAL=1`, under the §14 load guard). List survivors and no-coverage per file.
2. Kill them in new in-process files `packages/translate/test/mutation-emit*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-emit*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them.
3. Timeouts count as detected: check each Timeout is a real non-termination (`Hit limit reached`), not a slow test; list the rest as survivors.
4. Equivalent mutants: record each with the reason; above 2 % of the area, stop and report (§10).

## Acceptance criteria

- [x] the narrowed run exits 0; cite score, Ignored count, and the report path
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*'` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Other areas; the config (T-P2-70); the package close (T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P2-68's re-measure and the owner's standing instruction to take the orchestrator's recommendation (2026-12-01): translate's score is measured with Stryker's `ignoreStatic` (T-P2-70), and the raise is split per area.

### 2026-12-02T19:52Z · wf35-impl-T-P2-76 · in-progress → review
- Did: seven new in-process test files, `packages/translate/test/mutation-emit-{print,types,shapes,facade,program,oracle,translation}.test.ts` (332 tests, no process spawned, no fixtures needed). They pin the spec behaviour of the printer (surrogates, raw delimiters, comments), the type mapper, unions, refusals, library argument types, shapes, externals, facade rows, the program graph (references, emitOrder, the throws/fixedError/meetsFunctionField/reachesExternal closures, link, import and type-only cycles), the DRT oracle files and translate()'s file assembly, outcome lines and project refusals. Every translation is built inside its `it`, because a mutant is active per test and code run at collection time escapes it.
- Acceptance:
  - `TSL_STRYKER_INCREMENTAL=1 TSL_STRYKER_CONCURRENCY=6 TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=<the 11 files as packages/translate/src/... paths> npx stryker run stryker.config.mjs`: exit 0. Score 95.05 (covered 95.13). Killed 2275, Timeout 31, Survived 118, NoCoverage 2, Ignored 175. Report: `.reports/tmp/stryker/translate/mutation.json`, 309 min. Per file: externals 93.33, facade 94.20, library-args 95.24, oracle 94.79, print 95.77, program 93.47, refusal 100, shapes 96.57, translation 97.96, types 95.68, unions 96.83.
  - Timeouts: 28 of 31 have statusReason `Hit limit reached`, so they are real. Three have no reason: program.ts:385, oracle.ts:197 and print.ts:72. Counted as survivors, the score is 94.93.
  - `npx vitest run packages/translate`: exit 0, 121 files, 2381 tests passed.
  - `git diff main...HEAD -- 'stryker.config.*'`: empty.
  - `pnpm check` exits 0: deferred to §9 step 5.
  - `pnpm typecheck:packages`: exit 0, 0 errors.
  - `node scripts/check-front-hygiene.mjs`: exit 0.
  - `node scripts/check-plan.mjs`: exit 0.
  - `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts`: exit 0, 39 passed.
  - `npx vitest run packages/translate/test/mutation-emit`: exit 0, 332 passed.
- Tree: tests at c4694505, tree 7b0898f61a4a10d1cd37ff990d617019978bb5d9. Base c5104ea2.
- Baseline-only: no.
- Probes: the Stryker run above is the mutation evidence. The diff adds tests only and no guard.
- Equivalents: 27 of 2426, 1.11 %, under the 2 % limit.
  - 25 are sort comparators `a < b ? -1 : a > b ? 1 : 0` at program.ts:215, oracle.ts:131, externals.ts:114, shapes.ts:119 and translation.ts:221. Each was mutated to `<=`, `>`→true/false, `>=` and `<=`. The keys are distinct by construction (ids, Lean names, module paths), and Array.prototype.sort only reads whether the result is negative, so the order never changes. This was checked by experiment on random distinct keys.
  - 2 are switch arms emptied into the arm that follows them, which returns the same value: print.ts:63 `default:` and print.ts:96 `case "match":`.
  - The other survivors are not claimed as equivalent. They are mostly defensive walk checks in program.ts (`typeof v === "object"`, `node.type !== undefined`, memo caches). They still count against the score.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: `.reports/tmp/stryker/translate/mutation.json` (worktree); commits 02c65fe5..c4694505.
- Deviations:
  1. The goal command in this file's Goal spells all 11 paths, and I ran that. The orchestrator's prompt shortened it to `packages/translate/src/print.ts,program.ts,...`. That form mutates only print.ts ("Found 1 of 3448 file(s)"), so I ran with full paths.
  2. I did not measure first with the full config (step 1). That run projected about 14 h while the area was unkilled. I measured with a scratch dev-loop config that ran only the new files. It was untracked and deleted, and never committed. The final measurement is the authoritative one.
- Open: none.
- Next: the reviewer can sample the survivors with the report. 118 survivors remain, 42 of them in program.ts.


### 2026-12-02T20:07Z · wf35-rev-T-P2-76 · review → in-progress (changes requested)
- §9.1 diff: the task file and seven `packages/translate/test/mutation-emit-*.test.ts` files, all inside `touches`. No `src` change and no fixture directory. Tracker diff is empty. `git diff main...HEAD -- 'stryker.config.*'` prints 0 lines. No `vitest.config.*` change. The new files start no process: grep for spawn, execa, child_process and execFile finds none, and there is no `.only` or `.skip`. The tests assert emitted Lean text and model rules, not mutant text.
- Deviations judged:
  1. Spelled-out mutate list: accepted. It is the task's Goal command.
  2. No full-config measure first: accepted. T-P2-73 set the precedent, and the final run is a full-config run.
- Report checked (`.reports/tmp/stryker/translate/mutation.json`, pre-rebase tree): Killed 2275, Timeout 31, Survived 118, NoCoverage 2, Ignored 175, 11 files. These match the handoff, and so do the three Timeouts with no reason.
  - Equivalence claims sampled against the source:
    - print.ts mutant 962 (`case "match"` emptied into `case "raw"`): equivalent. Match text always contains a space, so the raw arm parenthesises it too.
    - print.ts mutant 908 (`default:` emptied): equivalent. It returns `undefined`, which is falsy where the result is read.
- Rebased onto main feecd8a7. The rebase applied cleanly and the branch now carries the rebased commits.
- Pre-merge gate on the rebased tree:
  - `npx vitest run packages/translate`: **exit 1**. 125 files, 2393 passed, **1 failed**: `mutation-emit-shapes.test.ts > externalSignature > spells literals by their carrier, and every container`.
  - `pnpm typecheck:packages`: exit 0.
  - `node scripts/check-front-hygiene.mjs`: exit 0.
  - `node scripts/check-plan.mjs`: 620 tasks valid, 1 warning (stale tracker, expected on a branch).
- Reviewer probes (§9.3): four by-hand mutations, each run against `npx vitest run packages/translate/test/mutation-emit`. All were killed:
  - print.ts `isWellFormedUtf16`, `u <= 0xdbff` → `<`: 4 tests failed in mutation-emit-print.
  - program.ts `across.length > 0` → `> 1` (TSL-E511): 4 tests failed in mutation-emit-program.
  - oracle.ts foreign-import `.sort()` removed: killed by "the foreign imports are sorted…".
  - externals.ts (main's new T-P0-36 branch), `params.length === 0` → `=== 1`: killed by "the receiver is the first parameter…".
  - Survivors: none.
- Findings:
  - [ ] **1 (rebase break).** On the tree rebased onto main feecd8a7, `mutation-emit-shapes.test.ts` "spells literals by their carrier, and every container" fails. It expects `(p10 : (TsLean.JsResult ε TsLean.JsNum))` for a zero-parameter function argument. Since ca97c208 (T-P0-36, `externals.ts` `generalisedType`), that argument is typed `(Unit → TsLean.JsResult ε TsLean.JsNum)`, a function of `Unit`. Update the expectation to the new spec behaviour, then re-run `npx vitest run packages/translate` (whole suite, green).
  - [ ] **2 (score measured on stale sources).** Since the measured base c5104ea2, main changed two of the area's files:
    - `externals.ts`: ca97c208 (T-P0-36).
    - `unions.ts`: 6888be7d (T-P6-14), plus b0d373f8 and 76285587 (T-P2-79), 56 lines changed.

    The 95.05 figure therefore scores mutants that no longer exist and misses the new ones. Re-run the Goal command on the rebased tree. `TSL_STRYKER_INCREMENTAL=1` may reuse the unchanged files' results. Cite the new score, the Ignored count, the per-file scores for externals.ts and unions.ts, and the report path. List any new survivors in those two files, and either kill them or give a reason each is equivalent. Keep the equivalents at or under 2 %.
- baseline-only: n/a (no full gate; changes requested).
- Verdict: changes requested.

### 2026-12-02T23:20Z · wf35-impl-T-P2-76 · in-progress → review
- Base: main feecd8a7 (the reviewer's rebase). The branch head before this fix was ae9f8f7d.
- Finding 1 (rebase break): fixed. `mutation-emit-shapes.test.ts` "spells literals by their carrier, and every container" now expects `(p10 : (Unit → TsLean.JsResult ε TsLean.JsNum))`. Since T-P0-36 (ca97c208, `externals.ts` `generalisedType`), a zero-parameter function argument is a function of `Unit`.
  - `npx vitest run packages/translate/test/mutation-emit-shapes.test.ts`: exit 0, 53 passed.
  - `npx vitest run packages/translate`: exit 0, 125 files, 2394 passed.
- Finding 2 (score on stale sources): re-measured on the rebased tree.
  - Command: `TSL_STRYKER_INCREMENTAL=1 TSL_STRYKER_CONCURRENCY=6 TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=<the 11 files as packages/translate/src/... paths> npx stryker run stryker.config.mjs`.
  - Incremental reuse: "2 files changed (+61 -22)" in mutants and "8 files changed (+17 -4)" in tests. 2268 of 2635 results were reused and 189 mutants were re-tested.
  - Result: exit 0, 114 min. Score **95.48** (covered 95.56). Killed 2305, Timeout 41, Survived 109, NoCoverage 2, **Ignored 178**.
  - Report: `.reports/tmp/stryker/translate/mutation.json` (worktree).
  - Per-file scores: **externals.ts 93.59** (146 killed, 10 survived). **unions.ts 97.73** (85 killed, 1 timeout, 2 survived, 10 ignored).
  - Other files: facade 94.20, library-args 95.24, oracle 94.46, print 95.77, program 94.84, refusal 100, shapes 97.06, translation 97.96, types 95.68.
  - Code main changed in the area:
    - `externals.ts` `generalisedType` `fn` arm (lines 62-67, T-P0-36): 13 mutants, all killed.
    - `unions.ts` changes (lines 1-10 and 55 to the end: `tagTerm`, `tagType`, `ctorIdent`, `helperScope`, the boolean-tag `asSuffix`): 52 killed, 8 ignored (static), 1 Timeout. The Timeout is line 96 StringLiteral `""`, a real loop (`Hit limit reached (2401/2400)`): with `""` appended, the `while (ctors.has(binder))` loop never ends.
  - **New survivors in externals.ts and unions.ts: none.** The 12 survivors in these two files are the pre-rebase report's own survivors, moved by +4 lines. They are the same mutators with the same replacements:
    - externals.ts:102: 4 regex mutants.
    - externals.ts:115: `!found.has` → true.
    - externals.ts:118: 5 sort-comparator mutants. They were already among the 27 equivalents.
    - unions.ts:31 and 41: `false`.
  - Equivalents: still the 27 of the first handoff (25 sort comparators, 2 print.ts switch arms). That is 27 of 2457 non-ignored mutants, **1.10 %**, under the 2 % limit.
  - Timeouts: 27 of 41 have `Hit limit reached`. 14 have no reason: print.ts 72 and 115 (2 mutants), program.ts 164, 205, 215 (2), 344 (2), 372, 385 and 547 (2), and shapes.ts 115. The pre-rebase run had 3. The rise matches the load during the run (`/proc/loadavg` 28.17 26.99 25.98 mid-run and 21.89 29.24 37.00 at the end). Counted as survivors, the score is 2332/2457 = **94.91**, still ≥ 80.
- Cheap gates (rebased tree):
  - `pnpm typecheck:packages`: exit 0.
  - `node scripts/check-front-hygiene.mjs`: exit 0.
  - `node scripts/check-plan.mjs`: exit 0. 620 tasks valid, 1 warning (stale tracker, expected on a branch).
  - `git diff main...HEAD -- 'stryker.config.*'`: empty.
  - `git diff --name-only main...HEAD`: the task file and the 7 `mutation-emit-*.test.ts` files, all inside `touches`.
- Pre-review gate: `npx vitest run packages/translate` green (above). Check-steps: none apply, because the diff changes tests only and no generator input.
- `pnpm check` exits 0: deferred to §9 step 5 (or the train, §9.1).
- Implementer mutations: none apply. The fix changes one test expectation and adds no guard. The Stryker run above is the mutation evidence.
- Baseline-only: n/a (no full check by the implementer).
- Flakes: none in vitest.
- Open: none.

### 2026-12-02T23:45Z · wf35-rev-T-P2-76 · review (approved (train))
- Re-review after changes requested (§9 steps 1-4 on the new diff, finding-specific checks, pre-merge gate). Rebased onto main c50f9f72; applied cleanly. Since feecd8a7, main changed `packages/front/src/types.ts` and translate tests (T-P2-77) and plan files only; no file of the area's mutate list changed.
- §9.1 diff: the task file and the 7 `packages/translate/test/mutation-emit-*.test.ts`, all inside `touches`. Tracker diff: empty. `git diff main...HEAD -- 'stryker.config.*'`: 0 lines. No `vitest.config.*` change. No spawn/execa/child_process/execFile and no `.only`/`.skip` in the new files. Deviations: none new; the two earlier ones stay accepted.
- Finding 1 (rebase break): fixed. The c0b3ebe5 hunk is the one expectation `(p10 : (Unit → TsLean.JsResult ε TsLean.JsNum))`, which matches `externals.ts` `generalisedType` `fn` arm on main.
- Finding 2 (stale sources): fixed. Checked the cited report `.reports/tmp/stryker/translate/mutation.json` (worktree, 23:02) myself:
  - counts: Killed 2305, Timeout 41 (27 `Hit limit reached`, 14 no reason), Survived 109, NoCoverage 2, Ignored 178; per file externals 146 K / 10 S, unions 85 K / 1 T / 2 S / 10 I. Standard score 95.48. These match the implementer's handoff.
  - every one of the 11 files' `source` in the report is byte-equal to the file on the rebased tree (main c50f9f72).
  - enumeration complete: a fresh `@stryker-mutator/instrumenter` 10.1.1 pass over each file gives the same mutant count as the report (402, 691, 345, 251, 147, 308, 156, 204, 98, 12, 21 = 2635).
  - strict full-denominator score (D-15 Decision 8: Ignored, no-reason Timeouts and unregistered equivalents undetected): (2305 + 27) / 2635 = **88.50**, ≥ 80.
- Acceptance re-run (rebased tree):
  - the narrowed run exits 0: not re-run (a 2 h+ Stryker run under load 24-35); verified from the report as above (sources byte-equal, enumeration complete, counts and score). Ticked line stands.
  - `npx vitest run packages/translate`: exit 0, 126 files, 2397 passed (load 28.08 32.30 34.88).
  - `git diff main...HEAD -- 'stryker.config.*'`: empty.
  - `pnpm check` exits 0: left to the merge train (§9.1).
- Reviewer probes (§9.3), by-hand source mutations, each against `npx vitest run packages/translate/test/mutation-emit`:
  - unions.ts `tagType` `=== "boolean"` → `!==`: killed (mutation-emit-types "the helpers: tsTag over every constructor…").
  - externals.ts `fn` arm `["Unit"]` → `[]`: killed (mutation-emit-shapes "spells literals by their carrier…").
  - externals.ts `params.length === 0` → `!== 0`: killed (2 tests in mutation-emit-shapes).
  - types.ts literal `typeof … === "number"` → `"bigint"`: killed (mutation-emit-types `{"k":"lit","value":1} → TsLean.JsNum`).
  - library-args.ts `rest === true` → `!== true`: killed (2 tests in mutation-emit-types).
  - survivor consistency: externals.ts:115 `!found.has(…)` → `true` (a reported Survived mutant): 332 passed, consistent with the report.
  - not killed by the new files, not blocking: unions.ts `rooted` conditional dropped (Stryker generates no mutant there; the report's only line-97 mutant is killed by union-tag-binder.test.ts) and `tagTerm` `_root_.Bool.` → `Bool.` (not a Stryker mutant; the report's line-62 mutants are killed by literal-tag-unions.test.ts).
- Cheap gates (rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (636 tasks valid, 1 warning: stale tracker, expected on a branch); `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` exit 0, 39 passed.
- Pre-merge gate: whole `packages/translate` suite green (above). Check-steps: none apply (tests only, no generator input). R4: no regenerated artifact listed; none changed.
- D-15 note (conflict reported to the orchestrator): D-15 ("Consequences") says the amendment for claimed T-P2-76 is delivered through its next spawned agent and that §9 review checks it is present. No amendment text was delivered to the implementer or to this review, and the task file carries none, so this task merges under its **old** acceptance. Per T-P2-107 instruction 2, T-P2-107 must recompute it: strict score 88.50 from the report above, but the score rests on cross-commit incremental reuse (2268 of 2635 results reused, base c5104ea2 → feecd8a7, with `externals.ts`/`unions.ts` changed), which D-15 Decision 7 does not permit, so T-P2-107's follow-up (cold run) applies.
- baseline-only: n/a (no full gate here; the train runs it).
- Main moved during this review (T-FLOW-32, train wf37-train-1: `packages/translate/src/expr.ts`, `packages/tsir/src/flows.ts`, translate truthiness tests). Rebased again onto main 4bf9ce37 (clean) and re-ran what it can affect: `npx vitest run packages/translate` exit 0, 126 files, 2398 passed (load 43.10 33.04 34.51); `pnpm typecheck:packages` exit 0; the 11 area files are still byte-equal to the report sources (expr.ts is outside the mutate list).
- Verdict: approved (train).
train: ready

### 2026-12-03T00:15Z · wf35-train-4 · review → done
- Merge train wf35-train-4 (§9.1): carried T-P2-75 then T-P2-76. Both stacked cleanly on main ba953b58. T-P6-18 landed during the first gate and touches `packages/translate`, so the stack was rebuilt cleanly on main 448c5ea7 and the full gate re-run (§9.1 step 6). R4: neither task lists a regenerated artifact, so nothing was regenerated.
- full gate: train wf35-train-4, `pnpm check` exit 0 on stack top fbb8555c (main 448c5ea7 + T-P2-75 + T-P2-76): "run-check: all steps passed"; vitest 415 files, 14375 passed, 3 failed = the 3 known `evaluate-decision.differential` KNOWN-FAILUREs; baseline-only: yes. First gate (main ba953b58, stack top bb77e006): exit 0, 413 files, 14343 passed, same 3 KNOWN-FAILUREs. Load 1-min 17.78 at the start of the second gate, 33.00 at its end.
- Ticked "`pnpm check` exits 0"; status: done. Merged by `git merge --ff-only` from the primary checkout under the §5 lock.
