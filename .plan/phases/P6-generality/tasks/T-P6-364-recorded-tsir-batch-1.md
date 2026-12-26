---
id: T-P6-364
title: "Move translator tests onto recorded TSIR, batch 1 of 6"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/alias-variant-order.test.ts"
  - "packages/translate/test/annotated-pattern.test.ts"
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/array-index-callbacks.test.ts"
  - "packages/translate/test/array-of-nils-into-unknown.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/at-call.test.ts"
  - "packages/translate/test/binder-of-a-number-field.test.ts"
  - "packages/translate/test/block-lambda.test.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/call-result-provenance.test.ts"
  - "packages/translate/test/callback-recursion.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/capture-read.test.ts"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - "packages/translate/test/claimed-element-types.test.ts"
  - "packages/translate/test/claimed-nil-constant.test.ts"
  - "packages/translate/test/claimed-rest-parameter.test.ts"
  - "packages/translate/test/class-heritage.test.ts"
  - "packages/translate/test/class-member-kinds.test.ts"
  - "packages/translate/test/clock-reads.test.ts"
  - "packages/translate/test/collection-constructors-annotated.test.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/constant-alias-name.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/constant-false-tag-cast.test.ts"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "packages/translate/test/constant-held-function-call.test.ts"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/constant-line-sites.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/constant-names-function.test.ts"
  - "packages/translate/test/constant-record-lambda-field.test.ts"
  - "packages/translate/test/constant-undefined-field.test.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/container-reads.test.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-364 — Move translator tests onto recorded TSIR, batch 1 of 6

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
