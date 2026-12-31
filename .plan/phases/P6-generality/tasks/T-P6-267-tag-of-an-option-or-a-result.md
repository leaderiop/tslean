---
id: T-P6-267
title: "The tag of an `Option` or a `Result` of `effect` compared with a literal (`o._tag === \"Some\"`) is emitted as a field the Lean type does not have"
phase: P6
lane: translate
status: done
owner: obj-O5
claimed_at: 2026-12-31T04:10Z
size: S
priority: normal
depends_on: [T-P6-237, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/src/expr/held.ts"
  - "packages/translate/src/expr/tag-reads.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/types.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/changes/CCR-EL-765.md"
  - "packages/translate/test/tag-of-an-option-or-a-result.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/fixtures/tag-of-an-option-or-a-result/**"
  - "fixtures/provenance/packages_translate_test_fixtures_tag-of-an-option-or-a-result_tsconfig.json_input.ts_refused.ts.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-765
---

# T-P6-267 — tag of an Option or a Result

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf185-impl-T-P6-237, from its probes. Loud (Lean refuses the module), never a wrong value; but the function is reported `emitted`, and its module does not compile.

## Goal
A test of the tag of an `Option` or a `Result` is emitted as the test of the Lean value, and every other read of a field of one is refused.

## Why
```ts
import { Option, Result } from "effect"
export function eq(o: Option.Option<string>): boolean { return o._tag === "Some" }
export function cond(o: Option.Option<string>): number { if (o._tag === "None") { return 0 } return 1 }
export function req(o: Result.Result<string, number>): boolean { return o._tag === "Failure" }
```

`eq` is `return (o._tag == (TsLean.JsString.ofUtf16 "Some"))` for an `o : Option JsString`: "Invalid field `_tag`: The environment does not contain `Option._tag`". The other two fail the same way (`TsLean.Lib.Effect.Either._tag`). `return o._tag` and `switch (o._tag)` are refused `TSL-E500` by `hasProperty`, which the comparison does not ask.

T-P6-237 admits the aliases of these types and the types beside a nil, so more functions reach the comparison.

## Read first
- `packages/translate/src/expr.ts`: the `field` case and `hasProperty` (T-P6-223, T-P6-244), and the equality whose operand is a tag read
- `lean/TsLean/Lib/Effect.lean`: `Either` (`left` is `Failure`, `right` is `Success`)

## Instructions
1. Red first: `===` and `!==`, either order of the operands, in a condition and as a value, for both types, by an alias, and beside a nil (`o?._tag === "Some"`).
2. One rule for the comparison and the plain read: emit the tag of the Lean value, or refuse the read. A narrowing by the tag (`o._tag === "Some" ? o.value : d`) and `switch` follow the same rule or stay refused.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/tag-of-an-option-or-a-result.test.ts` → exit 0, red before the fix, with rows compared with Node in real Lean
- [x] `gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The functions of the modules `Option` and `Result` (`Option.map`, `Result.isSuccess`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/eq.ts`, `expr/declared-types.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-31T04:35Z · obj-O5 · claimed → review
- Did: the test `o._tag === "Some"` is a node of its own in the TSIR (`typeTest`, `tagEq`), and `type-test.ts` emitted it for any value as the field `_tag` of the Lean value. The tag of an `Option` and of a `Result` is now that of the constructor of the Lean value: `taggedConstructors` (`types.ts`, beside the Lean type of both) and `libraryTag` (`tag-reads.ts`), used by the comparison, by the plain read (`field.ts`) and through `?.`. A value of any other type that has no `_tag` in the model is refused in the comparison as in the read (`requireProperty`, `held.ts`). EL-COMP-011 §4, CCR-EL-765.
- More is accepted than before: `return o._tag`, `switch (o._tag)` and `a._tag === b._tag` were refused.
- Still refused: the payload after a test of the tag (`o._tag === "Some" ? o.value : d`), `TSL-E500`. Instruction 2 leaves that open.
- Acceptance, on 1b035f57d: `npx vitest run packages/translate` exit 0, 431 files, 5713 passed, `tag-of-an-option-or-a-result.test.ts` among them: 29 functions run in Node with values of `effect` and in real Lean, and a control of five wrong answers that Lean rejects. `gen-corpus-lean.mjs --check` exit 0, 161 files identical. The gate's parts guards, source-rows, source-readers, static-steps, documents and test-lists exit 0. `pnpm check` not run.
- Red before the fix, seen on main with a program of the same forms: the functions that compare were `emitted` with `o._tag`. The test file itself was not run on the old code.
- Tree: 8139e8bbe79c31c2d927f8ad209a29891175397f; base f327b78e1.
- Probes: ten hand mutants for this task and T-P6-304 together, ten killed. Two survived at first: one was a repair made twice, and one is taken out; the other had no row, and has one (the type behind an alias). The two on the tags and two others were run again after the table went to `types.ts`.
- Regenerated artifacts: one new recording.
- Open: none.

### 2026-12-31T04:36Z · obj-O5 · review → review (the tests on the old code)
- With the five source files of f327b78e1 in the place of this branch's: `tag-of-an-option-or-a-result.test.ts` 4 of 4 red. The first of them ends at the functions that the old code refused, before Lean is asked, so this run does not show Lean's refusal of `o._tag`; the emitted text with `o._tag` was seen on main with a program of the same forms.

### 2026-12-31T04:36Z · obj-O1-rev-262 · review → done
- **Approved:** 1b035f57d, with the handoffs of b6011cc88, on f327b78e1. T-P6-304 below it is approved in its own file.
- **Kind of change:** local. **Whole suites: in the gate.**
- **Read:** all of the difference. The tag is taken from the constructor of the Lean value, by one table for the comparison, the read and `?.`.
- **`requireProperty` in the comparison:** right. What it refuses went to Lean as the field `_tag` of a value that has none, which Lean refuses, so no function that compiled is lost.
- **By me, on c55cd3afb (the same code):** a module of 20 more functions through the front end and the translator, no defect. A predicate that claims an `Option` of an `unknown` or of a record is refused with TSL-E500. A union of `Option` with another type, and an `Exit`, are refused by the front end (TSL-E401). After a predicate that lies (`o is Option.None`) the tag is still read of the value, as Node does. A generic function, a call and an element of a list emit the match on the constructor. I read the Lean text of these and did not run Lean.
- **By the author, green on 1b035f57d:** all of packages/translate, 431 files, 5,713 tests, with 29 functions compared in Node and the real Lean and five wrong answers that Lean rejects; `gen-corpus-lean.mjs --check`, 161 files; the gate's parts guards, source-rows, source-readers, static-steps, documents and test-lists. Ten hand mutants killed, none by me. Both new test files are red on the old translator, 5 of 5; that run stops before Lean is asked.
