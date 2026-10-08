---
id: T-BLT-15
title: "An `Option (Option T)` never reaches Lean: indexing an array of optionals and optional chains over it flatten (`undefined` is one value) or are refused"
phase: BLT
lane: translate
status: done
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
- [x] Silent-wrong shapes pinned: every shape listed in the correction above (bracket and `.at()`; `=== undefined`, `!== undefined` narrowing, `?? d`, pair returns, returned value) has a Node-vs-Lean `#guard` row over `(number | undefined)[]` and agrees; `FORMS["Array.at"].accepts` no longer refuses an optional element and `at-call/optional` records the `libCall`.
- [x] `pnpm exec vitest run packages/translate/test/nested-option.test.ts` -> passes; every `#guard` agrees with the Node value (element `undefined` and out-of-range both `undefined`).
- [x] The test fails on the pre-change `expr.ts` with a Lean type mismatch on the nested option (control recorded in the handoff).
- [x] `rg -n "Option \\(Option" lean/TsLeanCorpus packages/translate/test/fixtures` -> no match in emitted Lean (a match only in a comment or a documented refusal test).
- [x] The audit table (Deliverable 3) is in the handoff, one test row per element-reader row.
- [x] Mutation expectations, each recorded with KILLED or SURVIVED and a reason for any survivor: (M1) remove the flatten in `emitIndex` KILLED by `pick`/`plain`; (M2) flatten when the element is not an option (`Option.join` on `Option T`) KILLED by Lean elaboration of the `number[]` rows in `plain`; (M3) flatten the chain a second time in the T-BLT-12 helper KILLED by the `xs[i]?.map(f)` row; (M4) drop the flatten for `find` KILLED by `found`; (M5) drop it for `Map#get` KILLED by `lookup`; (M6) delete the structural guard KILLED by the refusal row; (M7) distinguish element-`undefined` from absent (`some none`) KILLED by the element-`undefined` rows; (M8) the chain branch of `index` binds over the unflattened read KILLED by `firstOf`.
- [x] `pnpm exec vitest run packages/translate` exits 0 and `git diff --stat` shows no change under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/` (generators only, with the D-11 justification, if anything moves).
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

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

### 2026-10-08T09:43Z · impl-T-BLT-15 · in-progress → review
- Did: the nested option is gone from emitted Lean, at ONE flatten point. `packages/translate/src/expr.ts`: `elementOptionOf(receiver, types, construct)` decides from the TSIR element type (aliases and an optional-chain receiver looked through; never from text) whether an array read is `Option (Option W)`; `flattenOption(read, elementOption)` joins it with `_root_.Option.join`. Users: `emitIndex` (all three forms: the plain read, the chain `Option.bind` lambda, and the effectful-index `some` arm), the `libCall` case for the element-reading rows (new `FacadeRow.elementResult` in `facade.ts`: `Array.find`, `Array.find:idx`, `Array.at`; `String.at` is not one), and `emitOptionalChainCall` (new `joined` flag: `pure (Option.join res)` in flatten mode). Structural guard (deliverable 5): `assertNoNestedOption(type, types, construct)` is called by `emitExpr` on every expression type and by `elementOptionOf` on the element; a TSIR type that is an option of an option is refused TSL-E500 naming the construct (the front never records one; hand-built TSIR only). An element `W | null` is refused TSL-E500 too: `null` is not the missing index, so a join would conflate them (the front already refuses `T | null | undefined`, TSL-E123, and `(T | null)[]` reads as T-P0-37). `packages/tsir/src/builtins/forms.ts`: the T-BLT-14 review refusal in `FORMS["Array.at"].accepts` is LIFTED for an element `W | undefined` (the form is selected again); `W | null`, `undefined`, `void`, `opaque`, `lib`, an unresolved `ref` and an option of an option stay unmodelled (opaque external). `vitest.config.ts`: SPAWNING_TESTS + `nested-option.test.ts`. Spec (CCR-EL-224): EL-COMP-014 1.9 (§3 "Element options", the `at` row), spec/README 1.224.
  - **Correction of the claim "loud, never a wrong value"** (task file, a PROTOCOL §6.5 amendment made in the claim commit; FINDINGS.md C03.16 and the BLT README say nothing false and are unchanged): the class is NOT always loud. Reproduced on `main` (4 `#guard` run through real Lean on a two-function fixture, pre-change `expr.ts`/`facade.ts`/`forms.ts` restored): `xs[i] === undefined` and `const x = xs[i]; x === undefined` over `(number | undefined)[]` ELABORATE and Lean answers `false` for `[1, undefined]`, `i = 1` while Node answers `true` (`isNone` of the outer option). Elaboration errors (loud): a returned result, `?? d`, `x !== undefined` narrowing, a pair, `xs[i]?.a`, `xs[i]?.[0]`. After this change all of them agree with Node.
  - Tests: `packages/translate/test/nested-option.test.ts` (9 tests, SPAWNING) + fixtures `fixtures/nested-option/{input.ts,chain,externals,refused}`: about 2,000 Node-vs-Lean `#guard` rows over `(number | undefined)[]`, `({a} | undefined)[]`, `(number[] | undefined)[]`, `(string | undefined)[]`, `(number | undefined)[][]`, a holder with an optional chain (`o?.a[i]`, also with a computed index), each over indexes {0,1,2,3,-1,-2,-4,5,NaN,+-Infinity} plus 1.5/-0.5 for the bracket reads (`.at()` fractional rows are labelled: Lean fails `nonIntegral`); every silent-wrong shape named in the brief has a row (`isUndef`, `isUndefDirect`, `isDefDirect`, `narrowed`, `narrowedDirect`, `orZero`, `plain`, `pair`, `pairIsUndef`, `atIsUndef`, `atConstIsUndef`, `atNarrowed`, `atOr`, `atPair`, `foundIsUndef`, `foundDefinedIsUndef`), hand-written guards for the `some none` trap, and a control (a guard that says an element `undefined` is present is rejected by the same probe). Updated, not deleted: `at-call.test.ts` (the optional-elements test now expects the `Array.at` form), `fixtures/at-call/optional/input.ts` (comment), `packages/tsir/test/builtins-forms.test.ts` (an `option(num)` element is a form; `undef`, `T | null`, option of option are unmodelled), `facade.test.ts` (+1: exactly `find`, `find:idx`, `at` declare `elementResult`).
- Audit (deliverable 3), one test row per row:
  | row | nested-capable | action | test row |
  | --- | --- | --- | --- |
  | bracket `xs[i]` (`index`, plain / chain / effectful-index forms) | yes (`getIndex` over `List (Option W)`) | joined in `emitIndex` | `pick`, `plain`, `orZero`, `isUndef`, `isUndefDirect`, `isDefDirect`, `narrowed`, `narrowedDirect`, `pair`, `pairIsUndef`, `strings`, `firstOf`, `chainLen`, `throughChain` (+`Computed`), `nestedLists` (the inner read joined, the outer read not: one level only) |
  | `Array.find`, `Array.find:idx` | yes (`findM` over `List (Option W)`) | joined (`elementResult`), also under a chain | `foundB`, `foundOr`, `foundIdx`, `foundDefined`, `foundDefinedIsUndef`, `foundIsUndef`, `foundRecord`, `chainFindOpt` |
  | `Array.at` (and `ReadonlyArray`) | yes | joined (`elementResult`); the form is selected over `(W \| undefined)[]` again | `atPlain`, `atLast`, `atOr`, `atIsUndef`, `atConstIsUndef`, `atNarrowed`, `atPair`, `atRecord`, `atStrings`, `chainAtOpt`, `chainAtOptIsUndef`, control `atPlainNum` |
  | `String.at`, `s[i]` | no (a string's element is a string) | none | `at-call.test.ts` (unchanged) |
  | `findLast` | opaque `extCall` (no form); the external is declared at the TSIR result, one level | none; audited | `lastUndef`, `lastIsUndef`, `lastDefined` (`externals/`: signature has no `Option (Option`) |
  | `Map#get` | opaque `extCall`, same | none; audited | `lookupOr`, `lookupIsUndef`, `lookupRecord` |
  | `pop`, `shift` | refused by the front (TSL-E313, a mutating member) | none | `refused/` fixture asserts the two outcomes |
  | `r[k]` over `Record<string, W \| undefined>`, `const [a] = xs` | refused by the front (TSL-E106, TSL-E230) | none | scratch probe, not committed |
  | any other path | none known | `assertNoNestedOption` refuses TSL-E500 | hand-built TSIR rows in the last describe |
- Acceptance (real exit codes; branch tree, load 7 to 17):
  - `pnpm exec vitest run packages/translate/test/nested-option.test.ts` exit 0, 9 passed.
  - Control, pre-change `expr.ts`/`facade.ts`/`forms.ts` put back, tests kept: exit 1, 6 failed / 3 passed; the first Lean failures are `Application type mismatch` / `Type mismatch` on `Option (Option _)` (e.g. `pick`, `throughChain`), and the hand-written pair guards fail. Sources restored.
  - Silent-wrong control on `main`'s sources: `isUndefDirect [1, undefined] 1` and `isUndef` (a `const`) both ELABORATE and Lean answers `false` (the `#guard` that Node's `true` is rejected), as described above.
  - `rg -n "Option \(Option" lean/TsLeanCorpus packages/translate/test/fixtures -g '!*nested-option*'` -> two matches, both comments (`null-undef/input.ts:104`, `at-call/optional/input.ts:2`); the emitted text of every nested-option module has none (asserted by the tests).
  - `pnpm exec vitest run packages/tsir packages/front packages/smt packages/translate` exit 0 (170 files, 7239 tests). `pnpm exec vitest run packages/translate` exit 0 earlier (63 files, 658 tests) before the chain rows were added.
  - `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0.
  - Generators, check form, D-11 order: `gen-tsir-goldens` 0 (48 byte-identical), `gen-corpus-lean` 0 (129 byte-identical), `gen-loop-examples` 0, `gen-lean-grids` 0, `gen-lean-tokens` 0. Nothing moved, so there is no regeneration and no digest step; `git diff --stat` shows nothing under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/`.
  - `lake build TsLean TsLeanCorpus TsLeanProofs` 0 (105 jobs); `node scripts/check-lean-axioms.mjs TsLean|TsLeanCorpus|TsLeanProofs` 0, 0, 0 (no Lean file changed). `node scripts/check-builtin-ids.mjs` 0; `node spec/scripts/check-registries.mjs` 0, `check-links.mjs` 0, `check-ccr.mjs` 0 (220 registered, 220 cited), `check-doc-examples.mjs` 0.
  - `pnpm ts-lean drt --profile pr` 0 (16603 cases, PASS); `.reports/tsl/drt/pr.json` unchanged (the run rewrites `divergences.json`'s profile field; restored with `git checkout`). Nightly NOT run: the corpus, goldens and library are byte-identical, so no report can move.
  - Census: `node scripts/tsl-census.mjs` on this branch, then on a clean worktree of the base (c8368e69), back to back: `.reports/tsl/census/qadi.json` `cmp` exit 0 (byte-identical); tracked file restored in both, not committed; the clean worktree removed. Writes outside the worktrees: only `../qadi/node_modules/.cache/tsl-census/*.json` (T-TRK-16); nothing else under `../qadi`.
  - `pnpm check` exit 0 (`run-check: all steps passed`), ratchet "8896 tests, 0 unexpected failure(s), 3 known failure(s) still failing" (exactly 3 KNOWN-FAILURE lines, the evaluate-decision differential). Required: the diff touches `vitest.config.ts`. Load 7 at the start, 8 to 18 during the run.
- Tree: `git rev-parse HEAD^{tree}` on the code commit fef2e68a is bd0e5aba1c730435da425fca2329934e080f65e0 (the handoff commit follows); base: main c8368e69 (the claim commit).
- Baseline-only: yes (the 3 known failures only).
- Probes (mutations; 22 distinct mutants, 22 KILLED in the end, 0 survivors; three SURVIVED on their first run and were fixed as described): M1 index read not joined KILLED (every row, the hand-written pair, the control, the chain test); M2 join for every array (also `Option.join` on `Option T`) KILLED (`plainNum`/`atPlainNum`/`foundNum` Lean elaboration); M3 the chain helper always joins (a second flatten) KILLED (chain test: `chainAtLast`, `chainMap`); M4 / M4b / M4c `find`, `at`, `find:idx` not joined KILLED (their rows); M5 (`Map#get`) and M17 are one mutant: the external's stand-in without `Option.join` KILLED by `lookup*` (a test-side mutant: `Map#get` is an opaque external, no translator row exists to drop, so the mutation is of the external's model); M6a no expression-level guard KILLED (the retyped `plainNum` row; first SURVIVED, the row was added), M6b no element guard KILLED, M6c guard a no-op KILLED (the refusal rows); M7 `T | null` elements conflated with the absent index KILLED (refusal row (2)); M8 / M8b / M8c the chain branch, the effectful-index branch and the plain branch of `index` bind over the unjoined read KILLED (`firstOf`, `throughChain`, `throughChainComputed`, the plain rows); M9 `Option.join` unqualified KILLED (Lean `Option.join` resolves inside the `TsLean` namespace: the `_root_` is needed); M11 / M12 `elementResult` dropped from `Array.at` / `find:idx` KILLED (`facade.test.ts` + rows); M13 `FORMS["Array.at"]` refuses an optional element again KILLED (`builtins-forms`, `at-call`, the form-recording test, the rows); M14 accepts a `T | null` element, M16 accepts an option of an option: first SURVIVED as equivalent mutants of a redundant check, so the redundancy was removed from `forms.ts` and both are now KILLED by `builtins-forms.test.ts`; M15 accepts `undefined` / `void` / `opaque` elements KILLED; M18 `some` instead of `join` KILLED. Sources restored (`git checkout`) after each.
- Regenerated artifacts: unchanged (goldens, corpus, digest; claims-part diff: not applicable).
- Flakes: none.
- Evidence: this entry; commits aec105e1 .. fef2e68a and the handoff commit on `tsl/T-BLT-15-nested-option`.
- Deviations: (1) `touches` amended in the claim commit (PROTOCOL §6.3/§6.5, a plan edit under the §5 lock, accepted by `check-plan`): `facade.ts`, `forms.ts`, `builtins-forms.test.ts`, `at-call.test.ts`, `facade.test.ts`, `vitest.config.ts`, `spec/components/014-*.md`, `spec/README.md`, and `ccr: CCR-EL-224` reserved; the "loud" claim corrected in the task text. `fixtures/at-call/optional/input.ts` (a fixture of an existing test) is also edited (comment only), no other agent claims it. (2) The task text names `stmt.ts`'s `keepsOption` `let`: it needed no change (the joined read is the `Option W` it already keeps; `narrowedDirect` pins the narrowed literal-index case). (3) The brief's "`xs.find(x => x === undefined)`" row: TypeScript infers the type predicate `x is undefined`, so the call's own type is `undefined` and the function returns `none` without reading the call (`foundUndef` agrees with Node trivially); the rows that exercise the join are `foundB`, `foundOr`, `foundDefined` (predicate `x is string`), `foundRecord`. (4) The chain rows over `find`/`at` are tested in two passes as in T-BLT-12/14 (the extractor's own externals, and the same module with the `extCall`s re-typed to the `libCall`s a payload-selecting front would record, T-BLT-31); with today's front they are opaque externals whose declared result is already flat. (5) The nightly DRT was not run (see above). (6) `lake build TsLean.Tests.*` not run: no Lean file changed.
- Open: (1) spec 008's `TSL-E500` trigger list does not name the new refusals (a nested option type, an array whose elements are `T | null`): a one-clause addition, best made with T-BLT-33 (it owns 008's E500 notes for the chain lowering; kept out of this task to avoid a V8 overlap). (2) Process note for the reviewer: I once ran `git stash pop` in this worktree after a `git stash push -- <paths>` that stashed nothing (the changes were already committed), which popped ANOTHER agent's stash (`stash@{0}`, T-CHK-04) into the worktree with two conflicts; I restored the two files with `git checkout HEAD -- <files>`; the stash entry was kept by git and is intact (still `stash@{0} WIP on tsl/T-CHK-04-lowering-through-adapter`); nothing of it reached a commit. (3) T-BLT-31 (form selection on the payload of an option receiver) still needed for `o?.a.at(i)` / `o?.a.find(f)` to become `libCall`s; the join is in place for when it lands (flip the second pass of `nested-option.test.ts` chain test to the extractor's own module).
- Next: a new element-reading row (a form whose Lean result is `Option E`, E the receiver's element) needs `optionalResult: true, elementResult: true` in `FACADE` and is joined with no emitter change; `facade.test.ts` pins the list. A new emitter path that reads an element of a list must call `elementOptionOf` and `flattenOption` (the only decision point), or `assertNoNestedOption` will refuse a hand-built nested type but cannot see an element read it did not know about.

### 2026-10-08T12:20Z · rev-T-BLT-15 · review → done
- Did: independent review of 12e3f4c8 (rebased onto main 2a3e8e73 without conflicts; CCR-EL-224 unique: `grep -rn 'CCR-EL-22' .tasks spec` finds only 220 to 223 elsewhere). Read the diff against Deliverables, Out of scope and Pitfalls; no tracker edit on the branch; no Lean library file changed (`git diff --stat main...HEAD -- lean` empty), so skipping `lake build TsLean.Tests.*` is accepted. One reviewer commit: readonly arrays of optionals get fixture functions and rows (`roRead`, `roAt`, `roFind`), because a mutant that skips the join for a readonly array survived.
- Own probes (not the implementer's): 6 throwaway modules through `translate()` and real Lean (`lake build TsLean`, then `lake env lean`), ~2,500 Node-vs-Lean `#guard`s, every module kept under 100 error lines and the error count checked: (a) 1,090 guards: `!==`/`===` against `undefined` and a value, `xs[i] === xs[j]`, `typeof`, aliases (`type M = number | undefined; M[]`, `Array<M>`), `readonly` arrays, `(number|undefined)|undefined`, ternary, `&&`/`||`, `!`, `if (xs[i])`, `?? d`, narrowing, passing to a function (one and two arguments), storing in a record field, pair/array/tuple returns, spread, `let` reassignment, `while`/`for`/`for-of` over reads, 2-d and `Array<Array<T|undefined>|undefined>` with `?.[j]`, `length`, tuples with an optional member, callbacks (`map`, `some`, `every`, `find` found-undefined vs not-found, closures); (b) generics and monomorphisation: `firstOf<T>`, `atOf<T>`, `findOf<T>`, `pairs<T>` instantiated with `number | undefined`: the generic bodies are refused TSL-E500 and the callers TSL-E507; `idOf`, `wrapOf`, `Box` (no element read) agree with Node; (c) `T | null` elements and `T | null | undefined` (refused by the front, TSL-E123, before the translator), `string`/`boolean`/tuple/function/record elements, `Awaited`, `async` (all refused or agreeing); (d) fallible or fractional index expressions (`xs[i/2]`, `xs.at(i/2)`, `h?.xs[i+1]`): the effectful index of a chain is evaluated only on a present receiver and once; post-increment in an expression is TSL-E215 in the front; fractional `.at()` and arithmetic on a fractional number fail with a model fault (`nonIntegral`), never a wrong value; (e) `noUncheckedIndexedAccess: false`: the optional-array rows agree; `number[]` reads fault `unsupported` (loud). No guard disagreed with Node. The only non-agreeing rows were harness artifacts (a `DecidableEq` instance for a record result, a `Node: undefined` result at type `number`, rows that gave an `undefined` element to a `number[]`) and the loud, pre-existing Lean elaboration errors listed under Open.
- Control on `main`'s sources (`expr.ts`, `facade.ts`, `forms.ts` restored from main, restored back afterwards): `xs[i] ?? d` with `d: number | undefined` already fails to elaborate on `main` for plain `number[]` (Open 2).
- Mutations (28 own, script `.tmp/mut.py` in the worktree, not committed; each run against the nested-option, facade, at-call, builtins-forms and optional-chain-calls tests): 24 KILLED, 4 SURVIVED. KILLED: M01 emitExpr guard dropped; M02 guard predicate false; M03 `T | null` not refused; M04 chain receiver not looked through; M06 flatten no-op; M07 flatten inverted; M08 unqualified `Option.join`; M09 plain index unflattened; M10 chain index unflattened; M11 effectful index unflattened; M12 libCall never joined; M14 monadic libCall unjoined; M15 chain helper unjoined; M16 chain helper always joins; M17 chain call passes `joined=false`; M19 element nested-option guard dropped; M20 `Array.at` without `elementResult`; M21 `find`; M22 `find:idx`; M23 forms accepts `T | null`; M24 forms refuses optional elements again; M25 forms accepts `undefined`/`void` payloads; M26 `some` instead of `join`; M28 expression guard looks only for an option of `num`. SURVIVED: M05 element alias not resolved (equivalent: the front inlines `type M = number | undefined`; probe `aliasRead` agrees); M13 non-monadic libCall row unjoined (equivalent today: `find`, `find:idx` and `at` are all monadic, the branch is unreachable); M18 `none === "null"` instead of `!== "undef"` (equivalent: `leanType` throws an internal error on `none: "both"` before `elementOptionOf` runs, and the front refuses it, TSL-E123); M27 join skipped for a `readonly` array SURVIVED before the reviewer commit and is KILLED after it (`roRead`, `roAt`, `roFind` rows).
- Acceptance (real exit codes, rebased tree, load 4 to 8): the five `gen-*.mjs --check` 0, 0, 0, 0, 0 (nothing moved); `lake build TsLean TsLeanCorpus TsLeanProofs` 0; `check-lean-axioms` TsLean 0, TsLeanCorpus 0, TsLeanProofs 0; `check-builtin-ids` 0; `spec/scripts/check-registries`, `check-links`, `check-ccr`, `check-doc-examples` 0, 0, 0, 0; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `vitest run packages/tsir packages/front packages/smt packages/translate` 0 (170 files, 7242 tests); `ts-lean drt --profile pr` 0 (16603 cases, PASS; no tracked report changed); census `qadi.json` `cmp` against a clean detached `main` worktree, run back to back: 0 (tracked file restored in both; the clean worktree removed; writes outside the worktrees: only `../qadi/node_modules/.cache/tsl-census*`, T-TRK-16). Full `pnpm check` on the final tree: recorded in the report to the caller.
- Process incident (the implementer's `git stash pop`): `git stash list` still shows 4 entries with `stash@{0}` the T-CHK-04 WIP (`d99d7733`), unchanged; it touches only `packages/front/src/lower/call-flows.ts`, `packages/front/src/types.ts`, `packages/front/test/lower-panic.test.ts`, none in this branch's diff; the primary checkout has only untracked files; every other worktree has no tracked change except `tsl-T-P2-09-F3` (34 modified `lean/TsLeanCorpus/**` files, that task's own work, unrelated). No stash was touched by the reviewer.
- Deviations judged: (1) touches amended in the claim commit: accepted. (2) `keepsOption` unchanged: accepted (`narrowedDirect` and probes `ternVal`, `condAssign` agree). (3) the `xs.find(x => x === undefined)` row is trivial (type predicate `x is undefined`): accepted; `foundB`, `foundDefined`, probes `findFirstIs`, `findGtIs` exercise the join. (4) chain rows in two passes: accepted (the front still emits opaque externals with a one-level declared signature, asserted). (5) no `lake build TsLean.Tests.*`: accepted, no Lean file changed. (6) spec 008 `TSL-E500` trigger list not updated: accepted for this merge, but T-BLT-33 does NOT currently carry it (its Goal 2 names only T-BLT-12's two chain refusals), see Open 1.
- Tree: see the merge commit; base main 2a3e8e73.
- Baseline-only: yes (3 known failures).
- Regenerated artifacts: unchanged (goldens, corpus, digest; claims part: not applicable).
- Flakes: none.
- Evidence: this entry; the branch commits.
- Open: (1) FILE: spec 008 `TSL-E500` trigger list needs the two T-BLT-15 refusals (an expression of type `Option (Option _)`; a read of an array whose elements are `T | null`): amend T-BLT-33's Goal 2 or a new task. (2) FILE (pre-existing, loud, reproduced on `main`, independent of this task): `xs[i] ?? d` with `d: number | undefined` fails to elaborate in Lean (`Logic.Nullish` instance) even for `number[]`; `reduce<number | undefined>((a, x) => x ?? a, undefined)` is TSL-E512; `xs.filter(x => x !== undefined)` (inferred type predicate) emits a `List (Option _)` against a declared `List _` and fails to elaborate. Loud Lean errors, not wrong values. (3) FILE (minor test gap): nothing fails if a future pure (non-monadic) element-reading row forgets the join (M13).
- Next: a new element-reading row needs `optionalResult: true, elementResult: true` in `FACADE`; generics instantiated with `T | undefined` are refused TSL-E500 at the monomorphised body and TSL-E507 at the callers.
