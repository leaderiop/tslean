---
id: T-P2-77
title: "A union alias collected before the union that has a nested field's record as a member maps that field to an anonymous record; the checker path later gives the variant record, so a function that narrows the alias gets a second same-shape union"
phase: P2
lane: front
status: in-progress
owner: wf36-impl-T-P2-77
claimed_at: "2026-12-02T16:31:15Z"
size: S
priority: normal
depends_on: [T-P2-62]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/test/alias-variant-order.test.ts"
  - "packages/translate/test/fixtures/alias-variant-order/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P2-77 — a nested field's record does not depend on the declaration order of the unions

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P2-62 (wf30-impl-T-P2-62, 2026-12-01).

## Goal

The record a nested object field maps to is the same whether the union that has that record as a variant is declared before or after the alias that uses the field. Then a function that narrows the alias refs the alias's own union and no second same-shape union is emitted.

## Why (measured on the T-P2-62 branch, typescript@7.0.2)

`objectRecordOf` (T-P2-62: the one identity rule of the checker path and the Schema text path) resolves a field's fields to a collected union's VARIANT record (`variantRecordOf`) when one exists. The alias pass maps aliases in declaration order, so a variant that is collected LATER is not found yet:

```ts
export type WU = { _tag: "W"; inner: { _tag: "B"; m: string }; v: number } | { _tag: "Y"; m: number }
export type BU = { _tag: "B"; m: string } | { _tag: "X"; q: boolean }
export const wuOf = (n: number): WU => (n === 0 ? { _tag: "W", inner: { _tag: "B", m: "hey" }, v: 2 } : { _tag: "Y", m: n })
export const wuVal = (n: number): number => { const w = wuOf(n); return w._tag === "W" ? w.inner.m.length + w.v : w.m }
```

TSIR: `WUW.inner` refs the anonymous `Record_tagM-5e9246144bf4`; `wuVal`'s narrowed `w` maps (after every alias is collected) with `inner` → `BUB`, giving a second record `Record_tagInnerV-…`. With `BU` declared first, `WUW.inner` is `BUB` and nothing extra appears. The same holds on the Schema text path (`const WU = Schema.Union([TW, SY])` before `const BU = Schema.Union([SB, SX])`, `TW`'s field `inner: SB`): `WUW.inner` is the anonymous record and `wuVal` gets a synthesized `UnionWY-…`. Pre-existing on main for the TypeScript form; T-P2-62 made the Schema form agree with it, order included. Expected to be LOUD (a Lean type mismatch, as T-P2-62's probe measured), not a wrong value: confirm in real Lean.

## Instructions

1. Reproduce both forms (TypeScript and Schema) in real Lean against Node; red on main.
2. Make the identity order-free, e.g. collect union variants (the names and tag fields of every alias union) before mapping any alias's fields, or resolve a later-declared union on demand, whichever keeps the corpus byte-identical.
3. Corpus byte-identical (`gen-corpus-lean --check`, `gen-tsir-goldens --check`).

## Acceptance criteria

- [ ] both orders agree with Node in the real Lean compiler, no synthesized second union — `pnpm vitest run packages/translate/test/alias-variant-order.test.ts`
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Out of scope

- Synthesized-name collisions (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf30-impl-T-P2-62 · created
- Measured on `tsl/T-P2-62-schema-nested-record-identity` with a TSIR dump of both orders (TypeScript and Schema forms); see Why.
