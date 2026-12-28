---
id: T-P6-406
title: "`Object.freeze` of a literal that holds a list, a `Map` or a `Date` is refused TSL-E305"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-27T14:46Z
size: S
priority: normal
depends_on: [T-P6-344]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/object-in-a-constraint.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/input.ts"
  - "packages/translate/test/object-in-a-constraint.test.ts"
  - "packages/translate/test/fixtures/object-in-a-constraint/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-442.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-442
---

# T-P6-406 — `object` in the constraint of a type parameter

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O5, on the coordinator's order, after a finding of the review of T-P6-344. Loud: a located refusal, older than T-P6-344.

## Goal
A value is not refused because a callee knows it as `object`. A constraint that names a real record shape still refuses what would lose a property there.

## Why
```ts
export const f = (us: readonly string[]): number => { const r = Object.freeze({ us }); return r.us.length } // TSL-E305
```
For a literal TypeScript takes the overload `freeze<T extends { [idx: string]: U | null | undefined | object }, U extends string | bigint | number | boolean | symbol>(o: T): Readonly<T>`. `libraryCallFlowRefusal` (`packages/front/src/lower/call-flows.ts`) relates the argument to the base constraint of `T`. The type mapper makes a record with no fields of `object`, so R1 finds that a list lands at a declared record. That record declares no field that the list could lose, and the value has the type `Readonly<T>` after the call: nothing is converted. Spec 007 §6 already says that `object` in a constraint is no finding. `Object.seal`, `Object.freeze<U>({ us })` and a record whose fields are records are accepted.

## Instructions
1. Red first: list, `Map` and `Date` fields, a mapped list beside a nested record.
2. Only in the reading of a constraint, `object` finds nothing, and the instantiated parameter type decides afterwards. `object` as the type of a parameter stays refused.
3. A constraint that has `object` beside a record shape refuses a value that would land at the shape and lose a property.
4. Say what generic functions of the program with `T extends object` and `T extends Record<string, object>` do.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/object-in-a-constraint.test.ts packages/translate/test/object-in-a-constraint.test.ts packages/front/test/call-flows.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each kind of field
- [ ] Refused as before: `object` as a parameter type, a record shape beside `object`, a write into a frozen list
- [ ] `node scripts/record-tsir.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A call of a function of the program whose parameter has the type `object`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
