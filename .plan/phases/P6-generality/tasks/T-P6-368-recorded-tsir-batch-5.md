---
id: T-P6-368
title: "Move translator tests onto recorded TSIR, batch 5 of 6"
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
  - "packages/translate/test/rest-params.test.ts"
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
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/typeof-of-narrowed-option.test.ts"
  - "packages/translate/test/typeof-value-in-constants.test.ts"
  - "packages/translate/test/unary-plus.test.ts"
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/claimed-element-types.test.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/library-callback-flows.test.ts"
  - "packages/translate/test/loud-emission-failures.test.ts"
  - "packages/translate/test/nonnull-in-chain.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "scripts/check-extract-callers.mjs"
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
4. The last eleven test files of `touches` were left by batch 6 (T-P6-369). T-P6-293 held ten of them. `literal-node-text.test.ts` waits for `scripts/check-extract-callers.mjs`, whose list names it and which T-P6-390 held. Its option `keepEffectComputations` has had no effect since T-P5-03b: `fixture(true)` can read what `fixture()` reads (the types of `effect.ts` are equal, its functions are the same five), and its entry leaves the list.
5. This is the last batch. A file that is still held at the claim goes to a new task that depends on its holder, so that none is lost.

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
