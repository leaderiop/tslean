---
id: T-P0-68
title: "A property of a function value (`f.v`, a TypeScript expando assignment) is read by extracted code and the emitted Lean does not elaborate; a top-level write to it is not module state for T-P2-56"
phase: P0
lane: front
status: in-progress
owner: wf30-impl-T-P0-68
claimed_at: 2026-12-01T15:10:06Z
size: S
priority: normal
depends_on: [T-CHK-13]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/function-expando-properties.test.ts"
  - "packages/front/test/fixtures/function-expando-properties/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/module-init-names.test.ts"
  - "packages/translate/test/function-expando-properties.test.ts"
  - "packages/translate/test/fixtures/function-expando-properties/**"
kpis: [TSL-S2, TSL-M2]
adrs: []
evidence: []
ccr: null
---

# T-P0-68 — Function expando properties

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** the T-P2-56 reviewer (2026-09-30), probing module state written at load.

## Goal

A read of a property of a function value is refused by the front end, located (or modelled with the writes that set it), never handed to the translator; a function with expando properties holds module state for EL-COMP-005 §2.1.

## Why (measured on the T-P2-56 branch, real Lean vs Node)

```ts
const f = (): number => 1
f.v = 1
f.v = 5
export const fVal = (n: number): number => f.v + n

export function h(): number { return 1 }
h.v = 1
h.v = 5
export const hVal = (n: number): number => h.v + n
```

`fVal`, `hVal`, `f` and `h` are `extracted`; the statements `f.v = 5` / `h.v = 5` are refused `TSL-E242`, but a function does not hold state for the T-P2-56 rule, so their readers stay extracted. Node returns 5 / 7 at 0 / 2; the emitted Lean does not elaborate (`Invalid field 'v': The environment does not contain 'Function.v'`). Not silent today (the build fails), but a translator change that models the read would make it silently read the declaration's first value.

## Instructions

1. Refuse a member read on a value whose type is a function type with expando members (or any property read on a function other than modelled built-ins), located, with a registered code.
2. In `module-init.ts`, a function declaration or a `const` bound to a function whose symbol has expando members holds state (refused `TSL-E244` when written by unmodelled code, readers `TSL-E217`).
3. Rows against Node in real Lean (the probe above): each refused or agreeing.

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/function-expando-properties.test.ts`, `packages/front/test/fixtures/function-expando-properties/**`, `packages/front/test/lower-expr.test.ts`, `packages/front/test/module-init-names.test.ts`; `packages/translate/test/**` → `packages/translate/test/function-expando-properties.test.ts`, `packages/translate/test/fixtures/function-expando-properties/**`
