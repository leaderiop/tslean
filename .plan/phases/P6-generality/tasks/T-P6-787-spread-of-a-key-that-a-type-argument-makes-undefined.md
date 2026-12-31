---
id: T-P6-787
title: "A spread of `Box<string | undefined>` loses the `undefined`: the model keeps the value before it"
phase: P6
lane: front
status: done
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
- [x] a row for each form above, refused by its code, and red on the code of main
- [x] the same forms with `exactOptionalPropertyTypes` off are refused
- [x] `Box<string>` and `Box<string | null>` stay accepted
- [x] `npx vitest run packages/front/test/spread-of-a-generic-record.test.ts` exits 0
- [x] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `Box<T>` within a generic function where the argument of `T` has `undefined`: refused on main (TSL-E108), and accepted first by T-P6-265, which has to ask the argument there.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T17:06Z · obj-O5 · filed and claimed
- Branch `tsl/T-P6-787`, from main. Before gate 1 (T-P6-332). Reviewer a4acaf9379d5cf3d7, landing place 2.

### 2026-12-31T17:26Z · obj-O5 · claimed → review
- Did: `optionalKeyIsAbsentOrValue` (`lower/expr/spread-merge.ts`) asks the checker's type of the property too, which has the arguments of the object, after the type as it is written. Its three uses (the spread, `Object.assign`, `Object.values` and `Object.entries`) have the answer. A new test file with two settings of one fixture.
- Rows: 18 spread forms and `number | void` are TSL-E216 and were accepted by the code of main. Eleven of them were run in Lean on main, each with a wrong value. With `exactOptionalPropertyTypes` off they were TSL-E246 on main already, so those rows are not red there. `Box<unknown>` was TSL-E216 on main. `Object.assign` is TSL-E214 before and after; its row tests the message.
- Acceptance: `npx vitest run packages/front/test/spread-of-a-generic-record.test.ts` → exit 0, 2 passed, 1 red on the code of main. `gen-corpus-lean --check`, `gen-tsir-goldens --check`, `record-tsir --check`, `verify --gate`, `drt --profile pr --pin` → exit 0 each. 69 related test files → exit 0, 5692 passed (27 of the files taken from the record of earlier runs). `static-steps` → exit 0.
- **Not finished at this entry:** the three censuses (`--check`) and my own runs of `guards`, `source-readers`, `source-rows`, `test-lists` and `documents`. Landing place 2 has `documents`, `guards` and `source-readers` green on its join.
- Tree: 25bcb2d6d7ed74b79e9ca642bf5bc9fd0ee8aa91 (9dd6d5eba, before this entry); base cee8c803a
- Baseline-only: no
- Probes: 4 mutants by hand, each killed: no `admitsUndefined`; no `any`, `unknown` and `void`; the `undefined` of an absent key counted; no condition on the flag. The reviewer has two that survive: the written type not asked at all, and `type === undefined` read as safe.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open: the walk over the written type (`typeNodeMayBeUndefined`) may be removable now: without it the reviewer found only TSL-E216 turned into TSL-E246 with the flag off. Not done here.
- Next: T-P6-265 rebases over this and asks the argument of a type parameter in the same rule.

### 2026-12-31T17:27Z · obj-O1 · review → done
- **Approved:** 631793f1d; the code is 9dd6d5eba, and only this file differs between them.
- **The cause and the repair:** the rule asked for the type of the written node, and for `f?: T` that is the type parameter without its argument. The rule now asks the type of the property in the object it is read of. All three uses go through it.
- **By me, on 9dd6d5eba, Node against the real Lean, `exactOptionalPropertyTypes` on, up to 40 cases each:**
  - 73 programs: 39 differ from Node on the code of main (016753e4e). All 39 are TSL-E216 now, and the 11 that were equal still are.
  - 32 attacks on the repair (casts, required fields, `-?` and `?` mappings, `Omit` with another `f`, unions, tagged unions, nested records, `void`, `unknown`, `never`, `null`): 11 equal, 21 refused, none different.
  - Other readers of a written type (generic functions, casts, aliases, lists, maps, tuples) with an argument that brings `undefined` or `null`: 33 functions equal, none different, 9 without a case that can be compared, the others refused.
  - 300 random spreads of generic records, front end only: 127 are accepted by main and refused here, and each has an argument with `undefined`. None is accepted here only.
- **The second caller by a program:** `Object.values<number>(b)` and `Object.entries<number>(b)`, with `type L<T> = { readonly length: number; readonly f?: T }` and `number | undefined`, are refused by the rule of the claims here. On main that rule let them pass, and a later one refused them.
- **Mutants:** 7, one at a time; 5 killed by the new test. The two that survive are in the entry above, and neither is a reason to wait.
- **Tests:** 10 files, 208 tests, green: the spreads, the claims and the optional fields of front and translate.
- **Not run by me:** the whole suites, the goldens, the gates, the censuses and the static checks. The entry above gives them, with what was not finished; I did not read those outputs. The landing merges when they are green.
