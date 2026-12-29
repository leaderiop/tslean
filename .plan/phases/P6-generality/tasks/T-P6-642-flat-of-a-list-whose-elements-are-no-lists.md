---
id: T-P6-642
title: "`xs.flat()` on a list whose elements are no lists is emitted, and Lean rejects the module"
phase: P6
lane: translate
status: review
owner: obj-O6
claimed_at: 2026-12-29T16:40Z
size: S
priority: normal
depends_on: [T-P6-394]
human_gate: null
touches:
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/flat-elements.ts"
  - "packages/translate/test/flat-of-no-lists.test.ts"
  - "packages/translate/test/fixtures/flat-of-no-lists/**"
  - "packages/translate/test/recorded/**"
  - "tests/import-layers-translate.test.ts"
  - "fixtures/README.md"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-642 — `flat()` of a list whose elements are no lists

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order, found in T-P6-241.

## Goal
`xs.flat()` gives Node's value in Lean for elements that are no lists, or a located refusal where an element may be one.

## Why
```ts
export const nums = (xs: readonly number[]): number => xs.flat().length
```
The row emits `TsLean.Array.flat xs`, which takes a list of lists: `Application type mismatch`, and the whole module is lost. So it is for texts, records, unions, options, maps and functions. In JavaScript the call copies the list.

## Instructions
1. Red first, against Node: numbers, texts, literals, records, a union, an option of a number, a map, a function, a list of lists (as before), after `?.`, in a constant.
2. An element that is no list is kept. A type does not always say that: `[[1, 2]]` is a correct value of `readonly { readonly length: number }[]`, and Node flattens it. Where a list may have the type of the element, refuse and say so.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/flat-of-no-lists.test.ts` → exit 0, red before the fix, each function compared with Node in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `flat(depth)`, which is an external.
- A list of optional lists (`(number[] | undefined)[]`): refused here, with the reason.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T16:40Z · obj-O6 · todo → claimed
- Claimed with the filing. Branch `tsl/T-P6-642` on 266301fc4 of T-P6-394, which touches the same two files; it lands after it.

### 2026-12-29T17:34Z · obj-O6 · claimed → review
- Did: over elements of a type of which no value is a list, `xs.flat()` is `xs` (`otherElements: "kept"` on the row `Array.flat`, `expr/lib-call.ts`). Whether a value of a type may be a list is decided in the new `packages/translate/src/flat-elements.ts`. Where it may (a record whose required fields every list has, a union tagged by such a field, an optional list, `string | string[]`, a type the translation does not know), the call is refused with `TSL-E500` and the reason.
- Acceptance: `npx vitest run packages/translate/test/flat-of-no-lists.test.ts` exit 0, 4 tests: 20 functions compared with Node in real Lean, 8 refusals. Before the change two probe programs with the same calls gave 20 Lean errors. `gen-corpus-lean --check` exit 0, byte-identical. The other test files that use `flat` pass.
- Tree: commit 04249be069b65461eaf3a836b99a8dfc2aa7776f, on 266301fc4 of T-P6-394
- Baseline-only: no
- Probes: 11 hand mutants killed. A twelfth showed a needless `types.resolve` (the front end writes every alias out), which is gone.
- Regenerated artifacts: one new recording
- Flakes: none
- Evidence: this entry
- Deviations: none
- Open: a `Set`, `Map` or function with a list as prototype is not looked at; no type of the program says that.
- Next: lands after T-P6-394.
