---
id: T-FLOW-25
title: "`n ?? e` with a non-option left operand and a fallible right operand emits `match n with | some v` on a non-option (ill-typed Lean, 0 refused)"
phase: FLOW
lane: translate
status: done
owner: wf5-impl-T-FLOW-25
claimed_at: 2026-11-29T21:16:20Z
size: S
priority: normal
depends_on: [T-FLOW-16, T-FLOW-17, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-CHK-25]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/nullish-non-option-left.test.ts"
  - "packages/translate/test/fixtures/nullish-non-option-left/**"
  - "packages/translate/test/expr.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.19]
fulfils: []
relates: [T-FLOW-16, T-FLOW-05, T-BLT-34]
---

# T-FLOW-25 — `n ?? e` over a non-option `n` with a fallible `e`

> **Filed 2026-10-08 under PROTOCOL §6.5** from the T-FLOW-16 review (`[claude-reviewer-T-FLOW-16]`), found while probing `(x as number) ?? xs[i]!`; the defect is pre-existing and independent of casts (reproduced with `n ?? xs[i]!` for `n: number`). Loud (Lean rejects the module), not a silent miscompile. Order: V8 on `packages/translate/src/expr.ts`, after T-FLOW-16 and T-FLOW-17.

## Goal
Every `a ?? b` whose left operand is not an `Option` and whose right operand needs bindings (a fallible expression: an index read, `x!`, `y as T`, a call) lowers to Lean that elaborates and agrees with Node: the right operand is never evaluated and the left operand is the value (a non-nullish value is returned as it is). Or the shape is refused with a located code. No module with `0 refused` that Lean rejects.

## Why
- `packages/translate/src/expr.ts` `case "logic"`, the `nullish` branch (`:402-417` on `main` @ 7b962400): when `r.bindings.length === 0` the form is `TsLean.Logic.nullish (l) (fun () => r)` (it elaborates for a non-option `l`); otherwise it emits `match <l> with | some v => pure v | none => do …`, which assumes `l : Option _`. For `n : JsNum` Lean reports a type mismatch on `some v`. Reproduced with the real translator: `export const plainN2 = (n: number, xs: number[], i: number): number => n ?? xs[i]!` emits `match n with | some v => pure v | none => …` (also `(a!) ?? xs[i]!` and `(a as number) ?? xs[i]!`, where the assertion makes the left operand a `JsNum`).
- TypeScript accepts the shape (it is a lint warning, `no-unnecessary-condition`, not an error); an assertion in front of a `??` is the usual way to get it.
- T-BLT-34 keeps the verdict of "a non-option left operand (`0 ?? d`)" unchanged; that is the no-bindings form, which elaborates. This task is the other form.

## Findings addressed
- **C01.19** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02:** the left operand's type is read from the TSIR (`expr.l.type`); no new site.

## Read first
- `packages/translate/src/expr.ts` `case "logic"` (`:380-425`) and `valueLogic` (`:960-975`, the `optionL` handling of `||`).
- `packages/translate/test/null-undef.test.ts` and `option-eq.test.ts` (existing `??` rows).

## Deliverables
1. **`expr.ts`:** in the `nullish` branch with bindings, emit the `match` only when `expr.l.type` is an option; for a non-option left operand emit `pure <l>` (the right operand is dead) — or `TsLean.Logic.nullish` with the right operand's bindings inside the lambda, whichever the existing helpers support without a second path. `||` and `&&` already select on `optionL`.
2. **Tests** (`nullish-non-option-left.test.ts` + fixtures, Node vs Lean): `n ?? xs[i]!` (agrees: `n`), `(a!) ?? xs[i]!` (agrees where `a` is defined; model failure where it is not), `(a as number) ?? xs[i] as number`, and the option-left control `o ?? xs[i]!` (unchanged text).

## Instructions
1. Reproduce with `lean`: the three shapes are rejected before the change.
2. Write the test first; run it, `null-undef.test.ts`, `option-eq.test.ts`, `pnpm exec vitest run packages/translate`.
3. `gen-corpus-lean --check` and `gen-tsir-goldens --check` (expected unchanged), then `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `nullish-non-option-left.test.ts`. **Deleted:** none. **Kept:** the option-left `??` rows.

## Acceptance criteria
- [x] The three shapes elaborate and agree with Node (the model failure of `a!` on `undefined` asserted) — `pnpm exec vitest run packages/translate/test/nullish-non-option-left.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED: the `match` emitted for a non-option left -> KILLED; the option-left form changed -> KILLED by the control row.
- [x] TSIR goldens and corpus byte-identical or each change justified; DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not widen the option-left path.** `xs[i] ?? d` (an option left) keeps its `match`; only the non-option left changes.
- **A right operand that must not run.** For a non-nullish left value, `e` is never evaluated: its model failure (an out-of-range index) must not surface.

## Out of scope
- T-BLT-34's option shapes; casts (T-FLOW-16).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T22:05Z · wf5-impl-T-FLOW-25 · in-progress → review
- Did: `packages/translate/src/expr.ts` `case "logic"`, `nullish`: the T-BLT-34 early return `if (optionRight && neverNullish(expr.l.type, ctx)) return emitExpr(expr.l, ctx)` drops its `optionRight` condition, so EVERY `a ?? b` whose left operand's TSIR type is never nullish (`num`, `str`, `bool`, `lit`, `bigint`, arrays, tuples, maps, sets, records/enums/unions) lowers to the left operand alone; the right operand is dead (ECMA-262 §13.13.2) and is never emitted, so its bindings (an out-of-range `xs[i]!`) cannot run. One existing path (T-BLT-34's), no second site; the option-left `match` and `optionNullish` are unchanged. New `packages/translate/test/nullish-non-option-left.test.ts` + `fixtures/nullish-non-option-left/{input.ts,tsconfig.json}` (Node vs real Lean, 16 rows: `plainN` `n ?? xs[i]!`, `bangL` `(a!) ?? xs[i]!`, `castL` `(a as number) ?? (xs[i] as number)`, `strL`, `pureR` `n ?? d`, and the control `optL` `o ?? xs[i]!`; emitted-text pins with fresh-name numbers normalised; a negative control guard). `vitest.config.ts`: one SPAWNING_TESTS line. `packages/translate/test/expr.test.ts`: the row "emits ?? via TsLean.Logic.nullish with a thunk" used a `num` left (`x: number`) and pinned exactly the ill-typed form; its left is now an `Option number` (the form still emits `Logic.nullish` with a thunk, and `fun () =>` is asserted).
- Reproduction before the change (Instruction 1, with the real translator and `lake env lean` through the test harness, on the tree of 56f8a6b7, before the fix): `plainN`, `bangL`, `castL`, `strL` emit `match <l> with | some v => pure v | none => do …` and Lean reports `Type mismatch some v … expected JsNum` (resp. `JsString`); `pureR` emits `TsLean.Logic.nullish n (fun () => d)` and Lean reports `failed to synthesize Logic.Nullish JsNum ?m`. The new test ran red on that tree: 2 failed | 3 passed (the `optL` control and the no-refusal row passed).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/nullish-non-option-left.test.ts` → exit 0, 5 passed (16 Node/Lean rows; `bangL(undefined,[7],0)` and `castL(undefined,[8],0)`: Node 7 / 8, Lean not `.ok`, asserted; `optL(undefined,[],0)`: Node undefined, Lean not `.ok`; `plainN(5,[],0)` = 5 in Lean, so the dead right operand never fails)
  - Mutation proof (each run against the new test file, file restored after each): M1 the old guard `optionRight && neverNullish` (the `match` emitted for a non-option left) → KILLED (2 failed: text pin + Lean elaboration); M2 option-left arm renamed `| some w => pure w` → KILLED by the `optL` control text row (1 failed); M3 guard `if (true)` (option left also lowered to itself) → KILLED (3 failed); M4 right operand's bindings still emitted beside the left → KILLED (2 failed: "right operand is not emitted" + Lean row `plainN(5,[],0)`). Survivors: none.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 49 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 132 corpus files byte-identical; DRT `pr`: check-step 80 `80-drt-pr ok` in the full run (0 divergences)
  - `pnpm check` (detached, in the worktree, tree 62b9f01d) → exit 0, `run-check: all steps passed`; ratchet `10797 tests, 0 unexpected failure(s), 3 known failure(s) still failing` (exactly the 3 `evaluate-decision.differential` KNOWN-FAILURE lines)
  - `node scripts/check-plan.mjs` → exit 0, `526 tasks valid` (2 warnings: both trackers stale on the branch, by design)
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `pnpm exec vitest run packages/translate` → exit 0, 87 files, 1006 passed; `pnpm exec vitest run tests/vitest-projects.test.ts` → 7 passed; `null-undef.test.ts` and `option-eq.test.ts` are inside that package run.
  - `git diff --stat main...HEAD` → 7 files, all in `touches` (after the amendment below); no tracker edits on the branch.
- Tree: 62b9f01d798e93c26fe70def088773ba32c081c3 (HEAD 4c587d0f before this handoff commit); base main b2b2a313.
- Baseline-only: yes (the full run passed; the only failing tests are the 3 known `evaluate-decision.differential` ones).
- Probes: M1–M4 above, all killed.
- Regenerated artifacts: unchanged (TSIR goldens and Lean corpus byte-identical; the digest is not an input of this change; no corpus function has a never-nullish left `??`, which is consistent with the corpus elaborating today).
- Flakes: none (load 4 to 45 during the full run).
- Evidence: this entry; commits 56f8a6b7 (failing test), 4c587d0f (fix).
- Deviations: (1) `touches` amended (PROTOCOL §6.3) by the plan commit b2b2a313 on `main`: `vitest.config.ts` (a new real-Lean test file must be in SPAWNING_TESTS, `tests/vitest-projects.test.ts`) and `packages/translate/test/expr.test.ts` (its `??` row pinned the ill-typed form over a `num` left). V8 on `vitest.config.ts` raised T-TRK-16, T-TRK-29 and T-BLT-21 (todo): the same plan commit adds T-FLOW-25 to their `depends_on`, the precedent of T-OUT-21 (ea687cb9). (2) The task's Why says the no-bindings form `TsLean.Logic.nullish (l) (fun () => r)` "elaborates for a non-option `l`": it does not (`TsLean/Logic.lean` has `Nullish` instances only for `Option α` and `TslValue`; `n ?? d` for `n: number` fails with `failed to synthesize Logic.Nullish JsNum`). The fix therefore covers both forms through the one T-BLT-34 path (Deliverable 1's "pure <l>", taken for any never-nullish left), which keeps the Goal ("No module with 0 refused that Lean rejects") and D-02 (the left type is read from `expr.l.type`). The `pureR` row pins it. T-BLT-34's "keep the verdict of `0 ?? d`": the literal `0 ?? d` is a TypeScript error (TS2869) and never reaches the translator; the verdicts of extracted shapes go from ill-typed `emitted` to well-typed `emitted`, no refusal is widened or narrowed. (3) A never-nullish left with a right operand the translator would refuse (a dead right) is now emitted, as the right is never emitted; sound, since `b` is unreachable.
- Open: a non-option left whose TSIR type is not decided never-nullish (a type parameter, `unknown`/`TslValue` aside) keeps the `match`/`Logic.nullish` paths; not probed here (out of scope).
- Next: reviewer: rebase on main (expect `vitest.config.ts` SPAWNING_TESTS to merge as a one-line append), re-run the test file, the two generators `--check`, the M1–M4 mutations, then `pnpm check` once; merge; regenerate both trackers; remove `../tsl-T-FLOW-25`.

### 2026-11-29T23:20Z · wf5-rev-T-FLOW-25 · review → done (approved)
- Did: independent review per PROTOCOL §9 of the branch at 58a0c9bc (base main b2b2a313, still main HEAD: no rebase needed, so R4 is a no-op; the task lists no regenerated artifact and both generators' `--check` are byte-identical).
- §9.1: the diff (7 files) is inside `touches` as amended by plan commit b2b2a313; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. One code change: the T-BLT-34 guard in `expr.ts` `case "logic"` drops `optionRight`, so any never-nullish left lowers to itself; the option-left `match` and `optionNullish` are untouched (Pitfall 1 respected; Pitfall 2 pinned by `plainN(5,[],0)` and the "right operand is not emitted" text row). No second path (Deliverable 1). Deviations judged: (1) touches amendment + V8 edges on T-TRK-16/T-TRK-29/T-BLT-21: correct, done on main under the plan process. (2) the Why's claim that `Logic.nullish` elaborates over a non-option left is wrong: reproduced, `lean/TsLean/Logic.lean` has `Nullish` instances only for `Option α` and `TslValue`, and restoring the pre-fix `expr.ts` (from 56f8a6b7) makes the new test fail 2/5 with `Type mismatch` (3 sites) and `Logic.Nullish JsNum ?m`; covering both forms is required by the Goal, accepted. (3) dead right operand never emitted: sound (ECMA-262 §13.13.2). (4) undecided left types (type parameters) out of scope: accepted as Open.
- Acceptance re-run (clean tree of the branch): `pnpm exec vitest run packages/translate/test/nullish-non-option-left.test.ts` → 5 passed; `gen-tsir-goldens --check` → 49 byte-identical; `gen-corpus-lean --check` → 132 byte-identical; `node scripts/check-plan.mjs` → exit 0, 526 tasks valid (2 stale-tracker warnings, by design on a branch); DRT `pr`: `80-drt-pr` ok in the full run.
- Mutations (mine, each against the new test file, restored after each): R1 guard skips `str` lefts → KILLED (2 failed); R2 the old `optionRight &&` guard → KILLED (2); R3 right operand's bindings emitted after the left → KILLED (2); R4 shortcut only for an option or `var` right → KILLED (2); T1 test row `bangL(undefined,[7],0)` loses `lean: "error"` → KILLED (1, the Lean run is a real model failure); T2 `castL` row's Node value 8 → 9 → KILLED (1, Node really runs). Survivors: none.
- Throwaway probes (real translator + `lake env lean`, deleted after): `n ?? s` (string right, result `number`), `n ?? xs[i]!` over `string[]`, a record left `p ?? q`, `xs[i]! ?? 0` (left with bindings: keeps its `getDM` assertion), an array left, a narrowed `a ?? xs[i]!` under `a !== undefined`, `(n ?? xs[i]!) + (n ?? 1)`, a `boolean` left: all emitted and the module elaborates with exit 0 (warnings only: unused parameters).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `pnpm exec vitest run packages/translate tests/vitest-projects.test.ts` → 88 files, 1013 passed.
- Full `pnpm check` (detached, worktree, tree of 58a0c9bc, load 2 to 10) → exit 1: 89 of 90 steps ok; vitest 317 files, 10797 tests, 4 failed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests plus `tests/test-tree-purity.test.ts` "identical before, inside and after a call" (its snapshot caught another concurrent test's transient `fixtures/.ts-lean-specs-*` directory: the known race filed as T-TRK-15, same flake recorded in the T-BLT-34 review). Re-run alone: 32 passed at load 6.92. Unrelated to this diff (translate only).
- Baseline-only: no (one known concurrency flake, T-TRK-15, re-run alone green per §11.10; otherwise baseline only).
- Next: merge from the primary checkout, regenerate both trackers, remove `../tsl-T-FLOW-25`.
