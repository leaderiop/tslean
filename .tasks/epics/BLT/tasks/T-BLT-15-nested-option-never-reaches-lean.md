---
id: T-BLT-15
title: "An `Option (Option T)` never reaches Lean: indexing an array of optionals and optional chains over it flatten (`undefined` is one value) or are refused"
phase: BLT
lane: translate
status: in-progress
owner: impl-T-BLT-15
claimed_at: 2026-10-08T08:53:27Z
size: M
priority: normal
depends_on: [T-BLT-13, T-BLT-14, T-BLT-12, T-FLOW-05]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/facade.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/translate/test/at-call.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "vitest.config.ts"
  - "spec/components/014-*.md"
  - "spec/README.md"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/fixtures/nested-option/**"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-224
decision: [D-03]
findings: [C03.16]
fulfils: []
relates: [T-BLT-10, T-BLT-12, T-BLT-13, T-BLT-14, T-FLOW-05]
---

# T-BLT-15 — No nested option in emitted Lean

> **Filed 2026-10-04 under PROTOCOL §6.5** from the T-BLT-10 reviewer's report (a pre-existing problem on `main`; see the correction below: some shapes are a loud Lean elaboration error, others are SILENTLY WRONG). It is a separate task from T-BLT-12 (which handles the call plumbing on a *single* option receiver and flattens a call result that is already an option) because the nested option originates earlier, at the `index` read and at element-returning rows, and applies to expressions with no chain at all.

## Goal
For `xs: (W | undefined)[]`, the expression `xs[i]` has the Lean type `Option W`, not `Option (Option W)`, and `xs[i]?.a` elaborates and agrees with Node: `undefined` the element and `undefined` the out-of-range read are the same JavaScript value and the same Lean value (`none`). The same invariant holds for every other construct that reads an optional element out of a container (`find`, `pop`, `shift`, `at`, `Map#get` of a `Map<K, V | undefined>`). Where a flatten cannot be done soundly, the construct is refused with a located diagnostic. A nested option never appears in emitted Lean.

## Why
TSIR types `xs[i]` as `W | undefined` (`option W`) both when `xs: W[]` (out of range gives `undefined`) and when `xs: (W | undefined)[]` (the element itself can be `undefined`). `emitIndex` (`expr.ts:1118`) keeps the read's option when the recorded type is an option (`isOptionType(expr.type)` returns the bare read), and the read of a list of `Option W` is `Option (Option W)`. A following `?.a` is `Option.map (fun o => o.a)` over that value, so the lambda receives an `Option W` where it expects `W`, and Lean reports a type mismatch; this is the reviewer's G3 (`xs[i]?.a` on `(W | undefined)[]`, not elaborating on `main`). The model has one absent value per type (spec 008 `TSL-E123`: a type admitting both `null` and `undefined` beside a non-nullish member is refused), so `W | undefined` as an element is a legal `Option W`, and flattening loses nothing JavaScript can observe.

The same nesting is possible at every row whose result is "an element or `undefined`" for a container whose element is optional (`ELEMENT_READERS` in the catalogue: `find`, `findLast`, `at`, `pop`, `shift`, `Map#get`). This task audits them as a class instead of fixing `index` alone.

> **Updated 2026-10-08 under PROTOCOL §6.5** (T-BLT-12 implementer's open item 3, confirmed by a reproduction on `main` @ 4db179b9): an `index` read through an optional chain, `xs[i]?.[0]` with `xs: (number[] | undefined)[]`, is emitted as `Option.bind (TsLean.Array.getIndex xs i) (fun present_N => TsLean.Array.getIndex present_N (TsLean.JsNum.int 0))`: `getIndex xs i` is `Option (Option (List _))`, so the bind's function receives an `Option (List _)` where it expects a `List _` and Lean rejects it (loud for this shape). It is this task's nested option (the `index` case's chain branch, not the `field` case), so the chain rows below include it.

> **Corrected 2026-10-08 under PROTOCOL §6.5** (T-BLT-14 reviewer's finding, merged on `main`): the class is **not** "loud, never a wrong value". Over `(number | undefined)[]` the bracket read `xs[i]` is `Option (Option number)` in Lean; a returned result, `?? d`, `x !== undefined` narrowing and a pair do not elaborate (loud `Type mismatch`), but `const x = xs[i]; return x === undefined` and `xs[i] === undefined` **elaborate and are silently wrong** for an element `undefined` (`isNone` of the outer option: `[1, undefined][1] === undefined` is `true` in Node, `false` in Lean). The same holds for `.at()`: T-BLT-14's review made `FORMS["Array.at"].accepts` (`packages/tsir/src/builtins/forms.ts`) REFUSE an element type that may be undefined, so that call stays the opaque external (sound) until this task's flatten. This task therefore (a) flattens the bracket read and every element-reader row, (b) **lifts that `Array.at` refusal** and adds `.at()` rows over `(W | undefined)[]`, and (c) adds Node-vs-Lean rows for every silent-wrong shape (index read compared to `undefined`, narrowing `x !== undefined`, `?? d`, pair returns, `xs.at(i) === undefined`); all must agree with Node in real Lean. `packages/tsir/src/builtins/forms.ts` (and its tests, `facade.ts`, `at-call.test.ts`, `vitest.config.ts` for SPAWNING_TESTS) and one spec note (CCR-EL-224) are in `touches` for that.

## Findings addressed
- **C03.16** (new, `.tasks/FINDINGS.md`): closed in full.

## Decision
- **D-03:** the rows decide how a built-in lowers; the flatten is plumbing around the row (as in T-BLT-12), not a second table. The "one absent value" rule is spec 008 `TSL-E123` / 016, not re-decided here.

## Read first
- `packages/translate/src/expr.ts`: `emitIndex`, `isOptionType`, `isNilType`, the `field` case's `optionalChain` branch and T-BLT-12's option helper (`emitOptionalChainCall`), `leanIsOption`, `narrow`.
- `packages/translate/src/stmt.ts`: the `keepsOption` `let`.
- `packages/translate/src/convert.ts` (T-FLOW-05): the option-to-option and non-option-to-option conversions; the flatten must be consistent with `conversion(option (option T) -> option T)`.
- `lean/TsLean/Array.lean`: `getIndex`, `atIndex`, `findM`; `Map.lean` `get`.
- `packages/tsir/src/builtins/catalogue.ts` `ELEMENT_READERS`.
- T-BLT-13 (index functions) and T-BLT-12 (chain helper) task files.

## Deliverables
1. **A single flatten point in `expr.ts`:** one helper (`flattenOption(emission, depth)` or equivalent, used by `emitIndex` and by the element-reader `libCall` rows) joins an `Option (Option T)` into `Option T` (`Option.join` / `bind id`, `_root_`-qualified per T-P2-55) whenever the Lean element type is itself an option. The decision is made from the TSIR element type of the receiver (`arr.type`'s element), never by sniffing emitted text.
2. **`emitIndex`:** an `index` whose container element is an option yields `Option T` by that helper; `unwrap` (the `NARROW_FAIL` branch) and the `keepsOption` `let` keep their behaviour on the flattened value.
3. **Element-reader rows** (`find`, `findLast`, `at` per T-BLT-14, `pop`, `shift`, `Map#get`) are audited with an `(W | undefined)[]` / `Map<K, W | undefined>` receiver; each is flattened by the helper or refused `TSL-E500` with the row named. The audit is a table in the handoff: row, nested-capable or not, action, test row.
4. **Chains:** with the flatten in place, `xs[i]?.a`, `xs[i]?.a.length` (T-BLT-10's rows), and `xs[i]?.m(x)` (T-BLT-12's helper) receive an `Option W` and must not re-wrap or double-map. The T-BLT-12 helper's "does not re-wrap an already-option receiver" invariant is asserted by the new fixtures.
5. **A guard against regressions of the class:** a cheap structural assertion in the translator (an internal `assertNoNestedOption(type)` on the Lean type the emitter decides for an expression, or an equivalent check in `leanIsOption`) that refuses with a located `TSL-E500` if a nested option is about to be emitted by a path the flatten does not cover. It is the loud fallback; its message names the construct.
6. **`packages/translate/test/nested-option.test.ts` and `fixtures/nested-option/`:** the Node-vs-Lean differential test (Interface).

## Interface
```ts
// packages/translate/src/expr.ts (module-internal)
// flattenOption(e: Emission, elementIsOption: boolean): Emission
// Invariants:
//  - the emitted Lean type of an expression whose TSIR type is `option T` is `Option T`, never `Option (Option T)`
//  - element undefined and out-of-range / absent both give `none`
//  - a path that cannot flatten is refused TSL-E500, never emitted
```
Tests (`nested-option.test.ts`, Lean-compiled through `lean()`; Node values computed fresh):
- `pick(xs: ({ readonly a: number } | undefined)[], i: number): number | undefined` = `xs[i]?.a`: element present, element `undefined`, index out of range, negative index (also pins T-BLT-13).
- `plain(xs: (number | undefined)[], i: number)` = `xs[i]` and `xs[i] ?? 0`.
- `firstOf(xs: (number[] | undefined)[], i: number): number | undefined` = `xs[i]?.[0]` (the index-on-chain-receiver spelling): element present with a first element, element present and empty, element `undefined`, index out of range, negative index; it must elaborate and agree with Node (on `main` Lean rejects the `Option.bind`).
- `chainLen(xs: (number[] | undefined)[], i)` = `xs[i]?.length ?? 0` (T-BLT-10 composition) and `xs[i]?.map(f)` (T-BLT-12 composition, skipped with a pointer if T-BLT-12 is not merged).
- `found(xs: (string | undefined)[])` = `xs.find(x => x === undefined)` and `xs.pop()`: the audited element-reader rows.
- `lookup(m: Map<string, number | undefined>, k)` = `m.get(k)?.toFixed(0)` style: present-with-value, present-with-undefined, absent.
- A refusal row for any shape the audit leaves refused (asserts `TSL-E500` and the named construct).
- The Lean-side control: the probe rejects a guard that distinguishes element-`undefined` from absent.

## Instructions
1. Reproduce on `main`: `pick` fails to elaborate with a type mismatch on `Option (Option ...)` (record the first output). Write the fixtures and the test first; they fail.
2. Add the helper and route `emitIndex` through it; then the audited rows; then the structural guard.
3. Run `pnpm exec vitest run packages/translate`; check corpus and golden movement (none expected, since the corpus has no array of optionals read through `?.`; verify with a probe and record it). Regenerate the trackers.

## Tests replaced (deleted / moved)
- **New at the interface:** `nested-option.test.ts`.
- **Deleted:** none expected. A test that pins the nested emission (`rg -n "Option \\(Option" packages/translate/test`) is rewritten and listed.
- **Kept unchanged (regression guards):** `optional-length.test.ts`, `optional-chain-calls.test.ts` (T-BLT-12), `index-semantics.test.ts` (T-BLT-13), `convert.test.ts`/`flow-conversions.test.ts` (T-FLOW-05), the Node-vs-Lean suites, goldens, corpus.

## Acceptance criteria
- [ ] Silent-wrong shapes pinned: every shape listed in the correction above (bracket and `.at()`; `=== undefined`, `!== undefined` narrowing, `?? d`, pair returns, returned value) has a Node-vs-Lean `#guard` row over `(number | undefined)[]` and agrees; `FORMS["Array.at"].accepts` no longer refuses an optional element and `at-call/optional` records the `libCall`.
- [ ] `pnpm exec vitest run packages/translate/test/nested-option.test.ts` -> passes; every `#guard` agrees with the Node value (element `undefined` and out-of-range both `undefined`).
- [ ] The test fails on the pre-change `expr.ts` with a Lean type mismatch on the nested option (control recorded in the handoff).
- [ ] `rg -n "Option \\(Option" lean/TsLeanCorpus packages/translate/test/fixtures` -> no match in emitted Lean (a match only in a comment or a documented refusal test).
- [ ] The audit table (Deliverable 3) is in the handoff, one test row per element-reader row.
- [ ] Mutation expectations, each recorded with KILLED or SURVIVED and a reason for any survivor: (M1) remove the flatten in `emitIndex` KILLED by `pick`/`plain`; (M2) flatten when the element is not an option (`Option.join` on `Option T`) KILLED by Lean elaboration of the `number[]` rows in `plain`; (M3) flatten the chain a second time in the T-BLT-12 helper KILLED by the `xs[i]?.map(f)` row; (M4) drop the flatten for `find` KILLED by `found`; (M5) drop it for `Map#get` KILLED by `lookup`; (M6) delete the structural guard KILLED by the refusal row; (M7) distinguish element-`undefined` from absent (`some none`) KILLED by the element-`undefined` rows; (M8) the chain branch of `index` binds over the unflattened read KILLED by `firstOf`.
- [ ] `pnpm exec vitest run packages/translate` exits 0 and `git diff --stat` shows no change under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/` (generators only, with the D-11 justification, if anything moves).
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **`some none` is a trap.** JavaScript cannot tell element-`undefined` from absent; a Lean `some none` would be observable only through the model and would make `xs[i] === undefined` false for a present-`undefined` element. Always `join`.
- **Decide by the TSIR type, not the text.** The element type of `arr.type` says whether to flatten; `Option` substrings in emitted Lean are not a signal.
- **Do not flatten a legitimately nested value.** A `(T | undefined)[][]` read `xs[i]` is `Option (List (Option T))`, which is one option level; only the *immediate* element option is joined.
- **Shared file.** `translate/src/expr.ts` is ordered T-BLT-13 -> T-FLOW-05 -> T-BLT-12 -> T-BLT-14 -> this task; the T-BLT-12 helper and T-FLOW-05's conversion point are what this task builds on.

## Out of scope
- The bracket negative-index semantics (T-BLT-13) and `.at()` (T-BLT-14).
- The non-null assertion `xs[i]!` (T-FLOW-05).
- Changing the "one absent value" rule (TSL-E123) or the Lean option representation of `T | undefined`.
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
