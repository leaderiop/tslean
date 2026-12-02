---
id: T-P2-77
title: "A union alias collected before the union that has a nested field's record as a member maps that field to an anonymous record; the checker path later gives the variant record, so a function that narrows the alias gets a second same-shape union"
phase: P2
lane: front
status: review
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

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** normal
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

- [x] both orders agree with Node in the real Lean compiler, no synthesized second union — `pnpm vitest run packages/translate/test/alias-variant-order.test.ts`
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Out of scope

- Synthesized-name collisions (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf30-impl-T-P2-62 · created
- Measured on `tsl/T-P2-62-schema-nested-record-identity` with a TSIR dump of both orders (TypeScript and Schema forms); see Why.

### 2026-12-02T18:20Z · wf36-impl-T-P2-77 · in-progress → review
- Did: `packages/front/src/types.ts` — the alias pass of `collectTypeDecls` registers every union alias (a `UnionType` target, or `typeof X.Type` of a `Schema.Union(` const: `isUnionAliasTarget`) as PENDING (`TypeMapCaches.pendingUnionAliases`, journaled, keyed by decl id, in declaration order). `objectRecordOf` asks `variantRecordOf(...) ?? pendingVariantRecordOf(...)`: an anonymous object with a literal (string/boolean) field that no collected union claims maps each pending union alias on TRIAL (checkpoint, map, `variantRecordOf`, rollback); the first that claims is mapped again for good (its own objects may then ask the aliases still pending, as at its own turn) and leaves the pending set, so its turn is skipped (`!pending.delete(id)`). A trial asks no further alias (`onDemandTrial`): one object costs at most one mapping per pending alias (nested trials are O(2^N), see the many-alias test). A non-claiming alias is rolled back and maps at its own turn exactly as before, so a module without the pattern maps byte-identically (corpus and goldens unchanged). `progress.current` names the alias being mapped and is handed back to the asking alias on return (panic attribution, `collectTypeDecls` set-aside). This is instruction 2's "resolve a later-declared union on demand" option.
- Red on main (instruction 1, real Lean + fresh Node, `alias-variant-order.test.ts` against `git show main:packages/front/src/types.ts`): extra unions `UnionWY-efaf3a532a37` (TypeScript form) and `UnionSWSY-2ac1974b6b16` (Schema form). LOUD, not a wrong value, as predicted: the TypeScript form is refused by the translator (`TSL-E512: function wuOf: result at body[0].value: UnionWY-… → WU has no conversion`, then TSL-E507 for wuVal/wuInnerTag); the Schema form reaches Lean and fails `Application type mismatch: … has type Union_WS but is expected to have type Union_UnionSWSYᵤ002D2ac1974b6b16`.
- Tests (new, `packages/translate/test/alias-variant-order.test.ts`, classified in `SPAWNING_TESTS`, membership-only hunk): (1) both orders × both forms (WU/BU later, KU/JU first, WS/SU Schema later), a 3-union chain AU→CU→EU where CU's OTHER variant has an EU-shaped field, and a later REFUSED union RU (symbol field, TSL-E102) that claims nothing: one union per alias, `WUW.inner`=`BUB`, `JUJ.inner`=`KUK`, `WSSW.inner`=`SUSB`, `AUA.inner`=`CUC`, `CUD.e`=`EUE`, the only anonymous record is `WRWR.inner`; 36 `#guard` rows (9 readers × 4 inputs) agree with Node in real Lean; (2) 20 union aliases with unclaimed tagged object fields: all typeOnly, unions in declaration order, under 60 s; (3) a checker panic (`1e999`) in WP after PU was mapped on demand for it refuses WP (TSL-E218), PU stays typeOnly.
- Acceptance:
  - `pnpm vitest run packages/translate/test/alias-variant-order.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → `138 corpus files byte-identical`
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 (a)/(b) path in the diff: `vitest.config.ts` change is a `SPAWNING_TESTS` entry only)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → `620 tasks valid` (1 warning: stale .plan/TRACKER.md, by design on a branch); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → `51 goldens byte-identical`; gen-corpus-lean `--check` as above; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/alias-variant-order.test.ts` → 9 passed.
- Pre-review gate: `npx vitest run packages/front` → 117 files, 7575 passed; `npx vitest run packages/translate` → 119 files, 2064 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh (one command each). Load was 20–70 during the runs (shared machine); no flake seen.
- Implementer mutations (each run with `alias-variant-order.test.ts`):
  - drop `?? pendingVariantRecordOf(...)` → test 1 (extra unions)
  - drop the `onDemandTrial` guard → test 2 (timeout, 240 s; exponential)
  - keep the trial mapping instead of rollback + remap → test 1 (`CUD.e` anonymous, extra union)
  - no rollback for a non-claiming trial → tests 1 and 2 (declaration order of unions)
  - `UnionType` not a candidate → test 1; `TypeQuery` not a candidate → test 1; `Schema.Union(` check inverted → test 1
  - drop `progress.current = asking` (hand back to the asking alias) → test 3 (PU refused TSL-E218 too)
  - survivors, equivalent on every reachable input: (a) the `tagged` precheck: without a literal string/boolean field `variantRecordOf` claims nothing, so every trial rolls back (cost only); (b) mapping an alias again at its turn after it was mapped on demand (`!pending.delete(id)` → `pending.delete(id)` without skip): the second mapping finds its union and records registered and writes the same alias entry (cost only); (c) not deleting at the turn (`pending.has` for `pending.delete`): an already-mapped alias left pending never claims on a later trial (its unions are already asked by `variantRecordOf` first) and is rolled back (cost only); (d) the `progress.current` write in the `isUnionAliasTarget` filter: it only reads node text (`schemaConstTextOf`), which no known input makes the checker panic on.
- Deviation (for the reviewer): an earlier draft's `!isDiagnostic(mapped)` guard on the claim was dropped for "whatever the trial registered decides", which is what the checker path sees after collection (a refused alias registers no union: the RU row pins it). A union alias refused only later (positivity, TSL-E109) now claims in both orders alike, so an alias using its variant is refused as a dependent in both orders (before: only when declared after it).
- Out of touches: none (`vitest.config.ts` is the `SPAWNING_TESTS` membership-only hunk, §8). No fixtures/README row: package-test fixtures, as T-P2-62's `schema-nested-record`.
- Open: none.

