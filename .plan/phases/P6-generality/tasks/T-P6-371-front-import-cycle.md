---
id: T-P6-371
title: "Break the import cycle of 19 files in the front end, and keep it broken"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-27T10:12Z
size: M
priority: critical-path
depends_on: [T-P6-361]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/src/adapters/await.ts"
  - "packages/front/src/adapters/effect-syntax.ts"
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/adapters/json.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/index.ts"
  - "packages/front/src/literal-range.ts"
  - "packages/front/src/literal-text.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/default-params.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/expr/absentable.ts"
  - "packages/front/src/lower/expr/arguments.ts"
  - "packages/front/src/lower/expr/array.ts"
  - "packages/front/src/lower/expr/assume-cast.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/class-members.ts"
  - "packages/front/src/lower/expr/cond.ts"
  - "packages/front/src/lower/expr/constant-value.ts"
  - "packages/front/src/lower/expr/ext-call.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/front/src/lower/expr/lower.ts"
  - "packages/front/src/lower/expr/lowered.ts"
  - "packages/front/src/lower/expr/math-call.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/present.ts"
  - "packages/front/src/lower/expr/str-concat.ts"
  - "packages/front/src/lower/expr/type-test.ts"
  - "packages/front/src/lower/expr/unary.ts"
  - "packages/front/src/lower/expr/union-key.ts"
  - "packages/front/src/lower/expr/wider-record.ts"
  - "packages/front/src/lower/expr/yield-star.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/lower/literal-text.ts"
  - "packages/front/src/lower/lowered-statements.ts"
  - "packages/front/src/lower/lowerers.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/patterns.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/prototype-keys.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/tsir-scope.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/types/alias-target.ts"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/codes.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/detached.ts"
  - "packages/front/src/types/exact-text.ts"
  - "packages/front/src/types/mapped-once.ts"
  - "packages/front/src/types/mapper.ts"
  - "packages/front/src/types/names.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/record-shape.ts"
  - "packages/front/src/types/substitution.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/alias-chains.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/generic-union-mapped-once.test.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/lower-gen.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/lowering-catalogue-mutants.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/specs-fixture.ts"
  - "packages/front/test/unknown-field-by-union-key.test.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "spec/README.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/decisions/025-front-layers.md"
  - "spec/decisions/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "tests/builtin-facts-guard.test.ts"
  - "tests/import-layers-translate.test.ts"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/support/import-layers.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/front/src/callback-arguments.ts"
  - "packages/front/src/foreign-reach.ts"
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/function-sources.ts"
  - "packages/front/src/lower/expr/callback-place.ts"
  - "packages/front/src/lower/expr/own-parameters.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/src/object-names.ts"
  - "packages/front/src/tsir-completion.ts"
  - "packages/front/src/types/other-modules.ts"
  - "packages/front/src/types/union-aliases.ts"
  - "packages/front/test/object-names.test.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/lower/built-in-unshown.ts"
  - "packages/front/src/lower/shown-value.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "spec/changes/CCR-EL-437.md"
  - "stryker.config.skip.json"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-437
---

# T-P6-371 — Break the import cycle of 19 files in the front end, and keep it broken

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
types ← ownership and adapters' facts ← lower ← module: one direction only.

## Why
16,442 of 33,838 lines are in one cycle, so no part can be tested or cached without the rest. 9 of its 71 imports point the wrong way.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Write the layers down as ADR-EL-025 (check that the number is still free) with one line per layer: what it answers and what it may import.
2. Turn the wrong-way imports: most are `types/*` → `adapters/effect`, a fact about a type that belongs below; the others get a function passed in by the caller.
3. Cut the inner cycles of `types/` and `lower/` too.
4. A test of the import graph fails on any cycle and on any import against the layers. No list of exceptions.

## Acceptance criteria
- [ ] The graph has no cycle of value imports
- [ ] A planted wrong-way import fails
- [ ] Output is byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0, and the emitted Lean text of every translator fixture is the same before and after (compare a hash per fixture, made by one script on both trees)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T18:12Z · obj-O7 · taken over from obj-O2 (coordinator's order); still claimed
- The slice of obj-O2 that had it does not run any more. Nothing of it is on main.
- **What there is:** three commits, last on `tsl/T-P6-371-dry3` (23c40d566, of 29 December 09:26, on b620b75ed): declarations move to their layer by a script with their text unchanged; the recursions of the type mapper and of the lowering go through their contexts; the layers are a test, with ADR-EL-025. Older tries: `tsl/T-P6-371-dry`, `-dry2`, `-on-461`, `-on-499`, `-carry-try`.
- **The amendments of 28 December stand:** the modules that came to the front end since it was filed are in `touches`; `collect.ts`, `map-type.ts` and `structural.ts` belong to T-P6-504 until that is on main.
- **Waits** for T-P6-283 and T-P6-287, which change `object.ts` and `object-type.ts` (coordinator). Then the script runs again on that main.
