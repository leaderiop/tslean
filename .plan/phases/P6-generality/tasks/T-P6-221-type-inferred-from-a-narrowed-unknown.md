---
id: T-P6-221
title: "A value typed by the checker from a tested `unknown` value (`const o = { v: x }`, `const y = x`, a callback's result) is refused at an `unknown` place"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-204, T-P6-215, T-P13-03, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/carried.ts"
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/front/src/lower/expr/unknown-elements.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/inferred-from-unknown.test.ts"
  - "packages/front/test/fixtures/inferred-from-unknown/**"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/element-of-narrowed-unknown.test.ts"
  - "packages/front/test/fixtures/element-of-narrowed-unknown/**"
  - "packages/front/test/unknown-field-by-key.test.ts"
  - "packages/front/test/unknown-record-entries.test.ts"
  - "packages/translate/test/inferred-from-unknown.test.ts"
  - "packages/translate/test/fixtures/inferred-from-unknown/**"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/**"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/fixtures/unknown-inside-literals/**"
  - ".reports/tsl/census/generality/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-221 — type inferred from a narrowed unknown

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf173-impl-T-P6-204, from its probes. Loud, never a wrong value.

## Goal
A declaration or a type argument that the checker infers from an `unknown` value after a nil test holds the `unknown` value.

## Why
With `x: unknown` after `x !== null && x !== undefined` (or an element `xs[0]`):

```ts
const o = { v: xs[0] }; return box(o)             // TSL-E500, `o` is `{ v: {} }`
const x = xs[0]; const y = x; return show(y)      // TSL-E500, `y` is `{}`
ns.map(() => ({ v: x }))                          // TSL-E305, at `readonly { readonly v: unknown }[]`: `U` is `{ v: {} }`
```

T-P6-204 records a value at the type of the place it lands at. Here the place is itself typed from the read, at `{}`, the narrowing's image, which holds no value of the model.

**After T-P6-215** (note of wf177-impl-T-P6-215, true once it is merged): the second example is closed. A `const` bound to an `unknown` value holds it at whatever type the checker infers (`stmt.ts#carriedType`), a name, a parameter, a field and an element alike, and the rows `rebound` are in `input.ts`. `CARRIER_READS` and `namesCarrierRead` are gone. The first and the third example are left, with the same two over an element the checker types `any`, `v` narrowed by `Array.isArray`:

```ts
const o = { x: v[0] }; return show(o.x)           // TSL-E214: the literal has no mapped record type
return v.map((x) => x)                            // TSL-E100, at `readonly unknown[]`: `U` is `any`
```

**Draft** (wf177-impl-T-P6-221, 2026-12-26, not claimed): branch `tsl/T-P6-221-inferred-from-unknown`, on top of the unmerged branch of T-P6-215, whose rule (`carriedType` of `stmt.ts`, `bindCarrierName`) it extends to every inferred type. One new module, `packages/front/src/lower/carried.ts`, types a literal, a conditional, a pattern, a spread, a list, a `let`, a function and its result, a library call and the parameters of its callbacks by what their parts hold; the syntactic search of T-P6-215 (`yieldsUnknownElements`, `unknownCallbackParam`) is gone. The 77 exported functions of its fixture agree with Node in Lean, and each hand-applied mutant is killed but one, which is equivalent (the early return for `unknown` in `imageOf`). Left: rebase after T-P6-215 (which waits on T-P6-206; `expr.ts` conflicts with T-P6-224), run the mutants again on that tree, regenerate the generality census (`range` of tempo is refused `TSL-E213`, no longer `TSL-E219`; `tsl-census.mjs --check` was not completed), then the gates and the handoff. What crosses a declaration is T-P6-260; `ns.map(() => …)`, with no parameter, is T-P6-261.

## Read first
- `packages/front/src/lower/expr.ts`: `atUnknownPlace`, `LANDED`, `namesCarrierRead` (T-P6-204)
- `packages/translate/test/fixtures/unknown-inside-literals/refused.ts`: the rows `inferred`, `rebound` and `typeArgument`; amend `touches` before you edit them

## Instructions
1. Red first: each form above, over an element, a name, a parameter and a field (`const y = o.u` with `o: { readonly u: unknown }`, `TSL-E305`; the name of an element is accepted).
2. The type of the declaration or of the call holds the carrier where the checker's holds the narrowed `{}` of such a read, in one place. A declared annotation is kept.
3. A use of the name at the narrowed type stays refused.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/inferred-from-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- With `noUncheckedIndexedAccess` off, a name bound to an element (T-P6-217).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/landing.ts`, `expr/unknown-elements.ts`, `expr/lambda.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
