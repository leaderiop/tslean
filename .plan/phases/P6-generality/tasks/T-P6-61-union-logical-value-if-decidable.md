---
id: T-P6-61
title: "A statement or term `if` whose test is a fallible `&&`/`||` value over a union or number builds in Lean (`Decidable (match and_N ...)` failure)"
phase: P6
lane: translate
status: done
owner: wf89-impl-T-P6-61
claimed_at: 2026-12-16T02:45:14Z
size: S
priority: normal
depends_on: [T-P6-50]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/fixtures/union-logical-if-decidable/**"
kpis: []
adrs: []
evidence: []
---

# T-P6-61 — `if` over a fallible union `&&`/`||` value builds in Lean

## Goal
`if (x && (s || boomN(n)))` with `x: string | number` (both operands the same union, so the VALUE form is used) translates to Lean that builds and agrees with Node.

## Why
Found by the T-P6-50 reviewer (wf86-rev-T-P6-50; the observation is in T-P6-50's handoff). The problem is on main already, emitted the same with and without T-P6-50. The statement form `if (match and_N with ...)`, over a union bound with `let and_N ←`, fails in Lean with `Decidable (match and_N ...)`, so the whole module stops building. The admitted program does not build, which is a soundness-gate failure, not a silent wrong answer; still, any extracted module that contains such a function fails to verify.

## Read first
- `packages/translate/src/expr.ts`: `testDoc` and the `: Bool` ascription T-P6-50 added for the truthiness form.
- `packages/translate/src/stmt.ts`: the statement `if`.
- T-P6-50's task file and handoff (`.plan/phases/P6-generality/tasks/T-P6-50-mixed-logical-condition.md`).

## Deliverables
1. The statement and term `if` tests built by `testDoc` from a union or number value carry the same `: Bool` ascription as the truthiness form (the reviewer's fix direction), or the equivalent fix that makes the test `Decidable`.
2. Fixture rows: the reported shape, the `||` dual, nested, and a term `if` (conditional expression). Each builds in real Lean and agrees with Node on a grid of operand values that covers every union member and the throwing path.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/union-logical-if-decidable.test.ts` passes, with the Lean probe running; it fails on main.
- [x] `pnpm check` exits 0 (merge train §9.1): full gate: train wf89-train-1, exit 0, baseline-only.

## Pitfalls
- Don't change the truthiness form T-P6-50 landed; its rows must stay byte-identical.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 orchestrator: filed
- Filed from the T-P6-50 reviewer's observation (wave 86).

### 2026-12-16T04:20Z · wf89-impl-T-P6-61 · claimed → in-progress → review
- Did: `packages/translate/src/expr.ts`: `emitTest` delegates to a new local `conditionOf(expr, ctx, override, outer)`; on the value path, when the test is the consumer's own condition (`outer`), the emitted value is an identifier (a name its own bindings bound by `←`; a source variable is emitted `raw`) and its type is not boolean, the test is ascribed `((…) : Bool)`. The condition form's operands call `conditionOf(…, false)` and keep their text (T-P6-50's ascription of a left operand before a fallible right one is unchanged). Root cause, found by probing: the value form binds `let and_N ← if … then do … else do …` with no type, Lean has not inferred it when it elaborates the later `if`'s `match and_N with | .string v => …` against `Prop`, so it fails `Decidable (match and_N …)`; a number `match` names its constructors in full (`TsLean.JsNum.int 0`) and happened to build, a pure value (`(if … then s else and_l_N)`) has a known type and builds.
- New test `packages/translate/test/union-logical-if-decidable.test.ts`, fixture `packages/translate/test/fixtures/union-logical-if-decidable/` (`input.ts`, `tsconfig.json`): `unionAnd` (the reported `x && (s || boomN(n))`), `unionOr` (`x || (s || boomN(n))`, the `||` dual in the value form; `x || (s && boomN(n))` goes to the condition form because `s && boomN(n)` is `"" | number`), `unionNested` (`x && (s || (x && boomU(n)))`), `unionTerm` (`? :`), `unionRung` (`else if`), `numberAnd`, `numberOrTerm`; controls `unionPure` (pure value, text unchanged), `unionPlain` (`if (x)`, text unchanged), `boolCall` (`←`-bound boolean, `if big_N then`), `mixedOuter` (the bound union value as an operand of the condition form, `&&` argument, text unchanged). Grid: `x` in `"", "a", 0, 3, NaN` × `s` in the same plus `"z"` × `n` in `2, 0, 1000` (throwing past 100) per union function; numbers `3, 0, NaN` × `3, 0, NaN` × `2, 0, 1000`; 702 Node-vs-Lean `#guard` rows; per function the test asserts a throwing row and a skipped-throw row exist.
- `vitest.config.ts`: `SPAWNING_TESTS` += the new test (membership only, §8; rule (d) of `tests/vitest-projects.test.ts` flagged it).
- Acceptance:
  - [x] `npx vitest run packages/translate/test/union-logical-if-decidable.test.ts` → exit 0, 4 passed (Lean probe ran). On main's `expr.ts` (restored in the worktree, then put back): 2 failed: the text test and "every row agrees with Node" (`cannot evaluate code because '…unionAnd' uses 'sorry' and/or contains errors`, from `Decidable (match and_N …)`).
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (merge train §9.1).
- Cheap gates: `pnpm -s typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (729 tasks valid, 26 warnings; trackers stale on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P6-61` → 5 changed paths, all inside its touches on main (the `vitest.config.ts` hunk is `SPAWNING_TESTS` only).
- Pre-review gate: `npx vitest run packages/translate tests/vitest-projects.test.ts` → 186 files passed, 1 failed: rule (d) asking for the new test in `SPAWNING_TESTS`; after adding it `npx vitest run tests/vitest-projects.test.ts packages/translate/test/union-logical-if-decidable.test.ts` → 11 passed (3238 tests in the full run, 3237 passed + that one). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time: 74-corpus-lean ok, 75-lake-corpus ok, 71-census-freshness ok, 88-census-generality-fresh ok (the Lean corpus and census are byte-identical: no corpus function tests a `←`-bound non-boolean name).
- Implementer mutations (each against `union-logical-if-decidable.test.ts`):
  - M1 ascription removed (`bound = false`) → text test + "every row agrees with Node" (Decidable)
  - M2 `outer` dropped (operands ascribed too) → text test (`mixedOuter`)
  - M3 identifier check dropped (pure values ascribed) → text test (`unionPure`)
  - M5 non-boolean check dropped → text test (`boolCall`)
  - M6 `outer` inverted → text test + rows
  - M7 identifier check inverted → text test + rows
  - (A first `e.bindings.length > 0` conjunct survived its removal: an identifier doc always comes with the bindings that bind it, so it was redundant and is removed, not kept as an equivalent guard.)
- Hub: `hub packages/translate/src/expr.ts shared 2/2` (beside T-P2-143); `git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD` after rebasing onto main 4e37983dd: `expr.ts` auto-merges (clean); the conflicts listed are T-P2-143's own census and spec cells against main, none in this diff.
- Tree: code tree `93fda572` (before this handoff commit) on base main 4e37983dd (rebased twice over plan-only commits).
- Baseline-only: n/a (implementer runs no full check, §7).
- Regenerated artifacts: unchanged (74, 75, 88 above).
- Flakes: none.
- Deviations: 1. `packages/translate/src/stmt.ts` is in touches but unchanged: every `if` / rung / loop test already goes through `emitTest`. 2. The ascription is in `emitTest` (the value path of a condition), not in `testDoc` itself: `testDoc` on every union read would change all `if (x)` emissions; this keeps every function that built before byte-identical.
- Open: filed T-P6-64 (plan commit 4e37983dd): `const u = x && (s || boomN(n)); if (u)` still fails `Decidable (match u …)` (a source variable read is not a bound name); its fix belongs at the root (`let and_N : T ← …`), which changes other tests' text, so it is a task of its own.
- Load: 19.38 22.14 19.76.


### 2026-12-16T03:20Z · wf89-rev-T-P6-61 · review → review (approved (train))
- §9 step 1: diff read against Deliverables, Out of scope, Pitfalls. `packages/translate/src/expr.ts` (`emitTest` → local `conditionOf(…, outer)`; `: Bool` ascription only on the outer test of a `←`-bound (`ident`) non-boolean value), new test + fixture, `SPAWNING_TESTS` membership only. Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P6-61` → 6 paths, all inside touches. Hub `packages/translate/src/expr.ts` shared 2/2: local edit (new local function, `emitTest` signature unchanged), not structural. Deviations judged: (1) "a reviewer requested changes" in the implementer's prompt was false, the task was todo: harmless, fresh claim under §5; (2) `stmt.ts` unchanged: confirmed, every statement/rung/loop/`!` test goes through `emitTest`; (3) ascription in `emitTest`'s value path, not `testDoc`: accepted, keeps the Lean corpus and census byte-identical (steps 74, 75, 88 green) and the T-P6-50 rows unchanged (`mixed-logical-condition.test.ts` 6/6); (4) stored-value variant filed as T-P6-64: accepted, out of the deliverable.
- §9 step 2 (acceptance, re-run): `npx vitest run packages/translate/test/union-logical-if-decidable.test.ts` → exit 0, 4 passed (Lean probe ran). With main's `expr.ts` restored in the worktree: 2 failed (text test; "every row agrees with Node": `cannot evaluate code because '…unionAnd' uses 'sorry'`), then restored. `pnpm check exits 0`: merge train §9.1 (not run, train).
- §9 step 3 (independent probes, throwaway fixture + test, deleted): extra shapes `if (!(x && (s || boomN(n))))`, `while ((x && (s || boomN(n))) && k < 2)`, `while (y && (s || boomN(n)))` (mutable union), `if (pick(x, s, n))` (a call returning the union, now ascribed), a nested term `? :` with two fallible union values, `b && (x && …)`, `b || (x && …)`, `b && (x || (s && boomN(n)))`, a number `b && (a && (c || boomN(n)))`: all build in real Lean and every Node-vs-Lean `#guard` row agrees (4/4 tests). On main's `expr.ts` `unionTernNest` and `unionAnd` fail Decidable.
- Reviewer mutations (each run against `union-logical-if-decidable.test.ts`):
  - R-E `e.doc.k === "ident"` → `e.doc.k !== "lit"` → killed (text test)
  - R-E' identifier conjunct dropped → killed (text test)
  - R-G ascription text without `: Bool` → killed (text test + rows, Decidable)
  - R-H guard narrowed to `expr.k === "call"` → killed (text test + rows)
  - R-A right operand of the condition form passed `outer = true` → SURVIVED (also survives `mixed-logical-condition.test.ts` and step 74). Not a bounce: it only adds a `: Bool` ascription to an expression already of type `Bool` (text-only), and no reachable shape was found that sends a `←`-bound non-boolean VALUE to the condition form's right operand (each of `b && (x && …)`, `b || (x && …)`, number `b && (a && …)` takes the widened value form instead; probes above). Recorded as a text-only survivor.
  - test mutation T1 fixture `unionAnd`/`unionRung` made non-fallible (`x && s`) → killed (2 tests)
  - test mutation T2 every ok-row guard expects `value + 1` → killed (rows)
- §9 step 4 cheap gates: `pnpm -s typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0.
- §9 step 5 (pre-merge gate, train): rebased onto main 56ca7efc3 (plan-only commit; code tree identical to the reviewed 70b5383bf: `git diff 70b5383bf HEAD -- . ':!.plan' ':!.tasks'` empty). `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 187 files, 3238 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 74-corpus-lean ok, 75-lake-corpus ok, 71-census-freshness ok, 88-census-generality-fresh ok. R4: no regenerated artifact listed; corpus, census byte-identical (74, 88). `node scripts/check-plan.mjs --touches-diff T-P6-61` → 0; tracker diff empty.
- Hub: `hub packages/translate/src/expr.ts: clean` (`git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD` after the rebase: expr.ts auto-merges; the listed conflicts are T-P2-143's census/spec cells against main, not in this diff).
- Baseline-only: n/a (no full gate; train). Flakes: none. Load: 21-34 (1-min) during the gates.
- Verdict: approved (train)
train: ready

### 2026-12-16T07:12Z · wf89-train-1 · review → done
- Train wf89-train-1 (§9.1), carried alone: boarded at main 3edad067c; stacked by cherry-pick onto 3edad067c without conflict (stack top 3837ee190). R4: no regenerated artifact listed; none regenerated.
- full gate: train wf89-train-1, `pnpm check` → exit 0 (`run-check: all steps passed`; vitest 3 failed | 16809 passed of 16812, the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILURE baseline). baseline-only: yes. Load during the gate: 1-min 20-45.
- Main moved during the gate by plan-only commits (9878da069, e54b6fb78: T-P6-47 task file and both trackers); branch rebased onto e54b6fb78, code tree identical to the gated stack top (`git diff 3837ee190 HEAD -- . ':!.plan' ':!.tasks'` empty); §9 step 3 rule: only check-plan affected, re-run below.
- Flakes: none.
