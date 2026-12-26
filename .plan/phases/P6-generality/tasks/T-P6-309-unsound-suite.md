---
id: T-P6-309
title: "The 27 unsound TypeScript programs with 387 variants, and every S1 to S13 program, are a permanent test"
phase: P6
lane: evidence
status: done
owner: wf194-impl-T-P6-309
claimed_at: 2026-12-26T12:31Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "scripts/check-steps/89-unsound-programs.mjs"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "tests/step-record.test.ts"
  - "fixtures/README.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-416
---

# T-P6-309 — The 27 unsound TypeScript programs with 387 variants, and every S1 to S13 program, are a permanent test

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each program is refused, faults, or gives Node's value, on every commit.

## Why
The false results of the study sit beside the classic unsound programs, not in them, and four of them appear only when other functions are added to the module (S2). Programs 9, 12, 13, 14, 15, 20 and 21 are safe today only because a feature is refused: each opens in the task that builds the feature, and that task turns the row on.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.11 and appendix A
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected


## Instructions
1. Take the programs from the study's file 7 and appendix A (samples: `~/.local/state/tslean-drafts/coverage-study/` and `~/.local/state/tslean-drafts/false/`); commit them as fixtures with provenance.
2. Run each function alone and in one module with the others: the outcome must be the same.
3. The verdict is computed from Node's output and the evaluated Lean term. A program whose task is still open is listed with that task id as an expected failure; the list must be empty for the soundness gate, and an entry that passes makes the test fail until it is removed.
4. Batch the Lean runs, so that the step stays within a minute or two.

## Acceptance criteria
- [x] a program that is changed to give a wrong value makes the step fail
- [x] the expected-failure list names only open tasks
- [x] `npx vitest run packages/translate/test/unsound-programs.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass (reviewer: the diff holds no source of a package and the unsound suite passes; the false-theorems suite is T-P6-310, still `todo`, so there is none to run)
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T14:20Z · wf194-impl-T-P6-309 · in-progress → review
- Did: `packages/translate/test/fixtures/unsound-programs/` (the 27 programs of the study's file 7 with their variants, its variants of S1 to S13, and the programs of appendix A and of T-P6-308; `outside/callers.ts`, 57 calls as code outside the project may make them; `expected-failures.json`); the harness `packages/translate/test/support/unsound-programs.ts`; the test `packages/translate/test/unsound-programs.test.ts` (in `SPAWNING_TESTS`); the check step `scripts/check-steps/89-unsound-programs.mjs`; merge-gate 56 in `spec/process/definitions-of-done.md`; `spec/README.md` (CCR-EL-416); `fixtures/README.md`. No source of a package changes, so no accepted program is lost and none is gained.
- How it judges: each exported function is translated in its module with the others and alone, in a module with only the statements it needs, and evaluated in one Lean process each. Right is: refused, a fault of the model, or Node's outcome, and the same outcome alone and together. A program that reaches an external has no value in Lean; the suite replaces the `opaque` constants of the text by definitions that answer from a set of choices, and the program is right when some choice gives Node's outcome. Where none does, the search says "false statement": it can be wrong only on the loud side. An accepted exported function that nothing runs fails the test.
- Acceptance: `npx vitest run packages/translate/test/unsound-programs.test.ts` exit 0, 15 passed (with an empty list, on the base commit: exit 1, 110 wrong programs). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 89-unsound-programs` exit 0, 118 s at load 78. `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` (and `--touches-diff T-P6-309`), the three spec checks, step 11-dod-table: exit 0. `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts tests/check-dod-table.test.ts` exit 0, 51 passed. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: rebased on e95443aad.
- Baseline-only: no
- Probes: 16 hand mutants, 16 killed (judge: wrong value, open, open with a fault, rejected, throw; list: passing, unlisted, closed task; excuse; alone dropped, alone compared, data with its writers; a caller removed, a caller ill-typed; step exit code; the fix of T-P6-300 undone in `receiver-mutation.ts`, which turns its 13 programs red). One of them (a value equal to the thrown one) survived first and has its row now. Undoing only the second commit of T-P6-300 (`1e16155b6`) changes no program here: it widened what is accepted.
- Regenerated artifacts: unchanged (no input changed).
- Flakes: none
- Evidence: the branch
- Deviations: none
- Open: 97 programs are wrong today, each under its open task: T-P6-293 (20), T-P6-297 (8), T-P6-298 (1), T-P6-301 (12), T-P6-302 (29), T-P6-303 (11), T-P6-308 (3), T-P6-243 (12), T-P6-296 (1, Lean rejects it). No defect without a task was found.
- Next: **the implementer or the reviewer of each of these tasks takes its rows out of `expected-failures.json` in the same merge**: the test fails while a right program is listed, and while a closed task is. Their `touches` need that file. Measured on a throwaway merge of the branches of T-P6-293, T-P6-297 and T-P6-301 as they stood at 14:00Z: all 40 of their programs are right. The local branch `tmp-309-try` is that throwaway merge: `git branch -d` refuses it, and `-D` is not mine to use; it holds nothing to keep. A new program goes into `src/`, a declaration a line, and an accepted function with a parameter needs a call in `outside/callers.ts`.

### 2026-12-26T14:48Z · wf194-rev-T-P6-309 · review → in-progress (changes requested)
- Finding (one; it blocks the merge):
  - [ ] `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 1, 4522 passed, 1 failed: `packages/translate/test/name-capture.test.ts` > "over every translator fixture": `src/h19.ts «lit__lit("a")»: free identifier «lit__lit("")» is not source, invented, closed or vocabulary`. It is not a load flake: the new fixture causes it (it runs over every directory of `packages/translate/test/fixtures`), so `main` would be red after the merge. The emitted Lean is right. The validator is wrong: `tokens()` empties each string literal before it reads names, so also the `"a"` inside the quoted name of the instance `lit<"a">`. Do not take `lit` out of `h19.ts` and do not exempt the directory. Read the text in one pass in which `«…»` is a token of its own, as `unquoted` in `packages/translate/test/support/core-heads.ts` does (reuse that reader if it fits), in `tokens()` and in `binders()`, whose comment pattern cuts a name that holds `--` the same way. Add rows for a quoted name that holds a string, one that holds `--`, a string that holds `--`, and a wrong name that is still reported. `name-capture.test.ts` is not in `touches` on `main`: amend first (PROTOCOL §6 step 3); no active task held it when I looked. A one-pass `tokens()` tried in the worktree and taken back: `npx vitest run packages/translate/test/name-capture.test.ts` → exit 0, 7 passed.
- Added by the reviewer (test rows only, `unsound-programs.test.ts`): three mutants survived the 15 tests, each has its row now.
  - `alone: undefined` for every row (the whole run alone lost), and `alone: together.get(…)` → "each program has a run of its own beside the run with the others"
  - `outcomeKey` without the refusal code or the fault → two rows in "a function that is refused, or answers, only when it is alone is a fault"
  - `reachOf` that reaches everything, or every import → "reaches what its statements name, through the imports they use, and nothing else"
- Mutations: 19 applied, 18 killed on the final tests. Judge, slice, list and callers: 16 of 16. Packages: the provisional `TSL-E313` off in `extract.ts` and the failure of `stmt.ts` replaced by a default, both killed; `lt` emitted as `le` survives, and may: no program here is about the order of numbers.
- Checked and good: the 670 exported declarations of the study's probe directory are all here with the same text (two files renamed); 551 rows, the 97 expected failures are the faults their tasks describe (read for 243, 296, 297, 298, 303 and 308); no answer of an external that the search cannot give counts as a pass (`none` is no `fail`); trackers untouched; diff inside `touches`.
- Gate on the tree rebased on 3d001d7c3: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-309`, the three spec checks → exit 0; the static steps of §9.2 rule 3 → exit 3 (their pass); the source guards → exit 0, 267 passed; the 8 named files with `test-tree-purity`, `check-dod-table` and `step-record` → exit 0, 487 passed; the four tests of the check runner and its steps → exit 0, 118 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 89-unsound-programs` → exit 0, 17 passed (78 s alone); `packages/translate` → exit 1, above.
- Next review: the diff of the fix, `name-capture.test.ts` and its mutants, then the gate once. If T-P6-243, T-P6-293, T-P6-297 or T-P6-301 merges first, its rows leave `expected-failures.json` here in the rebase.
- Baseline-only: no

### 2026-12-26T15:02Z · wf194-impl-T-P6-309 · in-progress → review
- Did: the finding of the review, in `packages/translate/test/name-capture.test.ts` (added to `touches` on `main` first, 6a0e92d20). One reader, `codeOf`, reads emitted Lean once: a quoted name, a string, a line comment, a block comment and the completion proof are each one token, and what opens first decides. `tokens()` and `binders()` both use it. No fixture is exempt and `h19.ts` is unchanged.
- The neighbours of the defect, fixed here because they share its cause (a quoted name not read as one token):
  - `binders()` also read binders inside strings, block comments and quoted names, and lost the binder of a `let` whose type is a quoted name with a `=`. A quoted name now stands as its number while the patterns run. A plain name with `!` or `?` is a binder too, as `tokens()` had it.
  - the names a module declares and the name of a declaration were read up to a space, so `«f("a b")»` was cut: they are read by the same component now (`declaredHeads`).
- Not reused: `codeOf` of `support/core-heads.ts` is the same one-pass reader but empties quoted names and is not exported; the file is in the `touches` of T-P6-295, so it is not edited here.
- Rows (22): 12 for `tokens()`, 8 for `binders()`, 1 for the declared names, and 1 over real emissions: the instance `lit__lit("a")` of `h19.ts` under five type arguments (with a string, `--`, `/-`, a `let`, a `fun`) has no problem, a call to a name that differs only inside the string, after the mark, is reported both times, and a wrong name inside the instance is reported under its whole name.
- Acceptance:
  - `npx vitest run packages/translate/test/name-capture.test.ts packages/translate/test/unsound-programs.test.ts packages/translate/test/core-name-guard.test.ts` → exit 0, 54 passed ("over every translator fixture" is among them; it failed before)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 89-unsound-programs` → exit 0, 59 s
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-309`, the three spec checks → exit 0
  - the static steps of §9.2 rule 3 → exit 3 (their pass)
  - `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → exit 0, 43 passed
  - the whole `packages/translate` suite: the reviewer's (§9.2); `pnpm check`: deferred to the sentinel (§9.2)
- Tree: the code was tested on b694aec39 (tree 777a1669d, base eafb8cd3e); the rebase after it brought plan files only
- Baseline-only: no failure seen in what was run
- Probes: 17 mutants of the reader, 17 killed, each by a T-P6-309 row: each of the five alternatives removed; a string without escapes; quoted names emptied; strings kept whole; the old `tokens()`; the old reader in `binders()`; quoted names not numbered; the number not mapped back; the component without `!?`; `declaredHeads` without `codeOf`; `declaredHeads` and the name of the declaration read up to a space; the free identifier not reported.
- Regenerated artifacts: unchanged (no input changed)
- Flakes: none
- Evidence: the branch
- Deviations: the fifth criterion stays unticked: no source of a package changes, so nothing more is accepted, and the unsound suite passes; no false-theorems suite was run.
- Open: T-P6-345 (filed): `packages/cli/src/pipeline/locate.ts` cannot find a quoted name in a proof, so such a failure has no TypeScript location; the verdict is right.
- Next: the review of `name-capture.test.ts`, then the gate once. T-P6-243 meets the same defect with its own fixture and gave the file back (eafb8cd3e): it needs this merge first.

### 2026-12-26T15:31Z · wf194-rev-T-P6-309 · review → done (approved)
- Verdict: approved. The finding is fixed at its cause: `codeOf` reads emitted Lean once, `tokens()`, `binders()` and the declared names use it, no fixture is exempt, `h19.ts` is unchanged. Over the 168 `.lean` files of `lean/`, the old and the new reader differ in no file of `TsLeanCorpus` (the emitted text), only in hand-written ones with block comments, where the new one is right.
- Added by the reviewer (test rows only, `name-capture.test.ts`), each kills a mutant that survived the 22 rows:
  - the block comment read to the last `-/` → "two block comments, with a name between them"
  - a comment that leaves no space → "a comment between two names, with no space"
  - `tokens()` without the dotted tail → "a qualified name with a quoted component: its head, once"
  - a wrong binder not reported → the wrong binder in "over a generic instance whose type argument is a hard text"
- Mutations: 15 of the reader and the validator, 15 killed on the final rows (11 by the rows of the implementer). List: a row dropped and a right program listed, both reported by name.
- Rebase: on 92b264b9e. T-P6-243 and T-P6-301 merged meanwhile; the suite turned red on exactly their 12 and 12 rows, which are off the list now (73 rows left: T-P6-293, 296, 297, 298, 302, 303, 308). `spec/README.md`: append-only conflict with CCR-EL-411, both entries kept, this one is revision 1.417.
- Gate on that tree: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-309`, the three spec checks → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 89-unsound-programs` → exit 0, 17 passed; the static steps of §9.2 rule 3 → exit 3 (their pass); the source guards → exit 0, 267 passed; the 8 named files with `test-tree-purity`, `check-dod-table` and `step-record` → exit 0, 487 passed; `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4561 passed. `pnpm check`: deferred to the sentinel (§9.2).
- Deviations judged: criterion 5 stays unticked, because the false-theorems suite does not exist yet (T-P6-310); the other parts hold. `support/core-heads.ts` not reused: accepted, it is held by T-P6-295 and drops the names this reader needs.
- Regenerated artifacts: none listed (R4 has nothing to run); 74-corpus-lean and 77-regeneration pass
- Baseline-only: no failure seen
- Open: the open tasks named in `expected-failures.json` do not list that file in their `touches`; whoever closes one amends them and takes its rows out in the same merge. The rows T-P6-243 keeps in a program of their own "until T-P6-309 mends the name validator" may now join its fixture. The local branch `tmp-309-try` is a leftover of the implementer.
