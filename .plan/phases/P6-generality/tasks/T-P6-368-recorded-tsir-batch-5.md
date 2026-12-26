---
id: T-P6-368
title: "Move translator tests onto recorded TSIR, batch 5 of 6"
phase: P6
lane: translate
status: in-progress
owner: wf198-impl-T-P6-368
claimed_at: 2026-12-26T22:59Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/record-fn-field-error-type.test.ts"
  - "packages/translate/test/record-identity.test.ts"
  - "packages/translate/test/record-map-reads.test.ts"
  - "packages/translate/test/record-member-codec.test.ts"
  - "packages/translate/test/record-plain-map-reads.test.ts"
  - "packages/translate/test/reflection-on-const-object-literals.test.ts"
  - "packages/translate/test/refused-owner.test.ts"
  - "packages/translate/test/regex-literal.test.ts"
  - "packages/translate/test/regex-match-all.test.ts"
  - "packages/translate/test/regex-match.test.ts"
  - "packages/translate/test/result-annotated-variant.test.ts"
  - "packages/translate/test/schema-nested-record.test.ts"
  - "packages/translate/test/schema-tagged-struct.test.ts"
  - "packages/translate/test/set-has.test.ts"
  - "packages/translate/test/set-spread-beside-a-nil.test.ts"
  - "packages/translate/test/shadowed-unknown-narrowing.test.ts"
  - "packages/translate/test/shadowing.test.ts"
  - "packages/translate/test/shared-member-variants.test.ts"
  - "packages/translate/test/splice-rebinding.test.ts"
  - "packages/translate/test/spread-merge-optional.test.ts"
  - "packages/translate/test/string-includes.test.ts"
  - "packages/translate/test/string-or-array-unions.test.ts"
  - "packages/translate/test/string-or-date-union.test.ts"
  - "packages/translate/test/string-relational-comparison.test.ts"
  - "packages/translate/test/string-trim.test.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/switch-scrutinee-once.test.ts"
  - "packages/translate/test/synthesized-names.test.ts"
  - "packages/translate/test/tag-of-a-claimed-variant.test.ts"
  - "packages/translate/test/tag-test-of-another-discriminant.test.ts"
  - "packages/translate/test/taken-nilable-elements.test.ts"
  - "packages/translate/test/tested-claimed-nil.test.ts"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/truthiness-of-narrowed-unions.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/typeof-of-narrowed-option.test.ts"
  - "packages/translate/test/typeof-value-in-constants.test.ts"
  - "packages/translate/test/unary-plus.test.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-368 — Move translator tests onto recorded TSIR, batch 5 of 6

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
4. The 13 test files another task held at the claim, and `scripts/check-extract-callers.mjs`, are in [T-P6-397](T-P6-397-recorded-tsir-last-batch.md).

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
