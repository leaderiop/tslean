---
id: T-P2-62
title: "A Schema.Union alias mapped by declaration text gives a nested Struct/TaggedStruct field a record that the checker path does not reuse: functions that narrow the alias get a second same-shape union and fail in Lean"
phase: P2
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P2-52]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/test/schema-nested-record.test.ts"
  - "packages/translate/test/fixtures/schema-nested-record/**"
  - "vitest.config.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P2-62 — nested schema records share one identity across the text and checker paths

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P2-52 (wf19-impl-T-P2-52, 2026-12-01).

## Goal

When a `Schema.Union` alias maps from its declaration text (T-P1-15/17, T-P2-52), a member field whose schema is itself a `Schema.Struct` or `Schema.TaggedStruct` const maps to the same record the checker path gives that field's type. Then `namedUnionOf` recognizes the alias's union when a function narrows a value of it, and no second same-shape union is emitted.

## Why (measured, typescript@7.0.2, real pipeline, Lean 4.34.0)

```ts
import * as Schema from "effect/Schema"
const SB = Schema.Struct({ _tag: Schema.Literal("B"), m: Schema.String })
const TW = Schema.Struct({ _tag: Schema.Literal("W"), inner: SB, v: Schema.Number })
const SY = Schema.Struct({ _tag: Schema.Literal("Y"), m: Schema.Number })
const WU = Schema.Union([TW, SY])
export type WU = typeof WU.Type
export const wuOf = (n: number): WU => { if (n === 0) return { _tag: "W", inner: { _tag: "B", m: "hey" }, v: n + 2 }; return { _tag: "Y", m: n } }
export const wuVal = (n: number): number => { const w = wuOf(n); return w._tag === "W" ? w.inner.m.length + w.v : w.m }
```

`WU` maps by text: `WUW.inner` refs the anonymous `Record_tagM-…` that `mapSchemaTypeText` registers. In `wuVal`, the checker path maps `w`'s type to a synthesized `UnionYW-…` instead of `WU`, because `namedUnionOf` compares field types with `sameType` and the checker's record for `inner` has a different id. Lean then fails: `Application type mismatch: w has type Union_WU but is expected to have type Union_UnionYWᵤ002D…` (11 errors, `wuVal` and a reader of `w.inner._tag`). The same happens with a `Schema.TaggedStruct("W", { inner: TB, … })` member since T-P2-52. It is LOUD (Lean compile error, no wrong value). On main before T-P2-52 the TaggedStruct form was refused TSL-E103 at the alias; the Struct form already failed this way.

## Read first

- `packages/front/src/types.ts`: `mapSchemaTypeText` (Struct / TaggedStruct branches, `registerAnonymousRecord`), `namedUnionOf`, `sameType`, `mapSchemaUnionMembers`.
- T-P2-52's test `packages/translate/test/schema-tagged-struct.test.ts` (`WU` / `wuOf` rows left out the narrowing readers for this reason).

## Instructions

1. Make the text path and the checker path agree on a nested schema record's identity (or make `namedUnionOf` compare structurally through anonymous records), whichever the code supports without changing corpus output.
2. Test the probe above (Struct and TaggedStruct fields) in real Lean against Node: narrowing, nested field reads, nested `_tag`. It must be red on main.
3. Corpus byte-identical (`gen-corpus-lean --check`, `gen-tsir-goldens --check`).

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler — `pnpm vitest run packages/translate/test/schema-nested-record.test.ts`
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Out of scope

- Synthesized-name collisions (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf19-impl-T-P2-52 · created
- Probe above on the T-P2-52 branch (`tsl/T-P2-52-tagged-struct-text`): 11 Lean errors with Struct fields (pre-existing) and the same with TaggedStruct fields.
