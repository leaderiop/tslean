---
id: T-P2-87
title: "Translate Stryker raise, expr.ts slice s05: `emitExprInner` arms from `spreadUpdate` to its end ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: done
owner: wf40-impl-T-P2-87
claimed_at: "2026-12-03T06:52:04Z"
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s05*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s05*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-87 — expr.ts slice s05 reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s05: from `case "spreadUpdate": {` to the closing brace of `emitExprInner`. At main 29a2620c that is lines **804-950**, 259 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 259 mutants is about 50 to 134 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s05*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s05*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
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

### 2026-12-11T00:35Z · wf40-impl-T-P2-87 (continued by wf44-impl-T-P2-87) · in-progress → review
- Continuation of the wf40 claim (owner and claimed_at kept, no re-claim). The branch held only the status commit; rebased onto main 0f368d9b (clean). The Dec 3 report `.tmp/base.json` (at 823c570f, before 18:40) was reference only. Removed the stray `.lake/.lake` copy artefact; `.lake` re-copied from the primary checkout.
- Range: anchors `case "spreadUpdate": {` (890) to the closing brace of `emitExprInner` (1042) → **890-1042** on the rebased tree, 271 mutants (instrumenter count; 259 at 29a2620c before expr.ts grew).
- Baseline cold run at 6fa1c3d9 (status commit on 0f368d9b; `.tmp/base2.json`): standard 84.50; Killed 229, Survived 33, NoCoverage 9.
- Did: `packages/translate/test/mutation-expr-s05.test.ts` (in-process `translateOne`/`translate`, no spawning; 18 tests): spread update (structure update, hoisted bindings; tuple base TSL-E500), array literals (element and set-element conversion at the flow site, spread set values), lambdas (Lean local name of a shadowing parameter, `return` and bare `return` at the lambda's own result type, `let mut` for a reassigned parameter, model failure at a non-void fall-off end, empty body `pure ()`, backward write-back to two enclosing locals TSL-E500 naming both), type tests (`_tag` with no value, narrowed variant, plain `_tag` field; `typeof` of a primitive-member union and its option, of a tag-fixing type, and TSL-E500 for an opaque operand and an option absent as both `null` and `undefined`).
- Acceptance:
  - cold, non-incremental narrowed run (`env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:890-1042 npx stryker run stryker.config.mjs`, nohup + exit file, incremental file removed first) at head **bfbda29401d49f221a7f499f8b7d2bfee931a26e** (tree clean; the report's embedded `expr.ts` equals `git show HEAD:packages/translate/src/expr.ts`), start 2026-12-11T00:07:43Z at load 11.19 with 1 other real Stryker run (`pgrep -fc '^npm exec stryker run'`; the `exec stryker run` pattern also matched 4 wait-loop shells of other agents), end 00:25:37Z (load 16.92), exit 0. **standard 97.79, strict full-denominator 97.79** (`fullDenominatorScore(cold.json, { enumerated: <plan>, register: [] })`; the plan is `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:890-1042 --json` → 271 mutants; `.plan/mutation-equivalents.json` has no `expr.ts` entry): Killed 265, Survived 4, NoCoverage 2, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), CompileError/RuntimeError 0, missing 0, extra 0, equivalent 0. Report `<worktree>/.tmp/cold.json` (sha256 af80f08e…15548612), log `.tmp/cold.log`, meta `.tmp/cold.meta`, plan `.tmp/enum.json`.
  - `npx vitest run packages/translate` → exit 0, 152 files, 2891 passed (at bfbda294, after the worktree's Lake build was warm). The first run at the same tree failed one spawning file, `oracle.test.ts` (Lake: `no such file or directory … TsLean/Global.olean`, a concurrent-build race in a freshly copied `.lake`). Re-run alone → 14 passed (load 19.99, §11.10). The test-only diff cannot affect it.
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes.
  - `pnpm check` exits 0 → deferred to §9 step 5 / merge train (no §7 exception: the diff is one test file and this task file).
- Cheap gates (at bfbda294): `pnpm typecheck:packages` → exit 0 (tests included via `*/test/**/*.ts`); `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 2 warnings: the T-P0-61/T-PS-25 spec/README.md overlap, not this task's, and stale trackers on a branch, by design). `npx vitest run tests/vitest-projects.test.ts` → 7 passed (the new file spawns nothing, so it is not a SPAWNING_TESTS entry). No generator output or check-step 71-76 input changes (test-only diff).
- Implementer mutations: each of the 42 undetected baseline mutants applied alone to `expr.ts` with only the new file run, then the source restored (`git diff --quiet packages/translate/src` checked; scratch script `apply-mutants-s05.mjs`, output `.tmp/apply-s05-2.txt`): 36 killed (e.g. #10 894:24 bindings `[]`, #35 912:45 `true` (a set element not converted), #86 934:44 `&&`, #96 940:69 `&&` (bare `return` gives `()`), #107 952:26, #121 954:131 join separator, #128 958:9, #134 965:11, #175-#181 986, #191-#210 995-999 including #206 998:13 `true`). The cold run agrees: the same 6 remain.
- The 6 survivors are unregistered and counted as undetected in the score above. Why no test kills them:
  - #71 927:29 `segments.length === 0` → `false`: equivalent on every input. A non-empty literal leaves an element in `run` or in `segments`, and an empty one returned at 925.
  - #91 938:22 `expr.type.k === "fn"` → `true`: equivalent on every input. Only an `fn` type has a `result` field, so `expr.type.result` is `undefined` exactly where the original takes `undefined`.
  - #219 1010:11 `isUndef || isNull || isArray` → `true`: equivalent on every input. `typeof` takes the first branch of the conditional, `tagEq` returned at 968-991, and the schema's op union has no other member.
  - #215 1009:33 `typeof expr.value === "string"` → `true`: equivalent on every input probed. With `value === null`, 1009 is reached only when `typeofTerm` is `undefined`, and then `typeofDecision(type, null)` is `undefined` too. Probed: an opaque operand, and an option of `SN` absent as both, each refused identically.
  - #275 1039:5 (`default:` removed) and #276 1040:32 (NoCoverage): unreachable. `scoped-names.ts:348` walks every declaration before emission and throws the same `no emission for TSIR expression "<k>"` for an unknown kind. Probed with `{ k: "bogus" }`: the error comes from scoped-names, so no in-process input reaches this arm.
- Note for the reviewer: `main` moved to f58ae25c after the rebase (T-P0-61, T-P2-111, T-PS-25). `git diff --name-only 0f368d9b f58ae25c -- packages stryker.config.*` lists no `packages/translate/src` file and no Stryker config, but it does list `packages/translate/test/loops.test.ts` and `test/fixtures/loops/input.ts` (translate test inputs) plus front/cli files. I did not rebase, so that the cold run stays at the branch's own head. The handoff commit changes only this file.
- Evidence: `.tmp/base2.json`, `.tmp/cold.json`, `.tmp/enum.json`, `.tmp/apply-s05*.txt` (worktree scratch, gitignored).
- Next: reviewer §9 (merge train): confirm or re-run the cold run (the slice's sources at the rebased head vs bfbda294), cite both scores, and sample slice mutants.

### 2026-12-11T01:05Z · wf44-rev-T-P2-87 · review (approved (train))
- Reviewer of wf40-impl-T-P2-87's work (continued by wf44-impl-T-P2-87); a different agent. §9 steps 1-5, merge-train path (§9.1): no solo exception (test-only diff, no §7 (a)/(b) path, `priority: normal`, not an exit task).
- Step 1 (diff): `git diff --name-only main...HEAD` → this task file and `packages/translate/test/mutation-expr-s05.test.ts`, both inside `touches`; tracker diff → empty; `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes. The new file is in-process (`translateOne`/`translate`, no spawn), so it is not a SPAWNING_TESTS entry. It asserts emission rules (Lean text and refusal codes and details), not mutant text. No regenerated artifact is listed, so R4 has nothing to regenerate.
- Rebase: onto main f58ae25c (clean); new head 6dbbbdfe. Anchors re-derived on the rebased tree: `case "spreadUpdate": {` at 890, the closing brace of `emitExprInner` at 1042 → **890-1042**, unchanged. `git diff bfbda294 HEAD -- packages/translate/src stryker.config.*` → empty.
- Step 2 (acceptance, re-run):
  - The reviewer's own cold, non-incremental narrowed run at the rebased head **6dbbbdfe1053289dee1973ebef2831164756a86d** (tree clean; incremental and report files removed first; `env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:890-1042 npx stryker run stryker.config.mjs`, detached). Re-run rather than only confirmed, because main's new commits change translate test inputs (`loops.test.ts`, `fixtures/loops/input.ts`) and `packages/front/src/lower/*`. Start 00:31:57Z at load 12.38 with 2 real Stryker runs; end 00:52:11Z at load 29.53; exit 0. The report's embedded `expr.ts` equals `git show HEAD:packages/translate/src/expr.ts`. **standard 97.79, strict full-denominator 97.79**: `fullDenominatorScore(rev-cold.json, { enumerated, register: [] })` with the reviewer's own enumeration (`node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:890-1042 --json` → 271 mutants, files identical to the implementer's `.tmp/enum.json`). Killed 265, Survived 4 (#71, #91, #215, #219), NoCoverage 2 (#275, #276), Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), missing 0, extra 0, equivalent 0. `.plan/mutation-equivalents.json` has no `expr.ts` entry. Report `<worktree>/.tmp/rev-cold.json` (sha256 2d9b160b…588a19ef7b), meta `.tmp/rev-cold.meta`.
  - The implementer's cold run at bfbda294 (`.tmp/cold.json`, sha256 af80f08e…15548612) re-scored independently: the same counts and 97.79 strict. Both runs agree mutant for mutant on the six undetected mutants.
  - `npx vitest run packages/translate` (rebased tree) → exit 0, 152 files, 2891 passed (load 36.81).
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes.
  - `pnpm check` exits 0 → merge train (§9.1), left unticked.
- Survivor justifications, checked against the source and schema: #71 (927, a non-empty literal always leaves something in `run` or `segments`), #91 (938, only the `fn` type has `result`, schema.ts:84), #219 (1010, the op union has five members and `typeof`/`tagEq` are handled before it), #275/#276 (`scoped-names.ts` reaches `assertNever` with the same message first). All hold. #215 (1009) is plausible: `typeofTerm` resolves aliases and is undefined wherever `typeofDecision(type, null)` returns undefined. None is registered, and all six are counted undetected, as D-15 requires.
- Step 3 (independent probes: reviewer mutations, each applied alone, only the new file run, source restored, `git diff --quiet packages/translate` → clean). Reviewer script `probe-s05.mjs`:
  - P1 set-element `{ to }` guard drops `item.k === "spread"` → killed by "convert a set element too".
  - P2 spread set taken as itself (no `setValues`) → killed by "take a spread set's values in insertion order".
  - P3 lambda parameter spelled by source name → killed by "spell a parameter by its Lean local name…".
  - P4 lambda `resultType` taken from the enclosing scope → killed by "make a bare `return` of an option result `none`…".
  - P5 the empty-body `pure ()` removed → killed by "with an empty body are `pure ()`".
  - P6 narrowed-variant tag answer inverted → killed by "`_tag` of a narrowed variant is decided statically".
  - P7 `String(expr.value ?? "")` → `String(expr.value)` → killed by "`_tag` against no value…".
  - P8 the `typeof`-union comparison branch disabled → killed by "`typeof` of a union of primitive members…".
  - P9 the `expr.value === null` guard dropped → killed by the `typeof` union test and the "type that fixes the tag" test.
  - P10 a single segment wrapped as a join → killed by two array tests.
  - Test-side probes: T1 (`opt` helper's `none: "undef"` → `"null"`) → killed by the `typeof` option test; T2 (shadowing parameter id equal to its name) → killed by the shadowing test. Survivors: 0.
- Step 4 (cheap gates, rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 645 tasks valid, 1 warning (stale tracker on a branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed. Check-steps 71-76: no input changes (test-only diff), so none run.
- Deviations judged:
  - (1) "Not rebased onto f58ae25c": resolved by this review's rebase and the cold re-run at the rebased head, which reproduces the result exactly.
  - (2) "Stryker cap counted as real runs": reproduced. `pgrep -fc 'exec stryker run'` also counts other agents' wrapper shells and the caller's own shell (5 seen, 2 real `npm exec stryker run` processes). This reviewer applied the same reading (2 real runs → a third allowed). The protocol's pattern overcounts; that is worth a §14 wording fix, but it is not this task's scope and not a bounce.
  - (3) "Unknown-kind test dropped": justified (#275/#276 are unreachable in-process; they stay undetected in the score).
- baseline-only: n/a (no full gate here; the train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-11T02:03Z · wf44-train-4 · review → done
- Merge train wf44-train-4 (§9.1), carrying T-P2-87 alone. Not the reviewer of this task.
- Board: `.git/tsl-train` written under the §5 lock (main e8370024, branch head 8454cb9e, `train: ready` verified).
- Stack: detached worktree at main e8370024; the branch's 4 commits cherry-picked cleanly (main had moved by T-P2-88 only: a test-only translate diff, no overlap). No regenerated artifact listed, so R4 regenerated nothing.
- full gate: train wf44-train-4, `pnpm check` on the stack top 0b6e8744 → exit 0, "run-check: all steps passed"; vitest 3 failed | 15074 passed (15077), the 3 failures being the known `evaluate-decision.differential` KNOWN-FAILURE baseline; baseline-only: yes. Start 01:36Z at load 8.41, end 02:02Z. Main did not move during the gate.
- Ticked: `pnpm check` exits 0. Status done.
