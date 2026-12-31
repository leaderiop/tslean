---
id: T-P6-787
title: "A spread of `Box<string | undefined>` loses the `undefined`: the model keeps the value before it"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T17:06Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/test/spread-of-a-generic-record.test.ts"
  - "packages/front/test/fixtures/spread-of-a-generic-record/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-787 — A spread of `Box<string | undefined>` loses the `undefined`: the model keeps the value before it

> **Filed 2026-12-31T17:06Z under PROTOCOL §16** (O5) by obj-O5, by order of the coordinator: a false value on main, found while T-P6-265 was repaired.

## Goal
A spread is refused by name when a type argument lets a key of its source be there with `undefined`.

## Why
```ts
interface Box<T> { readonly f?: T }
const b: Box<string | undefined> = { f: undefined }
const r = { f: "d", ...b }
return r.f ?? "none"
```
Node gives `"none"`, the Lean model gives `"d"`. The model has one absent value for the field, so such a spread is refused (TSL-E216), but the rule reads the type as it is written, and `T` names no `undefined`.

## Read first
- `packages/front/src/lower/expr/spread-merge.ts`: `optionalKeyIsAbsentOrValue`, and its callers `checkMergeSource` and `brokenClaim` (`call-claims.ts`)

## Measured on the code of main (016753e4e), Node against Lean, `exactOptionalPropertyTypes` on
Eleven forms give a wrong value where the key holds `undefined`: `Box<string | undefined>` of an interface and of a type alias; an interface that extends `Box<U>`, and one that extends `Box<string | undefined>`; an alias `Al<U | undefined>` of another; `string | null | undefined`; a default argument; `Partial<Req<string | undefined>>`; `f?: U["x"]`; a conditional type; and `{ ...a, ...b }`.

## The places that ask for the written type
- `optionalKeyIsAbsentOrValue` with `typeNodeMayBeUndefined` is the only rule that decides from the written type whether an optional key may hold `undefined`. It has three uses.
- `checkMergeSource`: the spread. It gives the wrong values above.
- `mergedValues` (`Object.assign`) and `valuesOfArrayLike` (`Object.values`, `Object.entries`) in `claimed-results.ts`: they get the same wrong answer. No program with a wrong value was found, because each one tried is refused for another reason (TSL-E214, E100).
- `recordField`, `holdsUndefined` and the rules of exactness ask the checker's type of the property or the field of the record, and have the argument.

## Instructions
1. Repair the one shared rule, so that all three uses have the answer.
2. A record whose argument has no `undefined` stays accepted.

## Acceptance criteria
- [ ] a row for each form above, refused by its code, and red on the code of main
- [ ] the same forms with `exactOptionalPropertyTypes` off are refused
- [ ] `Box<string>` and `Box<string | null>` stay accepted
- [ ] `npx vitest run packages/front/test/spread-of-a-generic-record.test.ts` exits 0
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `Box<T>` within a generic function where the argument of `T` has `undefined`: refused on main (TSL-E108), and accepted first by T-P6-265, which has to ask the argument there.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T17:06Z · obj-O5 · filed and claimed
- Branch `tsl/T-P6-787`, from main. Before gate 1 (T-P6-332). Reviewer a4acaf9379d5cf3d7, landing place 2.
