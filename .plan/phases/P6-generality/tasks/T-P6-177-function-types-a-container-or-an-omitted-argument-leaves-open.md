---
id: T-P6-177
title: "An array of functions that nothing calls, and a dropped optional parameter, leave a type open in Lean"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-169]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/open-function-types.test.ts"
  - "packages/translate/test/fixtures/open-function-types/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-177 — function types that a container or an omitted argument leaves open

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf157-impl-T-P6-169`.

## Goal
Both functions below are emitted so that Lean accepts them.

## Why
Extracted and emitted with no refusal, rejected by Lean ("don't know how to synthesize implicit argument"). Loud, never a wrong value. Measured on T-P6-169's branch, and the same on main before it:

```ts
export function arrayOfFns(v: number): number { const xs = [(n: number): number => n + 1]; return xs.length }
export function droppedOption(v: number): number { const f: (n?: number) => number = () => 1; return f() }
```

T-P6-169 ascribes a local whose own type is a function. In the first the function is an item of an array; in the second the call passes a bare `none`, which does not name the type of the parameter the value drops.

## Read first
- `leavesFunctionOpen`, `usesFixErrorType` and `holdsOnlyNils` in `packages/translate/src/stmt.ts` (T-P6-163, T-P6-169)

## Instructions
1. Record the failures red through the real compiler, with a tuple and a nested array of functions, and with an argument that is a nil.
2. Ascribe the declared type to these locals. Any other local keeps its text.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/open-function-types.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A local whose own type is a function that nothing calls or that only throws (T-P6-169).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
