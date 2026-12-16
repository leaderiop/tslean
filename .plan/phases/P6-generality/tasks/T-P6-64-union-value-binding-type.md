---
id: T-P6-64
title: "A `const` holding a fallible `&&`/`||` VALUE over a union, tested later (`const u = x && (s || f(n)); if (u)`), builds in Lean"
phase: P6
lane: translate
status: done
owner: wf94-impl-T-P6-64
claimed_at: "2026-12-16T10:47:43Z"
size: S
priority: normal
depends_on: [T-P6-61]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/union-value-binding-type.test.ts"
  - "packages/translate/test/fixtures/union-value-binding-type/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
kpis: []
adrs: []
evidence: []
---

# T-P6-64 — a stored fallible union `&&`/`||` value builds in Lean when tested

## Goal
`const u = x && (s || boomN(n)); if (u) return 1` with `x, s: string | number` translates to Lean that builds and agrees with Node.

## Why
Found by the T-P6-61 implementer (wf89-impl-T-P6-61). The value form binds `let and_N ← if … then do … else do …` with no type; the source `const` becomes `let u := and_N`, and the later `if (match u with | .string v => … | .number v => …) then` fails `failed to synthesize Decidable (match u with …)`: Lean has not inferred `and_N`'s type when it elaborates the `match` against `Prop`. The function is `emitted`, so its whole module stops building. T-P6-61 fixed the direct test of the bound name (`if (x && (s || boomN(n)))`) by ascribing the test `Bool` in `emitTest`; a test of a source variable is not a bound name and is not covered (T-P6-61 keeps every other emission byte-identical).

## Read first
- `packages/translate/src/expr.ts`: `valueLogic` (the `let and_N ← if …` binding, `bindMonadic`), `emitTest` / `conditionOf` (T-P6-61's ascription).
- `packages/translate/src/stmt.ts`: the `const` / `let` declaration emission.
- T-P6-61's handoff (`.plan/phases/P6-generality/tasks/T-P6-61-union-logical-value-if-decidable.md`).

## Deliverables
1. The fix at the root: the value form's `←` binding carries its Lean type (`let and_N : <T> ← if …`), or the declaration of the `const` does, so every later reader (an `if`, a `switch`, `===`) elaborates against a known type. Any text change to other tests' assertions (e.g. `packages/translate/test/mutation-expr-s07.test.ts`) is amended into `touches` per PROTOCOL §6.3.
2. Fixture rows: the stored `&&` and `||` shapes, a `while` test over the stored value, each built in real Lean and agreeing with Node on a grid over every union member and the throwing path.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/union-value-binding-type.test.ts` passes, with the Lean probe running; it fails on main.
- [x] `pnpm check` exits 0 (merge train §9.1): train wf94-train-2, baseline-only.

## Pitfalls
- Don't change the truthiness form T-P6-50 landed, nor T-P6-61's ascription rows.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 wf89-impl-T-P6-61: filed
- Filed from the T-P6-61 implementer's probe (`pValueLet`, reproduced after T-P6-61's fix: `Decidable (match u with …)`).

### 2026-12-16T11:55Z · wf94-impl-T-P6-64 · claimed → in-progress → review
- Did: `packages/translate/src/expr.ts` `valueLogic`: the fallible value form's `←` binding now carries the result's Lean type, `let and_N : <tyOf(expr.type)> ← if … then do … else do …` (both arms are values of it; the optional left of `a || b` is unwrapped by `getDM`). Root cause confirmed by probe: `const u = x && (s || boomN(n)); if (u)` emits `let u := and_N` and `if (match u with …) then`, which Lean elaborated before it had inferred `and_N`'s type and failed `Decidable (match u with …)`. Nothing else changes: the pure value form (`(if … then … else …)`), `boolLogic`'s boolean binding, the flat chains, `nullish` and T-P6-61's `: Bool` ascription of a bound test are untouched (that ascription is now redundant for the value form but is kept, per Pitfalls).
- New test `packages/translate/test/union-value-binding-type.test.ts` (in `SPAWNING_TESTS`, membership only, §8), fixture `packages/translate/test/fixtures/union-value-binding-type/` (`input.ts`, `tsconfig.json`): `storedAnd` (the reported shape), `storedOr` (`||` dual), `storedTerm` (`u ? 1 : 0`), `storedWhile` (`let u = …; while (u) { …; u = k > 2 ? "" : u }`), `storedEq` (`u === 0` then `if (u)`), `numberStored` (numbers), `storedValue` (the stored value returned: its value, not only its truthiness). Grid: `x`, `s` in `"", "a", 0, 3, NaN`, `n` in `2, 0, 1000` (throws past 100) per union function, numbers `3, 0, NaN` × same × same; 477 Node-vs-Lean `#guard` rows (6 × 75 union, 27 number); per function a throwing row and a skipped-throw row are asserted to exist; `storedWhile` has 3-iteration and 0-iteration rows; a control guard contradicting Node is rejected.
- Text amendments (Deliverable 1, `touches` amended on main by plan commits 6fd52e6dc and a5daf5470 under the §5 lock): the binding's new `: <T>` in `mutation-expr-s03.test.ts` (1 line), `mutation-expr-s07.test.ts` (5 lines), `option-truthiness-if.test.ts` (regex + doc), `truthiness.test.ts` (`CONTROLS_ON_MAIN` `optOrBool`, `let or_N : Bool ←`), `union-logical-if-decidable.test.ts` (the value form's own-binding regex + comment; T-P6-61's `: Bool` ascription rows unchanged). `mutation-expr-s0{3,7}` fall under the glob of T-P2-69, which is `blocked` (not claimed/in-progress/review, so free under §3 rule 4 / §6.3 (a)); its branch has no commits beyond main.
- Acceptance:
  - [x] `npx vitest run packages/translate/test/union-value-binding-type.test.ts` → exit 0, 4 passed (Lean probe ran). On main's `expr.ts` (before the fix, same worktree): 2 failed, the text test and "every row agrees with Node" (`cannot evaluate code because '…storedAnd' uses 'sorry'`, from `Decidable (match u with …)`).
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (merge train §9.1).
- Cheap gates: `pnpm -s typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (736 tasks valid, 23 warnings; trackers stale on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P6-64` → 0 (10 changed paths, all inside its touches on main; `vitest.config.ts` hunk is `SPAWNING_TESTS` only). Tracker diff on the branch: empty.
- Pre-review gate: `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 190 files, 3254 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 74-corpus-lean ok (152 corpus files byte-identical: no corpus function has a fallible value form), 75-lake-corpus ok, 88-census-generality-fresh ok, 71-census-freshness FAILED in the sequence at 1-min load ~120 (`DecisionLog.ts` / `HydrationMetrics.ts` degraded, extraction-failed: front extraction timeouts, the diff touches no front input), re-run alone once at load 24.49 → ok (88 s) (§11.10).
- Implementer mutations:
  - M1 the type dropped (`bound = untyped`, main's text) → killed: `union-value-binding-type.test.ts` text test + "every row agrees with Node" (Decidable/sorry), and 5 text tests in `mutation-expr-s07.test.ts` / `mutation-expr-s03.test.ts`
  - M2 the left operand's type instead of the result's (`tyOf(expr.l.type)`) → killed: 4 text tests in `mutation-expr-s07.test.ts` / `mutation-expr-s03.test.ts` (the optional `a` of `a || b`, `Option` vs payload)
- Hub: `hub packages/translate/src/expr.ts shared 2/2` (beside T-P2-143, blocked); local edit inside `valueLogic`, no signature change. `git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD` after rebasing onto main a5daf5470 → exit 0, clean.
- Tree: code tree `7a48da2b` (commit 8d118d3de) on base main a5daf5470.
- Baseline-only: n/a (implementer runs no full check, §7).
- Regenerated artifacts: unchanged (74, 88 byte-identical; corpus digest inputs unchanged).
- Flakes: 71-census-freshness extraction-failed at load ~120, passed alone at 24.49 (above).
- Deviations: 1. The prompt said "a reviewer requested changes" and that the worktree/branch existed: the task was `todo` with no branch and no review; claimed fresh under §5 (f8c8dc869, `hub packages/translate/src/expr.ts shared 2/2`). 2. `packages/translate/src/stmt.ts` is in touches but unchanged: the root fix is the binding's type, so the `const` declaration needs no ascription. 3. Touches amended (+5 test files) by plan commits on main before editing them (§6.3); 1 src file, 1 package: no estimate miss.
- Open: none.
- Next: reviewer: the change is one binding line plus 5 one-line text amendments; the Lean corpus is byte-identical.

### 2026-12-16T12:50Z · wf94-rev-T-P6-64 · review → review (approved (train))
- Step 1 (diff): `expr.ts` `valueLogic` only: the fallible value form's binding gains `: ${tyOf(expr.type, ctx)}`; the pure form, `boolLogic`, the flat chains, `nullish` and T-P6-61's `: Bool` ascription are untouched (Pitfalls kept). 5 test text amendments are the binding's new `: <T>` only. `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry (membership only, §8). Tracker diff vs main: empty. `node scripts/check-plan.mjs --touches-diff T-P6-64` → 0 (11 paths, all inside touches on main). Deviations checked against evidence: (1) the fresh claim is f8c8dc869 on main, and the branch's only base is a5daf5470: accepted; (2) `stmt.ts` unchanged: accepted, Deliverable 1 allows either site; (3) the touches amendments 6fd52e6dc / a5daf5470 precede the branch's edits of those files: accepted; (4) T-P2-69 is `blocked`, so `mutation-expr-s0{3,7}` were free under §3 rule 4: accepted; (5) the redundant `: Bool` ascription is kept per Pitfalls: accepted.
- Step 2 (acceptance, re-run): `npx vitest run packages/translate/test/union-value-binding-type.test.ts` → exit 0, 4 passed (Lean probe ran). With main's `expr.ts` restored in the worktree: 2 failed (the text test, and "every row agrees with Node": `cannot evaluate code because '…storedAnd' uses 'sorry'`). Confirmed.
- Step 3 (reviewer mutations, independent; run on the new test plus the 5 amended files):
  - R1 the `||` binding left untyped (`and` typed) → killed: `union-value-binding-type` "every row agrees with Node" (Lean build fails for `storedOr`/`storedEq`) and the text test, plus 7 text tests in s03/s07/truthiness/option-truthiness-if
  - R2 the then/else arms swapped → killed: the Node-vs-Lean rows of `union-value-binding-type`, `union-logical-if-decidable`, `truthiness`, `option-truthiness-if`, and the s03/s07 text tests (13 failed)
  - R3 the binding always typed `Bool` → killed: `union-value-binding-type` rows + text test, `union-logical-if-decidable`, `truthiness`, `option-truthiness-if` rows (Lean type errors), s03/s07 (12 failed)
  - survivors: 0 of 3.
- Step 4 (cheap gates): `pnpm -s typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (736 tasks valid, 24 warnings; trackers stale on the branch by design).
- Step 5 (pre-merge gate, train): the branch already sits on main a5daf5470 (no rebase needed). R4: no regenerated artifact listed or changed. `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 190 files, 3254 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → 0; `--step 75-lake-corpus` → 0; `--step 88-census-generality-fresh` → 0 (1-min load 65 at its start).
- Hub: `hub packages/translate/src/expr.ts: clean` (`git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD` → 0; T-P2-143 is `blocked`, the only other holder on main).
- `pnpm check` exits 0: left to the merge train (§9.1). Baseline-only: n/a until the train's full gate.
- Verdict: approved (train)
- train: ready

### 2026-12-16T13:10Z · wf94-train-1 · review → in-progress (changes requested: train wf94-train-1 full gate red)
- Train wf94-train-1 (§9.1) carried T-P6-64 alone, rebased cleanly onto main b28c3bc54 (stack top 78113401b). Full gate `pnpm check` on the stack top: exit 1, `53-loop-examples FAILED (1)` (the gate aborted there, so the vitest part and later steps did not run): `gen-loop-examples: lean/TsLean/Examples/EmittedLoops.lean differs from the emission of packages/translate/test/fixtures/loops/input.ts`. 1-min load 17.33 at start.
- Bisect (targeted, step 53's generator `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` on the stack top): with main's `packages/translate/src/expr.ts` → exit 0; with the branch's → exit 1. The emitted diff is exactly this task's change: 5 hunks in `optComputedKeyAssign`, `optKeyOrAssign`, `optOrAssign` where `let or_N ← if …` becomes `let or_N : TsLean.JsNum ← if …`. Not a flake and not on main.
- Changes requested:
  - [ ] amend touches on main (§6.3, plan commit under the §5 lock) with `lean/TsLean/Examples/EmittedLoops.lean` (not a D-11 regenerated artifact, so the train cannot regenerate it), then regenerate it with `node --experimental-strip-types scripts/gen-loop-examples.mjs` and re-check the proofs in `lean/TsLean/Examples/` (check-steps 52-lake-tslean-examples and 53-loop-examples, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 52-lake-tslean-examples --step 53-loop-examples`);
  - [ ] search for other committed emissions of the value form outside touches (e.g. `grep -rln 'or_[0-9]* ←\|and_[0-9]* ←' lean/ fixtures/ packages/*/test/golden`) and add them the same way; add check-step 53 (and 52) to the pre-review gate list in the handoff;
  - [ ] rebase onto main (b28c3bc54 or later: T-P2-143 and T-P2-157 merged, T-P2-143 touches `packages/translate`) and re-run the pre-merge gate.

### 2026-12-16T13:45Z · wf94-impl-T-P6-64 · in-progress → review (train wf94-train-1 findings fixed)
- Findings:
  - [x] touches amended on main (§6.3, plan commit 9855e6d90 under the §5 lock; no active task held the path) with `lean/TsLean/Examples/EmittedLoops.lean`; regenerated with `node --experimental-strip-types scripts/gen-loop-examples.mjs` (branch commit 91d41c27d): exactly the 5 lines the train named (`let or_N : TsLean.JsNum ← if` in `optComputedKeyAssign`, `optKeyOrAssign` ×2, `optOrAssign` ×2), no other hunk. Re-run twice: byte-identical (`cmp` → 0). `gen-loop-examples.mjs --check` → exit 0 (every proved statement re-checked against Node).
  - [x] other committed emissions searched: `git grep -lE '(or|and)_[0-9]+ ←'` → besides EmittedLoops: `lean/TsLeanCorpus/**` (D-11 regenerated, check-step 74 byte-identical: these are `boolLogic`/untouched forms), `packages/translate/test/mutation-expr-s0{3,6,7}.test.ts` and `name-capture.test.ts` (whole translate suite green, below), a T-P2-117 task-file handoff (prose, not gated), and `.reports/tsl/drt/mutation{,-outside-only}.json` (output of the owner-machine `drt-mutation.mjs` run; no check-step reads them for staleness, mutation is owner-only, so not regenerated here). No other gated artifact carries the value form.
  - [x] rebased onto main 9855e6d90 (after T-P2-143 and T-P2-157); clean, no conflicts.
- Pre-review gate (on the rebased tree, base 9855e6d90, code tree 5127351b1 before this entry):
  - `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 191 files, 3261 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 52-lake-tslean-examples` → ok (43 s, rebuilt EmittedLoops + EmittedLoopProofs)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 53-loop-examples` → ok (9 s)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → ok; `--step 75-lake-corpus` → ok
  - `node scripts/check-lean-axioms.mjs TsLean` → 0 (clean)
- Cheap gates: `pnpm -s typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (trackers stale on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P6-64` → 0 (12 paths, all inside touches on main). Tracker diff vs main: empty.
- Implementer mutations: no new guard or branch (a regenerated example file); M1/M2 above stand. Revert of the regeneration (main's EmittedLoops) → killed by check-step 53 (the train's failure).
- Hub: `packages/translate/src/expr.ts`: no co-holder on main now (T-P2-143 done), `shared 1/2`; no conflict.
- `pnpm check` exits 0: deferred to §9 step 5 (merge train §9.1). Baseline-only: n/a (implementer runs no full check, §7).
- Load: 1-min 18.9–68 during the runs; no flakes seen.
- Open: none. Next: reviewer re-runs steps 52/53 with the regenerated file.

### 2026-12-16T14:20Z · wf94-rev-T-P6-64 · review → review (approved (train), re-review after train wf94-train-1 bounce)
- Rebased onto main 57db41210 (one plan commit since 9855e6d90, the T-P6-45 task file only): clean.
- Step 1 (diff): `expr.ts` `valueLogic` binding typed `: ${tyOf(expr.type)}` (unchanged since the first review); `lean/TsLean/Examples/EmittedLoops.lean`: exactly 5 lines, `let or_N ← if` → `let or_N : TsLean.JsNum ← if` in `optComputedKeyAssign`, `optKeyOrAssign` ×2, `optOrAssign` ×2; `vitest.config.ts` one `SPAWNING_TESTS` entry. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P6-64` → 0 (12 paths, all inside touches on main; EmittedLoops amended by plan commit 9855e6d90). Train findings checked: (1) touches amended on main before the branch edit: yes; (2) own search `git grep -lE '\b(or|and)_[0-9]+ ← ' -- . ':!*.md'`: besides EmittedLoops, `lean/TsLeanCorpus/**` (step 74 byte-identical, so not the value form), translate tests (suite green) and `.reports/tsl/drt/mutation{,-outside-only}.json`; the latter are written only by `scripts/drt-mutation.mjs` (owner-machine run) and read by no check-step (`grep` of `scripts/check-steps`): the deviation is accepted, they are not gated artifacts; (3) rebased after T-P2-143/T-P2-157: yes. No active task on main holds `packages/translate/src/expr.ts` or EmittedLoops.
- Step 2 (acceptance, re-run): `npx vitest run packages/translate/test/union-value-binding-type.test.ts` → exit 0, 4 passed (Lean probe ran); with main's `expr.ts` → 2 failed (text test, "every row agrees with Node"). Generator: `node --experimental-strip-types scripts/gen-loop-examples.mjs` twice → exit 0, committed file byte-identical both times.
- Step 3 (reviewer probes, new and independent):
  - P1 binding typed only when `optionL` (untyped otherwise) → killed: `union-value-binding-type` (text + Lean rows), `union-logical-if-decidable` text test, `mutation-expr-s07` (4 failed)
  - P2 typed `tyOf(landed)` instead of `tyOf(expr.type)` → survived; equivalent on every reachable input: `landed` is `expr.type` for every `||` (`logicLeftFlows` is true for `or`), and an `&&` reaching the binding has `tyOf(landed) === tyOf(expr.type)` by the TSL-E500 guard above it
  - P3 one EmittedLoops line reverted to the untyped binding → killed: `gen-loop-examples.mjs --check` ("EmittedLoops.lean differs from the emission")
  - P4 (test probe) the control guard set to Node's own value → killed: the control test fails (the probe discriminates)
  - survivors: 1 of 4, equivalent (P2).
- Step 4 (cheap gates): `pnpm -s typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (736 tasks valid, 25 warnings; trackers stale on the branch by design).
- Step 5 (pre-merge gate, rebased tree on 57db41210): R4: no D-11 regenerated artifact listed. `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 191 files, 3261 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time: 52-lake-tslean-examples → 0; 53-loop-examples → 0; 74-corpus-lean → 0; 75-lake-corpus → 0. `node scripts/check-lean-axioms.mjs TsLean` → 0. Load 1-min 46 → 20 over the runs; no flakes.
- Hub: `hub packages/translate/src/expr.ts: clean` (no co-holder on main, shared 1/2).
- `pnpm check` exits 0: left to the merge train (§9.1). Baseline-only: n/a until the train's full gate.
- Verdict: approved (train)
- train: ready

### 2026-12-16T14:58Z · wf94-train-2 · review → done (merge train §9.1)
- Train wf94-train-2 carried T-P6-64 alone (board base 383f4d0b1, after train wf93-train-1 merged T-P6-48/T-P6-49); rebased cleanly onto 383f4d0b1, no conflict. R4: no D-11 regenerated artifact listed, nothing to regenerate.
- full gate: train wf94-train-2, pnpm check baseline-only: exit 0 on stack top ddd72dabc, `run-check: all steps passed`; vitest 17001 passed, 3 failed, the 3 are the KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` baseline (owner-held, ../qadi effect version). 1-min load 18.13 at start, 14–44 during.
- Main moved during the gate by 24bae587e (plan claim of T-P6-66: its task file and both trackers only). §9 step 3 rule: rebased onto 24bae587e (clean) and re-ran `node scripts/check-plan.mjs` → 0 (736 tasks valid; trackers stale on the branch by design). No package input changed, so no further rerun.
- Status: done.
