---
id: T-P6-371
title: "Break the import cycle of 19 files in the front end, and keep it broken"
phase: P6
lane: front
status: done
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
- [x] The graph has no cycle of value imports
- [x] A planted wrong-way import fails
- [x] Output is byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0, and the emitted Lean text of every translator fixture is the same before and after (compare a hash per fixture, made by one script on both trees)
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

### 2026-12-30T14:13Z · obj-O7 · claimed → review
- **Did:** branch `tsl/O7-port-371` on d10f77443 (`tsl/R3-291`, place 2: T-P6-684, 693, 699, 681, 458, 688, 291 and 698 on place 1's a18138b78): da1f31719, 980c0fc5a, 734e0cd01, 1adcb2f19, 00e5c4eaa, and 725201a3f (the layer of `annotation-places.ts`). The four steps below were reviewed on an older join, and their ids and results are of there; the first four commits of the port are the same steps.
- **What the port changed:** imports, where the new base had changed the same lines; one changed line of T-P6-492 in `mapAliasTargetNode`, which stands in `types/alias-target.ts` now; and six modules that came since have a layer: `declared-types.ts`, `held-early.ts`, `lower/unread-code.ts`, `lower/node-global-members.ts`, `lower/declared-values.ts` and `annotation-places.ts`. By hand, against the head that was read before (831d2b356 on e7f526787): the imports of `packages/front/src/specs.ts`, which T-P6-681 changes too (980c0fc5a), and the layer `module` of its new `annotation-places.ts` (725201a3f). No line but imports is lost or changed by the script commit: 50,509 lines before, all of them after, and 22 lines of comments at the head of the new files.
- **On the older join:** branch `tsl/T-P6-371-on-join` on 8493b21a4 (`tsl/O7-join-371`: place 2 a9d8ac790 with the 14, the stack of O5 00295a3c6, T-P6-658, T-P6-665). The work is that of obj-O2 on b620b75ed, ported in the same three steps, and one commit for two names.
  1. dc90b0f73: about 180 declarations move to the file of their layer (the checker of the port counts 187 that stand in another file). No line but imports is lost or changed: 48,242 lines before, all of them after, and 22 lines of comments at the head of the new files.
  2. 718e0778e: the recursions of the type mapper and of the lowering go through their contexts. The changed lines are the same as on the old base.
  3. 98867173a: ADR-EL-025, the layers as a test, the lists that name a file.
  4. dc48fe2ca: two rows of the panic sweep in `stryker.config.skip.json`, which came after obj-O2's try and are named by the file of the code.
- **New since obj-O2:** 22 modules came to the front end and have a layer. `lower/syntax-shape.ts` stands in the source layer, not in the questions: it asks no checker, and `ownership/callers.ts` and `ownership/captures.ts` read it since T-P6-660. `RecordClassBase` is in `types/class-shape.ts`; `BelievedPlaces` and `GivenExports` are in `foreign-writes.ts`, which reads them.
- **Criteria:** no cycle of value imports, no import against the table, no exception but the computed import of the registry's areas. Ten planted imports against the layers and three planted cycles are found, in `tests/import-layers.test.ts`.
- **Same output:** 0 of 757 programs changed, outcome, TSIR and Lean text (8493b21a4 to 98867173a, both sides run). `gen-tsir-goldens --check` on dc48fe2ca: 54 goldens byte-identical.
- **The two recordings** that place 2 and the stack of O5 both change are made again on the join (8493b21a4). The digest of the corpus report is NOT; that is for the landing.
- **On the port, the whole stack:**
  - On c1c1c6d57, the last commit with code: package types green; test types ok; `import-layers`, `vitest-projects`, `id-grammar-guard`, `random-numbers`, `same-node-guard`, both `shared-types`, `large-types` and `deep-types-cost`: 177 of 177 rows.
  - On 725201a3f, which is the same without the two rows that the reviewer asked for in T-P6-672:
    - `record-tsir --check`: 521 recordings are current. `gen-tsir-goldens --check`: 54 goldens byte-identical. `--only static-steps`: green.
    - 43 test files, those that read `specs.ts`, `comments.ts` or the layers, those the stack changes, and the rows of T-P6-458 on shapes: 2,146 of 2,146 rows.
    - All programs, d10f77443 to 725201a3f, outcome, TSIR and Lean text: 1 of 765 changed, the fixture `call-flows`, to which T-P6-663 adds declarations; 1 new, the fixture `library` of T-P6-672.
  - Before, on 831d2b356 (e7f526787): the full list of 257 test files was stopped unfinished when the base changed, so it has no result.
- **Not run:** whole suites (in the gate), `pnpm check` (the sentinel's).
- **Limits:** a call of `mapType` or `lowerExpr` is one stack frame deeper than before.
- **Next:** review of the port. Lands behind that round.

### 2026-12-30T14:15Z · obj-O1-rev-430 · review → done (head b43e5a125)
- **Did:** review of da1f31719, 980c0fc5a, 734e0cd01, 1adcb2f19, 00e5c4eaa and 725201a3f on d10f77443, approved.
- **Only places changed in da1f31719:** a comparison of my own of every top-level statement of `packages/front/src`, on this base: 3145 before and after, each text the same but for `export` before 38; 195 stand in another file. After it I read what the contexts change (`lowerers`, `mapper`).
- **Acceptance:** the first three criteria hold. The output of all programs is the author's: 1 of 765 changed, `call-flows`, to which T-P6-663 adds declarations. Whole suites: in the gate.
- **Tree:** b43e5a125, worktree /home/yopu/Project/Perso/tsl-O1-rev-448.
- **Probes:** none of my own beside the comparison; the planted imports and cycles stand in the test.
- **Commands,** on 831d2b356, whose commits are the same but for the places the author names: `import-layers`, `import-layers-translate`, `mutation-scope`, `t-p5-08-adapter-boundary`, eight guards, `call-flows`, `deep-flow-relations`, the four `lower-panic` files, `verify`, the type files: 1757 of 1758, and the static steps. The red row (`vitest-projects`, merged-values) came from the base and is repaired in a18138b78. On 3d64516ff: 10 files on types, shapes and layers, 218 passed.
- **By the author, not repeated by me:** static steps on b43e5a125; recordings, goldens, all programs and 43 test files on 725201a3f.
- **Not run by me:** `pnpm check`, whole suites.
- **Limits:** none beside the author's.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** b43e5a125, and a move of it whose `git range-diff` shows only equal patches.
