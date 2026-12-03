---
id: T-P2-83
title: "Translate Stryker raise, expr.ts slice s01: head: imports and helpers before `emitExprInner` ≥ 80 (strict full-denominator, cold run)"
phase: P2
lane: translate
status: done
owner: wf39-impl-T-P2-83
claimed_at: 2026-12-03T10:31:03Z
size: M
priority: normal
depends_on: [T-P2-72, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-expr-s01*.test.ts"
  - "packages/translate/test/fixtures/mutation-expr-s01*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-83 — expr.ts slice s01 reaches a mutation score ≥ 80

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> One of ten slices that replace T-P2-72's whole-file goal (re-plan 2026-12-02, orchestrator, owner standing instruction). Read T-P2-72's handoff (measured cost, the model test file `mutation-expr.test.ts`) and T-P2-65's.

## Goal

This slice of `packages/translate/src/expr.ts` reaches a **strict full-denominator** score ≥ 80 over the slice's mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15). This is a work unit: its acceptance is progress evidence, not a claim about the file. The file and package claim comes only from T-P2-69's attestation.

Slice s01: from line 1 to the line before `function emitExprInner`. At main 29a2620c that is lines **1-330**, 324 mutants (Stryker's instrumenter count, static ones included). The anchors are the contract: re-derive the line range from them on your rebased tree, and cite it.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4, so the whole of `expr.ts` (about 3,050 mutants) is 9 to 24 h of wall time, which no single session can run, fix and re-run. A slice of 324 mutants is about 62 to 167 min per run. Re-scoped by the owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record D-15 (`.tasks/decisions/D-15-mutation-ledger.md`): slices stay as work units, but their scores do not add up to the file's. Stryker 10.1.1's `locationIncluded` mutates only nodes lying entirely inside a range, so **cut-spanning mutants belong to no slice**: at least the `emitExprInner` body `BlockStatement` (331-949 at 29a2620c), plus every other node crossing a slice boundary (T-P2-94 lists them). They are covered only by the T-P2-69 attestation. Slices are also scored at different commits while `expr.ts` keeps changing.

## Instructions

1. Re-derive the range from the anchors; run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:<start>-<end> npx stryker run stryker.config.mjs` (never with `TSL_STRYKER_INCREMENTAL=1` for the final run) detached (nohup, exit file, wait with repeated foreground `timeout 540` polls) under the §14 load guard. Copy the JSON report to `.tmp/` in the worktree.
2. Kill survivors and no-coverage mutants in new in-process files `packages/translate/test/mutation-expr-s01*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-expr-s01*/`). Assert behaviour the spec or a model states, not the mutant's text. Do not spawn processes in them. Check each kill by applying the mutant alone and restoring the source (`git diff --quiet packages/translate/src`).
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

### 2026-12-03T13:20Z · wf39-impl-T-P2-83 · claimed → in-progress → review
- Range: re-derived from the anchor on the branch (base main 335b95f5). `function emitExprInner` is at line 331, so slice s01 is `packages/translate/src/expr.ts:1-330`, as at 29a2620c. 324 mutants (Stryker's count, 21 static ones included).
- Did: added `packages/translate/test/mutation-expr-s01.test.ts`, 29 in-process tests. It goes through `translateOne` and the exported helpers and spawns nothing, so `SPAWNING_TESTS` does not change. It states these rules:
  - `allNumOpsCovered` is false as soon as one op has no row.
  - The index rows of `isMonadic`: array and tuple reads, each operand, optional, nil and narrowed result types.
  - `indentBlock` keeps empty lines empty.
  - The empty record literal, and a one-`with` structure update.
  - `typeofUnion` locals, and `Option` of `typeofUnion` locals, are narrowed to a kind (T-P6-08).
  - An optional module constant is ascribed its type when that type holds a function (fn, array, set, map key or value, tuple) and stays plain otherwise (T-FLOW-17).
  - A nil comparison of a narrowed optional local tests the option.
  - A `null` cast to an option is ascribed (record and number payloads) and an opaque payload is not (T-BLT-34).
- Baseline cold run (before the tests, head a8c501a5): `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1-330 npx stryker run stryker.config.mjs` → exit 1 (break threshold). 219 Killed, 72 Survived, 11 NoCoverage, 1 Timeout (time-based, `191:10`), 21 Ignored. Standard 72.61 %, strict 67.59 %. 77 min 30 s. Report: worktree `.tmp/r1.json`.
- Kill check: I applied each of the 84 non-Killed, non-Ignored mutants of r1 alone to `src/expr.ts`, ran `npx vitest run packages/translate/test/mutation-expr-s01.test.ts`, then restored with `git checkout`. Script: worktree `.tmp/apply.mjs`; results: `.tmp/kills.txt`. 59 of 84 are killed by the new file. `git diff --quiet packages/translate/src` → clean afterwards.
- Acceptance:
  - Final cold run, `TSL_STRYKER_INCREMENTAL` unset, at the branch head **f53cc748** (the later commits change only this task file). Same command, range `1-330` → exit 0. Started 12:00:52Z at load `23.34 30.66 33.24` with 2 other Stryker runs; 54 min 41 s.
    - Counts: 278 Killed, 23 Survived, 2 NoCoverage, 0 Timeout (0 Hit-limit, 0 time-based), 21 Ignored (static, iterate profile), 0 missing, 0 equivalents.
    - **Standard 91.75 %** (278/303). **Strict full-denominator 85.80 %** (278/324), computed by `fullDenominatorScore` from `stryker.config.gate.mjs` (T-P2-95) with no register and no confirmed timeouts. Script: worktree `.tmp/score.mjs`.
    - Report: worktree `.tmp/r2.json`; meta: `.tmp/r2.meta`.
    - The 25 undetected mutants are exactly the 25 my kill check left alive. The r1 time-based Timeout at `191:10` now Survives; it is counted as undetected either way.
  - Reviewer's citation of the cold run: left to the reviewer.
  - `npx vitest run packages/translate` → exit 1 on the first run, with 145 of 146 files passed and 2778 tests passed. The one failure was `|spawning| oracle.test.ts`: its Lean build died with `clang frontend command failed with exit code 135` (load ~24). Re-run alone (§11.10): `npx vitest run packages/translate/test/oracle.test.ts` → exit 0, 14 passed, load `19.37 22.28 23.62`. It is an environmental build crash, not this diff, which adds only an in-process test file.
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src | wc -c` → 0.
  - `pnpm check` exits 0 → deferred to §9 step 5 (or the merge train, §9.1).
- Remaining survivors and why each stays. None is registered, so all count as undetected.
  - Equivalent on every reachable input:
    - `183:32` `return false`→`true` and `183:7`→`false`: `leanIsOption` is called only for a `var` side.
    - `182:7` true/false and `182:39`: a var's own option type implies a declared option.
    - `185:10`→`true`: that path compares a non-option var whose emission is its plain reference either way.
    - `217:5` `case "array"` falls through to the `set` arm, which has the same body.
    - `221:5` `default:` with no body returns `undefined` (falsy).
    - `241:29` and `241:16`: `unwrapped` implies an option callee.
    - `271:24` and `280:23`→`true`: line 268 already returned for a non-option declared type.
    - `189:7`: `recordDecl` is called only with a `ref`.
    - `205:34`: a non-`v:` id is never in `constants`.
    - `243:141`: the else message is unreachable, because a non-unwrapped option callee is always unwrapped.
  - Not covered (not equivalent):
    - `172:7`→`false`: needs a non-option cast whose argument prints `none`.
    - `191:10` `decl?.k`: needs an object of an undeclared type.
    - `255:19`, `257:63`, `281:32`, `281:61`: a variant of a different union.
    - `145:66` `"_"`→`""`: needs a non-alphanumeric binding base.
    - `325:*`: the emitExpr conversion-site `calling`/`assumed` defaults.
  - None is needed for the 80 % bar.
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0: 643 tasks valid, 1 warning (the branch's stale tracker, by design).
  - `npx vitest run packages/translate/test/mutation-expr-s01.test.ts` → 29 passed.
  - `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
  - Generators and check-steps: none apply. The diff changes no refusal code, TSIR, translator output, Lean or script.
- Implementer mutations: the diff adds no guard, branch, refusal or fallback to an implementation. The mutation evidence for the new tests is the 59 hand-applied kills above and the cold run.
- Full `pnpm check`: not run (§7: neither exception (a) nor (b) applies).
- `git diff --stat main...HEAD` → this task file and `packages/translate/test/mutation-expr-s01.test.ts`, both inside `touches`. The tracker diff is empty.
- Open: none. Pitfall for the reviewer: other slices (T-P2-85..88) are in flight but touch only their own `mutation-expr-sNN*` files. If a rebase moves `emitExprInner`, re-derive the range.


### 2026-12-03T14:20Z · wf39-rev-T-P2-83 · review → approved (train)
- Verdict: **approved (train)**. Status stays `review`; the merge train (§9.1) runs the full gate and merges.
- §9.1 (diff, §7, tracker):
  - `git diff --stat main...HEAD` lists only this task file and `packages/translate/test/mutation-expr-s01.test.ts`. Both are inside `touches`.
  - `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
  - `git diff main...HEAD -- 'stryker.config.*' packages/translate/src | wc -c` → 0.
  - The new file runs in-process through `translateOne` and the exported helpers, and spawns nothing, so `SPAWNING_TESTS` does not change. It asserts emitter rules, not mutant text.
- Deviations:
  - The §14 Stryker cap: the protocol does require it. Accepted.
  - Load above 24 during a run: §14 checks the load only at start. The rebased cold run below also started at 23.12 and had 0 time-based timeouts. Accepted.
  - Untracked `.lake/.lake/`: not committed. Harmless.
- Implementer's cold run (r2, head f53cc748, before the rebase), checked against the report rather than the log. A reviewer script read `.tmp/r2.json`:
  - The embedded `expr.ts` source equals the head's, and so does the embedded `mutation-expr-s01.test.ts` source.
  - Totals: 324 mutants, all ending at or before line 330. 278 Killed, 23 Survived, 2 NoCoverage, 21 Ignored.
  - Scores: standard 91.75 %, strict 85.80 %.
- **Rebase moved the anchor** (Pitfall 4). T-P6-41 landed on main d261bafa, which added `variantNarrowing`, `heldTag`, `sameShape` and `narrowedVariant` before `emitExprInner`. `function emitExprInner` is now at **line 384**, so the slice is **`expr.ts:1-383`**. The reviewer re-ran it once, cold, at the rebased head:
  - Commit: **690f3a7d**.
  - Command: `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/expr.ts:1-383 npx stryker run stryker.config.mjs`, with `TSL_STRYKER_INCREMENTAL` unset → exit 0.
  - Run: started 13:06:51Z at load `23.12 22.79 23.56` and took 58 min 35 s.
  - Report: worktree `.tmp/rv.json`; meta: `.tmp/rv.meta`. The embedded src and test sources equal the head's. The commit after it changes only this task file.
  - Counts: **391 mutants**, 330 Killed, 38 Survived, 2 NoCoverage, 0 Timeout (0 Hit-limit, 0 time-based), 21 Ignored (static), 0 missing, 0 equivalents.
  - `fullDenominatorScore` (T-P2-95): **standard 89.19 %** (330/370), **strict 84.40 %** (330/391), ≥ 80.
  - Survivors went from 23 to 38, a net +15. T-P6-41 rewrote `narrow`, which removed four old survivors (`255:19`, `257:63`, `281:32`, `281:61` at the old lines). It added 19 new ones: 18 in its new helpers at 309-330 (`variantNarrowing`, `heldTag`, `sameShape`), and `281:25`, a line it changed. None is needed for the bar, and covering them is not this task's work.
- §9.3, independent probes. Each mutation was applied alone; only `npx vitest run packages/translate/test/mutation-expr-s01.test.ts` was run; the source was restored afterwards, and `git diff --quiet packages/translate` was clean:
  - Implementation mutants:
    - `allNumOpsCovered` every→some → KILLED.
    - `isMonadic` index read without `|| isNilType` → KILLED.
    - tuple read without the index operand → KILLED.
    - empty record `"{ }"`→`"{}"` → KILLED.
    - `indentBlock` pads empty lines → KILLED.
    - `holdsFunction` tuple some→every → KILLED.
    - `holdsFunction` map without key → KILLED.
  - Test mutants:
    - flipped the `["pow","add"]` expectation → KILLED.
    - nil-compare text `(x).isNone`→`x.isNone` → KILLED.
    - tuple order swapped in the function-tuple case → KILLED.
  - Survivors: 0 of 10.
- §9.4 and §9.5, pre-merge gate on the rebased tree (main d261bafa):
  - `npx vitest run packages/translate` → exit 0, 147 files and 2784 tests passed.
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0: 643 tasks valid, and the only warning is the branch's stale tracker.
  - `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
  - Check-steps: none apply, because the diff changes no refusal code, TSIR, translator output, Lean or script.
- R4: the task lists no regenerated artifact. N/A.
- `pnpm check` exits 0: left to the merge train (§9.1). Not a solo exception: the diff is test-only, the priority is `normal`, and it is not an exit task.
- baseline-only: n/a (no full run by the reviewer; the train's gate decides).
- train: ready

### 2026-12-03T15:20Z · wf39-train-2 · review → done
- full gate: train wf39-train-2, `pnpm check` exit 0 (run-check: all steps passed, 95 steps; vitest 437/438 files, 14771 passed, 3 failed = the 3 baseline KNOWN-FAILURE `evaluate-decision.differential` tests, baseline-only: yes) on stack top 838682e4 (T-P2-83 then T-P4-15 on main 09dfa5be); load during the gate 5.3-17.1 (1-min peak ~35 in step 68, no failure).
- Main did not move during the gate (09dfa5be before and after). R4: no D-11 regenerated artifact listed by either carried task; N/A.
