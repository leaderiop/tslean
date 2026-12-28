---
id: T-P6-503
title: "11 tests that compare Lean with Node still have a printer that can hide a difference, and 99 one of their own that hides none"
phase: P6
lane: translate
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T13:53Z
size: M
priority: critical-path
depends_on: [T-P6-427]
human_gate: null
touches:
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/predicate-over-a-present-undefined.test.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/test/value-printer-guard.test.ts"
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/generic-nil-alias.test.ts"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "packages/drt/test/unknown-lean.ts"
  - "packages/translate/test/libconst-rows.test.ts"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/translate/test/unary-plus.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-503 — The last printers of their own

> **Filed 2026-12-28T11:44Z under PROTOCOL §16** by obj-O2, on the coordinator's order: the second slice of T-P6-427.

## Goal
Every test of `packages/translate` that compares Lean with Node writes Node's value with `support/value-printer.ts`, and the list of the guard is empty but for the files that print by hand on purpose.

## Why
T-P6-427 converted the tests that no other task held. Of the rest, 11 can take `null` for `undefined`, NaN for a fraction, or a throw for a failure of the model: a false result there stays green. The others have one word for each value of a type.

## Read first
- T-P6-427, its handoff log; the lists in `packages/translate/test/value-printer-guard.test.ts`

## Instructions
1. First those that can hide a difference: callee-option-unwrap, external-lossy-arguments, field-added-by-predicate, name-capture, narrowed-constant, narrowed-to-some-variants, narrowing-filters, nilable-operand-of-or, predicate-over-a-present-undefined, primitive-or-record-union, uncalled-local-function.
2. Then those that hide none, as they come free: array-index-callbacks, array-of-nils-into-unknown, array-sort, array-to-sorted, claimed-module-function, claimed-rest-parameter, clock-reads, codec-block, collection-constructors-annotated, collection-constructors, constant-alias-name, constant-calls-function, constant-false-tag-cast, constant-held-function-call, constant-initialiser-16, constant-kernel-budget, constant-long-text, constant-undefined-field, constants-of-a-type, es-global-functions, expression-chain-depth, false-theorems, flatmap-result, flow-conversions, fresh-shapes, gen-type-arguments, generic-nil-alias, index-eval-order, json-parse-of-a-tag, lambda-builders, lambda-result-exactness, lean-reserved-names, libconst-rows, library-callback-flows, literal-alias-text, literal-keyed-collections, literal-keyed-lookups, literal-tag-unions, local-types-scope, lone-surrogate-literals, loops, loose-equality-same-type, map-get-interpreted, map-size-write-back, model-run, mutation-emit-print, mutation-expr-s02, mutation-expr-s06, mutation-expr, mutation-model-run-library, name-collision, named-unknown-list, nested-option, nilable-externals, null-and-undefined-option, number-literal-unions, optional-chain-calls, optional-chain-tag, optional-element-both-nils, optional-list-of-unknown, optional-tag-is-no-variant, oracle-post-state, port-operation-argument, predicate-intersection-narrowing, reads-of-an-absent-tuple, record-member-codec, record-plain-map-reads, reflection-on-const-object-literals, regex-match-all, regex-match, set-spread-beside-a-nil, shadowing, shapes, shared-member-variants, splice-rebinding, spread-merge, string-or-array-unions, string-or-date-union, string-trim, support/false-theorems.ts, support/runs-as-node.ts, support/unsound-programs.ts, text-cast-to-a-tag, tuples, unary-plus, unchecked-index-names, unchecked-index-uses, undefined-initialised-local, union-helper-names, union-keyed-maps, union-narrowing-paths, unknown-constructor-match, unknown-element-after-nil-test, unknown-element-nil-test, unknown-inspection, unknown-passthrough-params, unknown-record-entries, unknown-tuple-member-narrowing, variant-shape-collision. Add them to `touches` in a plan commit.
3. The work begun is the patch `/home/yopu/.local/state/tslean-drafts/worker/427-held.patch` and the branch `tsl/T-P6-427-second-slice` (e519762b5). Both are older than the last trains.
4. A row that turns red because Lean and Node differ is a finding with its smallest program, never an expectation to rewrite.
5. `null-and-undefined-option`, `flow-conversions` and `mutation-expr-s06` write by hand on purpose and stay.

## Acceptance criteria
- [ ] The group "a difference" of the guard is empty
- [ ] The list has only files with a written reason to print by hand
- [ ] Each file is converted with its tests → exit 0, and every red row is named with its program
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
