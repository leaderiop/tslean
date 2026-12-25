---
id: T-P6-156
title: "`const x: number | undefined = undefined` emits `let x := none`, whose type Lean cannot infer"
phase: P6
lane: translate
status: review
owner: wf152-impl-T-P6-156
claimed_at: 2026-12-25T00:06Z
size: S
priority: normal
depends_on: [T-P6-138]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/undefined-initialised-local.test.ts"
  - "packages/translate/test/fixtures/undefined-initialised-local/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-156 — a local initialised with a value that is only `undefined`

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf146-rev-T-P6-138`.

## Goal
A local declared at `T | undefined` (or `T | null`) and initialised with a value whose type is only the nil is emitted at its declared type.

## Why
Extracted and emitted with no refusal, rejected by Lean ("don't know how to synthesize implicit argument `α`", "failed to infer `let` declaration type"). Loud, never a wrong value:

```ts
export function a(): number | undefined { const x: number | undefined = undefined; return x }
export function b(ys: undefined[]): number | undefined { const y = ys[0]; const x: number | undefined = y; return x }
export function c(ys: undefined[]): number | undefined { const xs = [...ys]; const x: number | undefined = xs.pop(); return x }
```

The emission is `let x := none`, and every read of `x` is narrowed to `undefined` by the checker, so nothing fixes the type.

## Read first
- The `let` case of `emitStmts` in `packages/translate/src/expr.ts`, T-BLT-35 (the typed empty array local)

## Instructions
1. Record the failures red through the real compiler, for `undefined` and for `null`.
2. Ascribe the declared type to the initialiser, as T-BLT-35 does for an empty array.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/undefined-initialised-local.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A `let` that is assigned later and already elaborates.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T00:11Z · wf152-impl-T-P6-156 · in-progress → review
- Did: the `let` case of `emitStmt` (`packages/translate/src/stmt.ts`) ascribes the declared type when the emitted value is a bare nil (`none`, `TsLean.Nilable.undef`, `TsLean.Nilable.null`), in the form a `let` without an initialiser already has. New test and fixture (19 functions), provenance row, `SPAWNING_TESTS` entry.
- Red first: with `stmt.ts` reverted, Lean rejects 12 of the fixture's functions ("don't know how to synthesize implicit argument `α`", "failed to infer `let` declaration type"; for `loopState` an invalid match on the loop state), for `undefined` and for `null`.
- The task's three examples `a`, `b`, `c` were already accepted before this change: T-P6-133, merged after this task was filed, reads the local whole at `return x`, which fixes the type. They stay as rows (`returned`, `element`, `popped`). What still failed is a local whose reads are decided statically (`x === undefined`) or that only a loop carries.
- Acceptance:
  - `npx vitest run packages/translate/test/undefined-initialised-local.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, no file changed
  - mutants: below
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-156` → all inside its touches; `node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 12-fixture-types 13-idiom-freeze 60-typecheck-packages 70-front-hygiene 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers 74-corpus-lean` → exit 3 (its pass), every step ok.
- Affected tests: `npx vitest run --maxWorkers=4` over `mutation-stmt-*`, `mutation-expr*`, `mutation-emit-*`, `mutation-model-run-stmts`, `stmt`, `expr`, the local and nil tests of `packages/translate/test`, `tests/vitest-projects.test.ts` and `tests/check-plan.test.ts` → exit 0, 38 files, 1160 passed.
- Tree: d35dd6cf1f4900eb0568175586a6e9cc8c2726bf (commit 5cf2b486d, base baca9a77e, before this entry). The runs were made before the last rebase, which brought only `.plan` files.
- Baseline-only: yes for the runs above (no failure at all); no full check was run.
- Probes: 6 mutants, 6 killed by `undefined-initialised-local.test.ts`:
  - `none` removed from `BARE_NILS` → "every row", "the local carries its declared type"
  - `TsLean.Nilable.undef` removed → the same two
  - `TsLean.Nilable.null` removed → all three tests
  - never ascribed → all three tests
  - always ascribed → "the local carries its declared type" (the `present` row)
  - ascribed the initialiser's type → all three tests
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: 1. `touches` amended on `main` before the edit: +`packages/translate/src/stmt.ts`, where the `let` case is, and -`packages/translate/src/expr.ts`, which needed no change (the hub share is free again). 2. No package suite (§9.2, the reviewer's).
- Open: T-P6-163 filed: `const xs: (number | undefined)[] = [undefined]` and a local function returning only `undefined` fail in Lean for the same reason, the nil being inside the value.
- Next: `x ?? 3` on such a local stays a located refusal (`TSL-E512`, `undef → 3`), as before.
