---
id: T-P6-199
title: "A call that omits a required parameter of type `void` is refused"
phase: P6
lane: translate
status: in-progress
owner: wf169-impl-T-P6-199
claimed_at: 2026-12-25T08:23Z
size: S
priority: normal
depends_on: [T-P6-165]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/omitted-undefined-argument.test.ts"
  - "packages/translate/test/fixtures/omitted-undefined-argument/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-199 — an omitted argument whose required parameter is `void`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf159-impl-T-P6-165`.

## Goal
A call that omits a trailing required parameter of type `void` passes the value `undefined`.

## Why
TypeScript lets a call omit a trailing parameter of type `void` that is not marked optional. The translator refuses it `TSL-E500` ("omits its parameter 2 of 2, which is not optional"). Loud, never a wrong value. T-P6-165 kept it out of its rule and pins the refusal in `refused.ts`:

```ts
function required(n: number, x: void): number { return x === undefined ? n : 9 }
export function omittedVoid(): number { return required(4) }
```

## Read first
- `omittedArguments` in `packages/translate/src/expr.ts` (T-FLOW-27, T-P6-165)

## Instructions
1. Move `omittedVoid` from `refused.ts` to `input.ts` with its row, and record it red.
2. Pass the value of `undefined` where the omitted parameter's resolved type is `void`. Keep a refused row for a parameter that is neither an option nor holds only `undefined` (hand-built TSIR, as in `omitted-optional-argument.test.ts`).

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/omitted-undefined-argument.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A type argument that makes a required parameter `void` where the front end refuses the instance.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
