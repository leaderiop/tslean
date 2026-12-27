---
id: T-P6-398
title: "The union a value goes to decides its tag: a member with the tags of two unions is refused TSL-E500, and a union told apart by another property TSL-E512"
phase: P6
lane: translate
status: done
owner: obj-O5
claimed_at: 2026-12-27
size: M
priority: normal
depends_on: [T-P6-41, T-P6-164]
human_gate: null
touches:
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr/tag-reads.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/src/model-run/expr/logic.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/tag-of-the-target.test.ts"
  - "packages/front/test/fixtures/variant-shape-collision/input.ts"
  - "packages/front/test/variant-shape-collision.test.ts"
  - "packages/translate/test/tag-of-the-target.test.ts"
  - "packages/translate/test/fixtures/tag-of-the-target/**"
  - "packages/translate/test/variant-shape-collision.test.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/fixtures/narrowed-to-some-variants/**"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/fixtures/narrowing-filters/**"
  - "packages/translate/test/recorded/**"
  - "packages/front/test/recorded/**"
  - "packages/cli/test/drt-variant-shape-collision.test.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
  - "fixtures/README.md"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
kpis: [TSL-C3]
adrs: [ADR-EL-024]
evidence: []
ccr: CCR-EL-432
---

# T-P6-398 — the tag of the union a value goes to

> **Filed 2026-12-27 by obj-O5** from two lines of "Found on the way" of O5 (T-P6-279, T-P6-349). One general rule, so one case (PROTOCOL §16). Loud: both programs are refused.

## Goal
A value that carries the tags of two unions reads the same through either of them, in Lean and in Node: after a test, a spread, a call and a conversion. The union the value goes to says which property tells it apart.

## Why
```ts
type S = { readonly ok: true; readonly v: number }
type F = { readonly ok: false; readonly e: string; readonly kind: "io" }
type G = { readonly kind: "net"; readonly n: number }
const f = (v: S | F): number => (v.ok ? v.v : v.e.length)          // TSL-E500: the record of F leaves `kind` out (of F | G)
type C = { readonly code: "1"; readonly kind: "2"; readonly n: number } | { readonly code: "2"; readonly kind: "1" } | { readonly code: "3"; readonly kind: "1" }
const c = (n: number): C => n > 2 ? { code: "3", kind: "1" } : n > 1 ? { code: "2", kind: "1" } : { code: "1", kind: "2", n }  // TSL-E512
```
The record of a variant leaves its tag out. Where two unions leave out different properties of one member, each record holds the tag the other leaves out: they say the same and are two Lean types. The conversion of a union looks for the variant by the value of the tag without asking which property has it.

## Read first
- `packages/translate/src/expr/narrowing.ts`: `variantNarrowing`, `classNarrowing`, `variantsNarrowing`
- `packages/translate/src/convert.ts`: `unionIntoUnion`, `tagOfRecord`, `rebuildRecord`
- `packages/translate/src/model-run/claims.ts`: `claims`, `holds`
- `packages/front/src/ownership/exact.ts`: `variantInjections`

## Instructions
1. Red first, in Node and in real Lean: both programs; the member after a test, a spread, a call, in a field, a list, an option, a map, a callback; both orders of declaration; a generic and an imported member; the union into the wider one and back.
2. Rebuild a record only where every tag is known by a type the value was checked to have. A predicate that claims a tag the variant does not say stays refused.
3. The reference run judges a claim by the same rule as the Lean text.
4. T-P6-372 (review) moves code out of `narrowing.ts` and `convert.ts`: the files are shared, the diff stays in the functions of the rule.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/tag-of-the-target.test.ts packages/front/test/tag-of-the-target.test.ts` → exit 0, red before the change, with Node-vs-Lean rows
- [x] `npx vitest run packages/translate/test/variant-shape-collision.test.ts packages/translate/test/narrowed-to-some-variants.test.ts` → exit 0
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] `node scripts/record-tsir.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The read of a property that every variant has and that is not the tag (`c.kind` on a `C`), refused TSL-E500 with a hint.
- A member that has several tags in one property (`kind: "a" | "b"`), T-P6-338.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T04:10Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- One branch, `tsl/O5-one-type-of-a-union`, and one handoff, in T-P6-279, for T-P6-279, T-P6-305, T-P6-349, T-P6-398 and T-P6-341 (decision of the orchestrator after the review of slice 1).
- A member of two unions holds the tag of neither, so nothing has to exchange one for the other: what is left of this task is the conversion of a union to one told apart by another property.

### 2026-12-27T14:09Z · obj-O5 · claimed → review
The handoff is in T-P6-279: one branch, `tsl/O5-one-type-of-a-union`, and one entry for the five tasks, with the results of this task's commands.

### 2026-12-27T17:28Z · obj-O5-rev-1 · review → done (approved)
The review and the gate of the slice are in T-P6-279.
