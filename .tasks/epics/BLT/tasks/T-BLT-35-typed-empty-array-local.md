---
id: T-BLT-35
title: "An empty array literal bound to a typed local is emitted as an untyped `[]`: Lean cannot elaborate `xs.length` on it"
phase: BLT
lane: translate
status: in-progress
owner: wf12-impl-T-BLT-35
claimed_at: "2026-11-30T06:40:43Z"
size: S
priority: normal
depends_on: [T-BLT-34, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-OUT-14]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/empty-array-local.test.ts"
  - "packages/translate/test/fixtures/empty-array-local/**"
  - "packages/translate/test/rest-params.test.ts"
  - "vitest.config.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.44]
fulfils: []
relates: [T-BLT-34, T-CHK-14]
---

# T-BLT-35 — Typed empty array literal

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-CHK-14 implementer (`[impl-chk14]`). Pre-existing on `main`, not generic-specific; a loud Lean elaboration error, never a silent wrong value.

## Goal
`export function plainEmpty(n: number): number { const xs: number[] = []; return n + xs.length }` translates to Lean that elaborates and agrees with Node.

## Why
The translation is `let xs := []` followed by `TsLean.Array.length xs` (`xs : List (?m n)`), and Lean reports `don't know how to synthesize implicit argument α`. The element type is known from the declared local type; the emitted list literal carries no ascription. Reproduced on `main` with the real compiler (`lean()` probe) while writing the T-CHK-14 Node-vs-Lean rows (the first draft of `g<T = number>` used the same shape).

## Findings addressed
- C03.44: closed.

## Acceptance criteria
- [ ] a Node-vs-Lean row for the program above (and the generic `const xs: T[] = []` of a monomorphized instance) passes through `lean()`
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
