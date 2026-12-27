---
id: T-P6-260
title: "A function with no result annotation that returns a tested `unknown` value, and a generic function called with one, are refused"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-221, T-P13-03, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/lower/carried.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/front/test/inferred-across-declarations.test.ts"
  - "packages/front/test/fixtures/inferred-across-declarations/**"
  - "packages/translate/test/inferred-across-declarations.test.ts"
  - "packages/translate/test/fixtures/inferred-across-declarations/**"
  - "packages/translate/test/inferred-from-unknown.test.ts"
  - "packages/translate/test/fixtures/inferred-from-unknown/refused.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-260 — inferred type that crosses a declaration

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf177-impl-T-P6-221, from its probes. Loud, never a wrong value.

## Goal
The result a declaration infers from a tested `unknown` value, and the instance of a generic function that takes one, hold the `unknown` value for their callers.

## Why
```ts
function pick(x: unknown) { return x === null || x === undefined ? 0 : x }           // TSL-E305: the result is `{}`; its callers TSL-E217
function wrap(x: unknown) { return Array.isArray(x) ? { v: x[0] } : { v: 0 } }        // TSL-E100: the result is `{ v: any }`
function held<T>(b: { readonly v: T }): T { return b.v }
x === null || x === undefined ? "" : show(held({ v: x }))                            // TSL-E305: the instance is at `{}`
Array.isArray(x) ? show(held({ v: x[0] })) : ""                                      // TSL-E122: no type-argument tuple
```
`held({ v: x })` with no test is accepted. T-P6-221 types an expression by the parts it lowered before (`lower/carried.ts`). These two types are decided before anything is lowered: a caller reads the result from the checker's signature, and `mono.ts` plans the instances from the checker's type arguments.

## Read first
- `packages/front/src/lower/carried.ts`: `carriedType`, `carriedCallType`
- `packages/front/src/lower/module.ts`: the result type of a function; `packages/front/src/mono.ts`: `resolveTuple`, `instantiatedParameterTypes`
- `packages/translate/test/fixtures/inferred-from-unknown/refused.ts`: the rows `inferredResult` and `typeArgument` pin the refusals

## Instructions
1. Red first: each form above, by the nil test, `typeof x === "object"`, `Array.isArray` and a predicate over kinds, called in the same module, from another one and before the declaration, and recursive.
2. The type a caller reads is the one the declaration is emitted at: decide it once, before both. A written annotation and a written type argument are kept.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/inferred-across-declarations.test.ts packages/translate/test/inferred-across-declarations.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What a declaration keeps to itself (T-P6-221).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/narrowing.ts`, `expr/landing.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
