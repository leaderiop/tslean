---
id: T-P2-74
title: "Translate Stryker raise, area stmt: stmt.ts, funs.ts, loops.ts, backward-mode.ts ≥ 80 (ignoreStatic)"
phase: P2
lane: translate
status: done
owner: wf35-impl-T-P2-74
claimed_at: 2026-12-02T06:16:20Z
size: M
priority: normal
depends_on: [T-P2-70]
human_gate: null
touches:
  - "packages/translate/test/mutation-stmt*.test.ts"
  - "packages/translate/test/fixtures/mutation-stmt*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-74 — translate area `stmt` reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> Part of the split of T-P2-65's package goal; T-P2-69 closes the package. Read T-P2-68's handoff (the per-file table, the probe switch) and T-P2-65's (`mutation-type-decls.test.ts`, the model for these tests).

## Goal

`TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/stmt.ts,packages/translate/src/funs.ts,packages/translate/src/loops.ts,packages/translate/src/backward-mode.ts npx stryker run stryker.config.mjs` exits 0 (score ≥ 80, static mutants ignored per T-P2-70).

## Instructions

1. Measure the area with the narrowed run above (`TSL_STRYKER_INCREMENTAL=1`, under the §14 load guard). List survivors and no-coverage per file.
2. Kill them in new in-process files `packages/translate/test/mutation-stmt*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-stmt*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them.
3. Timeouts count as detected: check each Timeout is a real non-termination (`Hit limit reached`), not a slow test; list the rest as survivors.
4. Equivalent mutants: record each with the reason; above 2 % of the area, stop and report (§10).

## Acceptance criteria

- [x] the narrowed run exits 0; cite score, Ignored count, and the report path
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*'` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): train wf35-train-5, baseline-only

## Out of scope

- Other areas; the config (T-P2-70); the package close (T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P2-68's re-measure and the owner's standing instruction to take the orchestrator's recommendation (2026-12-01): translate's score is measured with Stryker's `ignoreStatic` (T-P2-70), and the raise is split per area.

### 2026-12-02T18:30Z · wf35-impl-T-P2-74 · in-progress → review
- Did: 8 new in-process test files, all inside touches, no source change. No process is spawned.
  - `mutation-stmt-loops.test.ts`: `loops.ts` scope analysis.
  - `mutation-stmt-backward.test.ts`: `backward-mode.ts` mode, write-backs and late-write lambdas, with a ProgramIndex double.
  - `mutation-stmt-pure.test.ts`: `completesNormally`, `unreachableEnd`, `definitelyAssigned`, `stripSwitchBreaks`.
  - `mutation-stmt-constants.test.ts`: `emitConstant`, dead zone and evaluation blockers, through `translate()`.
  - `mutation-stmt-backward-emit.test.ts`: the text rules of `backward-mode.test.ts` without its Node/Lean parts, plus line pins. That file is a SPAWNING_TESTS file the mutation run leaves out, the same pattern as T-P2-65's `mutation-type-decls.test.ts`.
  - `mutation-stmt-emission.test.ts`: 35 whole probe bodies of statement emission (loops, `for…of`, carrying `try`, `switch`, jumps, refusals) via `translateOne`. Fresh names are normalised `x_N`. The constructs are the ones `loops.test.ts` and the try-state/switch tests run against Node in Lean. Each body is pinned as emitted on main at the branch point. It is a regression pin, not a new semantic claim.
  - `mutation-stmt-funs.test.ts`: `errorTypeOf`, `isPureBody`, `elaborationDepth` and `flatLadderCost` leading-word rules, and `emitFunction` empty, backward and E501 bodies.
- Measurement (instruction 1). `TSL_STRYKER_INCREMENTAL=1 TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/stmt.ts,packages/translate/src/funs.ts,packages/translate/src/loops.ts,packages/translate/src/backward-mode.ts npx stryker run stryker.config.mjs`:
  - run 1, after the loops/backward-mode tests only. 453 min, load 20 to 98. Exit 1, 76.60 %: 1830 Killed, 69 Timeout (only 6 hit-limit; the 63 time-based ones are survivors per instruction 3), 458 Survived, 122 NoCoverage.
  - Per file: funs.ts 56.12 (401 K, 258 S, 68 NC), stmt.ts 81.79 (1027 K, 190 S, 50 NC), backward-mode.ts 95.63, loops.ts 100.
  - Main gaps: funs.ts `deadZoneBlocker`/`evaluationBlocker`/`emitConstant` (their only tests, `constant-*.test.ts`, are SPAWNING), and backward emission (no in-process test emitted a backward function: `funs.ts:114` NoCoverage). stmt.ts gaps were loops/try/switch emission text.
  - Earlier probes: loops.ts alone 89.80 % (39 min); loops+backward-mode 95.45 % (16 min).
- Acceptance:
  - [x] narrowed run (run 2, same command, incremental on run 1, 171 min, load 22 to 50, base tree 59d75ede) → **exit 0, score 88.91 %**.
    - Counts: 2196 Killed, 8 Timeout, 216 Survived, 59 NoCoverage, **Ignored 36** (static, `ignoreStatic`), 0 errors, 2479 valid.
    - Per file: funs.ts 86.14, stmt.ts 88.01, backward-mode.ts 95.63, loops.ts 100.00.
    - Report: `.reports/tmp/stryker/translate/mutation.json` in the worktree (gitignored). Copies of both runs' reports: my private scratch dir (`mutation-area1.json`, `mutation-area2.json`).
    - The reviewer has no incremental file. A full narrowed run is about 7.5 h under load (run 1), about 4 h at load ≤ 24 by run 2's rate.
  - Timeouts (8):
    - Real non-terminations (`Hit limit reached`), 7: backward-mode.ts 146:19 `i >= paths.length` and 285:44 `i++`; funs.ts 498:10 `queue.length >= 0`, 498:28 `{}`, 288:33 `{}` and 290:55 `end--`; stmt.ts 527:12 `{}`.
    - Time-based, counted here as a survivor, 1: stmt.ts 596:14 `"| _ =>"` → `""`, no statusReason. Score with it as a survivor: (2196 + 7) / 2479 = **88.87 %**, still ≥ 80.
  - [x] `npx vitest run packages/translate` → 114 files, 1605 passed, 2 skipped; 1 failed suite.
    - The failure: `oracle.test.ts` (spawning). The lake build error was `no such file or directory … TsLean/List.olean`, a concurrent-build race in the worktree `.lake`. This diff changes no Lean or source file.
    - Re-run alone (§11.10): `npx vitest run packages/translate/test/oracle.test.ts` → exit 0, 14 passed, load 50.64 46.23 46.00.
  - [x] `git diff main...HEAD -- 'stryker.config.*'` → empty (0 lines).
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (or the merge train). §7 exceptions (a)/(b) do not apply: no scripts/, package.json, lockfile, lakefile, toolchain, schema or vitest.config change.
- Survivors after run 2, per file, by source line:
  - backward-mode.ts:
    - S 37, 38, 146, 152, 224, 243, 252, 256, 283, 285
    - NC 133×2, 135, 136
  - funs.ts:
    - S 87, mostly `deadZoneBlocker` 366–423 (string/position variants), `firstExternal`/`evaluationBlocker` 456–533 (message strings, `continue` guards), `emitFunction` 97–172 (thrownType, signature variants), `emitConstant` 555–570
    - NC 16: 114×4, 146, 153, 371, 408, 460×3, 511, 524, 525, 566, 570
  - stmt.ts:
    - S 119: `written` 143–151, `discardedBindings` 180–186, dispatch sort 389, nested ladder 564–570, `labelledJumpFromNestedLoop` 886–897, `for…of` 907–944, try 976–1015, and others
    - NC 39: `emitKeptIndex` 602–605, `thrownValue` catch 633–634, `assertNever` defaults 208/357/380/512, …
  - loops.ts: none.
- Equivalent mutants (instruction 4), recorded with the reason. 18 of 2479 = 0.73 %, under 2 %.
  - backward-mode.ts, 14:
    - 37:55 and 38:61, `?? []` → `["Stryker was here"]`: no LocalId has that spelling; the schema requires `^l:.+`.
    - 146:19 `i <= paths.length`: at `i = length` the inner loop does not run.
    - 152:83 `/^l:/` → `/l:/`: every path root is an `l:` id (`placeOf` admits only `l:` vars).
    - 224:11, in `writtenRoots`, the non-call guard → false: `writeBacksOf` of a non-call reads `callee` `undefined`, which is not `v:`, so `[]`.
    - 243:11 `expr.k === "call"` → true: a non-call's `String(callee)` is `"undefined"`, not `v:`.
    - 252:27, 256:12 `return false` → true in `lambdasIn`: the outer lambda's `throwsWithPost` already descends into nested lambdas, so the same refusal results.
    - 283:34 `after = ["Stryker was here"]`: every index `0..n-1` is overwritten before use.
    - 285:18 `stmts.length + 1`: the extra iterations read `undefined` statements (no roots) and are never used.
    - NC 133:5, 133:10, 135:5, 136:33: `placePath`'s `index` and `default` cases are unreachable, because `placeOf` never yields an index place.
  - funs.ts, 4:
    - 375 `|| !target.startsWith("v:")` removed: a non-`v:` id is never a value declaration of the module (`declaration()` is undefined or `type`).
    - 528 `!scanned.has` → true: a cache; recomputing gives the same groups.
    - 447 `e.form === null || !PURE_LIBRARY_FORMS.has(e.form)` → either half alone: a non-null form outside `FORM_IDS` crashes emission earlier (`FACADE[form]` undefined, seen in a probe), so it is unreachable.
  - Every other survivor is a survivor, not claimed equivalent.
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → "front hygiene: ok".
  - `node scripts/check-plan.mjs` → exit 0, 605 tasks valid. 2 warnings: stale tracker (by design on a branch) and the T-P3-10/T-P6-14 overlap (not mine).
  - `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 2 files, 39 passed. The new files start no process, so they are not SPAWNING_TESTS.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → ok.
  - No generator input changed (only test files), so check-steps 71–76 do not apply.
- Pre-review gate: `npx vitest run packages/translate` (above). No other package is touched.
- Implementer mutations:
  - The task adds no implementation (tests only), so no guard of its own to mutate.
  - The new tests were checked against hand mutations of the source, each applied alone and reverted. All killed:
    - backward-mode.ts:
      - 82 `!callee.startsWith("v:")` → false, and 82 `"v:"` → `""` → "a local callee is never a backward callee…"
      - 226 `return true` → false → "a write-back made by a call nested in another call's argument is a write"
      - 205 `default` removed → "an unknown place kind is refused…"
    - funs.ts:
      - 404 `if (!eager)` → false → "a stored lambda is deferred…"
      - 418 literal-boolean test loosened → "a literal test decides the branch…"
      - 372 tie-break → false → "constants of one statement share a span…"
      - 386 eager → false → "a called constant is walked too…"
      - 384 `!deep` dropped → "a constant that is only read is not walked…"
      - 408 `/^[vltx]:/` negated → "a non-hoisted function declared after it…"
      - 511 and 377 module check dropped → "a declaration of another module is never in this module's dead zone…"
      - 447 `found === null` dropped → "a library call with no facade form…"
      - 292 `.trim()` dropped, and 292 anchor dropped → "an `if` followed by a plain `else`…"
      - 306 and 302 anchors dropped → "a plain `else` after an `else if` chain…"
      - 296 `match` → false → "a `match` arm sits below…"
      - 263, 264, 266 anchors dropped → "a word inside an element…"
      - 274 and 246 `split("\n")` dropped → the multi-line tests
      - 169 and 156 → the empty-body test
      - 121 parens → "a mutated parameter whose type has spaces…"
      - 101 `intoLambdas` false → "…from a lambda is TSL-E501"
- Deviations:
  1. Run cost: the measurement is about 7.5 h of wall time, which T-P2-70 foresaw. I ran it once in full, then an incremental re-run. Instruction 1 and the acceptance command were kept as written.
  2. `mutation-stmt-emission.test.ts` pins whole emitted bodies (current behaviour) instead of one rule per assertion. The Lean-validated tests of the same constructs are spawning, so this is how an in-process test sees text changes. The reviewer may judge it too brittle. It is one file, and it can be dropped without the area falling under 80, if the per-file numbers hold (not re-measured that way).
- Flakes: `oracle.test.ts`, lake `.olean` race in the whole-suite run; passed alone (above).
- Regenerated artifacts: none.
- Scratch: private dir (summariser, mutation script, reports). Nothing scratch is committed.


### 2026-12-03 · wf35-rev-T-P2-74 · review → review (approved (train))
- §9.1 (diff): 7 new test files `packages/translate/test/mutation-stmt-*.test.ts` + this task file; all inside touches; no source, config or fixture change (the handoff says "8 test files": it is 7 test files, 8 files with this one). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. The files start no process (no child-process API, no lean-probe import) and run under `stryker.config.vitest.mjs` (178 tests). Not a §7 (a)/(b) diff, priority normal, not an exit task → merge train.
- Deviations judged:
  1. Run cost: accepted. I ran the acceptance command fresh (no incremental file), see below.
  2. Whole-body pins in `mutation-stmt-emission.test.ts`: accepted as a regression pin. The pinned constructs are the ones the spawning Lean/Node tests (`loops.test.ts`, try-state, switch) validate; the pins survived a rebase over main's expr.ts/unions.ts changes unchanged. Cost: any intended change to loop/try/switch emission text must update these pins in the same change. Not a semantic claim; noted, not a bounce.
  3. Time-based timeout counted as survivor: applied the same rule to my run (below).
  4. oracle.test.ts flake: reproduced the same class here (below).
- Acceptance (re-run, branch rebased onto main feecd8a7 at fef7b52e):
  - [x] `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/stmt.ts,packages/translate/src/funs.ts,packages/translate/src/loops.ts,packages/translate/src/backward-mode.ts npx stryker run stryker.config.mjs` (fresh, NOT incremental) → exit 0, 331 min, load 17–95. Score **89.39 %**: 2178 Killed, 38 Timeout, 204 Survived, 59 NoCoverage, **Ignored 36**, 0 errors, 2479 valid. Per file: backward-mode.ts 95.63, funs.ts 87.21, loops.ts 100.00, stmt.ts 88.32. Report `.reports/tmp/stryker/translate/mutation.json` in the worktree (gitignored). Timeouts: 6 `Hit limit reached`, 32 time-based (load); counting the 32 as survivors per instruction 3: (2178 + 6) / 2479 = **88.10 %** ≥ 80.
  - [x] `npx vitest run packages/translate` → on fef7b52e: 124/125 files, 1 failed `oracle.test.ts` (spawning; lake build race), re-run alone → 14 passed, load 25.63 (§11.10). On the final rebase (7c47f1a8, main 74545b2b): 140 files, 2733 passed, exit 0.
  - [x] `git diff main...HEAD -- 'stryker.config.*'` → 0 lines.
  - [ ] `pnpm check` exits 0 → the merge train (§9.1).
- Equivalents: 18 claimed (0.73 %, < 2 %); spot-checked backward-mode.ts 146:19, 283:34, 285:18 and the `placePath` index/default NC against the source: reasoning holds.
- Independent probes (§9.3), each applied alone and reverted, run against the 7 new files (`npx vitest run packages/translate/test/mutation-stmt`):
  - killed: loops.ts forOf binding not scoped; catch binding not scoped; finalizer not walked. stmt.ts `completesNormally` if `||`→`&&`; `unreachableEnd` option check dropped; `hasSwitchBreak` `label === null`→true; `stripSwitchBreaks` rest not moved into `then`; `runLoop` carried locals not rebound. backward-mode.ts escaping-param refusal disabled; `refuseOverlap` `j = i + 2`; `refuseLateWriteLambdas` `later.size === 0` guard dropped (4 tests). funs.ts `errorTypeOf` ignores `fixed`; `isPureBody` drops `effects.throws`; `LOOP_KINDS` empty.
  - survived the new files, killed by the in-process suite (`--config stryker.config.vitest.mjs`, baseline 109 files green): stmt.ts `placeholderOf` array → undefined; `written` if-merge → always "written".
  - survivor: stmt.ts 820 `iterationTag` with the `carriedOuter.some(...)` test dropped (a redundant lift tag); in the stmt.ts survivor set, not claimed equivalent; the threshold holds.
  - test mutations: emission bodies cut to the first line → 25/35 fail (the other 10 are refusal strings); no `.only`/`.skip`; `not.toThrow` cases are paired with throwing ones.
- Cheap gates (final tree 7c47f1a8): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0, 636 tasks valid (stale-tracker warning, by design on a branch); `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 39 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → all steps passed. Check-steps 71–76: no input changed (tests only).
- Main moved during the Stryker run (feecd8a7 → 74545b2b: translate src expr.ts, facade.ts, codec.ts, unions.ts, model-run.ts; none of the four area files). Re-rebased and re-ran the translate suite (green, above) and the cheap gates. The Stryker run was not repeated: the area's source files and these tests are unchanged.
- Regenerated artifacts: none listed, none changed (R4: nothing to regenerate).
- baseline-only: n/a (no full check by the reviewer; the train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-03T01:20Z · wf35-train-5 · review → done
- full gate: train wf35-train-5, `pnpm check` on the stack top f2c68b9b (main 49628c93 + T-P2-74) → exit 0, `run-check: all steps passed`; vitest 14563 passed, 3 failed = the 3 KNOWN-FAILURE evaluate-decision.differential tests (baseline), no other failure. baseline-only: yes. 1-min load 8.7 at start, up to 43 during the gate.
- R4: no carried task lists a regenerated artifact; nothing regenerated.
- Main moved during the gate (49628c93 → 71cf695e: plan(claim) of T-P2-81, task files and both trackers only, no package): re-stacked onto 71cf695e and re-ran what it can affect, `node scripts/check-plan.mjs` (below).
- Merged by the train (§9.1) with `git merge --ff-only`.
- `node scripts/check-plan.mjs` on the re-stacked tree → exit 0, 636 tasks valid (stale-tracker warning, by design off main).
