---
id: T-P6-793
title: "The report does not say that the keys of a `Record` from an assumed function must be in the order of JavaScript"
phase: P6
lane: evidence
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T20:38Z
size: S
priority: normal
depends_on: [T-P6-786, T-P6-312]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/key-order.ts"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/test/order-of-assumed-keys.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-798.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/src/operations.ts"
  - "spec/changes/CCR-EL-812.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-798
---

# T-P6-793 — The report does not say that the keys of a `Record` from an assumed function must be in the order of JavaScript

> **Filed 2026-12-31T20:38Z under PROTOCOL §16** (O9) by obj-O7, by order of the coordinator. Found in the review of T-P6-786. Reviewer: ab8aa09ce4c03d8c2.

## Goal
Where the keys of a `Record` that an assumed function gives are listed, the report says which order the user has to assume.

## Why
```ts
const f = (xs: readonly string[]): readonly string[] => Object.keys(Object.groupBy(xs, (x) => x))
f(["b", "10", "a", "9"]) // ["9", "10", "b", "a"]
```
`Object.groupBy` is an opaque constant in Lean, and `Object.keys` lists what it gives in the order it has there. A user who writes the hypothesis that comes to mind, the keys as they were inserted, gets a theorem with `["b", "10", "a", "9"]`, which is wrong in Node. Without a hypothesis nothing false can be proved.

## Measured on 59dc434bd (T-P6-786 on place 2)
Real Lean, with a definition in place of the opaque constant: one that puts such keys first equals Node; one that keeps the insertion order gives `["b", "10", …]`.
- Read by `Object.keys` and `Object.values` (new with T-P6-786) and by `Object.entries` (accepted on main before).
- Assumed functions seen to give such a `Record`: `Object.groupBy`; `Object.fromEntries` of a `Map` and of pairs with number keys. `Object.fromEntries` of pairs with text keys has a model that orders them.
- By the code of `verify.ts`, the external is listed and a hypothesis is printed in full; no text names the order. No run of `verify` was made.

## Read first
- `packages/cli/src/commands/verify.ts`: the entry `external-hypothesis` and the `externals` of a theorem
- `lean/TsLean/Map.lean`: `ownKeyOrder`, `ownEntries`, `fromEntries_ordered`
- T-P6-312, which changes the same part of the report: start when it is on main

## Instructions
1. The line of the assumed function adds that its keys must be in the order of JavaScript: number-like keys first and rising, then the others as inserted. "Number-like" is what `arrayIndex?` says (`"4294967295"` and `"01"` are not).
2. Only where a `Record` from that function is read by `Object.keys`, `Object.values` or `Object.entries`, also through a local, a parameter or a function of the program. Where the way cannot be followed, the sentence is there. It is no general remark in every report.
3. One sentence in spec 013.

## Acceptance criteria
- [ ] an end-to-end row through `verify` shows the sentence for `keys`, `values` and `entries` of an assumed function, red before
- [ ] an end-to-end row shows that it is absent where the `Record` is the program's own, and where the assumed one is read by key only
- [ ] a row with the wrong hypothesis: the theorem is proved, and its report has the sentence
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `for…in`, which is refused (TSL-E233).
- A model of `Object.groupBy`.
