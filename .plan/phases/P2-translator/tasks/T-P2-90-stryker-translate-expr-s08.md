---
id: T-P2-90
title: "Translate Stryker raise, expr.ts slice s08: `assertNoNestedOption` … before `typeTestDecision` ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: done
owner: wf44-impl-T-P2-90
claimed_at: 2026-12-11T02:57:04Z
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s08*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s08*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-90 — expr.ts slice s08 reaches a mutation score ≥ 80

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s08: from the doc comment of `function assertNoNestedOption` to the line before the doc comment of `function typeTestDecision`. At main 29a2620c that is lines **1439-1605**, 320 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 320 mutants is about 61 to 165 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s08*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s08*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
3. Re-run the narrowed slice once at the end, **cold** (no incremental file, `TSL_STRYKER_INCREMENTAL` unset) at the branch's head commit. Compute the strict full-denominator score with T-P2-95's `fullDenominatorScore`: Survived, NoCoverage, Ignored (static, under the iterate profile), missing, unregistered-equivalent and unconfirmed time-based Timeout mutants count as undetected. If the slice's only-static share makes 80 unreachable under the iterate profile, stop and report (§10): the audit profile (T-P2-100) measures those mutants, and the threshold is never lowered.
4. Timeouts: "Hit limit reached" counts as detected; a time-based Timeout counts as detected only if it times out again when re-run at 1-minute load ≤ 24 with `timeoutFactor` ×2 (record the re-run); otherwise it is undetected. Equivalent mutants count as undetected unless they are entries of the committed register `.plan/mutation-equivalents.json` (T-P2-109) that passed §9 review; a handoff-only equivalent never adjusts the score (above 2 % registered equivalents: stop and report, §10).

## Acceptance criteria

- [x] the final **cold, non-incremental** narrowed run of the slice at the branch's head reaches a strict full-denominator score ≥ 80 over the slice's mutants; cite the head commit, the range, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/Timeout (Hit-limit vs time-based) counts and the report path
- [x] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The reviewer samples mutants of the slice, not of the whole file.
- Cut-spanning mutants (at least the `emitExprInner` body `BlockStatement`, 331-949) are in no slice; do not claim the file's score from the slices. They are covered only by the T-P2-69 attestation.
- An incremental run, or a run at another commit, is not acceptance evidence (D-15).
- Other tasks edit `expr.ts` (T-P0-36, T-FLOW-32, T-P2-80): if a rebase moves the anchors, re-derive the range and re-run once.

## Out of scope

- Other slices; the config (T-P2-70); the file and package claim (T-P2-69's attestation, D-15).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from T-P2-72's blocker (whole-file run 9 to 24 h). Decision (orchestrator recommendation, owner standing instruction "cleanest solution"): split by mutant-balanced slices with exact narrowed runs; no sampling, no smaller test set, no config change.

### 2026-12-02 · orchestrator · re-scoped (agent panel)
- Decision: owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15. Accepted on a COLD non-incremental narrowed run at its own head, strict full-denominator ≥ 80 over the slice's enumerated mutants; the reviewer cites the cold run's commit and both scores.
- Deleted the claim that ten slices at ≥ 80 give the file ≥ 80 exactly: cut-spanning mutants (at least the `emitExprInner` body `BlockStatement`, 331-949) belong to no slice and are covered only by the T-P2-69 attestation.
- depends_on += T-P2-95 (the strict scoring function). Title, Goal, Why, Instructions 1, 3, 4, Acceptance, Pitfalls and Out of scope edited.

### 2026-12-11T05:40Z · wf44-impl-T-P2-90 · in-progress → review
- Claimed in plan commit f874d1ec on main (on 47d5538a); branch `tsl/T-P2-90-stryker-expr-s08` from it, worktree `../tsl-T-P2-90` (`.lake` copied from the primary checkout, no stray `.lake/.lake`).
- Range: anchors, the doc comment of `function assertNoNestedOption` (1594) to the line before the doc comment of `function typeTestDecision` (1761) → **1594-1760** on this tree, 320 mutants (instrumenter count; the same 320 as at 29a2620c, where the range was 1439-1605).
- Baseline cold run at f6b462a8 (the status commit; `.tmp/base.json`): standard 74.69; Killed 239, Survived 54, NoCoverage 27.
- Did: `packages/translate/test/mutation-expr-s08.test.ts` (in-process `translateOne`, no spawning; 19 tests): tuple reads (computed index TSL-E500, an optional member read at its value type unwrapped by a `tup_some` binding, one-member and pair projections), tuple literals (product, one-member literal is the member, arity mismatch and the empty tuple TSL-E500), strict-equality operands (`NaN` is a number through `JsNum.strictEq`, an uncatalogued library constant refused by its own emission, a `typeof` value is not the `null` literal, `undefined` against a binding of no declared type decided by its own type, `JsNum.strictEq` only when both option payloads are numbers), `typeof` of every type kind (num, str, bool, bigint, undef, void, null, number/string/boolean literals, array, tuple, map, set, fn, enum, record, union, alias of number), a reference to no declaration TSL-E500, static decisions against a literal, never the wrong constant for an alias of `number`, options (absent tag `object` for `null`, opaque payload and absent-as-both TSL-E500, `!isNone` / `isNone` / `false`, and `true` for `R | null` against `"object"`).
- Acceptance:
  - cold, non-incremental narrowed run (`env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1594-1760 npx stryker run stryker.config.mjs`, nohup + exit file, incremental and report files removed first) at head **c48bc6aeda9fbff9ed266e930718c29da571b4af** (tree clean; the report's embedded `expr.ts` equals `git show HEAD:packages/translate/src/expr.ts`), start 2026-12-11T03:45:45Z at load 12.88 with 0 other real Stryker runs (`pgrep -fa '^npm exec stryker run'`; the `exec stryker run` pattern counted 2, both shells), end 04:09:55Z (load 15.22), exit 0. **standard 96.25, strict full-denominator 96.25** (`fullDenominatorScore(cold.json, { enumerated: <plan>, register: [] })`; the plan is `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:1594-1760 --json` → 320 mutants, onlyStatic 0; `.plan/mutation-equivalents.json` has no `expr.ts` entry): Killed 308, Survived 12, NoCoverage 0, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), CompileError/RuntimeError 0, missing 0, extra 0, equivalent 0. Report `<worktree>/.tmp/cold.json` (sha256 3ca700eb…bdd09d347), log `.tmp/cold.log`, meta `.tmp/cold.meta`, plan `.tmp/enum.json`.
  - `npx vitest run packages/translate` → exit 0, 156 files, 2986 passed (at c48bc6ae, load 22.79 at start). The first run at the same tree failed one spawning file, `oracle.test.ts` (Lake `no such file or directory … TsLean/List.olean`, the concurrent-build race of a freshly copied `.lake`, as T-P2-87 saw); re-run alone → 14 passed (load 39.27, §11.10); then the whole suite re-run green as above. The test-only diff cannot affect it.
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes.
  - `pnpm check` exits 0 → deferred to §9 step 5 / merge train (no §7 exception: the diff is one test file and this task file).
- Cheap gates (at c48bc6ae): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 1 warning: stale tracker on a branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (the new file spawns nothing, so no SPAWNING_TESTS entry). No generator output or check-step 71-76 input changes (test-only diff), so none run.
- Implementer mutations: each of the 81 undetected baseline mutants applied alone to `expr.ts` with only the new file run, then the source restored (`git diff --quiet packages/translate/src/expr.ts` checked; scratch script `apply-mutants-s08.mjs`, output `.tmp/apply-s08.txt`): 69 killed, e.g. #78 1646 `"tup_some"` → `""` (optional member read), #94-#102 1655-1656 (arity/empty tuple literal), #107 1660 (one-member literal), #121/#125 1670 and #142 1677 (number payload), #154/#158/#160/#166 1684-1685 (nil constants), #181/#183/#184 1696 (no declared type), #193-#240 1703-1713 (every `typeofTag` arm, incl. #231 `record || union` → `true`, killed by the alias "never the wrong constant" test), #269/#272/#277 1740-1741, #291/#293/#301/#307/#310/#312/#320 1752-1758. The cold run agrees: the same 12 remain.
- The 12 survivors are unregistered and counted as undetected in the score above. Why no test kills them (each equivalent on every well-formed input):
  - #27 1627 `n === 1` → `false`: for `n = 1` the only in-range `i` is 0, and `"".repeat(0)` plus `0 === n - 1 ? "" : ".1"` is the term itself (the other caller, `stmt.ts` `projection`, also passes an in-range `i`).
  - #44, #47 (`… ? expr.index.value` taken unconditionally), #46 (`&&` → `||`), #50 (`typeof … === "number"` → `true`) at 1636: every index the mutants now let through is a non-number (`undefined` for a non-literal, a string, boolean or `{ bigint }` literal value), and `!Number.isInteger(k)` at 1637 refuses it with the same message as `k === undefined`.
  - #56 1637 `k === undefined` → `false`: `!Number.isInteger(undefined)` is `true`, the same refusal.
  - #73 1642 `Object.is(k, -0)` → `Object.is(k, +0)`: a `-0` index then reaches `tupleProjection` as `-0`, and `".2".repeat(-0)` and `-0 === n - 1` behave as for `0`.
  - #122 1670 `type.k === "lit"` → `true`: only a `lit` type has a `value` field (schema.ts:77), so `typeof type.value === "number"` alone decides.
  - #155 1684 `expr.k === "libConst"` → `true`: `builtinConstant` keys only constant ids (`lib:es/…#value`, `Number#…`, `Math#…`); no other expression kind carries a `model` that is one, so the lookup is `undefined` exactly when the kind test fails.
  - #178 1694 `expr.k !== "var"` → `false`: a non-`var` has no `ref`, `localType("undefined", ctx)` looks up the constant id `"undefined"`, which no constant has, so the result is `undefined` as before.
  - #186 1696 `declared.k === "option"` → `true`: a declared type that is not an option has no `none` field, so the result is `undefined` as before.
  - #241 1715 `default: return undefined` → `default:`: the last clause of the switch; falling off it returns `undefined` too.
- Observation (not this task's scope, not filed): `typeof x === "number"` with `x: AN` (an alias of `number`) is refused (TSL-E500): `typeofDecision` reads the unresolved type, while `typeof x` alone resolves aliases (`typeofTerm`). It is a completeness gap, not a wrong answer; the new test pins only that it is never decided `false`. Likewise `neverNullish` has no `fn` arm, so `f === undefined` on a function reference is not decided statically (expr.ts:1843, outside the slice). For the orchestrator to file if wanted.
- Note for the reviewer: `main` moved after the claim (522ce334: T-P0-62, T-P6-23 claim). `git diff --name-only f874d1ec 522ce334 -- packages/translate/src/expr.ts stryker.config.*` is empty, but it lists `packages/translate/src/model-run.ts` and translate test files. I did not rebase, so the cold run stays at the branch's own head.
- Evidence: `.tmp/base.json`, `.tmp/cold.json`, `.tmp/enum.json`, `.tmp/apply-s08.txt`, `.tmp/vitest-translate2.log` (worktree scratch, gitignored).
- Next: reviewer §9 (merge train): confirm or re-run the cold run (the slice's sources at the rebased head vs c48bc6ae), cite both scores, and sample slice mutants.

### 2026-12-11T05:25Z · wf44-rev-T-P2-90 · review → review (approved (train))
- Did: §9 steps 1-5 (merge train) from `../tsl-T-P2-90`. Rebased onto `main` 522ce334 (clean, no conflict); rebased head **391f85e6**. Diff vs `main`: this task file and `packages/translate/test/mutation-expr-s08.test.ts` only, both inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; the new file spawns nothing (no `child_process`), so no `SPAWNING_TESTS` entry. Read the slice (1594-1760) and the schema to check each survivor justification myself: only `var` has `ref`, only `lit` (and `map`, whose `value` is a type object) has a `value` field among types, only `option` has `none`, `libConst`/`libCall` alone carry `model` and a call model is never a constant id; all 12 hold.
- Acceptance:
  - Range re-derived on the rebased tree from the anchors: doc comment of `assertNoNestedOption` at 1594, doc comment of `typeTestDecision` at 1761 → **1594-1760** (expr.ts unchanged by the rebase).
  - Reviewer **cold, non-incremental** re-run at the rebased head 391f85e6 (tree clean; `incremental.json` and `mutation.json` removed first; `env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1594-1760 npx stryker run stryker.config.mjs`, nohup + exit file; start load 13.78, 1 other real Stryker run; 28 min 46 s) → exit 0. `fullDenominatorScore(report, { enumerated: <mutation-enumerate --json, 320 mutants, onlyStatic 0>, register: [] })` → **standard 96.25, strict 96.25**; Killed 308, Survived 12, NoCoverage 0, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), missing 0, extra 0, equivalent 0. The report's embedded `expr.ts` equals `git show HEAD:packages/translate/src/expr.ts`. Survivors: exactly the implementer's 12 (#27, #44, #46, #47, #50, #56, #73, #122, #155, #178, #186, #241), counted undetected (no `expr.ts` entry in `.plan/mutation-equivalents.json`). Report `.tmp/rev-cold.json` (sha256 5f2111d2…), log `.tmp/rev-cold.log`, meta `.tmp/rev-cold.meta`. The implementer's run at c48bc6ae (96.25/96.25) agrees.
  - `npx vitest run packages/translate` (rebased head) → exit 0, 157 files, 3036 passed.
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes.
  - `pnpm check` exits 0 → left to the merge train (§9.1); not a solo exception (test-only diff, `normal`, not an exit task).
- Cheap gates (rebased head): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 1 warning: stale tracker on a branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed. No check-step 71-76 input or generator output changes (test-only diff).
- Tree: 4dbca394df58f96dcc32aac4fc643ee4bc3e6cc5; base `main` 522ce334.
- Baseline-only: n/a here (no full gate run by the reviewer; the train runs it).
- Probes (scratch scripts, source restored, `git diff --quiet` checked; `.tmp/rev-probes.txt`): implementation, new file alone: P1 `tupleProjection` `.1` placement swapped → killed (tuple reads); P2 `typeofTag` `null` → `"null"` → killed (every type kind); P3 `typeofDecision` absent tags swapped → killed; P6 one-member tuple literal parenthesised → killed; P7 both-hit → `false` → killed (`R | null` is `object`); P8 `"none"`/`"some"` swapped → killed; P9 tuple-read narrowing ignored → killed; P10 `typeofTerm` `null` absent tag → `undefined` → killed; P11 enum tag → `object` → killed. Two survive the new file alone but are killed by the whole package suite: P4 `nilConstKind` null literal → `"undef"` (killed by `callee-option-unwrap.test.ts`, `null-undef.test.ts`, spawning) and P5 `optionalNumberComparison` without the option requirement (killed by `expression-chain-depth.test.ts`, spawning); neither is a Stryker mutant of the slice, so the score is unaffected. Tests: T1 `opt` default `none` → `"null"` → killed; T3 `body()` hides refusals → killed (7 tests); T2 `tid` file prefix changed → survives, equivalent (decl ids and refs use the same helper).
- Regenerated artifacts: none listed, none changed.
- Flakes: none.
- Evidence: worktree scratch `.tmp/rev-cold.json`, `.tmp/rev-enum.json`, `.tmp/rev-probes.txt`, `.tmp/rev-vitest-translate.log` (gitignored); commit 391f85e6.
- Deviations: (1) Stryker cap counted with `pgrep -fc '^npm exec stryker run'` (1 at start), since `exec stryker run` also matches the caller's own shell wrapper: accepted (the cap's intent is real runs). (2) Not rebased by the implementer: resolved, the reviewer rebased and re-ran the cold run at the rebased head (same result). (3) Alias test asserts only "never decided `false`": accepted, asserting the refusal would pin a completeness gap. (4) Undeclared local `l:zz`: accepted, it exercises the no-declared-type path of `optionNone` on hand-built TSIR. (5) The two completeness gaps in the implementer's observation were not filed as §6 step 5 asks: follow-up for the orchestrator (below); not a bounce, both are refusals (TSL-E500 / not decided statically), never a wrong translation.
- Open: unfiled gaps (orchestrator to file): `typeof x === "<tag>"` on an alias (e.g. of `number`) is refused because `typeofDecision` reads the unresolved type while `typeofTerm` resolves aliases; `neverNullish` has no `fn` arm (expr.ts ~1843).
- Next: merge train §9.1 (full gate, ff-merge, status done, both trackers).
- Verdict: approved (train)
train: ready

### 2026-12-11T06:21Z · wf44-train-8 · review → done
- Merge train wf44-train-8 (§9.1), carrying T-P2-90 only. Boarded 709eb847; stacked by cherry-pick on `main` 533753fe in the detached worktree `../tsl-train-wf44-8` (clean, no conflict); the branch was then rebased onto 533753fe, and its tree (6baff850) equals the gated stack top ff6f3457.
- R4: no regenerated artifact listed or changed (test-only diff); not applied.
- Cold run still valid: `git diff 522ce334 533753fe -- packages/translate/src stryker.config.mjs` is empty, so the reviewer's cold run at 391f85e6 (standard 96.25, strict 96.25) has the same slice sources as the merged tree.
- full gate: train wf44-train-8, `pnpm check` exit 0 ("run-check: all steps passed"; vitest 450/451 files, 15261 passed, 3 failed = the 3 KNOWN-FAILURE evaluate-decision.differential tests, baseline-only), on stack top ff6f3457 at 533753fe, 2026-12-11T05:53Z-06:19Z, load 3.14 at start. Ticks the `pnpm check` exits 0 line.
- Main did not move during the gate (533753fe at start and end).
