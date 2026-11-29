---
id: T-OUT-21
title: "A function with about a hundred sequential statements fails to elaborate in Lean (maximum recursion depth at its own def)"
phase: OUT
lane: translate
status: done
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

### 2026-11-29T18:45Z · wf3-impl-T-OUT-21 · in-progress → review
- Did (findings of the 17:40Z review):
  - [x] **F1** (`funs.ts`): a flat `if … / else if … / else` chain (only `emitSwitch` writes `else if`) is re-measured on real Lean 4.34 and modelled as Lean expands it, `else` holding the rest of the chain. New `ELSE_IF_STEP = 6`: the k-th `else if` sits 6·k below the chain's `if`, its block 1 + `NEST_COST` below it, a final `else` 1 below the last rung and its block 5 below that. The elements after the chain see only the `if`'s cost, now 2 before an `else if` (1 only before a plain `else`). Probes (`.tmp/sw1`..`sw4`, unchecked emission, not committed): `sw80` ok and `sw85` fails at its 82nd `else if`, whatever the case bodies (`swb90` with bind + assign also fails at rung 82), with or without `default` (`nodef80` ok, `nodef85` fails). The `default` body and the last case body sit at the last rung's depth (`deflong40`/`lastlong40` ok, `deflong60`/`lastlong60` fail). The cost after the chain does not grow with the rungs: 150 ten-case `switch` statements in a row elaborate, 3-case ones fail at the 241st `switch` (2 each), and a 60-case `switch` followed by 130 statements elaborates. A TS `if … else if` is emitted nested (`else` + an indented `if`), not as `else if`, so it was never affected. New estimates: sw40 241, sw60 361, sw70 421, sw80 481 (ok), sw85 511, sw90 541, sw150 901 (all fail). The old estimator gave 86 to 156 for the failing ones. `ROWS` gains `sw60` emitted, `sw70` margin, `sw90` and `sw150` refused, and `swpost130` emitted (394: a 60-case `switch`, then 130 statements). The exact-depth row "`else if` costs 1" is replaced by five rows: rung 13, next rung 19, final `else` 19, rungs counted from the chain's own `if` 15, and the elements after the chain 22.
  - [x] **F2a**: `param132` emitted (398) and `param133` margin (401, `nests 401` asserted) come over the budget only through the reassigned parameter's `let mut x := x` copy. `tail133` margin (401, asserted) comes over only through `closing()` (a `switch` with only a `default` makes the translator close with the unreachable end; `lets133` is 400).
  - [x] **F2b**: a pure tuple `let (a, b) := …` is never emitted (`rg 'let \(' packages/translate/src` finds only the `Loop.run` bind, `stmt.ts:572`). I measured it anyway: hand-written `LP4.lean` fails at the 84th `let (a, b) := (s, s)` / `s := a` pair, against the 253rd plain pair, so it costs 5, not 1. `elementCost` now gives 5 for a plain tuple pattern and 7 for a bind, with the new exact row "a tuple pattern without a bind costs 5" (6).
  - [x] **F3**: filed **T-OUT-25** (C10.22, plan commit f5fcc3a4 on `main` under the lock): spec 008's `TSL-E500` trigger list names this refusal, with a CCR and a pin test. No open spec-notes task fitted (T-BLT-33 is `done`; T-FLOW-24 and T-CHK-39 cover other codes).
- Calibration, re-stated (every probe re-estimated with the final `funs.ts`; 413 functions, 8 heartbeat timeouts excluded): no function estimated under 503 failed on depth (lowest failure 503, `scale-sum`, whose error reads "failed to synthesize … maximum recursion depth"), and Lean accepted functions up to 493. No function estimated ≤ 400 fails on depth (0 of 246). 46 functions accepted by Lean are refused (the margin). **New holdout fuzz with `switch`** (`.tmp/fuzz4.cjs`, seed 5151, 80 functions, `switch` statements of 3 to 95 cases added to the old generator): unchecked, 56 fail on depth. Under the old estimator, 3 of them (`fz36`, `fz57`, `fz78`, estimate 247) were admitted. Under the new one, all 56 are refused (lowest 521) and 3 more sit in the margin (462, 486, 487). Checked: the module elaborates with 0 errors, 59 refused `TSL-E500`. Old holdout seed 4242 is unchanged (71 functions: 44 depth failures all refused, 8 margin, module elaborates).
- Margin rows, re-stated: T-OUT-23's shapes are unchanged (nested `else`): ladder60 483, ladder68 547, `||` 225 459, `||` 250 509. Scale-bound ladder n=248: 1985 (unchanged; `scale-bound.test.ts` passes untouched). New `switch` margin: the estimate is 6n+1 for n cases that return, so 67 to 81 cases are refused although Lean accepts them (sw66 397 is the last one emitted).
- Acceptance:
  - `pnpm vitest run packages/translate/test/long-function-body.test.ts` → exit 0, 22 passed (real Lean, about 12 s)
  - mutation proof (`<scratchpad>/wf3-impl-T-OUT-21-fix/mutate-fix.sh`, on `funs.ts`, judged by the new test): 28 run. Both reviewer survivors are now KILLED: `body.lines` only (N1) and tuple 7 without `←` (N2). New KILLED: closing dropped (N3), reassigned copies dropped (N4), `ELSE_IF_STEP` 1 (N5) and 5 (N6), `else if` block 5 below its rung (N7), final `else` at the last rung (N8), `if` before an `else if` costs 1 (N10), `else if` taken as a plain `else` (N11), `else if` cost carried past the chain (N12), pure tuple 1 (N28). The 15 old ones re-run: all KILLED (N14 to N27). Two SURVIVED in the first pass. N9 (drop `&& chain.rungs > 0`) was an equivalent mutation, so I removed the redundant condition; all 22 tests still pass. N13 (chain base not reset at an `if`) is KILLED after I added the row "the rungs are counted from the chain's own `if`" (1 failed).
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (522 valid, 2 stale-tracker warnings, by design on a branch)
  - `gen-tsir-goldens.mjs --check` → 0, 49 byte-identical; `gen-corpus-lean.mjs --check` → 0, 132 byte-identical (digest inputs unchanged); `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples` `--check` → 0
  - `pnpm vitest run packages/translate tests/vitest-projects.test.ts packages/cli/test/scale-bound.test.ts` → exit 0, 86 files, 994 tests (loadavg 3.57)
  - full `pnpm check`: not re-run (§7: the diff touches no `scripts/**`, config or schema; the reviewer's full run is on the final tree)
  - `git diff --stat main...HEAD` → only `touches` paths; tracker diff empty
- Tree: 871f8cda066baae5c4cdf26b22fcda02622e0321 (code commit 5c9a39be; base main 2d628426; main is now at f5fcc3a4, the T-OUT-25 filing only)
- Baseline-only: not run here (reviewer full run)
- Regenerated artifacts: unchanged
- Deviations: none new. `touches` unchanged (`stmt.ts` is still untouched: the estimate reads the emitted lines).
- Open: T-OUT-25 (spec note), T-OUT-24 (heartbeats, unchanged).

### 2026-11-29T18:20Z · wf3-rev-T-OUT-21 · review → done (approved)
- Reviewed: diff main...HEAD against Deliverables / Out of scope / Pitfalls and §7 for the F1-F3 fixes (code commit cb10b47f after rebase). Only `touches` paths changed; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `rg 'else if' packages/translate/src` confirms `emitSwitch` (`stmt.ts:480`) is the only writer of a flat `else if`. Deviations: none new; F3 reproduced as plan commit f5fcc3a4 (T-OUT-25, C10.22) on main.
- Re-run (clean branch checkout):
  - `pnpm vitest run packages/translate/test/long-function-body.test.ts` → exit 0, 22 passed (real Lean)
  - `pnpm vitest run packages/translate tests/vitest-projects.test.ts packages/cli/test/scale-bound.test.ts` → exit 0, 86 files, 994 tests
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (522 valid, 2 stale-tracker warnings by design); `gen-tsir-goldens.mjs --check` → 49 byte-identical; `gen-corpus-lean.mjs --check` → 132 byte-identical
- Independent probe (throwaway fixture in the worktree `.tmp/revprobe`, not committed; estimate read with budget 0, real Lean 4.34 on the unchecked and checked emission): sw66 397 emitted/ok; sw67 403, sw81 487, sw82 493 refused, Lean ok (margin); sw84 505 refused, Lean fails; `pre30sw70` (30 statements then a 70-case `switch`) 516 refused, Lean fails; `pre60sw50` 486 margin; TS `if/else if` ladders elif90 722, elif150 1202 refused, Lean fails; optional-number scrutinee opt40 321 emitted/ok, opt90 721 refused, Lean fails; string scrutinee str70 424 margin, str90 544 refused, Lean fails; multi-value cases multi45 271 ok; `switch` nested in `if` (insw75 462), in a `while` (loopsw70 446), with 3-statement case bodies (body75 460) margin; two sequential 60-case `switch` statements 366 emitted/ok. Every unchecked Lean depth failure is refused (lowest 505), every emitted function elaborates, checked module 0 errors. F1 confirmed fixed.
- Independent mutations (`<scratchpad>/wf3-rev-T-OUT-21/rev-mutate.py`, judged by the new test): 11 run, 10 KILLED, 1 SURVIVED. KILLED: R1 `else if` block without the +1; R2 rung offset k-1; R4 final `else` ignores the rungs; R5 chain state shared across nested blocks; R6 `if` always 2; R7 budget +1; R8 `else if` cost 1 (lookahead); T1 test row sw90 relabelled margin; T2 sw70 relabelled emitted; T3 control direction disabled. SURVIVED: R3 drop `deepest = max(deepest, at)`: equivalent for every emitted shape (an element with a header always has a nested block starting deeper than itself, `block()` writes `pure ()` for an empty body, and a plain element's position is covered by the block's final depth). F2 survivors (`body.lines` only, tuple without `←`) confirmed killed by the new rows (param133/tail133 401, pure tuple 6).
- Rebased onto main f5fcc3a4 (only `.tasks` files and trackers changed); R4: the task lists no regenerated artifact, generators `--check` byte-identical, digest inputs untouched.
- Full check: `pnpm check` on rebased tree 95b99704c39e1131afc16cb13fc7840c4829ea07 (HEAD fb5d5bac) → exit 0, "run-check: all steps passed"; vitest 3 failed | 10565 passed, the 3 failures being the KNOWN-FAILURE `evaluate-decision.differential` tests; the oracle.test.ts T-TRK-03 timing row passed (loadavg 8.28 8.35 7.11).
- Baseline-only: yes
