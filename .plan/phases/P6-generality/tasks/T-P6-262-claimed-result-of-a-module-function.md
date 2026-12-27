---
id: T-P6-262
title: "A module function that a type predicate claims gives another result is called with its result unchecked, and Lean rejects the module"
phase: P6
lane: translate
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T02:50Z
size: S
priority: normal
depends_on: [T-P6-232, T-P6-259, T-P6-360, T-P6-372, T-P6-388]
human_gate: null
touches:
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - ".plan/phases/P6-generality/tasks/T-P6-303-callback-with-another-signature.md"
  - "packages/translate/test/known-voids-in-chains.test.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - ".plan/OBJECTIVES.md"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "fixtures/README.md"
  - "lean/TsLean.lean"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "lean/TsLean/Void.lean"
  - "lean/TsLeanCorpus/Apps/VoidAndReturnRecord.lean"
  - "lean/TsLeanCorpus/Shapes.lean"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/drt-dropped-void.test.ts"
  - "packages/cli/test/fixtures/drt-dropped-void/input.ts"
  - "packages/cli/test/fixtures/drt-dropped-void/tsconfig.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/dropped-void-values.test.ts"
  - "packages/drt/test/rest-params.test.ts"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/adapter-async.test.ts"
  - "packages/front/test/fixtures/adapter-async/input.ts"
  - "packages/translate/src/block-end.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/expr/absentable.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/fallible.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/src/expr/truthiness.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/var.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/model-run/calls.ts"
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/src/model-run/expr/field.ts"
  - "packages/translate/src/model-run/expr/index-read.ts"
  - "packages/translate/src/model-run/places.ts"
  - "packages/translate/src/open-functions.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/void-values.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/claimed-module-function.test.ts"
  - "packages/translate/test/claimed-rest-parameter.test.ts"
  - "packages/translate/test/constant-false-tag-cast.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/false-theorems.test.ts"
  - "packages/translate/test/fixtures/callee-option-unwrap/input.ts"
  - "packages/translate/test/fixtures/claimed-module-function/**"
  - "packages/translate/test/fixtures/claimed-rest-parameter/**"
  - "packages/translate/test/fixtures/constant-false-tag-cast/dropped.ts"
  - "packages/translate/test/fixtures/false-theorems/src/controls.ts"
  - "packages/translate/test/fixtures/false-theorems/theorems.ts"
  - "packages/translate/test/fixtures/false-theorems/tsconfig.json"
  - "packages/translate/test/fixtures/mutation-model-run/harness.ts"
  - "packages/translate/test/fixtures/omitted-undefined-argument/**"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/translate/test/fixtures/unsound-programs/src/m01.ts"
  - "packages/translate/test/fixtures/void-element-reads/**"
  - "packages/translate/test/mutation-convert-codec.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/mutation-emit-types.test.ts"
  - "packages/translate/test/mutation-expr-s02.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/mutation-expr-s08.test.ts"
  - "packages/translate/test/mutation-expr-s09.test.ts"
  - "packages/translate/test/mutation-stmt-funs.test.ts"
  - "packages/translate/test/mutation-stmt-pure.test.ts"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/omitted-undefined-argument.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/port-operation-argument.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/conversion-rows.ts"
  - "packages/translate/test/support/false-theorems.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/void-discards-option-void.test.ts"
  - "packages/translate/test/void-element-reads.test.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "spec/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2, TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-435
---

# T-P6-262 — the claimed result of a module function

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf182-rev-T-P6-232, from its review probes. Loud (the module does not elaborate), never a wrong value seen.

## Goal
The result a type predicate claims of a function is checked where it is called, whether the function is a local, a constant that holds one, or a module function (a constant whose initialiser is the arrow itself).

## Why
```ts
const numOf = (n: number): number | undefined => (n === 1 ? undefined : n)
const makesNum = (f: (n: number) => number | undefined): f is (n: number) => number => true
export function b(n: number): number { return makesNum(numOf) ? numOf(n) + 1 : 0 }
```

`b` is emitted as `let numOf_7 ← numOf n; TsLean.JsNum.add numOf_7 …`, and Lean rejects it: `numOf_7` is an `Option`. The same for a function that gives a record and is claimed to give a variant (`tagR(ofQ(1))`), and for the module constants that call either. `expr.ts#claimedResult` reads the declared type of the callee from `localType`, which knows the locals and the constants, not the functions of the program. A local or a constant (`const held: (n: number) => … = numOf`) is checked.

Added 2026-12-26 by wf185-impl-T-P6-255, also loud: a constant whose initialiser takes fewer parameters than its type says. With `const f: (xs: readonly unknown[]) => number = () => 3`, `takes(f)` is emitted as `takes f`, and Lean rejects the module, as `f` is a value and no function there. `mutation-expr-s02.test.ts` ("is not a thunk when the read's own function type takes a parameter") pins that text. The call `f([1])` is rejected in the same way.

## Read first
- `packages/translate/src/expr.ts`: `claimedResult`, `checksResult`, `localType`, `calleeParams`, the `call` case
- `packages/translate/src/model-run.ts`: `Run.callExpr`, which judges the result by `checksResult`, so it follows the fix
- `packages/translate/test/constant-false-tag-cast.test.ts`: `heldQ`, `resultClaim`

## Instructions
1. Red first: the function above in a function, in a constant and in a callback; a nil, a kind, a record that is claimed a variant, a list; a function of another module; a true claim beside each false one.
2. Take the declared result of the callee from its declaration, whatever kind of callee it is. A generic function's result is the instantiated one: a call whose type only instantiates it is not claimed.
3. Also probe the claimed parameters of a module function.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/claimed-module-function.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A claimed function passed on or named again, which is refused (`TSL-E500`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, `expr/claims.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T02:50Z · obj-O1 · claimed (slice of O1)
- The slice is this task and the `void` half of T-P6-303: a value of type `void` may be any value, and the model took it for `undefined` (`log(n) === undefined` is proved for a `log` that gives `n + 1`). The other half of T-P6-303 (`xs.map(g)` ignores the index) stays there.
- `depends_on` += T-P6-372 (merged: the layers of the translator), T-P6-388 (it rewrites `Holder.#heldRecord` of `held-types.ts`, where this task adds one line; this task goes to review after it).
- Shared: `held-types.ts` with T-P6-388 (here `passedTo`, `isVariant`, `#declared`, the cases `call` and `var`, and that line), `expr/type-relations.ts` with T-P6-388 and T-P6-279 (here `moduleFunction`, before `claimedFunction`), `convert.ts` with T-P6-279 and T-P6-398 (here the first lines of `plan`), `types/map-type.ts` with T-P6-279 and T-P6-349 (here the nil case of `mapUnion`), and the append-only tables.
