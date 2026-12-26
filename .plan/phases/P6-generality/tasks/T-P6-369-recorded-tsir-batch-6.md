---
id: T-P6-369
title: "Move translator tests onto recorded TSIR, batch 6 of 6"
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
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/test/unchecked-element-as-unknown.test.ts"
  - "packages/translate/test/unchecked-index-names.test.ts"
  - "packages/translate/test/unchecked-index-uses.test.ts"
  - "packages/translate/test/undefined-initialised-local.test.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "packages/translate/test/union-keyed-maps.test.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/union-narrowing-paths.test.ts"
  - "packages/translate/test/union-tag-binder.test.ts"
  - "packages/translate/test/union-value-binding-type.test.ts"
  - "packages/translate/test/unknown-constructor-match.test.ts"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/unknown-elements-in-constants.test.ts"
  - "packages/translate/test/unknown-field-by-key.test.ts"
  - "packages/translate/test/unknown-field-by-union-key.test.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/unknown-inspection.test.ts"
  - "packages/translate/test/unknown-passthrough-params.test.ts"
  - "packages/translate/test/unknown-record-entries.test.ts"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/unnamed-union-across-modules.test.ts"
  - "packages/translate/test/untagged-presence-test.test.ts"
  - "packages/translate/test/untagged-record-union.test.ts"
  - "packages/translate/test/untyped-chain-in-nullish.test.ts"
  - "packages/translate/test/value-of-narrowed-unions.test.ts"
  - "packages/translate/test/variant-cast.test.ts"
  - "packages/translate/test/variant-in-map.test.ts"
  - "packages/translate/test/variant-in-tuple.test.ts"
  - "packages/translate/test/variant-shape-collision.test.ts"
  - "packages/translate/test/void-discards-option-void.test.ts"
  - "packages/translate/test/void-element-reads.test.ts"
  - "packages/translate/test/zero-arg-call.test.ts"
  - "packages/translate/test/array-of-nils-into-unknown.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/claimed-element-types.test.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/library-callback-flows.test.ts"
  - "packages/translate/test/literal-at-a-record.test.ts"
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

# T-P6-369 — Move translator tests onto recorded TSIR, batch 6 of 6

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
4. `flatmap-result.test.ts` was left by batch 2 (T-P6-365), because T-P6-293 held it.
5. `library-callback-flows.test.ts` and `loud-emission-failures.test.ts` (held by T-P6-293) and `literal-at-a-record.test.ts` (held by T-P6-218) were left by batch 3 (T-P6-366).
6. `literal-node-text.test.ts` was left by batch 3 (T-P6-366), because T-P6-390 held `scripts/check-extract-callers.mjs`, whose list names it. Its option `keepEffectComputations` has had no effect since T-P5-03b: `fixture(true)` can read what `fixture()` reads (the types of `effect.ts` are equal, its functions are the same five), and its entry leaves the list.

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
