---
id: T-P6-218
title: "A list or object literal that holds an `unknown` value is refused at a place typed `unknown` or `unknown[]`"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-204]
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/literal-of-unknown-values.test.ts"
  - "packages/translate/test/fixtures/literal-of-unknown-values/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-218 — literal of unknown values at unknown

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf173-impl-T-P6-204, from its probes. Loud, never a wrong value.

## Goal
A literal that holds an `unknown` value is that list or object where the place takes one.

## Why
With `x: unknown`, tested before or not:

```ts
show([x])          // show(v: unknown)             TSL-E101 "an element of an array literal (a stored `unknown` value)"
list([x, 1])       // list(p: readonly unknown[])  TSL-E101, the same; `[...ys, 1]` with `ys: unknown[]` too
show({ v: x })     // show(v: unknown)             TSL-E512 "an opaque type has no conversion"; TSL-E305 after a nil test of `x`
```

`show({ v: 1 })`, a tuple `[x, 1]` at `readonly [unknown, unknown]` and `{ v: x }` at `{ readonly v: unknown }` are accepted.

## Read first
- `packages/front/src/lower/unknown-uses.ts`: the `array` case, `admittedShape`
- `packages/front/src/lower/expr.ts`: `atUnknownPlace`, `landsAtUnknown`, `landedListType` (T-P6-204), `stringKeyedLiteral`, `literalListContext`
- `packages/translate/src/convert.ts`: the conversion of a record to the carrier

## Instructions
1. Red first: each form above, nested, after a nil test and without one.
2. A member of a literal at an `unknown` place is itself at an `unknown` place. The checker gives it no contextual type, so the rule climbs the literal.
3. If the text of `TSL-E101` in the spec changes, reserve a CCR in the claim.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/literal-of-unknown-values.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An assignment of such a value to a `let` (`TSL-E101`, a stored value).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
