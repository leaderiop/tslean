---
id: T-P6-156
title: "`const x: number | undefined = undefined` emits `let x := none`, whose type Lean cannot infer"
phase: P6
lane: translate
status: done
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
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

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

### 2026-12-25T00:30Z · wf152-rev-T-P6-156 · review → done (approved, merged under §9.2)
- Diff read against Goal, Out of scope and touches: no tracker edit, `--touches-diff` clean. The touches amendment, the `SPAWNING_TESTS` entry and T-P6-163 are justified (T-P6-163's failure is a nil inside the value).
- Acceptance re-run: `npx vitest run packages/translate/test/undefined-initialised-local.test.ts` with `TSL_LEAN_PROBE_CACHE=off` → exit 0, 3 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
- Rows added by the reviewer: `atMostOne` and `initialiserThrows` (the call that gives the nil still runs and may throw). They kill "the bindings are dropped when the type is ascribed", which survived the implementer's rows.
- Mutants of the reviewer: ascription inverted; `mut` dropped under an ascription; only `none` in `BARE_NILS`; only immutable locals ascribed; bindings dropped when ascribed (by the new row): 5 of 5 killed by the task's test. Bindings always dropped survived it before the new row and was not re-run after; the new row covers its ascribed case.
- Probes through the real compiler (25 functions, removed after the run): union, map, set, tuple and array payloads, shadowing, two declarators, `try`, `switch`, loop write, a parameter named `none`, a cast, a call, a field, a popped element: accepted. One gap, text unchanged by this task: `const x: number | null | undefined = v > 1 ? undefined : null; return x === undefined` is rejected by Lean (loud); the nils are inside the conditional, so it is added to T-P6-163.
- Pre-merge gate on the rebased tree: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-loop-examples --check` → exit 0; the static steps of §9.2 rule 3 → exit 3 (their pass); `74-corpus-lean 75-lake-corpus` → ok; the 8 cross-package test files → 312 passed; `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3804 passed in 251 files, record 705861c9178dc93d. Main then moved by `.plan` commits only.
- R4: no regenerated artifact listed or changed. Flakes: none. Baseline-only: yes (no failure at all); full check: none, deferred to the sentinel (§9.2).

### 2026-12-25T00:37Z · wf152-rev-T-P6-156 · done → done (correction of the entry above)
- "Main then moved by `.plan` commits only" is wrong: T-P6-148 (`packages/front/src`) was merged before the last rebase as well, and the merge was made without the re-run §9 step 3 asks for. The re-run was made after the merge, on e6d7cff76: the task's test, the tests T-P6-148 names and `tests/vitest-projects.test.ts` → 119 passed; `gen-tsir-goldens`, `gen-corpus-lean` and `gen-loop-examples --check` → exit 0; the static steps → exit 3 (their pass); `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3804 passed, record b05d1c56359e9eca.
- The probe count above is 28 functions, not 25: 5 are refused at extraction, 22 are accepted by Lean, 1 is the gap added to T-P6-163.
