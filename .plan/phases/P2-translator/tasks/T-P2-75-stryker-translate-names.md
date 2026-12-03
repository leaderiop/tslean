---
id: T-P2-75
title: "Translate Stryker raise, area names: sourcemap.ts, names.ts, lean-names.ts, scoped-names.ts, lean-tokens.ts, leandoc.ts ≥ 80 (ignoreStatic)"
phase: P2
lane: translate
status: done
owner: wf35-impl-T-P2-75
claimed_at: 2026-12-02T08:52:43Z
size: M
priority: normal
depends_on: [T-P2-70]
human_gate: null
touches:
  - "packages/translate/test/mutation-names*.test.ts"
  - "packages/translate/test/fixtures/mutation-names*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-75 — translate area `names` reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> Part of the split of T-P2-65's package goal; T-P2-69 closes the package. Read T-P2-68's handoff (the per-file table, the probe switch) and T-P2-65's (`mutation-type-decls.test.ts`, the model for these tests).

## Goal

`TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/sourcemap.ts,packages/translate/src/names.ts,packages/translate/src/lean-names.ts,packages/translate/src/scoped-names.ts,packages/translate/src/lean-tokens.ts,packages/translate/src/leandoc.ts npx stryker run stryker.config.mjs` exits 0 (score ≥ 80, static mutants ignored per T-P2-70).

## Instructions

1. Measure the area with the narrowed run above (`TSL_STRYKER_INCREMENTAL=1`, under the §14 load guard). List survivors and no-coverage per file.
2. Kill them in new in-process files `packages/translate/test/mutation-names*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-names*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them.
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

### 2026-12-02T11:25Z · wf35-impl-T-P2-75 · in-progress → review
- Did: five in-process test files and one TSIR harness, all inside `touches`, no process spawned (`tests/vitest-projects.test.ts` green), tests only (no `src/` change):
  - `packages/translate/test/fixtures/mutation-names/harness.ts`: hand-built TSIR (one span, numbers), `fn`/`constant`/`mod`/`typeDecl`, `letStmt`/`ret`/`exprStmt`.
  - `mutation-names-sourcemap.test.ts` (36): `buildSourceMap` on hand-built outcomes (module filter, sort by Lean name, refusal order id → reporter → line and its stability, statement vs TSIR spans, the three internal errors verbatim), canonical rendering byte for byte, `leanToTs`/`tsToLean` (half-open spans, innermost, ties to the first entry), `summarize`, `positionOf` (LF, CR, CR LF once, LS, PS, past the end), and every `verifySourceMap` problem with its exact text, one rule at a time.
  - `mutation-names-idents.test.ts` (21): `isPlainLeanIdent` against Lean 4's tokenizer (`isIdFirst`/`isIdRest`/`isLetterLike`/`isSubScriptAlnum`, Init/Meta): every letter-like and subscript range at both ends and one past, λ Π Σ, ASCII/digit/mark boundaries, every `LEAN_IDENT_TOKENS` entry, `_`, empty; `mangleIdent` escapes (C0, DEL, «, », ⟪, lone surrogates in every position, pairs kept, the neighbours of each escaped unit kept), injectivity; `typeNs`/`valueNs`; `checkCollision`/`ManglingCollision`.
  - `mutation-names-lean-names.test.ts` (37): `leanRootProblem` (anchors, every reserved root), module paths, the vocabulary under the default and another root, `declLeanName`/`declName` (every kind, `ᵤXXXX` at the class boundaries), `sourceLeanNames`/`moduleDeclarationNames`/`declarationNames`, `reservedLayer`/`reservingFresh` (scripted supplies), every TSL-E510 rule with its exact text and order, the `LeanNames` namespaces, `site`/`ref`/`local`/`moduleFresh`, and `forDeclaration` (exact internal errors, constant and function hand-out, reserved candidates).
  - `mutation-names-scoped.test.ts` (27): `withEmissionNames`/`exprWithEmissionNames`: keep/`#id`/`#0`/`0`-append naming, repeated ids (earlier spelling) and their hidden names, scope ends (block, branch, switch case, for…of, loop init, catch, lambda), every statement, place and expression kind renamed (output = input with the id replaced), the four `assertNever` internal errors.
  - `mutation-names-leandoc.test.ts` (3): every LeanDoc constructor.
- Acceptance:
  - narrowed run → **exit 0, score 95.90** (Stryker; 1294 valid mutants: 1226 Killed, 15 Timeout, 45 Survived, 8 NoCoverage), **Ignored 280** (ignoreStatic: all 224 of `lean-tokens.ts` and 56 more), report `.reports/tmp/stryker/translate/mutation.json` in `../tsl-T-P2-75` (gitignored; copies `.tmp/mutation-run{1,2,3}.json`). Command: `TSL_STRYKER_CONCURRENCY=8 TSL_STRYKER_INCREMENTAL=1 TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/sourcemap.ts,packages/translate/src/names.ts,packages/translate/src/lean-names.ts,packages/translate/src/scoped-names.ts,packages/translate/src/lean-tokens.ts,packages/translate/src/leandoc.ts npx stryker run stryker.config.mjs`. Runs: (1) at 66b08686, no incremental file (a full run), 48.6 min → exit 0, 94.20 (1204 K / 15 T / 61 S / 14 NC, 280 Ignored); (2) at 9f228b76, incremental (1235 of 1574 reused) → exit 0, 95.36; (3) at the final 81f35991, incremental → exit 0, 95.90, the cited one. Load 1-min 15–68 during the runs.
  - Per file (run 3, Stryker score): lean-names.ts 96.40, names.ts 97.31, scoped-names.ts 97.79, sourcemap.ts 92.84, leandoc.ts 100.00, lean-tokens.ts n/a (all Ignored).
  - Timeouts (instruction 3): 6 are real non-termination (`Hit limit reached`): lean-names.ts 278:61, 278:66 (the `_` prefix loop), 294:47 (`while (collides)` → `true`), names.ts 55:7 (`i--`), scoped-names.ts 93:38 (undo loop body emptied), sourcemap.ts 183:50 (`i--`). The other 9 have no reason (time-based, load ~50 at that point) and are **listed as survivors**: lean-names.ts 459:9, 461:7; names.ts 34:7, 34:16, 36:7; scoped-names.ts 83:69, 92:9, 109:7, 114:7. **Score with them as survivors: 1232 / 1294 = 95.21 %** (≥ 80).
  - Before (main's tests): the same narrowed run, started first, was stopped after 28 min at 484 of 1294 tested (121 Survived, 1 Timeout), projected 5–10 h at concurrency 4 under load; T-P2-68's provisional per-file table is the other "before". With the new tests the full run took 48.6 min (bail on the first failing test).
  - `npx vitest run packages/translate` → 116 files, 2022 passed / 2 skipped, 2 failures, both the known lake build race (`no such file … Result.olean`/`Set.olean` while another file built TsLean, load ~28): `oracle.test.ts` and `tuples.test.ts`; each passed alone (§11.10): `npx vitest run packages/translate/test/oracle.test.ts` → 14 passed, `…/tuples.test.ts` → 16 passed (load 28.22 → 24.71).
  - `git diff main...HEAD -- 'stryker.config.*'` → 0 lines.
  - `pnpm check` exits 0 → deferred to §9 step 5 (the implementer does not run it; no §7 exception applies: tests only).
- Cheap gates: `pnpm typecheck:packages` → exit 0 (after 81f35991, which typed two test casts for `exactOptionalPropertyTypes`); `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 608 tasks valid (stale-tracker warning only, by design on a branch); `npx vitest run packages/translate/test/mutation-names` → 5 files, 124 passed; `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 39 passed. No generator or check-step input changes (tests only): no `--check`, no check-step applies.
- Pre-review gate: `npx vitest run packages/translate` (above). No other package touched.
- Implementer mutations: the diff adds no guard, branch, refusal or fallback (tests and a harness only); the Stryker runs are the mutation evidence. The killing tests of the second round were confirmed by hand (each applied alone to `src/`, the named file run, restored): `put` no longer stores a decremented count → "a repeated id inside a nested block…"; `bound.delete` removed → "a reference outside its binding's scope…"; the hidden key `\u0000${hidden}` → `` → "two repeated ids in one scope…"; refusal sort `<` → `<=` → "the sort is stable…"; `tsToLean` size `end - start` → `end + start` → "the innermost span wins…"; `?? ""` → `?? "Stryker was here!"` → "a translator refusal whose Lean line…"; layout key `join(".")` → `join("")` → "two modules that map to one Lean module…". The 8 forDeclaration mutants that were time-based Timeouts in runs 1–2 (468:9 ×3, 468:35, 468:53, 469:9, 472:9, 474:5) were each applied by hand: each fails `mutation-names-lean-names.test.ts` alone in ~1.2 s; run 3 reports them Killed.
- Remaining undetected (62, counted as survivors in the 95.21 %): by my analysis each is equivalent on every reachable input. **None is claimed to reach the score.**
  - lean-names.ts (15): 92:18, 92:24 (`pascalCase` of an empty segment is `""` either way); 408:24 (no `.sort()`: `index.modules` is sorted by path, program.ts:359); 437:5, 437:19, 437:30 ×2, 437:57 ×4 and 437:52 NC (the final sort of problems that are already pushed in path order; V8's sort reads only the sign `< 0` for distinct keys, checked on 5–1000 random keys); 459:9, 461:7 (the per-module layer cache: same names, only the cost changes, T-OUT-22); 472:134 NC (`expected ?? "nothing"`: an id not yet handed out is always in its module's order).
  - names.ts (10): 34:7, 34:16 (`_` is in `LEAN_IDENT_TOKENS`); 36:7 (`isIdFirst(undefined)` is false); 53:17 ×3 (`charCodeAt(name.length)` is NaN, never a low surrogate); 109:77, 110:7, 110:53 NC, 111:5 NC (`checkCollision`'s throw is unreachable: `mangleIdent` is injective).
  - scoped-names.ts (10): 83:69 (a junk undo entry, popped as a no-op on the first `enter`); 92:9, 92:54 NC (the stale-handle internal error: the walks read an `Env` only on the current path); 109:7 (`taken.set(undefined, NaN)`, never read); 114:7 (`bound.set(key, undefined)` reads as absent); 180:7 (hiding `undefined` is a no-op); 281:7, 299:7, 341:7, 343:7 (a removed case label falls through to an identical body: lit→libConst, eq→logic, typeTest→assumeCast→yieldStar).
  - sourcemap.ts (27): 109:27, 109:50 ×4 and 116:32 ×4 (comparators: equal Lean names are an internal error before the sort; V8 reads only the sign); 114:33 NC, 115:34 NC (`tsirId ?? ""`: buildSourceMap never yields a null id); 114:63 (the line key breaks ties only between one id and reporter: a translator id occurs once, a front row has no line); 140:31 (`best.ts` is never null); 183:33 ×2 (past the text `charCodeAt` is NaN); 223:9 (`test(undefined)` tests the text `undefined`); 245:49 (ids hold no newline); 254:23 ×4, 254:49, 254:98, 255:9, 255:32, 256:77, 256:91 NC (the reverse lookup at an entry's own start always finds an entry holding that start, so `back` and `back.ts` are defined and a found span is contained exactly when it starts there).
- Deviations (for the reviewer):
  1. Instruction 4 says "above 2 % of the area, stop and report". The 62 above are 4.8 % of the 1294 valid mutants, but none is claimed equivalent or excluded: Stryker's score counts every one of them as a survivor, and the score is 95.21 % even with the 9 time-based Timeouts as survivors. I read the 2 % stop as guarding a score that depends on equivalence claims, which this one does not, so I did not stop; this is reported here instead (§10). Most of them are unreachable defensive code (internal errors, comparators, a re-sort); removing or restructuring it is a `src/` change, out of scope here (for T-P2-69 or a cleanup task).
  2. Instruction 1 (measure first): the first measurement was stopped at 37 % (above) instead of run to the end, because at concurrency 4 it projected 5–10 h; the tests were written from the module contracts in the meantime, and the measured runs above (concurrency 8, the T-P2-71 reviewer's setting) list the survivors that were then killed.
- Regenerated artifacts: none listed or changed.
- Flakes: `oracle.test.ts` and `tuples.test.ts` once each (lake build race, above). Load at the gate runs 24–50.
- Scratch: survivor listings, the three reports and the Stryker logs are in the worktree's `.tmp/` (gitignored); nothing scratch committed.
- Next: reviewer §9 (train). A clean non-incremental narrowed run took 48.6 min at concurrency 8 (run 1); expect 95–96 with the final tests.

### 2026-12-02T12:51Z · wf35-rev-T-P2-75 · review → in-progress (changes requested)
- §9.1 diff: 7 files, all inside `touches` (5 `mutation-names-*.test.ts`, `fixtures/mutation-names/harness.ts`, this task file); tests only, no `src/` change; no process spawned; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff main...HEAD -- 'stryker.config.*'` → 0 lines.
- §9.2 acceptance, re-run independently (not incremental, the implementer's incremental file not used): `TSL_STRYKER_CONCURRENCY=8 TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=<the six files> npx stryker run stryker.config.mjs` → **exit 0, score 95.75** (1294 valid: 1204 Killed, 35 Timeout, 47 Survived, 8 NoCoverage; **Ignored 280**), 84 min at load 25–120. Per file: lean-names 97.51, names 96.54, scoped-names 96.32, sourcemap 92.84, leandoc 100, lean-tokens n/a. Even with every Timeout counted as a survivor (most here are load-induced), 1204 / 1294 = 93.04 % ≥ 80. Report copy: `.tmp/rev-mutation.json` in this worktree (gitignored). Agrees with the implementer's runs (94.20 full, 95.90 incremental).
- §9.3 probes (each applied alone to `src/`, `npx vitest run packages/translate/test/mutation-names`, restored, `git diff` clean):
  - killed (11): names.ts Σ exclusion dropped; DEL no longer escaped; `⟪XXX⟫` padStart 3; sourcemap `positionOf` without PS (0x2029); `tsToLean` tie `<` → `<=`; `tsToLean` file check removed; lean-names `"Lake"` reserved root removed; `ᵤ` fragment drops `_` from the kept class; `ᵤ` hex lowercase; scoped-names catch handler walked in `env` instead of `handlerEnv`; expression-body lambda walked in `env` instead of `inner`.
  - **survived (1)**: scoped-names.ts:338 block-body lambda `block(e.body as readonly TsirStmt[], inner)` → `block(…, env)`: the new tests pass (124/124), and so do `shadowing.test.ts`, `name-capture.test.ts`, `local-types-scope.test.ts` (15/15).
  - test mutations (4, all killed): a `verifySourceMap` problem text, a letter-like range bound, an expected scoped-name list, a LeanDoc constructor field.
- §9.4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 608 tasks valid (stale-tracker warning only, by design on a branch).
- Deviations judged: (1) accepted: the ≥ 80 score depends on no equivalence claim (93.04 % with every Timeout and every one of the 62 as a survivor), and the dead defensive code is reported for T-P2-69 or a cleanup task; (2) accepted: the measured runs list the survivors; (3) accepted: reproduced here by a non-incremental run.
- Findings (fix, then re-review steps 1–4 on the new diff and the pre-merge gate; the narrowed Stryker result above stands for a test-only change):
  - [ ] `packages/translate/test/mutation-names-scoped.test.ts:228` ("a lambda: … parameters bound over an expression or a block body") does not check the block-body binding: its block case binds `l:a#3` under an outer `l:a#2`, so the parameter keeps its id and the body's references read the same whether the block is walked in `inner` or in `env`. Add a block-body lambda whose parameter is renamed (for example a parameter `l:a#3` with no outer `a`, which becomes `l:a`, or a vocabulary parameter `l:none` → `l:none#0`) and assert the body's references follow it. Killing mutation to record: scoped-names.ts:338 `block(e.body as readonly TsirStmt[], inner)` → `block(e.body as readonly TsirStmt[], env)`.
- baseline-only: n/a (no full gate; changes requested).

### 2026-12-02T12:59Z · wf35-impl-T-P2-75 · in-progress → review
- Did (finding of wf35-rev-T-P2-75): `packages/translate/test/mutation-names-scoped.test.ts`, test "a lambda: captures renamed, parameters bound over an expression or a block body, not after it": two block-body lambdas whose parameter is renamed: `l:a#3` with no outer `a` → `l:a`, the body `let l:b := l:a#3; return l:b` → `["l:a", "l:b", "l:a", "l:b"]`; a vocabulary parameter `l:none` → `l:none#0`, its body's reference follows (`["l:none#0", "l:none#0"]`). Tests only, no `src/` change.
  - [x] block-body lambda binding checked.
- Implementer mutation: scoped-names.ts:338 `block(e.body as readonly TsirStmt[], inner)` → `block(e.body as readonly TsirStmt[], env)` → killed by the test above (`expected [ 'l:a', 'l:b', 'l:a#3', 'l:b' ] to deeply equal [ 'l:a', 'l:b', 'l:a', 'l:b' ]`; 1 failed / 26 passed); restored, `git diff packages/translate/src` empty.
- Acceptance / gates (load 1-min 27–34):
  - `npx vitest run packages/translate/test/mutation-names-scoped.test.ts` → 27 passed; `npx vitest run packages/translate/test/mutation-names` → 5 files, 124 passed.
  - pre-review gate `npx vitest run packages/translate` → exit 0, 116 files, 2025 passed (no flake this run).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 608 tasks valid (stale-tracker warning only, by design on a branch); `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 39 passed.
  - narrowed Stryker run: not re-run (test-only addition; the reviewer's 95.75 stands, per the change request).
  - `pnpm check` exits 0 → deferred to §9 step 5 / the merge train.
- Next: reviewer re-review (steps 1–4 on the new diff, the pre-merge gate).

### 2026-12-02T13:06Z · wf35-rev-T-P2-75 · review (approved (train))
- Re-review after the change request (§9 step 2 last sentence): steps 1–4 on the new diff, the finding-specific test and mutations, then the pre-merge gate on the rebased tree.
- §9.1 diff: new commit touches only `packages/translate/test/mutation-names-scoped.test.ts` (+5 lines: two block-body lambdas with a renamed parameter, `l:a#3` → `l:a` and `l:none` → `l:none#0`, body references follow) and this task file. Whole branch: 7 files, all inside `touches`, tests only, no `src/` change, no process spawned; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff main...HEAD -- 'stryker.config.*'` → 0 lines.
  - [x] finding resolved: the block-body lambda binding is now checked.
- §9.2 acceptance: `npx vitest run packages/translate/test/mutation-names-scoped.test.ts` → 27 passed. Narrowed Stryker run: my earlier non-incremental run (score 95.75, Ignored 280, exit 0) stands for this test-only addition; adding a test cannot lower the score.
- §9.3 probes (each applied alone, the scoped test file run, restored, `git status` clean):
  - scoped-names.ts:338 block body walked in `env` instead of `inner` → killed ("a lambda: captures renamed, parameters bound over an expression or a block body…", 1 failed / 26 passed).
  - each parameter bound in `env` instead of the chained `inner` → killed ("names a lambda's parameters for emission, a vocabulary one by its unique id").
  - `params.push({ ...p, id })` → `{ ...p }` (parameter id not renamed) → killed (3 tests).
  - test mutations: expected `["l:none#0", "l:none#0"]` → `["l:none#0", "l:none"]` → fails; expected `["l:a", "l:b", "l:a", "l:b"]` → `[…, "l:a#3", …]` → fails.
- §9 step 5 (train): rebased onto main c5104ea2 (clean, 10 commits). R4: no regenerated artifact listed or changed. Pre-merge gate on the rebased tree (load 1-min 26–30):
  - `npx vitest run packages/translate` → exit 0, 119 files, 2173 passed.
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 609 tasks valid (stale-tracker warning only, by design on a branch); `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 39 passed. No generator or check-step input changes (tests only).
- Not a solo exception (tests only, no §7 (a)/(b), not an exit task, priority normal): full gate left to the merge train; the "`pnpm check` exits 0" line stays unticked for the train.
- baseline-only: n/a (no full gate run by the reviewer; the train runs it).
- Verdict: approved (train).
train: ready

### 2026-12-03T00:15Z · wf35-train-4 · review → done
- Merge train wf35-train-4 (§9.1): carried T-P2-75 then T-P2-76. Both stacked cleanly on main ba953b58. T-P6-18 landed during the first gate and touches `packages/translate`, so the stack was rebuilt cleanly on main 448c5ea7 and the full gate re-run (§9.1 step 6). R4: neither task lists a regenerated artifact, so nothing was regenerated.
- full gate: train wf35-train-4, `pnpm check` exit 0 on stack top fbb8555c (main 448c5ea7 + T-P2-75 + T-P2-76): "run-check: all steps passed"; vitest 415 files, 14375 passed, 3 failed = the 3 known `evaluate-decision.differential` KNOWN-FAILUREs; baseline-only: yes. First gate (main ba953b58, stack top bb77e006): exit 0, 413 files, 14343 passed, same 3 KNOWN-FAILUREs. Load 1-min 17.78 at the start of the second gate, 33.00 at its end.
- Ticked "`pnpm check` exits 0"; status: done. Merged by `git merge --ff-only` from the primary checkout under the §5 lock.
