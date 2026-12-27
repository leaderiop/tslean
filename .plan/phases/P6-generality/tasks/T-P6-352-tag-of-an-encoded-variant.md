---
id: T-P6-352
title: "The DRT gate reads a returned `{ _tag: \"Q\", v: 1 }` as the variant `A` its type says: a wrong tag, or none, is agreement"
phase: P6
lane: drt
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T01:42Z
size: S
priority: critical-path
depends_on: [T-P6-340, T-P6-277, T-P6-305]
human_gate: null
touches:
  - "tests/check-builtin-ids.test.ts"
  - "packages/tsir/src/value.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/tsir/test/tag-of-an-encoded-variant.test.ts"
  - "packages/tsir/test/literal-tag-unions.test.ts"
  - "packages/drt/test/tag-of-an-encoded-variant.test.ts"
  - "packages/cli/test/drt-tag-of-an-encoded-variant.test.ts"
  - "packages/cli/test/fixtures/tag-of-an-encoded-variant/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - ".reports/tsl/drt/mutation.json"
  - "scripts/drt-mutation.mjs"
  - "scripts/drt-mutation.d.mts"
  - "scripts/check-steps/86-drt-mutation-fresh.mjs"
  - "tests/drt-mutation-fresh.test.ts"
  - "tests/drt-mutation-post-state.test.ts"
  - "spec/process/definitions-of-done.md"
  - "vitest.config.ts"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/20fea8f3e52bfeb0dcf59c8ec8e8f4308c2b919503f3d771834a02ac0143c088.json.gz"
  - "packages/translate/test/recorded/f659cb22d610ca654b602dc7e87cfdae15669ff20734a6f1226e414200767ce7.json.gz"
  - "packages/translate/test/recorded/requests/cli/drt-tag-of-an-encoded-variant.json"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-429
---

# T-P6-352 — the tag of an encoded variant

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf196-impl-T-P6-340, from its survey of what else builds a program record. **A divergence the DRT gate does not see**, so a false `TESTED` where the translation of a tag is wrong.

## Goal
A JavaScript value is encoded at the type of a variant only if it has the tag of the variant. Any other value is no value of the type, as at the union.

## Why
```ts
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
export function made(t: string): A { return JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as A }
```
`ValueCodec.encode` (`packages/tsir/src/value.ts`) checks the tag of a value at `U` ("unknown tag "Q" of union U"). At `A`, and at a record with a field of type `A`, `encodeRecordAt` reads the fields the TSIR record declares, and the tag is none of them: `{ _tag: "Q", v: 1 }`, `{ v: 1 }` and `{ _tag: "A", v: 1 }` are all `{"rec":[["v",{"int":"1"}]]}` (measured on `main` at 9118b41c3). `packages/drt/src/run.ts#captureNode` encodes Node's result with it, and so the gate compared `made("Q")` with the variant `A` of Lean and saw no difference, until T-P6-340 made Lean fail there. The next such fault would be hidden too.

## Read first
- `packages/tsir/src/value.ts`: `encodeRecordAt`, the case `union` of `encodeAtPath`, `inhabits`
- `packages/drt/src/run.ts`: every `encodeAt`, and what the gate does with a value that has no encoding
- `packages/translate/src/expr.ts`: `recordTags` (the tags a reader takes from a type); the codec needs those of a variant only, a literal field is compared already

## Instructions
1. Red first: the three values above at `A`, in a field, an option, a list, a tuple and a map, a boolean tag, and a record that is a variant of two unions. In the gate: a function whose Lean result is made to be the variant where Node has another tag must be a divergence.
2. Compare the tag in `encodeRecordAt`, for every caller. The encoding itself does not change.
3. Say what each caller of `encodeAt` does with the new failure. A result of Node that is no value of its type must not be skipped silently.

## Acceptance criteria
- [ ] `npx vitest run packages/tsir/test/tag-of-an-encoded-variant.test.ts packages/drt/test/tag-of-an-encoded-variant.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The Lean side of the codec: the encoded record holds no tag to compare.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T02:50Z · obj-O1-277 · note for the rebase over T-P6-277 (asked by the orchestrator)
- `buildRecordAt` in `packages/drt/src/arbitrary.ts` has two changes that git merges cleanly but that meet in meaning: T-P6-277 draws an optional field absent, present, or present as `undefined`, and this task then gives the record its tag. If the tag property itself is optional, or the variant has an optional field, both must hold: this task needs a test that draws such a variant after its rebase.
