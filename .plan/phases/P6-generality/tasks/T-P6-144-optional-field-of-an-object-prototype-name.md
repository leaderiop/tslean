---
id: T-P6-144
title: "An optional field named as an Object.prototype member is read as absent where the object inherits it"
phase: P6
lane: front
status: in-progress
owner: wf146-impl-T-P6-144
claimed_at: 2026-12-24T19:05Z
size: S
priority: critical-path
depends_on: [T-P6-120]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/object-prototype-field.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-144 — an optional field that `Object.prototype` supplies

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-rev-T-P6-120`, which met it while probing optional fields of a merged class. No class is involved.

## Goal
No extracted function reads an optional field as absent when the object inherits a member of that name from `Object.prototype`.

## Why
A silent wrong translation. TypeScript accepts:

```ts
export interface C { readonly hasOwnProperty?: (k: string) => boolean }
const v = (c: C): boolean => c.hasOwnProperty === undefined
export const w = (): boolean => v({})
```

Everything is `extracted`. The Lean builds `{ hasOwnProperty := none }` and returns `(c.hasOwnProperty).isNone`, which is true; Node gives `false`, because the read finds `Object.prototype.hasOwnProperty`.

- `extracted` too, with Node `false`: `propertyIsEnumerable`, `toLocaleString`, and `"__proto__"` read as `c["__proto__"]`.
- Refused already: `toString` and `valueOf` (`TSL-E310`), `isPrototypeOf` with its library type (`TSL-E100`, for the parameter type `Object`).
- The same holds for a class merged with such an interface (`new C()`).

Measured on the branch of T-P6-120 rebased onto `9539f4fe8`: outcomes and Lean text; the Lean was not evaluated.

## Read first
- `isRealmMember` and `accessorRefusal` in `packages/front/src/ownership/realm.ts`, and their two uses in `types/structural.ts` and `types/collect.ts`; `objectPrototypeKeys` in the Lean library (T-P2-158), the list of names

## Instructions
1. Refuse a record type with an optional field of a name that `Object.prototype` has, located at the type. Compare the complete list of names with the running Node in the test.
2. Say what happens to a required field of such a name: every object of the type has its own, unless it was widened from one that has not.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/object-prototype-field.test.ts` → exit 0, red before the fix: each name of `Object.prototype` as an optional field (interface, type literal, merged class) is refused; another name is extracted
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A member that a class prototype supplies (T-P6-141).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
