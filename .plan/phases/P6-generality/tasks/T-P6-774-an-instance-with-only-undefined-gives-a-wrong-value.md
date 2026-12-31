---
id: T-P6-774
title: "A generic instance whose type argument leaves only undefined, or loses one of two nils, gives a wrong value: refuse it by name"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: "2026-12-31T07:50Z"
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/instance-nils.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/test/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "tests/import-layers-translate.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-774 — An instance does not take an element that is `undefined` for one that is there

> **Filed 2026-12-31 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order; found by the review of T-P6-767. It lands alone, before the others.

## Goal
No instance of a generic function gives a value that Node does not give, because a nil that is there and one that is absent are one Lean value.

## Why
`const f = <T extends readonly (number | undefined)[]>(t: T): number => t[0] === undefined ? 0 : 5`, called with `[undefined]`: Node gives 0, the model 5, and Lean accepts it. The list is `List Unit`, so the read is `some ()`, and the test asks `isNone`. The body is written for elements that are a number or `undefined`; the instance leaves only `undefined`. Wrong on 98c6529a1, measured against Node: `t[0]` tested, named, destructured, under `typeof` and through `?.`, and a field through a chain (`t?.a` with `a: undefined`). Without generics one is wrong: `zs[0] === null` on a `readonly null[]` under `noUncheckedIndexedAccess`, and `c?.a === null` with `a: null`: the test looks at the nil of the option and not at the value that is there.

## Scope
1. One decision for the instance, from the types: a read whose place holds only `undefined`, `null` or `void`, or has lost one of two nils, while the read has a type that can be something else, refuses the whole instance by name, with the read.
2. The count of what it refuses in the recorded programs and the generality projects.
3. The conversion of such reads stays in T-P6-767.

## Acceptance criteria
- [ ] The wrong forms are refused by name; red before
- [ ] Rows against Node with and without generics, for what stays accepted
- [ ] The number of declarations it refuses in all recordings and the generality projects
- [ ] Hand-applied mutants of the rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
