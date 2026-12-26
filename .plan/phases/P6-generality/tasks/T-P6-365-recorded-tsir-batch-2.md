---
id: T-P6-365
title: "Move translator tests onto recorded TSIR, batch 2 of 6"
phase: P6
lane: translate
status: claimed
owner: wf198-impl-T-P6-365
claimed_at: 2026-12-26T20:40Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/support/conversion-rows.ts"
  - "packages/translate/test/convert-parity-end-to-end.test.ts"
  - "packages/translate/test/cross-module-ref.test.ts"
  - "packages/translate/test/date-intl-model.test.ts"
  - "packages/translate/test/date-local-time.test.ts"
  - "packages/translate/test/date-objects.test.ts"
  - "packages/translate/test/date-setters-local.test.ts"
  - "packages/translate/test/date-string-parse.test.ts"
  - "packages/translate/test/default-parameter-values.test.ts"
  - "packages/translate/test/derived-field-names.test.ts"
  - "packages/translate/test/derived-instance-names.test.ts"
  - "packages/translate/test/destructuring-declarations.test.ts"
  - "packages/translate/test/destructuring-defaults.test.ts"
  - "packages/translate/test/destructuring-parameters.test.ts"
  - "packages/translate/test/effect-callback-parameter.test.ts"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/effect-type-alias.test.ts"
  - "packages/translate/test/element-of-narrowed-unknown.test.ts"
  - "packages/translate/test/empty-array-local.test.ts"
  - "packages/translate/test/error-constructors.test.ts"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/translate/test/exponentiation.test.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/field-name-capture.test.ts"
  - "packages/translate/test/field-named-union.test.ts"
  - "packages/translate/test/flag-dependent-types.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/frac-search.test.ts"
  - "packages/translate/test/fresh-container-targets.test.ts"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "packages/translate/test/function-expando-properties.test.ts"
  - "packages/translate/test/function-stored-in-a-written-list.test.ts"
  - "packages/translate/test/function-value-in-place.test.ts"
  - "packages/translate/test/gen-type-arguments.test.ts"
  - "packages/translate/test/generic-nil-alias.test.ts"
  - "packages/translate/test/index-eval-order.test.ts"
  - "packages/translate/test/index-of-a-literal-text.test.ts"
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-365 — Move translator tests onto recorded TSIR, batch 2 of 6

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
