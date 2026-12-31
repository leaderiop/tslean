---
id: T-P6-786
title: "`Object.keys`, `Object.values` and `Object.hasOwn` of a `Record` are refused"
phase: P6
lane: front
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-31T17:14Z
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
  - "packages/translate/src/model-run/library/keyed.ts"
  - "packages/tsir/test/forms-site-facts.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/test/opaque-entries.test.ts"
  - "packages/translate/test/support/opaque-entry-rows.ts"
  - "packages/translate/test/support/hidden-arguments.ts"
  - "packages/translate/test/hidden-arguments-end-to-end.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/front/test/object-entries-records.test.ts"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/016-construct-coverage.md"
  - "packages/front/test/dictionary-prototype.test.ts"
  - "packages/front/test/fixtures/dictionary-prototype/input.ts"
  - "spec/changes/CCR-EL-791.md"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/qadi-e2e.json"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-791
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

## Amendment, 2026-12-31 (obj-O7-rev-421)
Ten paths are added to the touches, allowed by the coordinator:
- `model-run/library/keyed.ts`: the reference rows of the three forms, so that a module constant which one of them makes is checked. Shared with T-P6-328, on which this task stands.
- `forms-site-facts.test.ts`, `catalogue.golden.json` (shared with T-P6-328), `opaque-entries.test.ts`, `support/opaque-entry-rows.ts`, `mutation-model-run-library.test.ts`: they list the forms and their rows.
- `constant-kernel-budget.test.ts`: the depth that the new rows add in the kernel.
- `object-entries-records.test.ts`: its row says that `Object.keys` of a `Record` is refused.
- `vitest.config.ts`: one line of `SPAWNING_TESTS`, for the test that runs Lean.
- `spec/components/007-ownership-tier1.md`: only the sentences of section 6 on the keys and the values of a `Record`. T-P6-312 holds the file, and the handoff names the sentences.

Later the same day, allowed by the coordinator:
- `dictionary-prototype.test.ts` and its `input.ts`: a row says that a loop over `Object.keys(d)` is refused.
- section 10 of `spec/components/007-ownership-tier1.md` and `no-prototype.ts`: an element of `Object.keys(d)` is an own key of `d`, so a read by it asks nothing of the prototype. Rows show each case where that is not so, or is not followed.
- `spec/components/016-construct-coverage.md`: one cell, which lists the calls that have a form.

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

### 2026-12-31T20:16Z · landing-2 · touches
- `.reports/tsl/census/qadi.json` and `qadi-e2e.json` (allowed by the coordinator): three functions of qadi stay refused with another first code, found by the gate.
