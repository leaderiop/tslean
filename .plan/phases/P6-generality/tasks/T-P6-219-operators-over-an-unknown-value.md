---
id: T-P6-219
title: "`x ?? y`, `b && x` and `xs[0]!` over an `unknown` value are refused at a place typed `unknown`"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-204, T-P13-03, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/lower/expr/assume-cast.ts"
  - "packages/front/src/lower/expr/syntax.ts"
  - "packages/translate/src/expr/logic.ts"
  - "packages/translate/src/expr/fallible.ts"
  - "packages/translate/src/expr/truthiness.ts"
  - "packages/translate/test/operators-over-unknown.test.ts"
  - "packages/translate/test/fixtures/operators-over-unknown/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-219 — operators over an unknown value

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf173-impl-T-P6-204, from its probes. Loud, never a wrong value.

## Goal
An operator that gives the value of an operand gives an `unknown` one unchanged where the result lands at an `unknown` place.

## Why
With `xs: unknown[]`, `x: unknown`, `b: boolean` and `show(v: unknown)`:

```ts
xs[0] !== null ? show(xs[0] ?? 1) : ""                              // TSL-E101 or TSL-E305
xs[0] !== null && xs[0] !== undefined ? show(b && xs[0]) : ""       // TSL-E103: `false | {}`
xs[0] !== null ? show(xs[0]!) : ""                                  // TSL-E500: read at `{} | undefined`
```

The operand is read by the operator at the type the checker narrowed it to, which is no kind of the carrier.

**After T-P6-215** (note of wf177-impl-T-P6-215, true once it is merged): an element is read at the carrier, so the first and the third example are refused `TSL-E101` by `unknown-uses.ts` alone. `v[0] ?? "d"` and `v[0]!` after `Array.isArray(v)` are refused `TSL-E100` (the checker types them `any`): add them to the rows.

A cast that gives its operand unchanged is one more such operator (added 2026-12-26 by wf177-impl-T-P6-217), refused `TSL-E101` "the operand of a cast" with no test too:

```ts
show(x as unknown)                    // and `xs[0] as unknown`, `<unknown>x`
box({ v: x } as Box)                  // interface Box { readonly v: unknown }; `{ v: ss[0] } as Box` with `ss: string[]` and `noUncheckedIndexedAccess` off
```

Two more (added 2026-12-26 by wf186-impl-T-P6-218), refused `TSL-E101`, or `TSL-E103` when the union the checker makes has no tag. T-P6-218 types a literal by its place through `( )`, `satisfies`, `as const` over a tested value, `? :` and literals, not through an operator:

```ts
show(s ?? { v: x }); list(xs ?? [x, 1]); show(s || [x])   // the literal is an operand
box({ v: x } as const)                                    // x not tested; accepted after a nil test of x
```

## Read first
- `packages/front/src/lower/expr.ts`: `takesTheValue`, `atUnknownPlace` (T-P6-204), `lowerBinary`, `lowerNonNull`
- `packages/translate/src/expr.ts`: `testedCarrier`, the `logic` and `assumeCast` cases
- `packages/translate/test/fixtures/unknown-inside-literals/refused.ts`: the rows `asserted` and `defaulted` that pin the refusals; amend `touches` before you edit them

## Instructions
1. Red first: `??`, `||`, `&&` and `!`, over an element, a name and a parameter, passed and inside a literal.
2. The nil test and the truthiness ask the carrier, and the result is the carrier. `!` keeps its recorded assumption.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/operators-over-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A result whose place is not `unknown`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/logic.ts`, `expr/fallible.ts`, `expr/truthiness.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/binary.ts`, `expr/assume-cast.ts`, `expr/syntax.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
