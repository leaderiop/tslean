---
id: T-P6-786
title: "`Object.keys`, `Object.values` and `Object.hasOwn` of a `Record` are refused"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-328]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/model-run/library/table.ts"
  - "packages/smt/src/encode.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/test/keys-of-a-record.test.ts"
  - "packages/front/test/fixtures/keys-of-a-record/**"
  - "packages/translate/test/keys-of-a-record.test.ts"
  - "packages/translate/test/fixtures/keys-of-a-record/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "spec/components/015-jscollections-semantics.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-786 — `Object.keys`, `Object.values` and `Object.hasOwn` of a `Record` are refused

> **Filed 2026-12-31 by obj-O7** on the coordinator's order: it was instruction 1 of T-P6-327, and its files are held by T-P6-328.

## Goal
The three calls over a string-keyed plain object extract as `Object.entries` of the same object does.

## Why
`Object.entries(r)` of a `Record<string, V>` is the call form `Object.entries:record`. `keys`, `values` and `hasOwn` of the same value are refused `TSL-E305`, though the model holds the same keys.

## Read first
- `packages/tsir/src/builtins/forms.ts`: `OBJECT_ENTRIES_RECORD`, the form to follow
- `packages/translate/src/facade.ts`: `"Object.entries:record"`, and `TsLean.JsMap.ownEntries` in `lean/TsLean/Map.lean`
- `packages/front/src/ownership/exact.ts`: where `TSL-E305` leaves `entries` of such an object out
- [T-P6-327](T-P6-327-record-keys-and-index-signatures.md): the interface with an index signature, which is such an object too

## Instructions
1. `keys` and `values` come from the model that `entries` uses, in the same order of the keys.
2. `hasOwn(r, k)`, `k` a string, is accepted only where the model can know that `r` has no key that is not enumerable. Else it stays refused.
3. An object that can have more keys than its type stays refused where `entries` of it is.

## Measured with Node on 2026-12-31
- `keys`, `values` and `entries` give the same keys in the same order: `"0"` and `"4294967294"` first, ascending; `"4294967295"`, `"01"`, `"-1"`, `"1.5"` with the others, as they were made. An own `__proto__` (`JSON.parse`, a computed key, `Object.fromEntries`) is a key like any other; `r["__proto__"] = 5` makes none.
- **`hasOwn` differs for a key that is not enumerable:** after `Object.defineProperty(r, "hid", { value: 9, enumerable: false })`, `Object.hasOwn(r, "hid")` is `true` and `Object.keys(r)` leaves it out. The model holds the enumerable keys only, so it would answer `false`.
- `hasOwn(r, "toString")` is `false`.

## Acceptance criteria
- [ ] `keys` and `values` equal Node, also with integer-like keys, `__proto__` and no key at all
- [ ] a row shows `hasOwn` refused where a key that is not enumerable can be there, and one shows it equal to Node where it is accepted
- [ ] `npx vitest run packages/front/test/keys-of-a-record.test.ts packages/translate/test/keys-of-a-record.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- `forms.ts` and `facade.ts` are shared hubs (PROTOCOL §8.1): local additions only, and the claim commit records the share.

## Out of scope
- A `Record` whose key is a union of literals: it is a record with fields.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
