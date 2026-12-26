---
id: T-P6-280
title: "A union with a member that is an intersection of object types (`type A = { k: \"a\" } & { n: number }`) is refused TSL-E103"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-208, T-P6-212, T-P11-16]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/intersection-member-of-a-union.test.ts"
  - "packages/front/test/fixtures/intersection-member-of-a-union/**"
  - "packages/translate/test/intersection-member-of-a-union.test.ts"
  - "packages/translate/test/fixtures/intersection-member-of-a-union/**"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-280 — an intersection as a member of a union

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf180-impl-T-P6-208, from its probes. Loud: a refusal.

## Goal
A union whose member is an intersection of object types is the union of the merged records.

## Why
```ts
type UA = { readonly k: "a" } & { readonly n: number }
type UU = UA | { readonly k: "b"; readonly s: string }
function make(n: number): UA { return { k: "a", n } }
export function asUnion(n: number): UU { return make(n) }
```
`UU`, and with it every function that names it, is refused TSL-E103, although every member declares the tag `k`. `UA` alone is a record (`mapIntersection`, `MergedKN-…`). A tag shared by an intersection (`Base & { k: "a" }`) is a common way to write such a union.

## Read first
- `packages/front/src/types/map-type.ts`: `mapDiscriminatedUnion`, `discriminantCandidates` (the properties of a member), `mapIntersection`, `membersKey` (each member must be an object type)

## Instructions
1. Red first: the four lines above; a base shared by each member; an interface in the intersection; a member narrowed; the alias of the member at a result, a parameter and a cast (T-P6-208: one record).
2. A part that `mapIntersection` refuses refuses the union with the same code.
3. List every golden that changes, with the reason.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/intersection-member-of-a-union.test.ts packages/translate/test/intersection-member-of-a-union.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An intersection with a primitive (T-P6-257) or with `{}` (T-P6-265).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-16, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-16 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-16. When that is done, this task needs only a short review that its own acceptance holds.
