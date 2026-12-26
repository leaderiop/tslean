---
id: T-P6-257
title: "`t[k] instanceof Date` with a union key, beside a field of primitives, leaves `Date | (string & Date)`, and is refused"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-224, T-P6-212, T-P11-14]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/instanceof-of-a-keyed-read.test.ts"
  - "packages/front/test/fixtures/instanceof-of-a-keyed-read/**"
  - "packages/translate/test/instanceof-of-a-keyed-read.test.ts"
  - "packages/translate/test/fixtures/instanceof-of-a-keyed-read/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-257 — `instanceof` on a read by a key of a union

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf179-rev-T-P6-224, from a review probe. Loud: a located refusal.

## Goal
A read that `instanceof Date` found to be a `Date` is read as a `Date`, whatever empty intersections the checker leaves beside it.

## Why
```ts
interface T { readonly a: Date | string; readonly b: string | number }
export function f(k: "a" | "b", n: number, s: string): number {
  const d: Date = new Date(n); const t: T = { a: d, b: s }
  return t[k] instanceof Date ? t[k].getTime() : -1
}
```
is refused TSL-E214 ("`Date#getTime`: the receiver is not a `Date`"), and `t[k] instanceof Date ? t[k] : 1` TSL-E103 ("The union is not discriminated: Date | string & Date | number & Date"). Admitted: the same with `t.a`, with `const x = t[k]`, with `typeof t[k] === "object"`, and where both fields are `Date | string`. The checker narrows the type of each field by itself, and a field that holds no `Date` gives `string & Date`.

## Read first
- `packages/front/src/types/map-type.ts`: `mapUnion`, the refusal of an intersection
- T-P6-71 (branded strings: an intersection of a primitive that does have values), T-P6-248 (`string & any[]`)

## Instructions
1. Red first: the forms above, a method, a landing, and an assignment.
2. A primitive is never a `Date` value, so such a part of a union is dropped. A brand (`string & { readonly _brand: "x" }`) has values and must not be. State the rule for the intersections it drops; do not match the one example.
3. One owner of the rule with T-P6-248, if that task is done first.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/instanceof-of-a-keyed-read.test.ts packages/translate/test/instanceof-of-a-keyed-read.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `instanceof` of another constructor.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-14, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-14 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-14. When that is done, this task needs only a short review that its own acceptance holds.
