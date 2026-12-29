---
id: T-P6-357
title: "Text that starts a line with `//@` inside a template literal or a block comment is read as a specification: TSL-E260 or TSL-E261"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-29T13:36Z
size: S
priority: normal
depends_on: [T-P6-326]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/comments.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/specification-text.test.ts"
  - "packages/front/test/comments-and-checker-panic.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "packages/front/test/fixtures/specification-text/**"
  - "fixtures/README.md"
  - ".plan/mutation-scope.json"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-357 — a specification is a comment, not a text

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf196-impl-T-P6-326, from its probes. Loud, never a wrong value.

## Goal
Only a `//` comment is read as a specification, or counted as a use of `@ts-ignore`.

## Why
````ts
export const doc = `
//@ requires x > 0
export function f() {}
`                                      // TSL-E261
/*
//@ ensures __result > 0
*/                                     // TSL-E261
````
`scanSpecAnnotations` splits the text of the file into lines, and does not know what a line is part of. `scanTsIgnoreComments` does the same: a text that mentions `@ts-ignore` is an assumption of the report.

## Read first
- `packages/front/src/specs.ts`: `scanSpecAnnotations`, `isSpecLine`
- `packages/front/src/trust.ts`: `scanTsIgnoreComments`

## Instructions
1. Red first: both forms, a text in an expression of a template, a regular expression and a JSX text that hold `//`, a comment inside `${…}` (a comment: read).
2. One list of the comments of a file, read from its syntax tree, for both scans. `trust.ts` counts a block comment too, as the checker does for `/* @ts-ignore */`: confirm against the checker which forms suppress an error.
3. No comment that is a specification or a suppression today is lost.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/specification-text.test.ts` → exit 0, red before the fix
- [ ] `npx vitest run packages/front/test/specs-wiring.test.ts packages/front/test/comments-and-checker-panic.test.ts packages/front/test/assumption-lint.test.ts` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
