---
id: T-P6-293
title: "An external is applied to values the model has already simplified (every fraction is one `frac`, no key order, no -0, no function text), so false equalities are proved"
phase: P6
lane: front
status: in-progress
owner: wf202-impl-T-P6-293
claimed_at: 2026-12-26T10:45Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/external-reads.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/external-determinism.test.ts"
  - "packages/translate/src/externals.ts"
  - "packages/front/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/fixtures/external-lossy-arguments/**"
  - "spec/components/013-tsl-report.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/lean-tokens.ts"
  - "lean/TsLean/External.lean"
  - "lean/TsLean.lean"
  - "packages/front/test/fixtures/external-lossy-arguments/**"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/front/test/nondeterministic-externals.test.ts"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/census/generality/**"
  - "packages/translate/src/program.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/json-stringify-absent.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/reflection-on-const-object-literals.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/library-callback-flows.test.ts"
  - "packages/translate/test/loud-emission-failures.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/test/externals.test.ts"
  - "packages/translate/test/mutation-expr-s04.test.ts"
  - "packages/translate/test/nonnull-in-chain.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/front/test/fixtures/fresh-shapes/input.ts"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/tsir/test/builtins-flow-facts.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/tsir/test/decls.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/library-args.ts"
  - "packages/front/test/claimed-element-types.test.ts"
  - "packages/front/test/fixtures/claimed-element-types/input.ts"
  - "packages/front/test/choice-width.test.ts"
  - "packages/front/test/fixtures/choice-width/input.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/rest-function-types.test.ts"
  - "packages/front/test/rest-params.test.ts"
  - "packages/front/test/spread-with-an-empty-array.test.ts"
  - "packages/translate/test/fixtures/spread-with-an-empty-array/refused.ts"
  - "packages/translate/test/claimed-element-types.test.ts"
  - "packages/translate/test/fixtures/claimed-element-types/input.ts"
  - "packages/translate/test/rest-params.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/fixtures/library-callback-flows/input.ts"
  - ".reports/tsl/verify/report.json"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-408
---

# T-P6-293 — external over a lossy value

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
No two calls of an external are provably equal in Lean where JavaScript may give two results.

## Why
```ts
export function fixedEq(): boolean { const a = 0.25; const b = 0.75; return a.toFixed(2) === b.toFixed(2) }                                     // Node: false
export function orderEq(): boolean { const x: AB = { b: 1, a: 2 }; const y: AB = { a: 2, b: 1 }; return JSON.stringify(x) === JSON.stringify(y) }  // Node: false
```

Both are accepted. The emitted Lean calls one opaque constant twice on the same argument (`JsNum.frac`, or the same record), so "this function never answers `false`" is a theorem. `ts-lean verify` reported it PROVEN for ten such programs, verdict pass, with no assumption that names the gap: `toFixed`, `toString`, `toLocaleString` (-0), `join`, `JSON.stringify` (fractions, key order, indent), `Object.keys` (key order), `toString` of a function, `Object.isFrozen`.

T-P6-89 asks whether JavaScript fixes the result from the operands. Nobody asks whether the Lean value of an operand keeps everything the result depends on. EL-COMP-013 §3 states the rule ("it must be true of every external that reaches Lean"); the code does not hold it.

**Added 2026-12-26 (orchestrator):** the same loss for an own key that holds `undefined`: `Object.hasOwn({ a: undefined }, "a") === Object.hasOwn({}, "a")` is `false` in Node and "never `false`" is a theorem (`/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W4). It belongs to the list of what an encoding drops, and to the red tests.


## Read first
- `packages/front/src/external-reads.ts` (T-P6-89, T-P6-91), `packages/tsir/src/builtins/catalogue.ts#externalFixity`
- EL-COMP-013 §3; EL-COMP-011 near line 693 (R-Exact fixes the key set, not the order); ADR-EL-008 for `frac`
- T-P5-10, which leaves `JSON.stringify` an external where the order is not known

## Instructions
1. Red first: the ten programs of the inventory (`/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/5-stdlib-host.md` §2, table W1), each with the false theorem as the negative control in real Lean, and the controls that must stay accepted (an external over texts and booleans only).
2. One rule, in one place, default deny: for each operand of an external, what does the encoding drop (the fraction, the sign of zero, the order of the keys, the text or identity of a function, the frozen state), also inside a list, an option, a union and a record. A listed member may say that its result does not depend on what is dropped, with the ECMA-262 clause.
3. A number that is a fraction only at run time is not a reason to refuse the declaration: such a call fails the model (`nonIntegral`) as the modelled forms do, so no claim is made for that input. A loss the run cannot see (key order, sign of zero, function text, frozen state) is refused at its place, unless the program fixes it.
4. Look for the same loss outside externals: a function input (`a:function-input`), an Effect handler and a port operation are also applied to encoded values. Fix it here if it is the same rule, otherwise file it.
5. Say in the handoff how the TSL-C3 census moves, and why each declaration that is lost was not safe.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/external-lossy-arguments.test.ts packages/translate/test/external-lossy-arguments.test.ts packages/tsir/test/external-determinism.test.ts` → exit 0, red before the fix
- [ ] The false theorems of table W1 no longer elaborate in real Lean, or their program is refused
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after the regeneration, each lost declaration explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A value for fractions in the model, and models of `toFixed` or `join`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
