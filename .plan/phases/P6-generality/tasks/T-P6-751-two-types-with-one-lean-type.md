---
id: T-P6-751
title: "Two types with one Lean type are asked for what Lean does not say"
phase: P6
lane: translate
status: claimed
owner: obj-O9
claimed_at: 2026-12-31T00:18Z
size: M
priority: normal
depends_on: [T-P6-740]
human_gate: null
touches:
  - "packages/translate/src/same-calls.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/silenced-type-errors.test.ts"
  - "packages/translate/test/fixtures/silenced-type-errors/**"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P6-751 — Two types with one Lean type

> **Filed 2026-12-31T00:18Z under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order, from T-P6-740.

## Goal
Where the Lean type of a TypeScript type does not say all that Node can see of a value, the two source types are compared. A value under a silenced error is then refused, or has the value of Node.

## Why
The translator takes a value at the type of its place when both have one Lean type. A comment can silence the error that TypeScript reports there. T-P6-740 closed two pairs that gave a wrong value: a dictionary as a `Map`, and a `Set<number>` as a `Set<string>`. Each was found by a program that showed it, and each has a repair of its own.

## Instructions
1. Finish the census of the pairs (17,162 programs, started in T-P6-740): string enums, records and classes with the same fields, records with another tag, `[a, [b, c]]` and `[a, b, c]`, a function of no parameter and one of an `undefined`, two library values, an empty tuple and a nil, literals of numbers and booleans.
2. The cause instead of the pairs: a list of the Lean types that do not say everything, each with what is missing (`JsMap`: plain or not, the kind of the keys; `JsSet`: the kind of the keys; `Unit`; `Option`; `TslValue`; a function: rest). A rule that compares the source types there.
3. A row that fails when `leanType` gets a new Lean type that is not on the list.
4. For each pair: told apart, or one line why Node cannot tell them apart.
5. A key type that is an alias (`setKey(unaliased(…))` in `same-calls.ts`): a row, or the call goes.
6. The price on the programs of `compare-outputs`.

## Acceptance criteria
- [ ] No program of the census has another value than Node
- [ ] A row fails for a Lean type that is not on the list
- [ ] Each pair of T-P6-740's table that is "not shown yet" has its answer
- [ ] The price is written down
- [ ] Hand-applied mutants of the rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T00:18Z · obj-O9 · filed and claimed
- Branch `tsl/T-P6-751`, on the head of T-P6-740.
