---
id: T-P6-492
title: "With three records in an intersection the order decides whether a function is accepted (`P & Q & R` is TSL-E108, `R & Q & P` is accepted)"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-29T23:06:49Z
size: S
priority: normal
depends_on: [T-P6-488]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/test/intersection-narrows-a-field.test.ts"
  - "packages/front/test/intersection-in-every-order.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/panic-survivors/input.ts"
  - "packages/translate/test/intersection-in-every-order.test.ts"
  - "packages/translate/test/intersection-narrows-a-field.test.ts"
  - "packages/translate/test/fixtures/intersection-in-every-order/**"
  - "packages/translate/test/fixtures/intersection-narrows-a-field/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/016-construct-coverage.md"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
---

# T-P6-492 — An intersection in every order has the same outcome

> **Filed 2026-12-28T09:36Z under PROTOCOL §16** by obj-O1-rev-430, a slice of O5, on the coordinator's order. Found while the second train was reviewed; the same at bd3f31494 (main) and at 10eefad43.

## Goal
An intersection of records is accepted or refused in every order of its members alike, with the same fields.

## Why
`A & B` and `B & A` are one type in TypeScript, and so are the six orders of three members. We refuse some of them and accept the others. The refusals are too many; no wrong result was seen.

Seen at a623eb4e5, `x: <the intersection>` as the only parameter of a function that returns 1:

```ts
interface P { readonly f: { readonly n?: number } }
interface Q { readonly f?: { readonly n: number | undefined } }
interface R { readonly f: { readonly n: number | undefined } }
```

```ts
interface P { readonly f: "a" }
interface Q { readonly f: string }
interface R { readonly f?: "a" }
```

| order | first program | second program |
| --- | --- | --- |
| `P & Q & R` | TSL-E108 | accepted |
| `P & R & Q` | accepted | accepted |
| `Q & P & R` | TSL-E108 | accepted |
| `Q & R & P` | accepted | TSL-E108 |
| `R & P & Q` | accepted | accepted |
| `R & Q & P` | accepted | TSL-E108 |

The message is `conflicting types for property f` each time. In 1,000 random modules with two or three members, 20 differed between one order and its reverse.

## The likely place (read, not tried)
`mapIntersection` in `packages/front/src/types/map-type.ts` merges the members one after the other, and `narrowerField` (T-P6-438) keeps one of two fields whole: its type and whether it may be absent. In the refused orders the first two members that meet have the narrower type in the field that may be absent, so neither field holds alone. The third member, which has both, comes too late.

A value of an intersection is a value of every member. So the narrowest type and the strictest presence may come from two different members. If that is right, the refusal with two members (`P & Q` of the first program) is one too many as well.

## Instructions
1. The two programs in all six orders as rows, red.
2. Choose the type of a field and its presence from all members, not from two at a time. An optional field that admits a present `undefined` (`f?: T | undefined`) is a presence of its own: see `freedom`.
3. Sweep: fields that differ by a literal and its wide type, `| undefined`, `| null`, an optional member, `readonly`, a tuple, a function and a record of another file; two, three and four members; every permutation.
4. Where no member has the narrowest type (`"a" | "b"` and `"b" | "c"`), the refusal stays, in every order.

## Acceptance criteria
- [ ] Every order of the members gives the same outcome and the same fields, shown by the sweep over the permutations
- [ ] The two programs are accepted in all six orders, or the task says why each order must refuse them
- [ ] For each newly accepted form a function that reads the field agrees with Node, run over Lean
- [ ] What changes in the recorded programs is listed

## Handoff notes
