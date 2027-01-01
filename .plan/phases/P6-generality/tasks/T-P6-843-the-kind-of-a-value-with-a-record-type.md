---
id: T-P6-843
title: "A value with a record type can be a list, a function or a boxed primitive: `Array.isArray(o)` and `typeof o` are proven false of Node, and nothing in the report says so"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2027-01-01T16:54Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/test/record-kind.test.ts"
  - "packages/front/test/fixtures/record-kind/**"
  - "packages/translate/test/record-kind.test.ts"
  - "packages/translate/test/fixtures/record-kind/**"
  - "packages/translate/test/recorded/**"
  - "packages/cli/test/record-kind.test.ts"
  - "packages/cli/test/fixtures/record-kind/**"
  - "fixtures/golden/tsir/**"
  - "fixtures/provenance/**"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-851.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-851
---

# T-P6-843 — The kind of a value with a record type

> **Filed 2027-01-01** by obj-O1 (agent obj-O1-rev-430, now as author) on the order of the coordinator: two false theorems on main, found by the fresh study for Gate 0 (branch `tsl/gate0-study`, 25b775c3e, `gate0/theorems/t01-kind-of-a-record`). An edge of T-P6-316.

## Goal
No theorem that is false in Node for such a value stays PROVEN without a located entry that excludes the value. What the program builds itself is refused, what comes from outside is assumed at the theorem.

## Why
```ts
interface HasId { readonly id: number }
export function isList(o: HasId): boolean { return Array.isArray(o) }   // PROVEN: false for every o
export function kind(o: HasId): string { return typeof o }              // PROVEN: "object" for every o
```

TypeScript accepts both calls without a cast: `isList(Object.assign([1], { id: 1 }))` is `true` in Node, and `kind(Object.assign(() => 0, { id: 1 }))` is `"function"`. No named assumption excludes them. The text of `a:realm.6` ("declared properties are own, enumerable data properties") is true of both values. For a union with a record member (`string | Options`, T-P6-108) each such test has a located entry already; for a plain record there is none.

## Decision (coordinator, 2027-01-01)
The same way as for unions. Every question about the KIND of a value with a record type whose answer the model takes from the type gets the located entry at the theorem, in words that exclude a list, a function and a boxed primitive ("is an ordinary object"). Where the value can only come from the program itself there is no entry, if the front end refuses every flow of such a value into the record (`TSL-E305`), and that is shown for all flows.

## Instructions
1. **The table, before the code.** Every question (`typeof`, `Array.isArray`, `instanceof`, what narrowing makes of them, `in`, spread, `Object.keys` and its like, `JSON.stringify`, template text, `==` with a primitive) against every type whose value can be of another kind (a record, a class, a dictionary, a tuple, a function type with fields), with Node beside it. What is PROVEN and false beyond the two goes to the coordinator first.
2. Every flow of a list, a function, a boxed primitive or a `Date` into a record inside the program: refused, each with a row.
3. The entry, the text of the specification (EL-COMP-007 §6 and §10, EL-COMP-013 §4) and the rows.
4. Count how many of the 956 recorded theorems and of the accepted declarations of qadi get the new entry.

## Acceptance criteria
- [ ] The two theorems above carry the entry, each in a row that runs Node → exit 0
- [ ] The table is complete and stands in a test
- [ ] Each flow of step 2 stands in a test
- [ ] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [ ] Both counts stand in the handoff
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Own keys that the model does not hold: T-P6-839 and T-P6-840.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T16:54Z · obj-O1 · claim
- EL-COMP-007 is held by T-P6-839 (obj-O7). Agreed with its author by message: that task has `no-prototype.ts`, `own-keys.ts` and the entry `a:prototype.*`; this one has `ownership/exact.ts`, `ownership/realm.ts` and the entry `a:realm.6.*`. `touches` gets EL-COMP-007 when that task has landed.
