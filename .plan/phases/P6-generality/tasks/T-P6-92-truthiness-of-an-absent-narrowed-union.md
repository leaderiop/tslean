---
id: T-P6-92
title: "The truthiness of an absent union value narrowed to one member: `if (x instanceof Date) …; if (!x) …` emits ill-typed Lean"
phase: P6
lane: translate
status: done
owner: wf134-impl-T-P6-92
claimed_at: 2026-12-23T05:04Z
size: S
priority: normal
depends_on: [T-P6-85]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/truthiness-of-narrowed-unions.test.ts"
  - "packages/translate/test/fixtures/truthiness-of-narrowed-unions/**"
  - "packages/translate/test/mutation-expr-s05.test.ts"
  - "packages/translate/test/mutation-expr-s08.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-92 — truthiness of an absent, narrowed union

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf132-impl-T-P6-85`, which met it in a helper of its own fixture and wrote the helper another way.

## Goal
A truthiness test of a `T | null | undefined` whose `T` is a union of primitive members (or with a `Date`), after the checker has narrowed `T` to one member, emits Lean that compiles and agrees with Node.

## Why
Measured on T-P6-85's branch (its translator is the one of `main`), extracted with no diagnostic and emitted with no refusal:

```ts
export function f(x?: string | Date | null): number {
  if (x instanceof Date) return x.getTime()
  if (!x) return 0
  return x.length
}
```

The test `!x` is emitted as `!(Option.any (fun present => !present.units.isEmpty) (Nilable.val? x))`: `present` has the declared sum type (`Sum_StringOrDate`), read as the narrowed member `string`, and Lean reports "Invalid field `units`". By reading the emitted text, `string | number | null` after `typeof x === "number"` has the same defect. Without the `null`/`undefined` the value is unwrapped first and the emission is right. The failure is loud (the module does not build), never a wrong value.

## Read first
- the truthiness emission of `packages/translate/src/expr.ts` (hub; search `fresh("present")`), T-P6-57, T-P6-56, T-P6-08

## Instructions
1. Record the failure red through the real compiler, for `option` and for `Nilable`.
2. Inside the `some` branch, narrow the payload to the member the test reads (as the direct case does) or test the truthiness of the whole declared union.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/truthiness-of-narrowed-unions.test.ts` → exit 0: Node-vs-Lean rows for `string | Date` and `string | number`, each with `null`, `undefined` and both; the empty string and `0` among them
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- New narrowings.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T05:51Z · wf134-impl-T-P6-92 · in-progress → review
- Did: a tested read of an option whose union the checker narrowed is tested as the option of the DECLARED union, one arm per member (`heldType` / `storedType` in `packages/translate/src/expr.ts`): a local, a module constant, a record field (also through `?.`), a tuple member, an array element. ToBoolean reads the value alone, so the answer is the narrowed read's, and the test stays pure. A tested `&&` / `||` with such an operand takes the existing condition form, because the form of its value does not elaborate.
- Did: the `some` binder of a `typeof` test of an option (`typeofTerm`) was a fixed `u`; it is a fresh name now, as the T-P2-116 rule asks. The new fixture is the first translator fixture to emit it, and the `name-capture.test.ts` validator rejected it. No capture was possible, and no corpus file changes.
- Red first: with `expr.ts` of `main`, the new test fails, 2 of its then 3 tests, in the real compiler: `Invalid field \`units\`` over `Option` and `TsLean.Nilable` alike, `Type mismatch` and `Missing cases` for the number, boolean and sub-union rows.
- Acceptance:
  - `npx vitest run packages/translate/test/truthiness-of-narrowed-unions.test.ts` → exit 0, 4 passed (every row is Node vs Lean; `string | Date` and `string | number`, each with `null`, `undefined` and both; `""`, `0`, `NaN`, `false`, the invalid `Date`)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: 17 of 17 killed (below)
  - `npx vitest run packages/translate` → exit 0, 217 files, 3382 passed. An earlier run had one failure, the `name-capture` one above, fixed. After the green run only the `SPAWNING_TESTS` entry and a rebase over plan-only commits followed.
  - `pnpm check` exits 0 → deferred to §9 step 5 (`TSL_CHECK_PROFILE=ci pnpm check`). baseline-only: not measured, no full check was run.
- Gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-92` (8 paths, all inside), `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh → exit 0 each. `npx vitest run tests/vitest-projects.test.ts` → exit 0, 7 passed (the new test is in `SPAWNING_TESTS`).
- Implementer mutations → killing test. "rows" is the Node-vs-Lean test, "text" the emitted-form test, "alias" the alias test, all in `truthiness-of-narrowed-unions.test.ts`:
  - M1 test at the read's own type → rows, text, alias; M2 value form kept for a tested `&&` / `||` → rows, text
  - M3 stored option not unwrapped → rows, text, alias; M4 a place that is no option ignored → rows; M5 nils of the declared option instead of the read's → rows
  - M6 no `typeofNarrowing` guard → text (a first run survived; the `plainOr` assertion was added for it); M16 alias of the place not followed → alias (a first run survived; the alias test was added for it)
  - M7 no local → rows, text, alias; M8 no field, M9 field not through the chain, M10 no tuple member, M11 no element, M12 element not through the chain → rows
  - M13 left operand only, M14 right operand only → rows, text; M15 no nested operands → rows
  - M17 fixed `u` binder again → `mutation-expr-s05.test.ts`, `mutation-expr-s08.test.ts`
  - Not mutated: the literal-index test and the `k !== "index"` return of `storedType`. They narrow the type for the compiler; a tuple read at a computed index is refused before.
- hub packages/translate/src/expr.ts: clean (no co-holder on `main` at the handoff).
- Deviations: `touches` amended on `main` (+`mutation-expr-s05.test.ts`, +`mutation-expr-s08.test.ts`: one pinned string each, the `u` binder). `string | number | null | undefined` is narrowed in the fixture by `x !== null && x !== undefined && typeof x === …`, because `typeof` over `T | null | undefined` is refused TSL-E500 on `main` already.
- Open: the VALUE of such a read (`return x`, `x || d`, `x ?? d`, `x?.length`) is still ill-typed, measured and filed as T-P6-97. The `Array.isArray` test of an option (`unionIsArrayTerm`) keeps a fixed `u` binder: no fixture emits it, and no capture is possible.

### 2026-12-23T06:06Z · wf134-rev-T-P6-92 · review: approved (train)
- Diff: read against Goal, Instructions and Out of scope; no tracker edit on the branch; `node scripts/check-plan.mjs --touches-diff T-P6-92` → exit 0, 8 paths inside. The deviations are accepted: the two pinned strings were amended on `main` before the edit, the `u` binder change is needed by the new fixture, and T-P6-97 (the value reads) is outside this Goal and fails loudly.
- Acceptance, re-run:
  - `npx vitest run packages/translate` → exit 0, 217 files, 3382 passed (it includes `truthiness-of-narrowed-unions.test.ts`, 4 tests)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check` → not run, left to the train's full gate (§9.1)
- Probes: a throwaway fixture of 23 functions, Node vs Lean through the real compiler (reassigned and initialiser-narrowed locals, `!!x`, a closure, a loop variable, destructuring, a default, literal members, two-level and aliased chains, an aliased row, fallible right operands, nested `!`). 21 agree with Node in every row. Of these, 13 were also run on the `expr.ts` of `main`: all but the un-narrowed control failed to compile. The rest:
  - `indexVar` (an index over `(T | null)[]`) is refused TSL-E500, and so were the two `?.` chain functions while their field held a `null` (with `undefined` they agree): both refusals are out of this diff
  - a class `Box` in the same file is refused TSL-E121
  - `triple`, a second `typeof` test of an already narrowed union, is ill-typed, on `main` too; loud, not a truthiness test. Added to T-P6-97 on `main` (a41ddee0a).
- Mutations, independent, hand-applied: 13 of 13 killed by `truthiness-of-narrowed-unions.test.ts` or `mutation-expr-s08.test.ts`. Implementation (10): `typeofNarrowing` arguments swapped; the value-form guard inverted, and always off; tuple member 0; locals without constants; both operands required; the tuple guard inverted; `none: "both"` forced; the read's own type; the `typeof` nil tags swapped. New test (3): the guard's comparison inverted; a wrong `NaN` term; a wrong empty-string term.
- Pre-merge gate, on 13da9602d (the later rebase onto a41ddee0a brings one plan-only commit), each → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`; steps 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh; `npx vitest run packages/tsir` (2126 passed); the train-bounce guards (`vitest-projects`, `mutation-scope`, `t-p5-08-adapter-boundary`, `adapter-effect`: 78 passed; the others ran in the two package suites).
- R4: no regenerated artifact listed, none stale. hub packages/translate/src/expr.ts: clean (T-P6-89, T-P6-90 and T-P6-93 do not change it). baseline-only: not measured, no full check was run.

train: ready

### 2026-12-23T09:20Z · wf134-train-1 · review → done (merge train, §9.1)
- full gate: train wf134-train-1, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; vitest 641 of 642 files, 17973 passed, 3 failed: the 3 known `evaluate-decision.differential` tests (baseline-only: yes). It skips check-step 68 and the 6 Stryker-starting test files (§14).
- Train: T-P6-92, then T-P6-90, stacked on `main` a139f4fb5 with no conflict; the gate ran on the top of the stack, 2115d3dca. `main` had not moved when it ended. Only the handoff commits follow it.
- R4 on the top of the stack: `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0; nothing to regenerate.
