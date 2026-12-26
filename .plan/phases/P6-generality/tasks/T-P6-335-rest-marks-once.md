---
id: T-P6-335
title: "`restMarks` writes the marks of a declaration again on every path to it: the translation takes a time exponential in the depth of types that mention another twice"
phase: P6
lane: translate
status: claimed
owner: obj-O7
claimed_at: 2026-12-26T21:37Z
size: S
priority: normal
depends_on: [T-P6-295]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/test/held-types-compared-once.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-335 — the marks of rest functions, once per declaration

> **Filed 2026-12-26 by wf191-impl-T-P6-295**, found while measuring T-P6-295 (the same on the tree before it: 11.0 s before, 11.9 s after).

## Goal
A conversion between two types compares their rest functions in a time linear in the number of declarations.

## Why
14 unions, each with a variant that has two fields of the union before it (`type U1 = { k: "a"; l: U0; r: U0 } | { k: "b"; n: number }`), and 40 functions on the last one: `translate` takes 12 s, and twice as long for each further union. The profile gives `restMarks` (`packages/translate/src/convert.ts`) nearly all of it. The text it builds is as long as the number of paths. T-P6-295 found the same shape of walk in `shapes.ts` and made it one answer per declaration.

## Read first
- `packages/translate/src/convert.ts`: `restMarks`, `plan`
- `packages/translate/src/shapes.ts`: `programShapes` (one answer per declaration)

## Instructions
1. Red first: the chain above, with a bound on the number of declarations read, not on the time.
2. Answer once per declaration: most declarations hold no rest function and mark nothing. Keep the rule that a recursive type marks nothing more.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/mutation-convert.test.ts` → exit 0, the new case red before the fix
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What a rest function converts to.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
