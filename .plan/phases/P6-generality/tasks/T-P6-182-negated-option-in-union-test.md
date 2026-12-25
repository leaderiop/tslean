---
id: T-P6-182
title: "A tested `||` chain over a union of primitive members whose right operand negates an option does not elaborate"
phase: P6
lane: translate
status: done
owner: wf162-impl-T-P6-182
claimed_at: 2026-12-25T04:04Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/negated-option-in-union-test.test.ts"
  - "packages/translate/test/fixtures/negated-option-in-union-test/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/nullish-binder.test.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "packages/translate/test/truthiness-of-narrowed-unions.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-182 — the test of a union value with an `Option.any` in it is a `Bool`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-rev-T-P6-172`.

## Goal
The function below elaborates.

## Why
It is emitted, and Lean rejects it: `failed to synthesize instance of type class Decidable (match (if … then or_l_8 else .boolean !Option.any …) with …)`. Loud, never a wrong value. Measured with the real compiler on main 25b4b56aa's translator (T-P6-172 does not change the emission):

```ts
type Text = string | number | boolean
export function f(s: string, i: Text, b: string | null): number { if ((s || i) || !b) return 1; return 0 }
```

With `b: boolean` as the last operand, or with `&&` in place of the last `||`, the same function elaborates. The value of the `||` chain is pure, so `conditionOf` (`packages/translate/src/expr.ts`) leaves its `match` without the `: Bool` ascription it gives a bound one (T-P6-61), and here Lean elaborates the `match` against `Prop` first.

## Read first
- `conditionOf`, `testDoc` and `valueLogic` in `packages/translate/src/expr.ts`; T-P6-50, T-P6-61, T-P6-64

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/negated-option-in-union-test.test.ts` → exit 0, against the real Lean compiler: the function above and its `&&`, `!(…)`, `? :` and `undefined` variants elaborate and give Node's values
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- Values with no single Lean carrier (`TSL-E500`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T04:27Z · wf162-impl-T-P6-182 · in-progress → review
- Did: `packages/translate/src/expr.ts` `optionTest`: the binder of an option's truthiness test carries its type (`fun (present_N : T) => …`) when the test reads it. Cause: with an untyped binder Lean postpones the body (`present_N.units`, `match present_N`) and every term around it, so the `match` testing the whole value met the `Prop` of its `if` first. The cause is not the `||`: `if (i ? j : !b)` and `const c = s || i || !b; if (c)` failed the same way, and an ascription in `conditionOf` or on the `||` value leaves some of them broken (tried). A constant test (`=> true`, a record) keeps its untyped binder: it is also read over a value Lean holds at a wider type (mutant M2 breaks it). New test, fixture, provenance row, `SPAWNING_TESTS` entry; pinned text updated in 7 test files; `lean/TsLean/Examples/EmittedLoops.lean` regenerated (only that binder changes, 4 functions' tests).
- Acceptance:
  - `npx vitest run packages/translate/test/negated-option-in-union-test.test.ts` → exit 0, 4 tests: 22 functions with Node-checked `#guard` rows (`f`, `&&`, `!(…)`, `? :`, `undefined`, `null | undefined`, number, loop, `else if`, `const`, conditional), 2 more elaborated only (record, `Date`), and a control
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2), box left open
- Cheap gates, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-182` (15 paths, all inside); `gen-loop-examples.mjs --check`; `gen-lean-tokens.mjs --check`; `node scripts/check-lean-axioms.mjs TsLean`; `node scripts/drt-mutation.mjs --check-fresh`; `run-check.mjs --step` (with `TSL_PARTIAL_OK=1`) 52, 53, 74, 75, 76 and the static steps 10 11 12 13 60 70 82 83 84 85
- Tests: 10 affected files on the rebased tree → exit 0, 169 tests; before the rebase, 45 option/union/nil/truthiness/logic/date files of `packages/translate/test` → exit 0, 206 tests. No whole package suite (§9.2: the reviewer's).
- Tree: `78b8f199bda7e111d9ec219f4d81d3c41ff4af54` before this entry; base `0f489ca1e`
- Baseline-only: not measured (no full check, §9.2)
- Probes: 7 mutants, 7 killed, by the new test file ("binder" = its text test, "rows" = its Node/Lean test):
  - M1 binder never typed → binder, rows, control; M2 always typed → binder, rows
  - M3 optional left operand typed at its own payload, not the result → rows; M4 landed option typed as the option, not its payload → binder (it survived the first version of the test, because Lean coerces the pattern; the assertion was added; `mutation-expr-s03` and `truthiness` kill it too)
  - M5 one-nil option typed as itself → binder, rows, control; M6 the same for both nils → binder, rows; M7 `instanceof Date` typed as the option → rows
- Regenerated artifacts: corpus and digest inputs unchanged; the loop examples changed as above
- hub packages/translate/src/expr.ts: clean (shared 1/2, no co-holder). `git merge-tree` against `tsl/T-P6-172-narrowed-constant` conflicts only in the append-only `fixtures/README.md` (keep both rows)
- Flakes: none (1-minute load 60 to 82)
- Evidence: the commits of `tsl/T-P6-182-negated-option`
- Deviations: 1. `touches` amended twice on `main` (7 test files; `EmittedLoops.lean`). The generator wrote `EmittedLoops.lean` once before its amendment, to see the drift; it was restored, then regenerated after it. 2. The task blamed `conditionOf`; the fix is in `optionTest`, the cause.
- Open: none
- Next: the reviewer runs the `packages/translate` suite once. A task that emits an option's truthiness test pins `(present_N : T)` from now on (T-P6-184 is next to it).

### 2026-12-25T04:49Z · wf162-rev-T-P6-182 · review → done
- Verdict: approved (§9.2). Diff against the task, `touches` and tracker diff: clean. The deviations hold: the cause reproduces outside `conditionOf` (`if (i ? j : !b)` fails on main's `expr.ts`, passes here).
- Reviewer rows added (test gaps, no code change): `nilableLeft` (`b || 5`, `b: number | null | undefined`, 5 Node rows and its binder's text) and the binder's text of `dateOption` (`instanceof Date`).
- Mutations, 7 run on the new test file, no survivor:
  - `includes(payload)` inverted; typed only when the test is a `match` → binder text, rows; landed option typed as the result's option → binder text
  - a `boolean` payload left untyped → `truthiness`, `mutation-expr-s03`, `s06`, `s07` (not the new file)
  - `a || b` at the landed type, not the result's; `instanceof Date` untyped → survived all the files run, killed by the two rows added
  - `instanceof Date` always typed: equivalent (`fun (_ : T) => true`, Lean accepts it)
- Probe: 37 functions (typeof, literal and `Date` narrowings, enums, aliases, bigints, arrays, loops, map and element reads) elaborated with main's `expr.ts` and this one: nothing Lean accepted before is rejected now. `i || !o?.a` fails on both (`Option.map (fun o => …)`, the same cause): filed as T-P6-187.
- Pre-merge gate, rebased tree on bb79463bb:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3988 tests in 265 files (record 66a46485f261d6f2)
  - source guards and the wave's 8 named files → exit 0, 571 tests; static steps of §9.2 rule 3 → exit 3 (their pass)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-182`, `gen-corpus-lean`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-tokens` (all `--check`), `drt-mutation --check-fresh`, `check-lean-axioms TsLean`, check-steps 52 53 74 75 76 → exit 0 each
- Main moved (T-P6-176: `convert.ts`, `fixtures/README.md`): rebased, both README rows kept; typecheck, touches, corpus, loop examples, `--check-fresh` and static steps again, and 71 test files (its tests, this task's, option, map, union, convert, nil, guards) → green, 890 tests.
- R4: corpus and goldens unchanged, so the digest is too. Flakes: none.
- Baseline-only: not measured (no full check, §9.2). `pnpm check`: deferred to the sentinel (§9.2).

### 2026-12-25T04:49Z · wf162-rev-T-P6-182 · correction to the entry above
- The probe had 37 functions, of which 5 are refused (front or translator) and never reached Lean, and one (`xs.filter`) fails on both sides for an external the harness lacks: 31 were compared.
