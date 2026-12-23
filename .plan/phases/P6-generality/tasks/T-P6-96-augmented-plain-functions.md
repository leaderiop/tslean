---
id: T-P6-96
title: "An overload that a module augmentation adds to a plain function is not judged: the call takes the overload's result type"
phase: P6
lane: front
status: in-progress
owner: wf136-impl-T-P6-96
claimed_at: 2026-12-23T13:16Z
size: S
priority: critical-path
depends_on: [T-P6-93]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/augmented-functions.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/overload-implementations.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-374
---

# T-P6-96 — overloads added to a plain function by another declaration

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf134-impl-T-P6-93`, which met it while keeping its own refusals (it does not widen it).

## Goal
A function declaration with a body and no overload of its own, to which another declaration of the name adds a call signature (`declare module "./a.ts" { export function open(x: number): number }`), is refused `TSL-E230`, as the same case of an overload set is since T-P6-85.

## Why
Measured on `main` `6f33c716c`; TypeScript accepts the program:

```ts
// a.ts
export function open(x: number | string): number | string { return typeof x === "string" ? x.length : "lie" }
export function wide(x: number): number { return x }
// b.ts
import { open, wide } from "./a.ts"
declare module "./a.ts" { export function open(x: number): number; export function wide(x: number): 1 | 2 }
export function s(): number { return open(5) }
export function w(): 1 | 2 { return wide(7) }
```

All four functions are `extracted`. The call in `s` is typed `num` over a function whose TSIR result is the union: the Lean build fails there (loud, `Type mismatch`). `w` is typed by a claim nobody checks and raises no error (`wide(7)` is 7). `overloadGap` compares the count of call signatures, but only a set written in the file reaches it. With a default value, a pattern or an inferred result the function is refused already (`ownSignature`).

## Read first
- `packages/front/src/lower/module.ts` (`lowerOverloadSet`, `overloadGap`), `packages/front/src/lower/default-params.ts` (`ownSignature`)

## Instructions
1. Refuse the function when the checker lists more call signatures than the file writes; the message names the cause.
2. Say what a method merged from an interface (`class C { m… }` and `interface C { m… }`) does; its uses are refused today (`TSL-E230`).

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/augmented-functions.test.ts` → exit 0: the program above (`open`, `wide` refused, their callers with them), an augmentation that adds nothing to the function (extracted)
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Lowering such a set.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
