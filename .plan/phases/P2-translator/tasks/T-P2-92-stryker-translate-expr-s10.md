---
id: T-P2-92
title: "Translate Stryker raise, expr.ts slice s10: `emitOptionalChainCall` to the end of the file ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: done
owner: wf44-impl-T-P2-92
claimed_at: 2026-12-11T06:20:57Z
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s10*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s10*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-92 — expr.ts slice s10 reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s10: from the doc comment of `function emitOptionalChainCall` to the end of `expr.ts`. At main 29a2620c that is lines **1778-1926**, 183 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 183 mutants is about 35 to 95 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s10*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s10*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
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

### 2026-12-11T07:20Z · wf44-impl-T-P2-92 · in-progress → review
- Claimed at main 83cffc81 (claim commit 5429d902), branch `tsl/T-P2-92-stryker-expr-s10` from 5429d902. `packages/translate/src/expr.ts` and the stryker configs are unchanged on the branch.
- Range: anchors, the doc comment of `emitOptionalChainCall` (1933) to the end of `expr.ts` (2088) → **1933-2088**, **200 mutants** (instrumenter count; 0 only-static, 0 Ignored under the iterate profile). The task's 183 was counted at 29a2620c (1778-1926); the slice has grown since (e.g. `emitExprDo`'s and `optionTagUnion`'s lines lie inside it now).
- Baseline (cold, at 5b42b047, sources equal main's): standard 90.50, Killed 181, Survived 12, NoCoverage 7 (`.tmp/base1.json`, sha256 808c739f…). The NoCoverage mutants were all of `emitExprDo` (exported, no caller in the repo, so no test reached it); the survivors sat in `emitOptionalChainCall` (the `joined` default, the pure `Option.map` form, the unwrap guard), `moduleFunctionSig`, `calleeParams`, `omittedArguments` (the guard and the refusal's parameter position) and `emitSettledCall` (the binder name's sanitising).
- Did: `packages/translate/test/mutation-expr-s10.test.ts` (new, in-process: hand-built TSIR through `translateOne`, and `emitExprDo` on a scope from the `probeScope` helper; it starts no process, so no SPAWNING_TESTS entry; no fixtures directory was needed), 10 tests: a pure row with pure arguments that the chain wraps is `Option.map`; a pure row whose chain value is `undefined` is the `match` with `()` in both arms; an external whose result is the chain's option is returned as it is in the `some` arm (never `Option.join`ed); a type-predicate `filter` on a chain yields the present payloads (wrap) or discards the value (unit); omitted optional trailing parameters are `none`, and given ones are not padded; an omitted non-optional parameter is refused TSL-E500 naming its position ("parameter 2 of 2" after an optional one, "3 of 3"); a backward callee `b$ü` is settled and bound as `b___3` (every non-`[a-zA-Z0-9_]` character made `_`); `emitExprDo` is the value alone, or each binding on its own line then the value.
- Acceptance:
  - [x] cold, non-incremental narrowed run (`env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1933-2088 npx stryker run stryker.config.mjs`, nohup + exit file, `incremental.json` and the old report removed first) at head **5f42fb5aa02174d3774a925a2e88f7afd20d34ad** (tracked tree clean), start 2026-12-11T06:45:32Z at load 11.00 with 1 other Stryker run, exit 0, 19 min 11 s. **standard 95.00, strict full-denominator 95.00** (`fullDenominatorScore` of stryker.config.gate.mjs over the enumeration `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:1933-2088 --json` → `.tmp/enum1.json`, 200 mutants, sha256 1f9850eb…, made at the same head after the cold run; register `.plan/mutation-equivalents.json` has no entries): Killed 190, Survived 10, NoCoverage 0, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), CompileError/RuntimeError 0, missing 0, extra 0, equivalent 0. Report `<worktree>/.tmp/cold1.json` (sha256 700caf9b…62de03a5), log `.tmp/cold1.log`, meta `.tmp/cold1.meta`. The report's `expr.ts` and all its `testFiles` sources are byte-equal to `git show HEAD:<path>` (142 files, 0 differ).
  - [ ] reviewer cites the cold run → the reviewer's.
  - [x] `npx vitest run packages/translate` (at 5f42fb5a) → 159 of 160 files passed, 3112 tests passed, 2 skipped; the one failed file was `|spawning| packages/translate/test/oracle.test.ts`, a Lake build failure in the freshly copied worktree `.lake` (`clang … exited with code 135`, `no such file or directory`), the same race T-P2-91 recorded, unrelated to a test-only diff. Re-run alone per §11.10: `npx vitest run packages/translate/test/oracle.test.ts` → exit 0, 14 passed (load 13.86 at start).
  - [x] `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes.
  - [ ] `pnpm check` exits 0 → deferred to §9 step 5 / the merge train (no §7 exception: the diff is one new test file and this task file).
- Cheap gates (at 5f42fb5a): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, 1 warning: the stale tracker on a branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (`grep -nE 'spawn|child_process|execFile|execSync|execa'` on the new file → no match). Test-only diff: no generator output and no check-step 71-76 input changes; no regenerated artifact.
- Pre-review gate: the only touched package is translate: `npx vitest run packages/translate` (above).
- Implementer mutations (each of the 19 baseline-undetected mutants applied alone to `expr.ts` with my private script `apply-mutants-s10.mjs`, only the new file run, source restored and `git diff --quiet packages/translate/src` checked; log `.tmp/apply1.log`): 9 killed: #177, #179, #180, #183 → "is the value alone when the expression binds nothing" (and "each binding on its own line"); #181 → "is each binding on its own line, then the value"; #0 → "an external whose result is the chain's option … never joined again"; #17 → "a pure row whose value the chain discards is no `Option.map`"; #111 → "refuses an omitted non-optional parameter, naming its position"; #116 → "binds the settled result under the callee's name …". The cold run agrees (190 killed).
- Remaining 10 undetected (all counted undetected in the score; none registered):
  - **equivalent on every input**: #73 (1988, `!id.startsWith("v:")` → `false`) and #75 (1988, `"v:"` → `""`): without the guard a non-`v:` id is looked up in `ctx.program.facts.functions`, which is keyed by `v:` ids only, so the lookup returns `undefined` either way. #87 (2003, `fn.k === "fn"` → `true`): `params` is a field of the `fn` type alone (packages/tsir/src/schema.ts:84), so `fn.params` of any other resolved type is `undefined`, the value the guard returns. #97 (2013, `given >= params.length` → `false`) and #98 (→ `given > params.length`): when `given >= params.length`, `params.slice(given)` is empty and the map returns `[]`, the guard's own value. #178 (2080, `[""]` → `[]`) and #182 (2080, `/^\n/` → `/\n/`): the original string always starts with the `""` element's newline, which the regex strips; without it there is nothing to strip, and the first `\n` of the original is that leading one (they differ only for a rendered value that itself starts with a newline, which `render` never produces).
  - **equivalent on every input of the callers**: #31 (1966, `result !== "unit"` → `true`) and #33 (`"unit"` → `""`): `unwrap` is `true` only for an `Array.filter` form whose member result is an array (`predicatePayload`); `memberResultOf` returns the call type for a `plain` member, so the relation is then `wrap`/`flatten`, never `unit` (the "discards" test exercises the unit `filter` and survives both). #6 (1958, `call.args.length === 0` → `false`): every chain call applies the row to the payload, so `call.args` is never empty there (`libCall` rows take `recv`, the external is `[payload, …]`); `(fn)` and `fn` are the same Lean term anyway.
- Deviation: none in method. Note for the reviewer (as T-P2-91 recorded): `pgrep -fc 'exec stryker run'` also counts the `bash -c` wrappers; I counted with `pgrep -fc '^npm exec stryker run'` (1 other run at start, < 3) and the load guard (11.00 ≤ 24). The enumeration (a Stryker dry run) ran after the cold run finished.
- Evidence: `.tmp/cold1.json`, `.tmp/cold1.meta`, `.tmp/cold1.log`, `.tmp/enum1.json`, `.tmp/base1.json`, `.tmp/base1.log`, `.tmp/apply1.log`, `.tmp/vt-translate.log`, `.tmp/vt-oracle.log` (worktree scratch, gitignored).
- Next: reviewer §9 (merge train): re-run or confirm the cold run (sources equal 5f42fb5a's; this handoff commit changes only the task file), cite both scores; sample slice mutants. main has moved since the claim by T-P6-23/T-P6-24 plan and front commits (not `packages/translate/src` per the merge list; re-derive the anchors after the rebase).

### 2026-12-11T07:45Z · wf44-rev-T-P2-92 · review → review (approved (train))
- Reviewer, a different agent from wf44-impl-T-P2-92. §9 steps 1-5 (merge train, §9.1).
- Step 1, diff: `git diff --stat main...HEAD` → the new `packages/translate/test/mutation-expr-s10.test.ts` and this task file only (both in touches or the task's own file); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → 0 bytes. The new file is in-process (hand-built TSIR through `translateOne`, `emitExprDo` on `probeScope`), spawns nothing (`grep -nE 'spawn|child_process|execFile|execSync|execa'` → no match), and needs no fixtures and no SPAWNING_TESTS entry. Its assertions state emitter rules on the exact Lean, not mutant text. Deviations: (1) 200 mutants, not 183: confirmed. The anchors re-derived at the rebased head are the doc comment of `emitOptionalChainCall` at line 1933 through the end of `expr.ts` at line 2088, and the reviewer's enumeration counts 200. (2) Stryker counted with `pgrep -fc '^npm exec stryker run'`: accepted, it is the stricter-than-needed count of actual runs. (3) Enumeration after the cold run: harmless, because the reviewer enumerated again independently (below).
- Rebased onto main 8fb9d7fb before step 2, so that the reviewer's cold run is at the final head. main had moved by T-P6-23/T-P6-24 (front, spec, a new translate test file; no `packages/translate/src`, no stryker config). The rebase was clean. New head f8e11257b0e2d92df2c3c6a5a34b7cd0902dbfd2. R4: the task lists no regenerated artifact, so nothing was regenerated.
- Step 2, acceptance re-run:
  - Cold, non-incremental narrowed run by the reviewer (`env -u TSL_STRYKER_INCREMENTAL TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1933-2088 npx stryker run stryker.config.mjs`, no `incremental.json` present, detached with an exit file). It ran at rebased head **f8e11257**, tracked tree clean, started 2026-12-11T07:15:46Z at load 8.43 with 1 other Stryker run. It exited 0 in 19 min 36 s. **Standard 95.00, strict full-denominator 95.00** (`fullDenominatorScore` over the reviewer's own enumeration `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/expr.ts:1933-2088 --json` → `.tmp/rev-enum.json`, 200 mutants; the register `.plan/mutation-equivalents.json` has 0 entries). Counts: Killed 190, Survived 10, NoCoverage 0, Ignored 0, Timeout 0 (Hit-limit 0, time-based 0), CompileError/RuntimeError 0, missing 0, extra 0, equivalent 0. Report `<worktree>/.tmp/rev-cold.json` (sha256 4304b11f…3216c06); its `expr.ts` source is byte-equal to HEAD. The survivors are the same 10 ids the implementer listed: #6, #31, #33, #73, #75, #87, #97, #98, #178, #182. This agrees with the implementer's run at 5f42fb5a (190/10/0).
  - Equivalence arguments, checked against the code. They are informational only, and all 10 still count as undetected. #31/#33: `unit` needs a nil `resultType`, and `memberResultOf` then returns a non-array, so `predicatePayload` is `undefined` and `unwrap` is false. #73/#75: `facts.functions` is keyed by function DeclIds (`v:`). #87: only the `fn` type has `params`. #97/#98: `slice(given)` is empty there. #182: the joined string always starts with the `""` element's newline. #178 and #6 hold on the reachable inputs the implementer argues.
  - `npx vitest run packages/translate` (rebased head) → exit 0, 161 files, 3117 tests passed.
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src` → empty.
  - `pnpm check` exits 0 → the merge train's (§9.1), left unticked.
- Step 3, reviewer mutation probes (independent of the implementer's list; private script, each probe applied alone, only the new file run, source restored, `git diff --quiet packages/translate` ok; log `.tmp/rev-probes.log`):
  - On the implementation (`expr.ts` slice):
    - I1: refusal position `given + k + 1` → `given + k`. Killed by "refuses an omitted non-optional parameter, naming its position".
    - I2: none arm always `none`. Killed by both "discards" tests.
    - I3: flatten always `Option.join`. Killed by "an external … never joined again".
    - I4: `emitExprDo` joined with `\n\n`. Killed by both emitExprDo tests.
    - I5: omitted optional `(none)`. Killed by "passes `none` …".
    - I6: the `Option.map` path also taken for a monadic row. Killed by the filter "wraps" test.
    - I8: the unit chain binds `res` in place of `_`. Killed by the filter "discards" test.
    - I7 (`$` kept in the binder name) was not run, because its pattern matched twice.
  - On the new tests:
    - T1: refusal case with `b` made optional. Fails.
    - T2: emitExprDo bindings case on a bare var. Fails.
    - T3: filter wrap typed with option elements. Fails.
    - T4: backward callee renamed `b`. Fails.
    - T5: optional case with every argument given. Fails.
  - 12 of 12 probes run were killed, 0 survivors.
- Step 4, cheap gates (rebased head): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (645 tasks valid; 1 warning, the stale tracker on a branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed. A test-only diff changes no input of check-steps 71-76 and no generator output.
- Step 5, pre-merge gate (§9.1): the §7 pre-review gate (the whole translate suite above) and the cheap gates are green on the rebased tree. Not a solo exception: no §7 (a)/(b) path, not an exit task, priority normal. The full gate is the train's.
- baseline-only: n/a (no full run by the reviewer; the train runs it).
- Verdict: approved (train). Status stays review.
train: ready

### 2026-12-11T12:45Z · wf44-train-9 · review → done
- full gate: train wf44-train-9, `pnpm check` exit 0 ("run-check: all steps passed") on the stack top 757ba0c3 (main ee2217ce + T-P2-92 + T-P2-115); vitest 457/458 files, 15340/15343 tests, the 3 failures are the baseline KNOWN-FAILURE evaluate-decision.differential tests (baseline-only). Load 6-9 during the run.
- R4: no regenerated artifact listed by any carried task; nothing regenerated.
- Main moved during the gate (ee2217ce → 5224d14f: plan-only commits f674e6bf, 5224d14f, task files and trackers, no package touched); §9 step 3: the stack was re-applied onto 5224d14f cleanly and `node scripts/check-plan.mjs` re-run on the rebased top.
- Ticks the "`pnpm check` exits 0" acceptance line. Status done.
