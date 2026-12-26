---
id: T-P6-366
title: "Move translator tests onto recorded TSIR, batch 3 of 6"
phase: P6
lane: translate
status: in-progress
owner: wf198-impl-T-P6-366
claimed_at: 2026-12-26T21:12Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/index-variant-narrowing.test.ts"
  - "packages/translate/test/json-parse-of-a-tag.test.ts"
  - "packages/translate/test/lambda-builders.test.ts"
  - "packages/translate/test/lambda-result-exactness.test.ts"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/library-member-by-key.test.ts"
  - "packages/translate/test/literal-alias-text.test.ts"
  - "packages/translate/test/literal-keyed-collections.test.ts"
  - "packages/translate/test/literal-keyed-lookups.test.ts"
  - "packages/translate/test/literal-or-record-union.test.ts"
  - "packages/translate/test/literal-tag-unions.test.ts"
  - "packages/translate/test/literal-union-keyed-record-access.test.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/local-types-scope.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/long-function-body.test.ts"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/test/loose-equality-same-type.test.ts"
  - "packages/translate/test/map-get-interpreted.test.ts"
  - "packages/translate/test/map-size-write-back.test.ts"
  - "packages/translate/test/math-computed-member.test.ts"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/translate/test/mono-defaults.test.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/named-unknown-list.test.ts"
  - "packages/translate/test/narrow-translator-refusals.test.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/negated-option-in-union-test.test.ts"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/never-nil-comparison.test.ts"
  - "packages/translate/test/nil-container-local.test.ts"
  - "packages/translate/test/lambda-builders-parity-end-to-end.test.ts"
  - "packages/translate/test/support/builder-frames.ts"
  - "packages/translate/test/support/recorded-tsir.ts"
  - "tests/recorded-tsir-fresh.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-366 — Move translator tests onto recorded TSIR, batch 3 of 6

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
