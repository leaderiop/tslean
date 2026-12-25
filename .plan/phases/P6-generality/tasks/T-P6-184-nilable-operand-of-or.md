---
id: T-P6-184
title: "`a || b` with a `T | null | undefined` operand is emitted, and Lean rejects the function"
phase: P6
lane: translate
status: done
owner: wf163-impl-T-P6-184
claimed_at: 2026-12-25T05:47Z
size: S
priority: normal
depends_on: [T-P6-182]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/fixtures/nilable-operand-of-or/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-184 — an `||` / `&&` beside a value that may be `null` and `undefined`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-impl-T-P6-172`.

## Goal
Each function below elaborates, or is a located refusal.

## Why
Each is emitted, and the real compiler rejects it (measured on T-P6-172's branch, which does not change the emission). Loud, never a wrong value:

```ts
type A = { readonly k: "a"; readonly n: number }
export function f1(s: string, q: number | null | undefined): number { if (s || q) return 1; return 0 }      // `.string`: expected type not determined
export function f3(m: number, q: number | null | undefined): number | null | undefined { return m || q }
export function f5(s: string, q: string | null | undefined): number { if (s || q) return 1; return 0 }
export function f6(m: number, q: A | null | undefined): number { if (m || q) return 1; return 0 }
export function f7(q: A | null | undefined, a: number | undefined): number { if (q || a) return 1; return 0 }
export function f8(n: boolean, q: A | null | undefined): number { if (n && q) return 1; return 0 }
```

Two causes, inferred from the code. (1) With the option on the right, the result is a `TsLean.Nilable` and the left operand lands in it as `.val`; `landedTest` (`packages/translate/src/expr.ts`) tests that binding with `Option.any`, as if it were an `Option`. (2) With it on the left (`f7`), `nilableLogic` reads the left through `val?` at its own payload, which is not the result's when the result is a wider union.
`if (a || q)` with `a: number | undefined`, and `if (q || a)` with both over `number`, elaborate.

## Read first
- `landedTest`, `valueLogic`, `nilableLogic` and `conditionOf` in `packages/translate/src/expr.ts`; `Run.logicLands` in `packages/translate/src/model-run.ts`, which mirrors them for constants (T-P6-172); T-P6-56

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/nilable-operand-of-or.test.ts` → exit 0, against the real Lean compiler: each function above elaborates and gives Node's values for a present, a falsy, a `null` and an `undefined` operand, or is refused `TSL-E500`
- [x] `npx vitest run packages/translate/test/narrowed-constant.test.ts` → exit 0 (`Run.logicLands` follows a changed rule)
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- An `||` whose value is `T | null | undefined` and whose left operand may be both nils (`TSL-E500`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T06:12Z · wf163-impl-T-P6-184 · in-progress → review
- Did, in `packages/translate/src/expr.ts`:
  - `landedTest`: a left operand that lands in a `T | null | undefined` result is tested through `TsLean.Nilable.val?` (f1, f3, f5, f6, f8).
  - `nilableLogic`: the payload of the left operand is converted to the payload of an optional result, not kept at its own (f7). The same error in `q ?? a` is fixed with it.
  - **Wrong value fixed, not named by the task:** on `main`, `q || 5` with `q: 0 | null | undefined` answers 0 for `q = 0`, Node 5. `nilableLogic` tested the left value at the result's type, `5`, always truthy. New `kindTruthiness` tests a literal as its kind, in a union of primitive members too.
  - `memberTest`: the `match` over a union's members, moved out of `landedTest` to be shared; its text is unchanged.
  - `Run.logicLands` (`model-run.ts`) needs no change: which left operands land is unchanged.
  - New test, fixture, provenance row and `SPAWNING_TESTS` entry.
- Acceptance:
  - `npx vitest run packages/translate/test/nilable-operand-of-or.test.ts` → exit 0, 3 tests: 31 functions with Node-checked `#guard` rows, 2 elaborated only (an array, a `Date`), 1 refused `TSL-E500` (a `RegExp`), and a control
  - `npx vitest run packages/translate/test/narrowed-constant.test.ts` → exit 0
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - mutants: see Probes
  - `pnpm check`: deferred to the sentinel (§9.2), box left open
- Cheap gates, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-184`; `gen-loop-examples`, `gen-tsir-goldens`, `gen-lean-tokens` (`--check`); `drt-mutation --check-fresh`; `check-lean-axioms TsLean`; check-steps 74 and 75 (`TSL_PARTIAL_OK=1`). Static steps 10 11 12 13 60 70 82 83 84 85 → exit 3, their pass.
- Tests on the rebased tree: 85 files (option, nil, union, logic, truthiness, narrowing, flow, `mutation-expr-s*`, guards) → exit 0, 766 tests. After it only the refusal row was added; the task's test, `narrowed-constant` and `vitest-projects` again → exit 0, 12 tests. No whole package suite (§9.2: the reviewer's).
- Tree: `161d641aeb52ebd0d695691aaabb6acf09aa8e6d` before this entry; base `d97cb97a0`
- Baseline-only: not measured (no full check, §9.2)
- Probes: 11 mutants, 11 killed by the new test file ("rows" = its Node/Lean test, "control", "emitted" = the status test):
  - M1 `Nilable` landing read as an `Option` → rows; M2 one-nil landing read through `val?` → rows (it survived the first version; `oneNil` was added)
  - M3 payload kept at the operand's own type → rows; M4 `leftTest` ignored → rows, control
  - M5 no literal widened → rows, control; M6 members of a union not widened → rows; M7 union not taken apart → rows; M8 number literal as a boolean → rows, control; M10 string literal as a boolean → rows
  - M9 `memberTest` given the result's member, not the operand's own type (`landedTest`) → rows
  - M11 a payload with no truthiness test answered `true`, not refused → emitted
  - `memberTest`'s own `undefined` is moved code, not mutated
- Comparison with `main`'s `expr.ts` on 22 throwaway functions (records, tagged unions, arrays, `Date`, bigint, enums, booleans): 10 that Lean rejected now elaborate, none that it accepted is rejected.
- Regenerated artifacts: unchanged
- hub packages/translate/src/expr.ts: clean (shared 2/2 with T-P6-191, whose branch had no commit yet)
- Flakes: none (1-minute load about 72)
- Evidence: the commits of `tsl/T-P6-184-nilable-operand`
- Deviations: none
- Open: `q || a` with `q: false | null | undefined` and a number (or `"" | 0 | null | undefined` and a boolean) is refused `TSL-E512`, on `main` too: located, no wrong value.
- Next: the reviewer runs the `packages/translate` suite once. T-P6-191 edits the same hub.

### 2026-12-25T06:34Z · wf163-rev-T-P6-184 · review → done
- Verdict: approved, merged under §9.2 (merge first, check after).
- Diff: inside `touches` and the `SPAWNING_TESTS` hunk; no tracker edit. The `q || 5` wrong-value fix is accepted: same function, inside the touches, and the `zeroLeft` rows pin it.
- Acceptance, re-run: `npx vitest run packages/translate/test/nilable-operand-of-or.test.ts packages/translate/test/narrowed-constant.test.ts` → exit 0; `gen-corpus-lean --check` → exit 0.
- Rows added by the reviewer: `falseLeft` (`q: false | null | undefined`) and `flagLeft` (`q: boolean | null | undefined` beside 5). They kill a survivor: a boolean literal tested as a number in `kindTruthiness`.
- Mutants, 9: 7 killed (6 at once, the boolean one by the new rows). Two survive:
  - `kindTruthiness` without `declResolver`: equivalent as far as probed, the checker erases an alias of a literal type (rows with `type Zero = 0` did not kill it).
  - `memberTest` skipping a member with no test: moved code; no such member was found (a `RegExp` in a union is refused `TSL-E103` before).
- Probes: 66 throwaway functions, compared with `main`'s `expr.ts`; 548 `#guard` rows against Node for the scalar ones, Lean exit 0. No wrong value, and none that `main` elaborated is lost. Two that `main` emitted ill-typed are now refused `TSL-E512`: `q || a` with `q: 0 | null | undefined` beside a string, and with `q: 0 | "" | "a" | null | undefined` beside `"b" | undefined`.
- Pre-merge gate on the tree rebased onto `5c89d7143`:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4026 passed, 275 files (record 38f51652753f9cb0)
  - source guards → exit 0, 259 passed; the eight named files (`tests/vitest-projects.test.ts` … `packages/front/test/adapter-effect.test.ts`) → exit 0, 312 passed
  - static steps 10 11 12 13 60 70 82 83 84 85 → exit 3 (their pass); check-steps 74, 75 → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-184`, `gen-loop-examples --check`, `gen-tsir-goldens --check`, `drt-mutation --check-fresh` → each exit 0
- R4: no regenerated artifact changes.
- Baseline-only: not measured (no full check, §9.2). Flakes: none.
- `pnpm check`: deferred to the sentinel (§9.2).
- hub packages/translate/src/expr.ts: clean (T-P6-191; only the append-only `fixtures/README.md` conflicts, keep both rows).
