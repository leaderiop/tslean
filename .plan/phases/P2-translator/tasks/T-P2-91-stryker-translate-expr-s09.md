---
id: T-P2-91
title: "Translate Stryker raise, expr.ts slice s09: `typeTestDecision`, `typeofUnionEquality` … before `emitOptionalChainCall` ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: done
owner: wf44-impl-T-P2-91
claimed_at: 2026-12-11T02:56:59Z
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s09*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s09*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-91 — expr.ts slice s09 reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s09: from the doc comment of `function typeTestDecision` to the line before the doc comment of `function emitOptionalChainCall`. At main 29a2620c that is lines **1606-1777**, 356 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 356 mutants is about 68 to 184 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s09*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s09*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
3. Re-run the narrowed slice once at the end, **cold** (no incremental file, `TSL_STRYKER_INCREMENTAL` unset) at the branch's head commit. Compute the strict full-denominator score with T-P2-95's `fullDenominatorScore`: Survived, NoCoverage, Ignored (static, under the iterate profile), missing, unregistered-equivalent and unconfirmed time-based Timeout mutants count as undetected. If the slice's only-static share makes 80 unreachable under the iterate profile, stop and report (§10): the audit profile (T-P2-100) measures those mutants, and the threshold is never lowered.
4. Timeouts: "Hit limit reached" counts as detected; a time-based Timeout counts as detected only if it times out again when re-run at 1-minute load ≤ 24 with `timeoutFactor` ×2 (record the re-run); otherwise it is undetected. Equivalent mutants count as undetected unless they are entries of the committed register `.plan/mutation-equivalents.json` (T-P2-109) that passed §9 review; a handoff-only equivalent never adjusts the score (above 2 % registered equivalents: stop and report, §10).

## Acceptance criteria

- [x] the final **cold, non-incremental** narrowed run of the slice at the branch's head reaches a strict full-denominator score ≥ 80 over the slice's mutants; cite the head commit, the range, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/Timeout (Hit-limit vs time-based) counts and the report path
- [x] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1) → full gate: train wf44-train-7, exit 0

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

### 2026-12-11T04:30Z · wf44-impl-T-P2-91 · in-progress → review
- Claimed at main 47d5538a (claim commit 1c909ea3), branch `tsl/T-P2-91-stryker-expr-s09` from 1c909ea3. main has since moved only by plan(claim) commits (T-P2-90 f874d1ec); `packages/translate/src` and the stryker configs are unchanged since 1c909ea3.
- Range: anchors, the doc comment of `typeTestDecision` (1761) and the line before the doc comment of `emitOptionalChainCall` (1933) → **1761-1932**, 356 mutants (instrumenter count; 0 Ignored under the iterate profile), the same count as at 29a2620c (1606-1777).
- Baseline (cold, at 595af5a8, sources equal main's): standard 62.08, Killed 221, Survived 121, NoCoverage 14 (`.tmp/base1.json`). The survivors sat in `typeofUnionEquality`, `comparedType`, `neverNullish`, `iterableElem`/`codePoints` and two `typeTestDecision` rules, reached in-process before only through the spawning (front-end) tests that `stryker.config.vitest.mjs` leaves out.
- Did: `packages/translate/test/mutation-expr-s09.test.ts` (new, in-process, hand-built TSIR through `translateOne`; it starts no process, so no SPAWNING_TESTS entry; no fixtures directory was needed), 30 tests: `isUndef`/`isNull`/`isArray` decided by the static type (constant, `isNone`/`!isNone` on an option, `true` for `undefined | undefined`, TSL-E500 for an undecided type or an option absent as both nils); `===` with a union of primitive members (T-P6-08): per-kind arms, `JsNum.strictEq` for numbers, `==` for strings and enums, `pure false` across kinds, a literal compared at its own kind (a synthesised `switch` label), a boolean type test against the union, one optional operand (either side), two optional operands (same nil → `pure true`, different → `pure false`), two union operands, the internal error for an option absent as both nils (either side), TSL-E500 for a value of no primitive kind, the plain path without a union; `x === null/undefined` statically `false` for every never-nullish kind (num, bigint, str, bool, lit, array, tuple, map, set, record, enum, tagged union, union of primitive members), not for an alias of an optional type or an undeclared reference, and `a ?? b` reduced to `a` only for a never-nullish `a`; `for…of` lists (array, set by key kind, string code points, map entries by key kind), the element's type narrowing an optional element of an array or a set, TSL-E500 for a tuple; `length` rows (array, string, string literal, record field; under a chain), `Option.bind` for an optional field under a chain, `getDM` for an optional field read at its value type.
- Acceptance:
  - cold, non-incremental narrowed run (`env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1761-1932 npx stryker run stryker.config.mjs`, nohup + exit file, `incremental.json` and the old report removed first) at head **87cad04ac3154bf38ea9c2739e14391b3a34ceec** (tracked tree clean), start 2026-12-11T04:07:40Z at load 18.48 with 2 other Stryker runs, exit 0, 11 min 49 s. **standard 95.22, strict full-denominator 95.22** (`fullDenominatorScore` of stryker.config.gate.mjs over the enumeration `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:1761-1932 --json` → `.tmp/enum1.json`, 356 mutants, made at the same head; register `.plan/mutation-equivalents.json` has no entries): Killed 339, Survived 17, NoCoverage 0, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), CompileError/RuntimeError 0, missing 0, extra 0, equivalent 0. Report `<worktree>/.tmp/cold1.json` (sha256 6ff907e5…896b83f7), log `.tmp/cold1.log`, meta `.tmp/cold1.meta`. The report's `expr.ts` and all 137 `testFiles` sources are byte-equal to `git show HEAD:<path>` (138 files, 0 differ).
  - `npx vitest run packages/translate` → 155 of 156 files passed, 2995 tests passed, 2 skipped (at 87cad04a); the one failed file was `|spawning| packages/translate/test/oracle.test.ts`, a Lake build race in the worktree (`no such file or directory … .lake/build/lib/lean/TsLean/Fixpoint.olean`), unrelated to a test-only diff. Re-run alone per §11.10: `npx vitest run packages/translate/test/oracle.test.ts` → exit 0, 14 passed (load 14.04 at start).
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes.
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the diff is one new test file and this task file).
- Cheap gates (at 87cad04a): `pnpm typecheck:packages` → exit 0 (an earlier run at f16d23d7 failed on a `TsirType` cast in the new file, fixed in 87cad04a before the cold run); `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 1 warning: the stale tracker on a branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (`grep -nE 'spawn|child_process|execFile|execSync|execa'` on the new file → no match). Test-only diff: no generator output and no check-step 71-76 input changes; no regenerated artifact.
- Pre-review gate: the only touched package is translate: `npx vitest run packages/translate` (above).
- Implementer mutations (each of the 135 baseline-undetected mutants applied alone to `expr.ts` with my private script `apply-mutants-s09.mjs`, only the new file run, source restored and `git diff --quiet packages/translate/src` checked; log `.tmp/apply2.log`): 118 killed, 17 survive (the 17 below). Killing tests by group: #51, #53 → "an option absent as both … refused TSL-E500"; #75, #77 → "an option whose payload answers like its absent value"; #88, #91, #92, #94-#105 → "a literal is compared at its own kind"; #89, #90 → "a boolean-valued type test is a boolean"; #114, #116, #129, #154-#156, #158, #159, #161-#163, #168-#173 → "an optional union operand is unequal when absent"; #122-#124, #178-#180, #182, #193-#196, #198-#201, #203 → "a number compares by JsNum.strictEq …"; #127, #131, #134, #135, #147-#152 → "two optional operands …"; #137-#139, #141, #142, #144, #146 → "an optional operand absent as both … internal error, on either side"; #184-#186, #188, #191, #192 → "a value of no primitive kind … TSL-E500"; #197, #202, #206 → "a string compares by value …; `!==` negates"; #209, #211-#215, #217, #219-#221, #223, #226, #228-#244 → "every primitive, collection, record, enum, tagged union and union of primitive members"; #222, #224, #227 → "an alias of an optional type may be absent"; #225 → "a reference to a type the program does not declare"; #290-#292 → "an element that is itself optional, of an array or a set"; #308, #309 → "a string's code points".
- Remaining 17 undetected (all counted undetected in the score; none registered):
  - **equivalent on every input**: #284 (1874, `array || set` → `true`), #293-#298 (1875, the `str` arm of `iterableElem`), #299-#306 (1876, the `map` arm): `iterableElem` only feeds `ctx.locals`, and the readers of a local's declared type (`narrow`, `leanIsOption`, `optionNone`, `optionCallee`, `assertCalleeApplicable`, `calleeParams`) act only on an option, a union, a union of primitive members or a function type. A string's element is `str` and a map's is a tuple, never one of those, so `{ k: "str" }`, a tuple of any shape, `{}`, an empty kind or no entry all emit the same Lean. `iterableList` refuses every other iterable before `iterableElem` runs, so the `map` test made `true` (#299) is reached only by a map. #245 (1852, `default: return false` → `default:`, falling out of the switch): `neverNullish` then returns `undefined`, and its three callers (expr.ts 475, 556, 1335) read it only as a truth value.
  - **equivalent on reachable inputs**: #93 (1785, `typeof value` is a string, number or boolean → `true`): differs only for a `lit` whose value is neither, i.e. a bigint literal (a `null` literal is a nil and is decided before `typeofUnionEquality`). A bigint literal at its own type (`bigint` or a bigint literal type) has the tag `bigint` either way (the test "a value of a kind the union does not hold" runs `x === 1n` and the mutant agrees). It differs only for a bigint `switch` label recorded at a union type without `bigint`, which TypeScript rejects (TS2678, not comparable).
- Deviation (§14 Stryker cap): `pgrep -fc 'exec stryker run'` read 3 while only 2 runs existed (s07, s08): it also counts each run's `bash -c` wrapper and the shell running the `pgrep`. I counted with `pgrep -fc '^npm exec stryker run'` (2 < 3) and the load guard (18.48 ≤ 24), and started then. The enumeration (a Stryker dry run) ran after the cold run finished, never concurrently with it.
- Evidence: `.tmp/cold1.json`, `.tmp/cold1.meta`, `.tmp/cold1.log`, `.tmp/enum1.json`, `.tmp/base1.json`, `.tmp/apply2.log`, `.tmp/vt-translate.log`, `.tmp/vt-oracle.log` (worktree scratch, gitignored).
- Next: reviewer §9 (merge train): re-run or confirm the cold run (sources equal 87cad04a's, or the head's if only this task file changed), cite both scores; sample slice mutants.

### 2026-12-11T04:57Z · wf44-rev-T-P2-91 · review → review (approved (train))
- §9.1: rebased onto main 522ce334 (clean; main moved by T-P0-62, which changes translate `model-run.ts` and tests but not `expr.ts` or the stryker configs). Rebased head **3fbf24f7845e1ed1a03d778f50d7877070c04075**. Range re-derived from the anchors on the rebased tree: doc comment of `typeTestDecision` at 1761, doc comment of `emitOptionalChainCall` at 1933 → **1761-1932** (unchanged).
- §9 step 1: diff = the new `packages/translate/test/mutation-expr-s09.test.ts` and this task file, inside touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes. The tests are in-process (hand-built TSIR through `translateOne`), assert emitter rules from the spec (IsStrictlyEqual, for…of, code points), no spawn (grep → 0 matches), so no SPAWNING_TESTS entry. Deviation (§14 cap) reproduced and accepted: during my run `pgrep -fc 'exec stryker run'` read 5 while `pgrep -fc '^npm exec stryker run'` read 2 (the pattern also matches each run's `bash -c` wrapper and the shell running `pgrep`). The oracle.test.ts Lake race did not recur (below).
- §9 step 2, acceptance re-run (not trusting the implementer's report):
  - my own **cold, non-incremental** narrowed run at the rebased head 3fbf24f7 (tracked tree clean; `incremental.json` and the old report removed; `env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1761-1932 npx stryker run stryker.config.mjs`, nohup + exit file; start load 17.45, 1 other Stryker run): exit 0, 14 min 43 s. Report `.tmp/rev1.json` (sha256 2ba87e67…9304bd7a). Enumeration at the same head (`node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:1761-1932 --json` → `.tmp/rev-enum.json`, 356 mutants, 0 only-static). `fullDenominatorScore(report, { enumerated, register: [] })` (register `.plan/mutation-equivalents.json` has no entries): **standard 95.22, strict full-denominator 95.22**; Killed 339, Survived 17, NoCoverage 0, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), CompileError/RuntimeError 0, missing 0, extra 0, equivalent 0. Per-mutant status agrees with the implementer's `cold1.json` (at 87cad04a; sha256 6ff907e5…896b83f7 confirmed, 339/17) on all 356 mutants (0 disagreements). Threshold 80 met.
  - `npx vitest run packages/translate` (rebased) → exit 0, 157 files, 3047 tests passed.
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → empty.
- §9 step 3, independent probes (private script `rev-probe-s09.mjs`, each mutant applied alone to `expr.ts`, only the new test file run, source restored, `git diff --quiet packages/translate/src` → clean): 15 of the 135 baseline-undetected mutants chosen by sha256(`T-P2-91` + key), plus survivors #93, #245, #284, #299: #77, #92, #96, #100, #124, #172, #191, #192, #226, #238, #241, #290, #308 killed by the new file; #296, #301 (sampled) and #93, #245, #284, #299 survive, all in the implementer's 17 (str/map arms of `iterableElem`, `neverNullish` default, `comparedType` bigint literal). I checked the equivalence argument against the code: `iterableElem` feeds only `ctx.locals` (stmt.ts 906), read only through `localType` by `leanIsOption`, `optionCallee`, `assertCalleeApplicable`, `narrow`, `optionNone`, `calleeParams`, which act only on options, unions, unions of primitive members and function types; plausible, and in any case these 17 are counted undetected in the score (handoff-only equivalents adjust nothing). Test mutations (expected text altered in the map-entries, two-optional-operands and option `isUndef` cases) → each fails the file.
- §9 step 4 / pre-merge gate on the rebased tree: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 1 warning: stale tracker on a branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed; `npx vitest run packages/translate` → green (above). Test-only diff: no check-step 71-76 input and no generator output changes; R4: no regenerated artifact listed.
- Not a solo exception (no §7 (a)/(b) path, not an exit task, priority normal): the "`pnpm check` exits 0" line is left for the merge train (§9.1).
- Verdict: **approved (train)**. Status stays `review`.
train: ready

### 2026-12-11T05:52Z · wf44-train-7 · review → done
- full gate: train wf44-train-7, `pnpm check` exit 0 ("run-check: all steps passed"; vitest 3 failed | 15242 passed (15245), the 3 failures = the baseline KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` INV-QD-018 tests, baseline-only), on the stack top d86df72d (main 9fb8a665 + T-P2-91 only; tree identical to this branch's rebased head e176902d) in detached worktree `../tsl-train-wf44-7`, started 05:25Z at load 7.30, done 05:51Z. Ticks the "`pnpm check` exits 0" acceptance line.
- Stack: T-P2-91 alone, applied cleanly onto main 9fb8a665 (main had moved by T-P2-89, test-only `mutation-expr-s07.test.ts`, no change to `expr.ts` or the stryker configs). R4: no regenerated artifact listed by the carried task, nothing regenerated. Main did not move during the gate.
- Status: done; merged `--ff-only` from the primary checkout under the §5 lock, trackers regenerated on main.
