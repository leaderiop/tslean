---
id: T-P6-504
title: "The order of the fields and variants of a type comes from the TypeScript checker, and changes with its version"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "fixtures/golden/tsir/**"
  - "packages/front/test/type-order.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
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

## Acceptance criteria
- [ ] The test of instruction 3, red before
- [ ] `Object.keys` of a tagged data class: refused, or the same answer as Node's, by a row
- [ ] Every golden that changes is named, with the reason
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The move to TypeScript 7.1.2 (T-P6-505).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
