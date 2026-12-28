---
id: T-P6-504
title: "The order of the fields and variants of a type comes from the TypeScript checker, and changes with its version"
phase: P6
lane: front
status: claimed
owner: obj-O1-rev-401
claimed_at: 2026-12-28T16:33Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/member-order.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/translate/test/recorded/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/verify/report.json"
  - "spec/components/009-discriminated-unions.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/changes/CCR-EL-515.md"
  - "packages/front/test/type-order.test.ts"
  - "packages/front/test/own-nested-class-types.test.ts"
  - "packages/front/test/subset-of-a-named-union.test.ts"
  - "packages/front/test/synthesized-names.test.ts"
  - "packages/front/test/two-tag-fields.test.ts"
  - "packages/front/test/field-named-union.test.ts"
  - "packages/front/test/generic-nil-alias.test.ts"
  - "packages/front/test/object-prototype-field.test.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/refused-owner.test.ts"
  - "packages/translate/test/schema-tagged-struct.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-515
---

# T-P6-504 — The order of fields and variants is ours, not the checker's

> **Filed 2026-12-28T12:07Z under PROTOCOL §16** by obj-O1-rev-401, a case of O5, on the coordinator's order. Found in the trial with TypeScript 7.1.2 for T-P6-505, and worth doing before it.

## Goal
The order of the fields of a structure and of the variants of a union follows from the source text, so the same program gives the same TSIR whatever order the checker answers in.

## Why
Measured on 2026-12-28 by asking both checkers for `getPropertiesOfType`, three runs each, the same answer in every run of one version:

| Type | 7.0.2 | 7.1.2 |
|---|---|---|
| `class Allow extends Data.TaggedClass("Allow")<{ subjectId; durationMillis }>` | `pipe _tag subjectId durationMillis` | `subjectId durationMillis _tag pipe` |

Object types, intersections, mapped types and `Schema.TaggedClass` came in the same order in both. In the trial three of the 53 goldens changed (`matcher-union`, `schema-union-widening`, `tagged-data-union`), and they are equal once every list is sorted. In `matcher-union` the variants of the union change places too, not only `_tag`.

Two reasons why this is more than a golden:
- `spec/components/015-jscollections-semantics.md` defines `Object.keys(r)` as the declared field names in declaration order. Where the order comes from the checker, that is not what we give. Not checked: whether an accepted program can ask for the keys of such a type.
- The checker sorts the members of a union by numbers that it gives in the order in which it is asked (`packages/front/test/support/kept-checker.ts` says so). So the order of the variants may also depend on what else the program holds, within one version. Not shown by a program yet.

## Instructions
1. Find each place where the order of `adapter.properties` or `adapter.unionParts` reaches the TSIR (`types/collect.ts`, `types/map-type.ts` and `types/structural.ts` are the first to read), and first show with a program whether the order of variants can change within 7.0.2.
2. Give the order from the source: a field by the place of its declaration, a variant by its place in the written union, and a rule for what is declared outside the project (`_tag` of a library's base class). Choose the rule for `_tag` by what Node gives for `Object.keys` of such a value.
3. A test that hands the front end the properties and union members in another order and gets the same TSIR.

## Decided (coordinator, 2026-12-28)
- One rule: as written; where nothing is written, by name. Variants of a union that no source writes go by tag, fields of bases that no `extends` joins by field name.
- The six goldens that change may change: `matcher-union`, `schema-union-widening`, `payment-service`, `policy-history-options`, `policy-relationship-signature`, `tagged-data-union`.
- The generated names of unions that nobody declares change once. The change entry says how a user finds the new name.
- Rows: two imports swapped, the files of two bases swapped, a file moved to another folder, the same output each time.
- A guard that new code takes no order from the checker past the helper, if it stays simple.
- The trial is `refs/tsl/old/504-order-try` (0a262f8f8). It goes before T-P6-371, which left the three files of `types/` out (78b0bf64b); if this is not `done` when the gate of T-P6-350, 351 and 353 has landed, T-P6-371 goes first.
- Existing tests that have the old order written in them are added to `touches` by name before they are changed.

## Acceptance criteria
- [ ] The test of instruction 3, red before
- [ ] `Object.keys` of a tagged data class: refused, or the same answer as Node's, by a row
- [ ] Every golden that changes is named, with the reason
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The move to TypeScript 7.1.2 (T-P6-505).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
