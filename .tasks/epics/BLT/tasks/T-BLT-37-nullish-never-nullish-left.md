---
id: T-BLT-37
title: "`x ?? d` with a left operand that is never nullish (`x: number`, `d: number`) emits `Logic.nullish x …`, which has no `Nullish JsNum` instance: Lean rejects it"
phase: BLT
lane: translate
status: done
owner: wf39-impl-T-BLT-37
claimed_at: 2026-12-03T15:06:11Z
size: S
priority: normal
depends_on: [T-BLT-34, T-BLT-35, T-FLOW-31, T-FLOW-32, T-VAL-08, T-OUT-23, T-P5-10, T-P2-36, T-P6-08, T-P6-14, T-P0-36, T-P2-80, T-P2-81, T-P6-41]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/fixtures/nested-option/gaps/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.46]
fulfils: []
relates: [T-BLT-34]
---

# T-BLT-37 — `??` over a left operand that is never nullish

> **Filed 2026-11-29 under PROTOCOL §6 step 5** by the T-BLT-34 implementer (`[wf5-impl-T-BLT-34]`). Pre-existing on `main`; a loud Lean elaboration error, never a silent wrong value.

## Goal
`export function numNullish(x: number, d: number): number { return x ?? d }` translates to Lean that elaborates and agrees with Node (the value is `x`: a `number` is never `null`/`undefined`, so `d` is unreachable, ECMA-262 §13.13.2).

## Why
Reproduced on `main` @ 7dfebe90 (scratch fixture, `extractTypeValid` + `moduleText`, then `lean()`): the function extracts, the translation is `return (TsLean.Logic.nullish x (fun () => d))`, and Lean reports `error(lean.synthInstanceFailed): failed to synthesize instance of type class` (`Nullish JsNum ?α`: the only instances are `Option α` and `TslValue`). T-BLT-34 lowers the same shape when the right operand is an OPTION (`(a, x) => x ?? a` in a `reduce` callback, which was `TSL-E512`) to the left operand alone, but keeps a right operand at the left's type on today's emission because `packages/translate/test/expr.test.ts` ("emits ?? via TsLean.Logic.nullish with a thunk", outside T-BLT-34's `touches`) pins `Logic.nullish` on a hand-built `x ?? 5` with an untyped `l:x` of type `num`, a TSIR no front end records (it would not elaborate either).

## Findings addressed
- C03.46: closed.

## Decision
- The left operand is never nullish when its Lean value is no `Option` and its TSIR type is one `neverNullish` (`packages/translate/src/expr.ts`) accepts: the emission is the left operand; the right operand is not emitted (its bindings never run). This is the T-BLT-34 rule with the "option right operand" condition dropped.
- `expr.test.ts`'s pin is rewritten to a shape that does reach `Logic.nullish` (an option left operand), and a new row pins `x ?? 5` over a `number` `x` as `x`.

## Acceptance criteria
- [x] a Node-vs-Lean row for `numNullish` (and a `string` / record left operand) passes through `lean()`; an option left operand keeps `Logic.nullish` byte-identical
- [x] the five `gen-*.mjs --check` generators exit 0 (byte-identical) or each change is justified
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03T15:40Z · wf39-impl-T-BLT-37 · in-progress → review
- Did: tests only; no source change. The Decision's emission rule was already on `main` when this task was claimed: T-FLOW-25 (merged after this task was filed at 7dfebe90) added `if (neverNullish(expr.l.type, ctx)) return emitExpr(expr.l, ctx)` to the `nullish` branch of `packages/translate/src/expr.ts` (`case "logic"`). That is exactly "the T-BLT-34 rule with the option-right condition dropped", and it is covered by `nullish-non-option-left.test.ts` (`pureR` = `n ?? d`). T-FLOW-25 had also already rewritten `expr.test.ts`'s pin to an option left. **Deviation (local, keeps the Goal and D-03):** nothing left to change in `expr.ts`, so the diff only adds the pins the task asks for:
  - `packages/translate/test/fixtures/nested-option/gaps/input.ts`: `numNullish(x: number, d: number)` (the task's exact repro), `strNullish(s: string, d: string)`, `recNullish(p, d) = (p ?? d).a` over a record `{ readonly a: number }`. The record row reads a field because an emitted structure has no `DecidableEq`, so `decide (v = …)` in the guard cannot synthesize; the `??` left operand is still the record.
  - `nested-option.test.ts`: 16 Node-vs-Lean rows (numbers `0, -3, 5, NaN, 1.5` × `d ∈ {0, 9}`; strings `"" / "ab"` × `"" / "z"`; records `{a:0}`, `{a:4}`); Node facts (`numNullish(0, 9) === 0`, `strNullish("", "z") === ""`, `recNullish({a:0},{a:7}) === 0`); an exact pin `def numNullish … do\n    return x`; and for all three, `return x|s|p.a` with no `Logic.nullish`.
  - `expr.test.ts`: a new row pins hand-built `x ?? 5` over a `num` x, and `x ?? "d"` over a `str` x, as exactly `return x`. The option-left row ("emits ?? over an option left via TsLean.Logic.nullish with a thunk") is now an exact byte pin, `return (TsLean.Logic.nullish x (fun () => (TsLean.JsNum.int 5)))`, not only `toContain`.
- Acceptance:
  - Node-vs-Lean rows: `npx vitest run packages/translate/test/nested-option.test.ts -t "T-BLT-34"` → exit 0, 5 passed (the "every row agrees with Node" test runs all GAP_ROWS, including the 16 new ones, through `lean()`). The option left keeps `Logic.nullish` byte-identical: `nullishNum` control (`toBe`, unchanged) and the `expr.test.ts` option-left exact pin; `npx vitest run packages/translate/test/expr.test.ts` → 26 passed.
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` → exit 0 each (51 goldens byte-identical; 138 corpus files byte-identical; grids up to date, 4015 guards; tokens match; loop examples ok).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): the diff touches only translate test files and a test fixture).
  - `node scripts/check-plan.mjs` → exit 0 (644 tasks valid; warnings are the stale trackers expected on a branch).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0; `node scripts/check-plan.mjs` → exit 0; the five generators' `--check` → exit 0 (above).
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 148 files, 2809 tests passed (load 6.1 → 9.6). Check-steps: none has an input this diff changes (no `scripts/check-steps/*.mjs`, `scripts/tsl-census.mjs` or generator reads `packages/translate/test/fixtures/nested-option/**`; `gen-loop-examples` reads only `fixtures/loops`), so none was run beyond the generators' `--check`.
- Implementer mutations (of the existing rule these tests now pin; each mutation reverted):
  - drop the `neverNullish(expr.l.type, ctx)` early return in the `nullish` branch → killed by `expr.test.ts` "emits ?? over a never-nullish left … (T-BLT-37)" and `nested-option.test.ts` "every row agrees with Node: `??` with an option right operand…" (Lean `synthInstanceFailed`).
  - `neverNullish`: drop `case "str"` → killed by the same two tests (the string unit row, and the `strNullish` rows).
  - `neverNullish`: drop `decl.k === "record"` from the `ref` case → killed by `nested-option.test.ts` "every row agrees with Node…" (the `recNullish` rows).
- Scope: `git diff --stat main...HEAD` → the task file plus `packages/translate/test/expr.test.ts`, `packages/translate/test/nested-option.test.ts`, `packages/translate/test/fixtures/nested-option/gaps/input.ts`, all inside `touches` (`packages/translate/src/expr.ts` is unchanged). No tracker edits on the branch. No new test file, so no SPAWNING_TESTS classification is needed.
- Open: none. C03.46 closed (the repro elaborates and agrees with Node; it has been pinned since T-FLOW-25, and now also in this task's own rows).

### 2026-12-03T18:30Z · wf39-impl-T-BLT-37 (continued by wf41-impl-T-BLT-37) · in-progress → review
- Repair note: the 2026-12-03 ~16:30 reboot killed the agent holding this task. The orchestrator repaired git: the branch tip after 55f06a63 (probably the reviewer's handoff) was lost to a corrupt object, so the branch was reset to 55f06a63 (the implementer's review state), worktree clean. No reviewer findings survived, so this entry is the rebase plus re-verification only; no code or test change. Claim kept as is (owner wf39-impl-T-BLT-37, claimed_at unchanged); no re-claim. `git fsck` in the shared repository still reports missing trees not reachable from this branch (`git rev-list --objects main..HEAD` succeeds); reported to the orchestrator, not touched.
- Did: `git rebase main` (main @ b1fbafeb) → clean, no conflicts; the diff is still the four files above (`git diff --stat main...HEAD`: task file, `expr.test.ts`, `nested-option.test.ts`, `fixtures/nested-option/gaps/input.ts`), all in `touches`; `packages/translate/src/expr.ts` unchanged.
- Acceptance (re-run on the rebased tree):
  - `npx vitest run packages/translate/test/nested-option.test.ts packages/translate/test/expr.test.ts` → exit 0, 40 passed; `-t "T-BLT-34"` → 5 passed (the Node-vs-Lean rows through `lean()`).
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` → exit 0 each.
  - `pnpm check` exits 0: deferred to §9 step 5.
  - `node scripts/check-plan.mjs` → exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0; generators' `--check` → exit 0 (above).
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 148 files, 2809 tests passed (load 6.0 at start, 32.7 at end from other agents; no failures). Check-steps: none whose input the diff changes (unchanged reasoning from the previous entry).
- Mutation re-run on the rebased tree: `neverNullish(expr.l.type, ctx)` early return disabled (`false &&`) → killed by `expr.test.ts` "emits ?? over a never-nullish left … (T-BLT-37)" and `nested-option.test.ts` "every row agrees with Node…" (3 failed); reverted (`git status` clean). The other two mutations of the previous entry were not re-run (no source or test change since).
- Open: none.

### 2026-12-10T20:16Z · wf39-impl-T-BLT-37 (continued by wf43-impl-T-BLT-37) · review → review
- Continuation only (no reviewer findings to fix; the previous orchestrator session ended 2026-12-03 ~18:40). Claim kept (owner wf39-impl-T-BLT-37, claimed_at unchanged); no re-claim.
- Rebase: not needed. `main` is still 000069ec and `git merge-base HEAD main` = 000069ec (the branch already sits on it). No code, test or fixture change; diff still the four in-`touches` files listed above.
- Cheap gates re-run for a fresh review (load 0.64): `npx vitest run packages/translate/test/nested-option.test.ts packages/translate/test/expr.test.ts` → exit 0, 40 passed; `node scripts/check-plan.mjs` → exit 0; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
- `pnpm check` exits 0: deferred to §9 step 5.
- Open: none; ready for a fresh review.

### 2026-12-10T20:40Z · wf43-rev-T-BLT-37 (reviewer) · review → review (approved (train))
- Step 1 (diff): `git diff --stat main...HEAD` → the task file, `packages/translate/test/expr.test.ts`, `packages/translate/test/nested-option.test.ts`, `packages/translate/test/fixtures/nested-option/gaps/input.ts`; all in `touches`. Tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviation (tests only) verified independently: `packages/translate/src/expr.ts` on `main` @ 000069ec already has `if (neverNullish(expr.l.type, ctx)) return emitExpr(expr.l, ctx)` in the `nullish` branch, before the option-right rule; it is the Decision's rule (T-BLT-34's rule without the option-right condition). Accepted. No new test file, so no SPAWNING_TESTS classification (`nested-option.test.ts` already listed in `vitest.config.ts`).
- Step 2 (acceptance, re-run): `npx vitest run packages/translate/test/nested-option.test.ts packages/translate/test/expr.test.ts` → exit 0, 40 passed; `-t "T-BLT-34"` → 5 passed (Node-vs-Lean rows incl. the 16 new ones through `lean()`); five generators `--check` (tsir-goldens, corpus-lean, lean-grids, lean-tokens, loop-examples) → exit 0 each; `node scripts/check-plan.mjs` → exit 0. `pnpm check` exits 0: left to the merge train's full gate (§9.1).
- Step 3 (independent mutation probes on `expr.ts`, each reverted, `git status` clean after):
  - never-nullish branch emits the RIGHT operand → killed by expr.test.ts "emits ?? over a never-nullish left … (T-BLT-37)" and nested-option "every row agrees with Node…".
  - never-nullish early return disabled (`false &&`) → killed by the same two plus the control test.
  - `neverNullish` ref case without `record` → killed by nested-option "every row agrees with Node…" (recNullish rows).
  - `neverNullish` without `case "str"` → killed by expr.test.ts T-BLT-37 row and nested-option rows.
  - test-strength probe: right operand emitted ONLY for a `num` left with a `num` `var` right (other shapes intact) AND the new `defOf` pins removed from nested-option.test.ts → still killed by "every row agrees with Node…" on the `numNullish` value rows (the rows compare values, not only elaboration). Survivors: none.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0; generators `--check` → exit 0 (above).
- Step 5 (pre-merge gate): rebase not needed (`main` = merge-base = 000069ec). R4: the task lists no regenerated artifact (goldens/corpus `--check` byte-identical). `npx vitest run packages/translate` → exit 0, 148 files, 2809 passed (load 32.6 at start from other agents, 25.8 at end; no flakes). Check-steps: none reads `packages/translate/test/**` (grep of `scripts/check-steps/`, `scripts/*.mjs`; `gen-loop-examples` reads only `fixtures/loops`), so none run.
- Nit (non-blocking): in `nested-option.test.ts` the T-BLT-37 assertions were inserted between the comment `// the type-predicate filter keeps the present payloads of filterM, in order` and the `filterDefined` assertion it describes; a later touch of that file may move the block above that comment.
- baseline-only: n/a (no full run; train).
- Verdict: approved (train)
train: ready

### 2026-12-10T21:25Z · wf43-train-1 (merge train, §9.1) · review → done
- Boarded train wf43-train-1 (T-P2-106, T-BLT-37; this task last), stacked on T-P2-106 over `main` 000069ec: clean, no conflict. R4: no carried task lists a regenerated artifact; no regeneration commit (generators' `--check` steps 72/74/77 ok in the full gate).
- full gate: train wf43-train-1, `pnpm check` on the stack top 8e51a8b2 → 95 steps, every check-step ok; vitest 14775 tests, 4 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` baseline tests + 1 load flake `packages/smt/test/check-isolation.test.ts` "a script that sets a short timeout at its end does not bind the next check" (31005 ms, load ≈ 30–36), re-run alone → 13 passed (load 26.45; §11 rule 10). Outside the diff (smt untouched). Counted baseline-only. An earlier attempt aborted in check-step 14 (`fixtures/apps/json-keys.ts` under load); re-run alone → exit 0 (load 27.95).
- `main` moved during the gate to 1497fc68 (plan-only); stack rebased cleanly, `node scripts/check-plan.mjs` → exit 0.
- `pnpm check` exits 0 → ticked from this train gate (baseline-only).
