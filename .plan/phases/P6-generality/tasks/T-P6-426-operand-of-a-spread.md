---
id: T-P6-426
title: "The operand of a spread in a list or in the arguments of a call has no place: a literal with an empty list there is refused TSL-E116, and the entries of a spread map TSL-E512"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-27T20:46Z
size: M
priority: normal
depends_on: [T-P6-334, T-P6-396]
human_gate: null
touches:
  - "packages/front/src/lower/expr/array.ts"
  - "packages/front/src/lower/expr/arguments.ts"
  - "packages/front/src/lower/expr/callback-place.ts"
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/model-run/expr/array.ts"
  - "packages/front/test/operand-of-a-spread.test.ts"
  - "packages/front/test/fixtures/operand-of-a-spread/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/operand-of-a-spread.test.ts"
  - "packages/translate/test/fixtures/operand-of-a-spread/**"
  - "packages/translate/test/recorded/requests/translate/operand-of-a-spread.json"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/src/emission.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/fixtures/tuples/refused.ts"
  - "packages/translate/test/recorded/requests/translate/name-capture.json"
  - "packages/translate/test/recorded/**"
  - "spec/changes/CCR-EL-463.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-463
---

# T-P6-426 — The operand of a spread is at the place of what it spreads into

> **Filed 2026-12-27T20:46Z under PROTOCOL §16** by obj-O5, from two lines "Found on the way" of O5, on the coordinator's order.

## Goal
One rule for `[...x]`, `f(...x)`, `new Set([...x])`, `new Map([...x])` and `{ ...x }`: the operand is demanded at the type of what it spreads into, and each element it gives lands there as an element written in place does.

## Why
```ts
const r: readonly F[] = [...fs, ...gs.map((g) => ({ ...g, kids: [] }))]   // TSL-E116, as [...(c ? [{ n, kids: [] }] : [])] and f(...[{ n, kids: [] }])
const m = new Map<string, V>([...entries])                              // TSL-E512, also where `entries` is a Map<string, V>
```
The checker gives the operand of a spread no contextual type. The rule of T-P6-334 finds the place of a callback's result, and stops at the spread.

## Read first
- `findPlace` in `packages/front/src/lower/expr/callback-place.ts`, and `checkerContextualType`
- `lowerRestArguments` in `packages/front/src/lower/expr/arguments.ts`
- `packages/translate/src/expr/array.ts`: a `Set` that is spread gives its elements, a `Map` gives no entries

## Instructions
1. The place of the operand is that of the list literal around the spread, or the list that the rest parameter packs. At a tuple there is none.
2. The spread of a `Map` in a list gives its entries, each converted to the element of the list.
3. A `Set` or a `Map` that is spread in the arguments of a call is packed as in a list literal.
4. Object spreads take their place from the checker already: rows, and code only where a row is red.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/operand-of-a-spread.test.ts packages/translate/test/operand-of-a-spread.test.ts` → exit 0, the front test red before the change
- [ ] Each form equals Node in real Lean: a list from `map`, a conditional, a literal, a `Set`, a `Map`, several spreads, a key given twice in a map
- [ ] An extra key, a tuple as the operand or at the place, and a value of no declared conversion stay refused
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `m.keys()`, `m.values()` and `m.entries()` as the operand (`TSL-E102`), and a `Set` of a union of primitives (`TSL-E205`): refused without a spread too.
- A spread argument of a port operation: T-P6-249.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T22:57Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the places that ask what an iterable gives share one function now, and a tuple parameter is related position by position.
