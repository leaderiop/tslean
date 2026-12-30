---
id: T-P6-663
title: "How an argument relates to a parameter type is asked once for each pair of types, and an answer 'too deep' refuses"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T01:13Z
size: M
priority: normal
depends_on: [T-P6-649]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/deep-flow-relations.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/input.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-663.md"
  - "packages/front/test/deep-types-cost.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-663
---

# T-P6-663 — The relation of an argument to a parameter type, in depth

> **Filed 2026-12-29 under PROTOCOL §16** (O7) by obj-O7 on the coordinator's order. Found by the row of T-P6-649 that counts the calls of every function of the front end.

## Goal
`relate` (`lower/call-flows.ts`) answers in a time that grows with the types and not with the paths to them, and where it cannot look deep enough it refuses, whatever other rule would refuse as well.

## Why
**The time.** `relate` goes along each path to a type and stops at 8 levels (`MAX_DEPTH`), so it costs the width of the type to the power of 8. One `ts.push(t)` with tuples of 8 levels, each of which mentions the next one 2, 3 or 4 times, took 0.7 s, 1.7 s and 9 s (2026-12-29).

**The answer at the limit.** It is a residual, which refuses (TSL-E305), with one exception by the code: where the declared parameter mentions a type parameter with a constraint (`take<T extends Len>(x: … T …)`), a residual of the declared reading gives way to the reading with `T` filled in (`libraryCallFlowRefusal`). That one compares the argument with its own type and finds nothing. So a list that lands at a `Len` is refused with TSL-E305 up to level 7, and from level 8 on not by this rule (from about level 5 with `| undefined`, which takes two steps a level).

**No wrong result is known.** Measured on 2026-12-29 at 1 to 12 levels, with tuples, lists, records and options: each such call is still refused, by another rule. A function of a package is an external the model knows nothing about (TSL-E214), a value that others can write is TSL-E309, and an overload that a project adds to a library function is TSL-E214. The functions of the library itself have no declared type of that depth. A parameter without such a type parameter is refused with TSL-E305 at every level tried, up to 20. But the rule rests on the others here, and a catalogue row or a registered package with such a type would open it.

## Instructions
1. Keep the answer for each argument type, parameter type and what else it depends on: the depth, the substitution, `bound`, and what the argument shows (`origins`). Or make it independent of the depth, with a set of pairs that are open.
2. "Too deep" in the declared reading refuses and does not give way. A constraint that cannot be taken apart for another reason gives way as today (T-P6-65).
3. Compare over all our programs.

## Acceptance criteria
- [ ] The calls of `relate` and of what it calls grow as the types do, in the row of T-P6-649, for tuples of width 2 and 4
- [ ] A row for each shape at 7, 8 and 12 levels, with a constrained type parameter, asks the relation itself and is refused by it
- [ ] None of the 739 programs changes, or each change is named
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
