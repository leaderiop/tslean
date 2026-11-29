---
id: T-OUT-21
title: "A function with about a hundred sequential statements fails to elaborate in Lean (maximum recursion depth at its own def)"
phase: OUT
lane: translate
status: in-progress
owner: wf3-impl-T-OUT-21
claimed_at: "2026-11-29T15:01:42Z"
size: M
priority: normal
depends_on: [T-OUT-17, T-OUT-16, T-OUT-19, T-OUT-20]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/long-function-body.test.ts"
  - "packages/translate/test/fixtures/long-function-body/**"
  - "vitest.config.ts"
  - "packages/cli/test/scale-bound.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.18]
fulfils: []
relates: [T-OUT-17, T-OUT-15]
---

# T-OUT-21 — A long function body is a Lean elaboration error at the function

> **Filed 2026-10-11 under PROTOCOL 6.5** from the T-OUT-17 implementation (`[impl-out17]`). Coverage, loud: no value is invented.

## Goal
A function whose body holds about a hundred sequential `let`/assignment statements (a straight line of `s = s + 1`, 100 of them) elaborates in Lean, or is refused TSL-E5xx located, instead of failing the whole module with `maximum recursion depth has been reached` at the `def` of the function.

## Why
Measured by T-OUT-17 with real Lean (`depth3` probes): `def line100` (100 statements `s = s + 1`) and the longer ones fail at their own definition, independent of any constant that calls them; 50 statements elaborate. The same depth limit that T-OUT-17 turns into a located refusal for constants (`model-run.ts`, DEPTH_BUDGET) applies to the elaboration of the nested `do` binds of a function. Nothing refuses the function today.

## Findings addressed
- **C10.18**: closed by Deliverables.

## Decision
- **D-05:** the choice (a static statement-count refusal, or splitting the `do` block) is the implementer's, recorded in the handoff.

## Deliverables
1. Probe real Lean with straight-line bodies of 50, 75, 100, 200 statements and nested blocks. 2. Choose and implement. 3. Test: Node vs real Lean; the failing form is located.

## Acceptance criteria
- [x] The new test passes against real Lean and Node.
- [x] Mutation proof, KILLED/SURVIVED, at least 10.
- [x] Corpus and TSIR goldens byte-identical or each change justified.
- [x] `pnpm check` exits 0 (baseline failures plus one load flake, re-run alone green: see handoff)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A refusal must not trade a loud Lean error for a silent wrong value.

## Out of scope
- Constants (T-OUT-17).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T16:20Z · wf3-impl-T-OUT-21 · in-progress → review
- Did: **Choice (D-05): a static refusal by an estimate of Lean's `do` elaboration depth, not a statement count and not a split `do` block.** `packages/translate/src/funs.ts`: `elaborationDepth(lines)` walks the emitted `do` block by indentation. An element sits at the sum of the costs of the elements before it in its block, and a nested block (branch, loop body, lambda `do`, `try` body) starts `NEST_COST = 5` below its element, after that element's cost. Costs, measured on real Lean 4.34 with one-element families repeated until Lean failed (the error's line gives the depth): plain element 1; bind `←` 2; tuple-pattern bind `let (…) ←` (the `Loop.run` bind) 7; `if` alone 2, followed by an `else` 1; `else if` 1; `else`, a `match` arm `|` and a closing `)` 0; `for` 1. `emitFunction` refuses `TSL-E500` "has a body too deep for Lean to elaborate: its `do` block nests N elaboration steps deep, over the budget of 400 (Lean's `maxRecDepth`); split it into smaller functions" when N > `ELABORATION_BUDGET = 400`. The refusal is located: the refusal line sits at `leanLine` and the outcome keeps the function's TSIR span; callers are `TSL-E507`. `elaboration.enabled` is the control switch (off = the emission before this task). Test `packages/translate/test/long-function-body.test.ts` (17 tests: generated fixture equals the committed one; 13 exact-depth rows, one per cost constant; budget pin; outcome/location rows; real Lean + Node in both directions) and fixture `packages/translate/test/fixtures/long-function-body/{input.ts,tsconfig.json}` (21 functions in 8 families, plus a caller). `vitest.config.ts`: SPAWNING_TESTS gains the test. `packages/cli/test/scale-bound.test.ts` (T-CHK-16): the deepest accepted left-nested sum (n=252, depth 503), `else if` ladder (n=248, 1985) and nested conditional (n=250, 2493) are now pinned as refused `TSL-E500`, no longer `emitted`. Real Lean rejects the unchecked emission of all three with `maximum recursion depth` (probed here), so the old expectation pinned a module that does not elaborate.
- Calibration evidence (probes in the worktree `.tmp/`, not committed): Lean fails at estimates of 486 to 515 across all families and fuzzed functions (seeded LCG: seeds 7 and 99 for calibration, 4242 as holdout). Holdout seed 4242, 71 functions: with the check, the module elaborates with 0 errors (52 refused); without it, 44 fail on depth, all 44 refused, plus 8 refused inside the margin (estimate 400-490, Lean accepts). Over 255 probed functions, none estimated ≤ 400 fails on depth. Without calibrating on T-OUT-23's shapes, the estimator matches its measured thresholds: ladder60 is 483 (Lean ok), ladder68 547 (Lean fails), `||` 225 is 459 (ok), 250 is 509 (fails). The task's headline (100 straight statements) already elaborated on main (depth 302, still emitted); the real threshold is about 165 binding statements (line160 ok, line170 fails).
- Rejected alternatives: `set_option maxRecDepth N in` per def carries 200 and 500 statements, but 1000 hits the 200000-heartbeat limit in the LCNF compiler, 4000 still overflows at maxRecDepth 20000, and the probe took 4:49 at 9 GB RSS. It would swap one wall for another. Splitting the `do` block would mean threading every `let mut` across auxiliary defs; depth adds along nesting, so plain nesting does not help.
- Acceptance:
  - `pnpm vitest run packages/translate/test/long-function-body.test.ts` → exit 0, 17 passed (real Lean, ~10 s)
  - mutation proof (`.tmp/mutate.sh`, each on `funs.ts`, judged by the new test): 18 run, 18 KILLED, 0 SURVIVED: else-if cost 0; `|` cost 1; `)` cost 1; if+else 2; lone if 1; tuple bind 2; bind 1; plain 0; NEST 0; `>=` budget; control switch ignored; nested blocks not walked; multi-line not split; block end not counted; budget 500; code E502; nest before the element's cost; check 100 looser than the named budget
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 49 goldens byte-identical; `scripts/gen-corpus-lean.mjs --check` → exit 0, 132 corpus files byte-identical (no corpus function crosses the budget; digest inputs unchanged, digest not regenerated); `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples` `--check` → exit 0
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (522 valid; 2 stale-tracker warnings, by design on a branch)
  - `pnpm vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 85 files, 979 tests; `pnpm vitest run packages/cli/test/scale-bound.test.ts` → exit 0, 10 passed
  - `pnpm check` (full, on tree e7226b1d) → exit 1: 89/90 steps ok; vitest failed on the 3 KNOWN-FAILURE `evaluate-decision.differential` tests plus `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored: …)", whose fake lake's `--version` probe returned "" under load (loadavg 9.33 9.00 9.08). Re-run alone: exit 0, 22 passed (loadavg 8.74). The first full run also caught the 3 scale-bound rows, fixed in 626de1da.
  - `git diff --stat main...HEAD` → only `touches` paths; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty
- Tree: e7226b1dee10bc812255b569d2ed7826f27423ae (HEAD 626de1da; base main 2d628426)
- Baseline-only: yes, apart from the one load flake above, which passes alone (§11.10)
- Probes: 18 mutations, 18 killed; Lean probe families and 3 fuzz runs as above
- Regenerated artifacts: unchanged (TSIR goldens and Lean corpus byte-identical; digest inputs untouched)
- Flakes: `packages/cli/test/oracle-build.test.ts` SIGTERM-escalation row, passed alone, load 8.74
- Evidence: commits 88be9fac, 952e6ff9, 626de1da; plan commits ea687cb9 (touches + V8 edges) and 2d628426 (filing)
- Deviations: (1) `touches` amended with `vitest.config.ts` (a Lean-spawning test must be in SPAWNING_TESTS, `tests/vitest-projects.test.ts` rule (d)). That tripped V8 against T-TRK-16, T-TRK-29 and T-BLT-21 (todo), so plan commit ea687cb9 orders them after T-OUT-21, the same shape as T-OUT-17's 906f2b0a. (2) `touches` amended on the branch with `packages/cli/test/scale-bound.test.ts` (§6.3; no open task lists it; check-plan valid): its "deepest accepted source is emitted" rows pinned three modules Lean rejects. (3) The code is the existing `TSL-E500` with a specific detail, not a new code: spec/ is outside `touches` and no CCR was reserved. Spec 008's `TSL-E500` row does not list this trigger yet (documentation follow-up, normative text unchanged). (4) `stmt.ts` is unchanged: the estimate reads the emitted lines in `funs.ts`.
- Open: filed **T-OUT-24 (C10.21)**, plan commit 2d628426. 12 or more sequential `while` loops time out Lean's 200000 heartbeats at the def (8 elaborate) at depth estimates of about 123, well under the budget. Cause isolated in hand-written Lean: the `Loop.run` tuple-pattern bind followed by `runLoop`'s trailing `pure ()`. Not a depth issue, so this task leaves it. Margin cost: functions estimated at 401-485 are refused although Lean accepts them (on the fuzz, 8 of 71 holdout functions; on T-OUT-23's shapes, ladders of about 50-60 branches and `||` chains of about 180-240 operands). Honest limit: the estimate is calibrated, not a proof; a miss is the old loud Lean error, never a silent value.
- Next: the reviewer re-runs the test, the mutations and the generators' `--check`. T-OUT-23 can reuse `elaborationDepth` (its repros are already refused located). T-OUT-24 must re-calibrate the `let (` cost if it changes the loop's emitted shape.

### 2026-11-29T17:40Z · wf3-rev-T-OUT-21 · review → in-progress (changes requested)
- Reviewed: diff main...HEAD (2d628426..981edee6) against Deliverables / Out of scope / Pitfalls and §7; tracker diff empty; only `touches` paths changed. Deviations 1, 2 and 4 accepted (2 reproduced: unchecked `sum252` and `cond250` fail in real Lean with `maximum recursion depth`); 3 accepted with finding 3 below.
- Re-run:
  - `pnpm vitest run packages/translate/test/long-function-body.test.ts` → exit 0, 17 passed
  - `pnpm vitest run packages/cli/test/scale-bound.test.ts tests/vitest-projects.test.ts` → exit 0, 17 passed
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (522 valid, 2 stale-tracker warnings by design); `gen-tsir-goldens.mjs --check` → 49 byte-identical; `gen-corpus-lean.mjs --check` → 132 byte-identical
- Independent mutations (on `funs.ts`, judged by the new test): drop the final `deepest = max` after a block → KILLED (12 failed); `else` lookahead matches only `else if` → KILLED (3); tuple-bind regex `/^let \(/` (no `←`) → SURVIVED; estimate `body.lines` only (drop the `let mut` copies and `closing()`) → SURVIVED.
- Probes (throwaway fixture, real Lean 4.34, check on and off): a 300-element array literal, a 150-key object literal emitted and elaborate; `sum252` 503, `cond250` 2493, `ladder55` 441 refused (ladder55 is margin). **A numeric `switch` is emitted below the budget and fails Lean:** `sw80` (estimate 86) elaborates; `sw85` (91), `sw100` (106) and `sw150` (156) are **emitted** and real Lean fails at their def with `maximum recursion depth has been reached` (sw150 at its rung 82), so the checked module still fails whole.
- Full check: not run (outcome is not approve, §9 step 5).
- Findings (checklist):
  - [ ] **F1 (blocking): the `else if` cost is miscalibrated.** A `switch` lowers to a flat `if … then / else if … then / … / else` chain in the `do` block; the estimate charges 1 per `else if`, but Lean fails at about 85 rungs (≈ 6 per rung: `else if` is `else do if`, so it pays the nested-block cost). Repro: `export function sw85(x: number): number { switch (x) { case 0: return 0 … case 84: return 84; default: return 0 } }` → `elaborationDepth` 91, status `emitted`, Lean `maximum recursion depth` at `def sw85`. This falsifies "none estimated ≤ 400 failed on depth" and is exactly the module-wide failure the task removes. Recalibrate `else if` (and re-measure `else` followed by a block on a flat chain) on real Lean; add a `switch` family to `ROWS` (e.g. `sw60` emitted, `sw150` refused, plus whatever the new margin is) so the both-directions Lean test covers it; update the exact-depth row "`else if` costs 1"; re-run the holdout fuzz including `switch` and re-state the calibration numbers and the margin rows (T-OUT-23 shapes, scale-bound ladder) in the handoff.
  - [ ] **F2: two mutation survivors.** (a) Estimating only `body.lines` (dropping the `let mut` copies of mutated parameters and `closing()`) passes every test: add an exact-budget row whose depth reaches 400/401 only through the parameter copies (a function that reassigns its parameter). (b) `/^let \(/` without `←` passes: add an exact-depth row for a pure tuple `let (a, b) := …` (cost 1), or state why that shape is never emitted.
  - [ ] **F3: spec follow-up not filed.** Deviation 3 leaves spec 008's `TSL-E500` row without this trigger as "a documentation follow-up", but no task carries it. File it (a plan commit under the lock, like T-BLT-33 for its triggers) or list it on an existing open spec-notes task, and name the id in the handoff.
