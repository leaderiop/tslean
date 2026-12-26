---
id: T-P6-367
title: "Move translator tests onto recorded TSIR, batch 4 of 6"
phase: P6
lane: translate
status: in-progress
owner: wf198-impl-T-P6-367
claimed_at: 2026-12-26T21:27Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/nilable-assertions.test.ts"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/nilable-chain-tag.test.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/nilable-local-writes.test.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/nilable-union-alias.test.ts"
  - "packages/translate/test/nilable-union-conditional.test.ts"
  - "packages/translate/test/null-and-undefined-option.test.ts"
  - "packages/translate/test/null-undef.test.ts"
  - "packages/translate/test/nullish-binder.test.ts"
  - "packages/translate/test/nullish-non-option-left.test.ts"
  - "packages/translate/test/number-literal-unions.test.ts"
  - "packages/translate/test/number-predicates-interpreted.test.ts"
  - "packages/translate/test/object-entries-records.test.ts"
  - "packages/translate/test/omitted-optional-argument.test.ts"
  - "packages/translate/test/omitted-undefined-argument.test.ts"
  - "packages/translate/test/opaque-entries.test.ts"
  - "packages/translate/test/open-function-types.test.ts"
  - "packages/translate/test/option-eq.test.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "packages/translate/test/optional-chain-in-union-test.test.ts"
  - "packages/translate/test/optional-chain-tag.test.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - "packages/translate/test/optional-length.test.ts"
  - "packages/translate/test/optional-list-of-unknown.test.ts"
  - "packages/translate/test/oracle-native.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/overload-implementations.test.ts"
  - "packages/translate/test/overloaded-functions.test.ts"
  - "packages/translate/test/port-operation-argument.test.ts"
  - "packages/translate/test/predicate-intersection-narrowing.test.ts"
  - "packages/translate/test/present-by-claimed-intersection.test.ts"
  - "packages/translate/test/present-index-narrowing.test.ts"
  - "packages/translate/test/present-index-optional-binding.test.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/translate/test/reads-of-an-absent-tuple.test.ts"
  - "packages/translate/test/record-claimed-as-text.test.ts"
  - "packages/translate/test/opaque-entries-parity-end-to-end.test.ts"
  - "packages/translate/test/support/opaque-entry-rows.ts"
  - "packages/translate/test/oracle-parity-end-to-end.test.ts"
  - "packages/translate/test/convert-parity-end-to-end.test.ts"
  - "packages/translate/test/support/conversion-rows.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-367 — Move translator tests onto recorded TSIR, batch 4 of 6

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
The test files of this batch no longer start the front end.

## Why
Each moved file stops rerunning when only the front end changes.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Move each file with `recorded()`; the assertions do not change.
2. A file held by an active task is left in the list and named in the handoff; do not wait for it.
3. A file whose subject is the front end stays, with its reason, in the end-to-end part of the list.

## Acceptance criteria
- [ ] The same number of tests and assertions before and after, per file
- [ ] For five files of the batch, a hand-made fault in the translator is caught before and after
- [ ] `tests/translate-front-free.json` is shorter by the files moved
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
