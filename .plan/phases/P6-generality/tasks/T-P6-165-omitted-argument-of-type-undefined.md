---
id: T-P6-165
title: "A call that omits an optional parameter whose type is only `undefined` is refused"
phase: P6
lane: translate
status: in-progress
owner: wf159-impl-T-P6-165
claimed_at: 2026-12-25T07:52Z
size: S
priority: normal
depends_on: [T-P6-155]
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

# T-P6-165 — an omitted argument whose parameter holds only `undefined`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf151-rev-T-P6-155`.

## Goal
A call that omits a trailing optional parameter of type `undefined` passes the value `undefined`.

## Why
Refused `TSL-E500` ("omits its parameter 1 of 1, which is not optional"). Loud, never a wrong value. `x?: undefined` was always refused. `x?: void`, and `x?: T` with `T` bound to `void`, were accepted until T-P6-155 gave them the type `undef` instead of an option of `void`:

```ts
function tail(n: number, x?: void): number { return x === undefined ? n : 9 }
export function omitted(): number { return tail(4) }
function maybe<T>(x?: T): number { return x === undefined ? 1 : 9 }
export function generic(): number { return maybe<void>() }
function only(x?: undefined): number { return x === undefined ? 1 : 9 }
export function undef(): number { return only() }
```

## Read first
- `omittedArguments` in `packages/translate/src/expr.ts` (T-FLOW-27): only an option has an absent value to pass

## Instructions
1. Record the three refusals red.
2. Pass the value of `undefined` where the omitted parameter's resolved type is `undef`. A parameter of any other type that is no option stays refused.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/omitted-undefined-argument.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The default of a parameter of type `undefined` (`x: undefined = undefined`, `TSL-E230`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
