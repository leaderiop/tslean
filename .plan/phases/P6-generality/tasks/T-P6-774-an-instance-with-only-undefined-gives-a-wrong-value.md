---
id: T-P6-774
title: "A generic instance whose type argument leaves only undefined, or loses one of two nils, gives a wrong value: refuse it by name"
phase: P6
lane: translate
status: done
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
- [x] The wrong forms are refused by name; red before
- [x] Rows against Node with and without generics, for what stays accepted
- [x] The number of declarations it refuses in all recordings and the generality projects
- [x] Hand-applied mutants of the rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T08:13Z · obj-O6 · claimed → review
**Did**: `packages/translate/src/instance-nils.ts#lostNil`, asked at the start of `funs.ts#emitFunction`. For an instance it compares the type of each read with the type of its place (local, loop variable, lambda parameter, field, element, tuple member, result of a call), at any depth, and refuses the instance by name when the place holds only a nil, or has lost one of two nils, while the read says more. A pair of types is asked once: a type that shares its parts otherwise did not end. In `expr/eq.ts`, `=== null` on a value that is `null | undefined` and nothing else is refused, with and without generics.
**Closed beside the known forms**: a list named by a local first (`const u = t; u[0]`), and a read inside a callback.
**Count**: 0 of the 207 instances in the 561 recorded programs that existed before. Generality projects: 0, which says little: compare-versions, std-semver and tempo have no instance that reaches the translator, zod has 3, luxon is refused as a project (TSL-E007).
**Checks**: the new test file 3 of 3 (19 functions against Node in the real Lean compiler, 25 instances refused by name, the rule alone on hand-built TSIR); 27 of 27 hand mutants killed; tsc, test types; the emitted texts of 566 recorded programs equal to main except the new fixture. Gate groups on e185bb81d: static-steps, guards, source-rows green; source-readers red on `import-layers-translate.test.ts` alone, because the new file had no layer. With the layer (the commit after it) that test file is green; the whole group was not run again by me. Not run by me: whole suites, `pnpm check`.
**Not refused**: a place without any nil under a read with one (`{ a: n }` at `a: number | undefined`). Lean rejects it today; T-P6-767 converts it.
**Next**: T-P6-767 moves onto this and narrows the refusal to what it does not convert.

### 2026-12-31T08:14Z · obj-O1-rev-262 · review → done
- **Approved:** e185bb81d, and 83decc645, one line that gives `instance-nils.ts` its layer.
- **Kind of change:** wide (PROTOCOL §9.2): the rule can refuse any instance of a generic function. **Open when I write this:** the wide run. The hold of landing place 1 on 83415d333, the same code without the line of the layer, was red in `import-layers-translate.test.ts` alone and ended throw-free, script-tests and translate before their end. The landing merges only when a hold on the new head is green, with the six throw-free shares.
- **Read:** the whole change. The rule compares the type of a place with the type of its read, at any depth, and looks at no form of the body. A place that it does not know (a library member, a type assertion) is not refused by it.
- **By me, 60 functions:** 47 are generic, nearly all with a nil as type argument, and 13 without generics with `null`; those that are emitted against Node in the real Lean compiler at 0, 1, 2 and 30. None gives a wrong value. They agree, are refused by name, call an external member that has no model, or are rejected by Lean.
- **Rejected by Lean, four forms with `[undefined]`:** `t.slice(0)[0] === undefined`, `const [a] = t.slice(0)`, `t.slice(0)[0] ?? 40`, `(t as I)[0] === undefined`. No wrong value; T-P6-767 takes them.
- **By the author, not repeated:** the new test file, 27 mutants, the count over 207 instances, the texts of 566 recorded programs.
