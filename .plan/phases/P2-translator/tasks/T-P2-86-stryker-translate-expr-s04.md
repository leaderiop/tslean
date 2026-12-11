---
id: T-P2-86
title: "Translate Stryker raise, expr.ts slice s04: `emitExprInner` arms `call` up to `spreadUpdate` ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: done
owner: wf40-impl-T-P2-86
claimed_at: 2026-12-03T06:52:09Z
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s04*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s04*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-86 — expr.ts slice s04 reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s04: from `case "call": {` to the line before `case "spreadUpdate": {`. At main 29a2620c that is lines **639-803**, 313 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 313 mutants is about 60 to 162 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s04*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s04*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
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

### 2026-12-11T01:15Z · wf40-impl-T-P2-86 (continued by wf44-impl-T-P2-86) · in-progress → review
- Continuation of the wf40 claim (owner and claimed_at kept, no re-claim). The branch held only the start commit; the 2026-12-03 run (`.tmp/run1.*`, 87.86 standard, 16 Timeouts at load ~70) is reference only. Rebased onto main 0f368d9b, then onto f58ae25c (main moved by T-P0-61/T-PS-25: `packages/translate/test/loops.test.ts` (SPAWNING, outside the Stryker run) and its fixture; `packages/translate/src` and the stryker configs unchanged).
- Range: anchors `case "call": {` (725) to the line before `case "spreadUpdate": {` (890) → **725-889** on the rebased tree, 313 mutants (instrumenter count; 0 only-static, 184 hybrid), the same count as at 29a2620c (639-803).
- Baseline (fresh, cold) at a564c28d-equivalent sources: standard 84.35, 264 Killed, 45 Survived, 4 NoCoverage, 0 Timeout (`.tmp/base1.json`). The survivors were in rules reached in-process only through the spawning (front-end) tests, which `stryker.config.vitest.mjs` leaves out.
- Did: `packages/translate/test/mutation-expr-s04.test.ts` (new, in-process, hand-built TSIR through `translateOne`; no spawning, so no SPAWNING_TESTS entry), 16 tests: a backward call evaluates a fallible argument before `Backward.settle` (T-OUT-03); `concat` refuses a tuple argument in any position, `flat` refuses tuple elements and reads the elements of an array receiver only (T-CHK-06); a pure row keeps its receiver's bindings; element readers over `(W | undefined)[]` are joined, plain ones not (T-BLT-15); a type-predicate `filter` yields the present payloads, plain and under a chain (T-BLT-34); on a chain the member's own result decides wrap / flatten / unit (`map`, `find`, `at`, `reduce` with an option accumulator, a non-ES model at the call's own type; T-BLT-12, T-BLT-31); an external binding drops `ext_` and only the trailing 8-hex hash; an object literal lists the record's slots in declaration order with `none` for an omitted optional slot, and a non-record type takes the literal's own fields in order.
- Acceptance:
  - cold, non-incremental narrowed run (`env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:725-889 npx stryker run stryker.config.mjs`, nohup + exit file, `incremental.json` removed first) at head **7f59c25513cf16c5e0dc9d9e2eda140d26826d14** (tree clean), start 2026-12-11T00:41:43Z at load 18.93 with 2 other Stryker runs (§14: < 3, ≤ 24), exit 0, 29 min 35 s (load rose to ~39 from other agents; no Timeout resulted). **standard 94.25, strict full-denominator 94.25** (`fullDenominatorScore` of stryker.config.gate.mjs over the enumeration `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:725-889 --json` → `.tmp/enum1.json`, 313 mutants, made at ede00a2d whose `expr.ts` and stryker configs equal the head's; register `.plan/mutation-equivalents.json` has no entries): Killed 295, Survived 17, NoCoverage 1, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), CompileError/RuntimeError 0, missing 0, extra 0, equivalent 0. Report `<worktree>/.tmp/cold2.json` (sha256 c07181ef…5e3b9c), log `.tmp/cold2.log`, meta `.tmp/cold2.meta`. The report's `expr.ts` source and all 133 `testFiles` sources are byte-equal to `git show HEAD:<path>`. (An earlier cold run at ede00a2d, before the second rebase, gave the identical 94.25 / same 18 undetected ids: `.tmp/cold1.json`.)
  - `npx vitest run packages/translate` → exit 0, 152 files, 2889 passed (at 7f59c255).
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes.
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the diff is one test file and this task file).
- Cheap gates (at 7f59c255): `pnpm typecheck:packages` → exit 0 (includes `packages/*/test`); `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 1 warning: stale tracker on a branch, by design). Test-only diff: no generator output and no check-step 71-76 input changes; no regenerated artifact.
- Pre-review gate: the only touched package is translate: `npx vitest run packages/translate` green (above).
- Implementer mutations (each baseline survivor applied alone to `expr.ts` with `scratchpad/wf44-impl-T-P2-86-fix/apply-mutant-s04.mjs`, only the new file run, source restored and `git diff --quiet packages/translate/src` checked): killed 31 of 33 targeted — #37 749 `[]` settle bindings → "evaluates a fallible argument before it settles the call"; #85 771:36, #87 771:61 → "flat refuses tuple elements … nothing else"; #101 775 `some`→`every` → "concat refuses a tuple argument in any position"; #119 781 → "joins an element reader … only of a receiver it has"; #127 786:51, #130 786:143 → "a model outside the ES catalogue …", "reduce answers its accumulator's type"; #131, #136, #138 (787) and #182, #184 (816) → the find/at flatten, chain join, reduce and non-ES-model tests; #183 → "joins … inside the some branch"; #170, #173 (813) → "is undefined, the member's value discarded"; #177 (815) → "a filter by a type predicate yields the present payloads inside the some branch"; #195 (824) → "keeps the receiver's bindings"; #211, #213, #214, #216 (828-834) → "a filter by a type predicate `x is W` …"; #274-#277, #279 (865) → "is bound under the external's name …"; #288 (869), #297, #298 (878) → "at a type that is not a record declaration takes its own fields". The cold run also killed #124 and #133.
- Remaining 18 undetected (all counted undetected in the score; none registered):
  - **equivalent on every input**: #6 737 (`unwrapped !== undefined` → `true`: without the unwrap the declared type is not an option, else `optionCallee` would have unwrapped, so `head` is the same); #46 752 (`startsWith("v:")` → `""`: `program.throws` is keyed by module function ids, never an `l:` id); #112 779, #241 852 (`"library"` → `""`: `emitArgs` reads only `callee === "program"`); #125 786:28 (`chain === undefined` → `false`) and #134 787:21 (`chain !== undefined` → `true`): off a chain `memberResult === resultType`, and `memberResult`/`wraps` are read only on a chain or through `rowResult`, equal there; #139 / #141 / #142 (788): `rowResult` stays `memberResult` = `resultType` off a chain, and under a chain with an undefined result `memberResultOf` returns the call's own type; #175 813, #265 862 (`"flatten"` → `""`: `emitOptionalChainCall` treats every relation other than `unit`/`wrap` as flatten); #209 826 (`?? "lib"`: `split(".").pop()` of a string is never undefined; NoCoverage); #278 865 (`/^ext_/` → `/ext_/`: the name always starts with `ext_`, the first match); #299 878 (`optional: false` → `true` in the non-record fallback: every slot there is given, so `optional` is never read).
  - **equivalent on reachable inputs**: #140 / #143 / #144 (788, `rowResult` = `resultType` under a wrapping chain): the only rows that read `resultType` are `Map.new:entries`, `Set.new`, `Set.new:array`, which have no receiver and so no chain (`Map.new`'s annotation is emitted after the chain branch returns); killing them needs a constructor row on an option receiver, which no front-end form produces. #306 883 (`if (slot.optional)` → `true`): differs only for a literal that omits a required declared slot, which TypeScript rejects; on such hand-built TSIR the source emits a record term missing a field and the mutant `:= none`, so a killing test would pin ill-formed output.
- Evidence: `.tmp/cold2.json`, `.tmp/cold2.meta`, `.tmp/enum1.json`, `.tmp/base1.json`, `.tmp/cold1.json` (worktree scratch, gitignored).
- Next: reviewer §9 (merge train): re-run or confirm the cold run (sources equal 7f59c255's), cite both scores; sample slice mutants.

### 2026-12-11T02:30Z · wf44-rev-T-P2-86 · review → in-progress (changes requested)
- Reviewed branch `tsl/T-P2-86-stryker-expr-s04` at 59ae8e96 (base = main f58ae25c, no rebase needed). Diff: the new test file and this task file only, inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes.
- Cold run confirmed, not re-run: `.tmp/cold2.json` sha256 c07181ef…5e3b9c; its `expr.ts` and all 133 `testFiles` sources are byte-equal to `git show 7f59c255:<path>` (134 files, 0 differing; 7f59c255 differs from 59ae8e96 only in this task file). Re-enumerated at the branch head (`node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:725-889 --json` → 313 mutants, keys identical to `.tmp/enum1.json`; only per-mutant test counts differ). `fullDenominatorScore` (register empty) over that enumeration: **standard 94.25, strict 94.25**, Killed 295, Survived 17, NoCoverage 1, Ignored 0, Timeout 0, missing 0, extra 0. Range 725-889 re-derived from the anchors (`case "call": {` 725, `case "spreadUpdate": {` 890).
- `npx vitest run packages/translate` → exit 0, 152 files, 2889 passed (load 7.9).
- Reviewer mutation probes (own script, each mutant of cold2.json applied alone to `expr.ts`, only the new file run, `git diff --quiet packages/translate/src` after each): all 49 baseline-undetected ids re-applied; the 31 claimed kills reproduce (plus #124, #133 are killed by the new file itself), the 18 listed undetected survive, as the handoff says. Equivalence spot checks by reading the source: #6 (`optionCallee` unwraps exactly when the declared type resolves to an option, so `assertCalleeApplicable`'s head is unchanged), #125/#134/#139-#144 (`rowResult` is read only by `Map.new:entries`, `Set.new`, `Set.new:array` in `facade.ts`, and by `tyOf` for `Map.new` after the chain branch returned; constructors have no receiver, so no chain), #299 (fallback slots all come from `given`), #278: confirmed.
- Test mutations: (TM1) concat's tuple argument as the only argument → #101 survives (the "any position" pairing is load-bearing); (TM2) dropping the `x:lib/abcdef12_x` assertion → #274 survives; (TM3) dropping the `Alias_AR` assertion → #297, #298, #288 survive.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (645 valid, stale-tracker warning only).
- **FAIL:** `npx vitest run tests/vitest-projects.test.ts` → 1 failed: rule (d) "a test file outside the list must not reach a child-process API": `packages/translate/test/mutation-expr-s04.test.ts (reaches a child-process API via packages/translate/test/mutation-expr-s04.test.ts): add it to SPAWNING_TESTS`. The detector (`CHILD_PROCESS_API`, a text regex including `\bspawn\b`) matches the word "spawn" in the file's doc comment (line 8, "through the front end spawn `tsc --api`"). This test runs in the root unit project of `pnpm check`, so the full gate (or the train) would go red.
- Findings (checklist):
  - [ ] Reword line 8 of `packages/translate/test/mutation-expr-s04.test.ts` so the file contains no match of `CHILD_PROCESS_API` (e.g. "through the front end start `tsc --api`"; do not use `spawn`, `child_process`, `execFile`, `execSync`, `execa`). Do NOT add the file to SPAWNING_TESTS: it spawns nothing, and the spawning project is excluded from the Stryker run, which would lose every kill. Reviewer check: with that one-word change applied locally, `npx vitest run tests/vitest-projects.test.ts` → 7 passed (reverted afterwards).
  - [ ] Add `npx vitest run tests/vitest-projects.test.ts` to the pre-review gate evidence. A comment-only change does not move Stryker's score (comments are not mutated and the tests are unchanged), so no new cold run is needed if the diff is that line alone; state it in the handoff and keep the 94.25 evidence (the report's testFiles source will then differ from the head in that one comment line only; cite the diff).
- baseline-only: n/a (no full gate run; bounced at step 4).

### 2026-12-11T02:35Z · wf44-impl-T-P2-86 · in-progress → review
- Findings addressed:
  - [x] Line 8 of `packages/translate/test/mutation-expr-s04.test.ts` reworded "front end spawn `tsc --api`" → "front end start `tsc --api`". `grep -nE 'spawn|child_process|execFile|execSync|execa'` on the file → no match. Not added to SPAWNING_TESTS (the file spawns nothing; the spawning project is outside the Stryker run).
  - [x] `npx vitest run tests/vitest-projects.test.ts` → exit 0, 7 passed (was 1 failed, rule (d)).
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 152 files, 2889 passed (load ~11). No check-step input changes (test-only diff).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → 0 (645 valid, stale-tracker warning only, by design on a branch).
- Mutation evidence kept, no new cold run: the change is one doc-comment line; comments are not mutated and no test changed, so the score cannot move. `diff <(cold2.json testFiles["packages/translate/test/mutation-expr-s04.test.ts"].source) packages/translate/test/mutation-expr-s04.test.ts` → exactly one differing line (8c8, `spawn` → `start`); `expr.ts` and the other 132 testFiles sources are unchanged since 7f59c255. The 94.25 standard / 94.25 strict cold run at 7f59c255 (`.tmp/cold2.json`) stands.
- Implementer mutations: none new (no guard, branch or test logic changed).
- `pnpm check` exits 0 → deferred to §9 step 5.
- Next: reviewer §9 re-review (steps 1-4 on the one-line diff), then pre-merge gate and train.

### 2026-12-11T02:40Z · wf44-rev-T-P2-86 · review (approved (train))
- Re-review of the change request at 1507e0a0 (base = main f58ae25c, unchanged, no rebase needed). New diff since 59ae8e96: one doc-comment word in `packages/translate/test/mutation-expr-s04.test.ts` line 8 (`spawn` → `start`) plus the implementer handoff. Whole branch diff: the test file and this task file, inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes. `grep -nE 'spawn|child_process|execFile|execSync|execa'` on the test file → no match; not in SPAWNING_TESTS (correct: it spawns nothing).
- Findings: [x] reworded line 8; [x] `npx vitest run tests/vitest-projects.test.ts` → 7 passed. Reverse probe: restoring `spawn` on line 8 → 1 failed (rule (d), names this file); restored, `git diff --quiet` → clean.
- Cold run cited: commit **7f59c25513cf16c5e0dc9d9e2eda140d26826d14**, range 725-889, **standard 94.25, strict full-denominator 94.25** (Killed 295, Survived 17, NoCoverage 1, Ignored 0, Timeout 0, missing 0; register empty), `.tmp/cold2.json` sha256 c07181ef…. Sources at head 1507e0a0 vs the report: `expr.ts` and 132 of 133 testFiles byte-equal; `mutation-expr-s04.test.ts` differs at line 8 only (`8c8`, the comment word). Comments are not mutated and no test logic changed, so the cold run stands (mutation probes of round 1 unchanged).
- Pre-merge gate (rebased tree = 1507e0a0): `npx vitest run packages/translate` → exit 0, 152 files, 2889 passed (load 9.2); no check-step 71-76 input changes (test-only diff); R4: no regenerated artifact listed.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → 0 (645 valid, stale-tracker warning only, by design on a branch).
- Not a solo exception (normal priority, no §7 (a)/(b) path, not an exit task): full gate left to the merge train (§9.1); `pnpm check` acceptance line ticked by the train.
- Verdict: approved (train).
train: ready

### 2026-12-11T02:56Z · wf44-train-5 · review → done
- Merge train wf44-train-5 (§9.1), carrying T-P2-86 alone. Not the reviewer of this task.
- Board: waited for the concurrent train wf43-train-5 (T-P6-19) to clear `.git/tsl-train` (§9.1: one train at a time), then wrote `.git/tsl-train` under the §5 lock (main df461e2f, branch head dc21c42c, `train: ready` verified).
- Stack: detached worktree at main df461e2f; the branch's 6 commits cherry-picked cleanly (main had moved since base f58ae25c by T-P2-87 and T-P6-19; `git diff f58ae25c df461e2f -- packages/translate/src` is empty, so the cold-run sources are unaffected). No regenerated artifact listed, so R4 regenerated nothing.
- full gate: train wf44-train-5, `pnpm check` on the stack top d74b38f7 → exit 0, "run-check: all steps passed"; vitest Test Files 1 failed | 445 passed (446), Tests 3 failed | 15121 passed (15124), the 3 failures being the known `evaluate-decision.differential` KNOWN-FAILURE baseline; baseline-only: yes. Load at start 1.16.
- Main moved during the gate by 1ea98f95 (plan(claim) T-P0-62: its task file and .plan/TRACKER.md only). §9 step 3 rule: the stack was rebased onto 1ea98f95 cleanly and the only affected input, `node scripts/check-plan.mjs`, re-run → exit 0 (645 valid, stale-tracker warning only, by design off main). No package touched by both, so no second full gate.
- Ticked: `pnpm check` exits 0. Status done.
