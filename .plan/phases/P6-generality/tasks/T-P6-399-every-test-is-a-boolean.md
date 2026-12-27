---
id: T-P6-399
title: "A test that is not a boolean is emitted raw in a conditional spread (`...(x.o ? { b: x.o } : {})`), and Lean rejects the module"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: 2026-12-27T03:12Z
size: S
priority: normal
depends_on: [T-P6-274]
human_gate: null
touches:
  - "packages/translate/test/print.test.ts"
  - "packages/translate/test/mutation-names-leandoc.test.ts"
  - "packages/translate/test/mutation-emit-print.test.ts"
  - "packages/translate/src/model-run/expr/spread-merge.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/src/leandoc.ts"
  - "packages/translate/src/emission.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/expr/truthiness.ts"
  - "packages/translate/src/expr/conditions.ts"
  - "packages/translate/src/expr/cond.ts"
  - "packages/translate/src/expr/logic.ts"
  - "packages/translate/src/expr/not.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/test/every-test-is-a-boolean.test.ts"
  - "packages/translate/test/fixtures/every-test-is-a-boolean/**"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-399 — every test of the language is a boolean in Lean

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O6, from the finding of the review of T-P6-274. Loud (the module does not elaborate), never a wrong value.

## Goal
Whatever TypeScript tests (`if`, `? :`, `&&`, `||`, `!`, a loop, a conditional spread), Lean is given the `Bool` that ECMA-262 ToBoolean says, and the translator cannot emit the value itself as a test.

## Why
```ts
interface X { readonly o?: number }
interface Y { readonly a: number; readonly b?: number }
export function f(x: X): Y { return { a: 0, ...(x.o ? { b: x.o } : {}) } } // emitted: `if x.o then …`
```
Lean stops with `Option JsNum` where a `Prop` is expected, and the whole module is lost. `emitSpreadMerge` emits the test as a value (`ctx.emit.expr(source.test)`), where every other test goes through `emitTest`. Nothing in the types of the code tells the two apart.

## Read first
- `packages/translate/src/expr/truthiness.ts`, `expr/conditions.ts`: `truthiness`, `testDoc`, `emitTest`
- `packages/translate/src/expr/spread-merge.ts`: the two readers of `source.test`

## Instructions
1. Red first in real Lean, with a table: each place of a test against each kind of value (number, string, optional, null, boolean or absent, union, object, list, enum, literal types).
2. A test has a type of its own in the code, which only ToBoolean makes; what writes an `if` takes nothing else.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/every-test-is-a-boolean.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each place and each kind of value
- [x] a value given to an `if` without ToBoolean does not type-check (`pnpm typecheck:packages`)
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2), not run

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T03:12Z · obj-O6 · filed and claimed
- `expr/spread-merge.ts` is shared with obj-O5 (T-P6-341): there the fields a spread gives (`mergeTerm`, `always`, `gives`, `plain`), here only the test of a conditional (`emitFrom`, `emitted`, the type `Conditional`).

### 2026-12-27T10:19Z · obj-O6 · claimed → review
- **Rule:** an `if` takes a `LeanTest` (`leandoc.ts`), a type of its own that a term does not have. `emitTest` / `testDoc` make it from a value by ToBoolean; `decided` makes it from a term known to be a `Bool` or a comparison, and a test lists the six files that may call it. `leanIf`, `conditionalBinding` and the new `ifThen` (every `if` written as text) take nothing else, so the raw value of `emitSpreadMerge` no longer type-checks. A test reads the text of the sources for an `if` written another way.
- **Two causes, both accepted and then rejected by Lean:**
  1. The test of a conditional spread was emitted as a value (`if x.o then`), in both forms of the literal. `...(a && b ? …)` over two kinds was also refused TSL-E500 for want of one Lean type of the *value*, though only its truth is read.
  2. New: an `if` in a binding that does not say its type, with a *number* as its test: `const o = x ? { a: f(1) } : { a: f(2) }` where `f` may throw. Lean puts such an `if` off, then reads the bare `match` of the truth of a number as a `Prop` (`failed to synthesize Decidable (match x with …)`). `conditionalBinding` now writes `: Bool` on a bare `match`, only where the binding says no type.
- **Table** (generated, not committed): 49 places × 37 kinds of value, up to 6 values each. Lean rejected 287 functions before (at least: the count missed errors with a code, which cause 2 gives); now none. 4,166 rows are run in Node and in Lean: 0 differ, 278 cannot be decided (an opaque external in the way: `some`, `filter` with a raw value). 78 of the refused functions are now emitted or no longer lost with one that is. The same table with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` off: 4,165 rows, 0 rejected, 0 differ. Six files of mixed programs (119 functions): 0 rejected.
- **Acceptance:**
  - `npx vitest run packages/translate/test/every-test-is-a-boolean.test.ts` → exit 0, 4 passed; with the sources of main 4 failed. 95 rows on Node against real Lean.
  - `npx tsc -p packages/tsconfig.json` (`typecheck:packages`) → exit 0; three `@ts-expect-error` lines hold that a raw term is no test.
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical. `gen-loop-examples.mjs --check`, `record-tsir.mjs --check` (405), `check-front-hygiene.mjs` → exit 0.
  - 52 files around the change (`mutation-expr*`, `mutation-emit*`, `mutation-names*`, `mutation-stmt*`, `truthiness*`, `print`, `model-run*`, `loops*`, …) → 1450 passed. All guards, `import-layers-translate`, `vitest-projects`, `spread-calls`, `test-tree-purity`, `unsound-programs-open-tasks` → 345 passed. The other readers of the sources, `false-theorems`, `unsound-programs`, `accepted-then-rejected` → 324 passed. The static check-steps of §9.2 except 10 → ok.
- **Outputs:** compare-outputs: 0 of 617 programs changed (outcome 0, TSIR 0, Lean 0); 1 new, 0 gone; 1 with an error thrown on both sides; 2c5ee0f3d → worktree.
- **Mutants** (by hand, each killed by `every-test-is-a-boolean`, but the seventh by `concatenation-of-many-parts`): raw test in `emitFrom`; raw test in `emitConditionals`; no ascription; ascription also where the binding says its type; ascription of every test; `held` dropped in the reference run; wrong operand type in `flatChain`; wrong type of the left and of the right operand of a boolean `&&`; the `!` of a loop test dropped.
- **Reference run:** the test of a conditional spread is read where it is held, as the test of `? :` is (`FROM_CLAIM` of the fixture).
- **Deviations:** `spreadMerge` in `expr/spread-merge.ts` is shared with T-P6-341; only the two lines of the test, the type of `Conditional.test` and the two calls of `conditionalBinding` changed. The three tests that build an `if` by hand now say `decided(…)`; what they expect is unchanged. A string enum is not in the fixture (its member is refused TSL-E213 as a value there); its places were elaborated in the table. No whole suite and no `pnpm check` (§9.2).

### 2026-12-27T11:22Z · obj-O6-rev-1 · review → done
- Did: independent review; approved and merged. Two repairs in the test file, none in the code of the translator.
- **Can a raw value reach a test?** Not past the type without a cast. The calls of `decided` were read one by one: a value whose type is a boolean (`truthiness.ts`, `str-concat.ts`), a truth term of `truthiness`, `&&` / `||` / `!` over tests, a term with `: Bool` written on it, the `or` of the strict comparisons of a `switch`, and the name an `if` over booleans is bound to. Each is a `Bool`. The source test could be got past in three ways; repair 1.
- Repairs:
  1. The source test now also sees `if (${…})`, `"if " + …`, `decided` imported under another name or through a namespace, and `as any` / `as never` / `as TestEmission`.
  2. A row that throws in Node must throw in Lean (`.error (.thrown _)`); a failure of the model passed for one.
- **ToBoolean and the late types, my own programs** (not committed): 46 functions that run on 0 to 9, and 8 calls with a string enum, an optional one and a `bigint` as parameters. 464 of 468 rows agree with Node, and the other four are the false cast below; on 2c5ee0f3d Lean rejects at least 16 of these functions, and the translator refuses 3 more. In them: `NaN`, `-0`, `0.5`, `""`, `"0"`, `"false"`, empty lists, maps, sets and functions, each optional; null apart from undefined; unions of kinds and of records; narrowing after the test; a throw at each place of a test in turn; loops, `continue`, `try`/`catch`/`finally`, async, generics, methods, recursion, patterns, a ladder of nine; six spreads with tests that throw. The only difference is a false cast (`(u as number)` of a text): a failure of the model, no other answer.
- **The rows no one could decide:** the external members (`some`, `every`, `find`, `filter`) are opaque, and only their result is missing; the callback gets the value as it is. With those members defined in Lean by hand, 60 of 60 rows agree with Node.
- **The reference run:** it reads the test as `? :` and `!` read theirs, with its own ToBoolean on its own values, and shares no code with the emission for it. The other branch taken there turns `model-run-forms` red.
- Mutants of my own, 15 in the code, all killed: `NaN` truthy, `""` truthy, the nil test alone, the arms of a union always true, the branches of the stopped `&&` / `||`, no ascription of the left test, no ascription of `let _`, the declared type and not the held one, the raw test in the first form, the lines of a test dropped in either form, the branches of the second form exchanged, the test of a `&&` value negated, the falsy part always true, the other branch in the reference run. Four were killed by other tests than this task's (`many-conditional-spreads`, `model-run-forms`, `field-added-by-predicate`, `mixed-logical-condition`). Four plants in the sources, each red.
- Gate, on the branch rebased onto 5dafb8cc3 (the suite on 51a17e56d; what `main` gained since is in the tests of `packages/front` alone):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 348 files, 4,899 passed
  - the static steps of §9.2 rule 3 → exit 3 (its pass)
  - `node scripts/compare-outputs.mjs --package translate`, alone → 0 of 617 programs changed (outcome 0, TSIR 0, Lean 0); 1 new, 0 gone; on deaa481a8, and no source of a package has changed since
  - all guards, the layer test, the adapter boundary, `vitest-projects`, `spread-calls`, `suite-record`, `mutation-scope`, `front-hygiene` → exit 0, 1,035 passed
  - `scale-bound`, `pipeline`, `module-isolation`, `claims` and `report` of `packages/cli` → exit 0, 311 passed (311); the report digest of `verify.test.ts` → exit 0
  - `record-tsir.mjs --check` → exit 0, 405 recordings
  - `check-plan --touches-diff T-P6-399`, `check-registries`, `check-links`, `check-ccr` → exit 0
  - `test-tree-purity` and `unsound-programs-open-tasks` at status `done` → exit 0 (with the guards and the project lists, 403 passed)
  - `pnpm check`: deferred to the sentinel (§9.2)
- Baseline-only: not measured (no full run).
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry.
- Deviations: none of my own; the author's are accepted.
- Next: none.
