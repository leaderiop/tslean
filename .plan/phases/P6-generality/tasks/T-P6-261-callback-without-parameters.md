---
id: T-P6-261
title: "A callback that declares no parameter (`ns.map(() => 1)`) makes the call an opaque external"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-31T23:07Z
size: M
priority: normal
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/callback-without-parameters.test.ts"
  - "packages/front/test/fixtures/callback-without-parameters/**"
  - "packages/translate/test/callback-without-parameters.test.ts"
  - "packages/translate/test/fixtures/callback-without-parameters/**"
  - "fixtures/README.md"
  - "fixtures/provenance/**"
  - "packages/translate/src/model-run/library/arrays.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/changes/CCR-EL-804.md"
  - "vitest.config.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/empty-list-below-an-operator.test.ts"
  - "packages/translate/test/callback-signatures.test.ts"
  - "packages/translate/test/rest-params.test.ts"
  - "packages/translate/test/fixtures/array-sort/shapes.ts"
  - "packages/translate/test/fixtures/array-to-sorted/shapes.ts"
  - "packages/translate/test/fixtures/callback-signatures/input.ts"
  - "packages/translate/test/fixtures/rest-params-library/input.ts"
  - "packages/translate/test/fixtures/external-lossy-arguments/input.ts"
  - "packages/front/test/fixtures/external-lossy-arguments/input.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/loud-emission-failures.test.ts"
  - "packages/front/test/fixtures/loud-emission-failures/input.ts"
  - "packages/translate/test/loud-emission-failures.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-804                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-261 — callback without parameters

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf177-impl-T-P6-221, from its probes. No wrong value is known; the call says nothing of its result.

## Goal
`ns.map(() => 1)` is the call `ns.map((_) => 1)` is.

## Why
```ts
export function ones(ns: readonly number[]): readonly number[] { return ns.map(() => 1) }              // extCall `x:es/ReadonlyArray#prototype.map`
export function held(x: unknown, ns: readonly number[]) { return ns.map(() => ({ v: x })) }           // TSL-E101, an argument of that external
```
`elementCallbackForm` (`forms.ts`) accepts a callback whose `fn` type has the parameters the form passes, one or two. JavaScript drops an argument that a function does not declare (ECMA-262 §10.2.11), so a function with fewer parameters is one that ignores the others. The second example is the third one of T-P6-221, whose element type is right since then.

## Read first
- `packages/tsir/src/builtins/forms.ts`: `elementCallbackForm`, `reduceForm`, `CallForm.callback`
- `packages/front/src/lower/expr.ts`: `lowerLambda`, `callShapeFacts`

## Instructions
1. Red first: `map`, `filter`, `some`, `every`, `find`, `reduce` with no parameter and with fewer than the form passes, an arrow, a function expression and a named function.
2. Give the function the parameters it ignores in one place, for every form with a callback. A named function is wrapped, never changed.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/callback-without-parameters.test.ts packages/translate/test/callback-without-parameters.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A callback that observes the list itself (the third argument).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` −= T-P6-221, which now waits for T-P13-03. The first example and the rule do not need it. The second example (`held`, over an `unknown` value) is a row of T-P13-03; here it only has to stop being an argument of an external.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lib-call.ts`, `expr/lambda.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
