---
id: T-BLT-14
title: "`xs.at(i)` and `s.at(i)` get their own lowering row: negative counts from the end, through `atIndex` / `atIdx`"
phase: BLT
lane: translate
status: in-progress
owner: impl-T-BLT-14
claimed_at: 2026-10-08T07:27:06Z
size: M
priority: normal
depends_on: [T-BLT-13, T-BLT-07, T-BLT-08, T-BLT-12, T-OUT-03, T-BLT-17]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/at-call.test.ts"
  - "packages/translate/test/fixtures/at-call/**"
  - "lean/TsLean/Tests/IndexSemantics.lean"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/array.ts"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "vitest.config.ts"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-221
decision: [D-03]
findings: [C03.15]
fulfils: []
relates: [T-BLT-13, T-BLT-07, T-BLT-12, T-BLT-15]
---

# T-BLT-14 — `.at()` as its own row

> **Filed 2026-10-04 under PROTOCOL §6.5** from the T-BLT-10 reviewer's report, as the second half of C03.15. T-BLT-13 stops the bracket `index` node from using `atIndex`/`atIdx`; this task gives the construct that those functions actually model, the `.at(i)` call, its own catalogue row and `FACADE` entry, so that "bracket: `undefined` for negative; `.at()`: from the end" is true of both constructs and tested for both. It is separate because it adds a built-in (T-BLT-07's `FACADE` and T-BLT-08's forms must exist first), whereas T-BLT-13 is a critical-path soundness fix that must not wait for them.

## Goal
`xs.at(i)` (array and readonly array) and `s.at(i)` (string) translate to Lean that elaborates and agrees with Node: a negative integer counts from the end, an index out of range is `undefined`, `NaN` reads the first element, infinities are out of range. The fractional-index case follows the Lean library (`failModel .nonIntegral`, a loud model failure) and is documented as such. No other construct uses these functions.

## Why
`TsLean.Array.atIndex` (`lean/TsLean/Array.lean:55`, "JS `a.at(i)`, ECMA-262 section 23.1.3.1") and `TsLean.JsString.atIdx` (`lean/TsLean/String.lean:385`) exist, with grid rows (`GridArray.lean`, 24 `atIndex` rows) and spec text (014 section 3, 012 section 4), but the only translator reference to them is `emitIndex` (the bracket node, wrong; T-BLT-13). The `.at()` **call** has no row: `rg -n "prototype.at"` finds no `lib:es/Array#prototype.at` in `translate/src/expr.ts` `LIB_ROWS`, the catalogue or `externals.ts`; the catalogue lists `at` only as an element-reader fact (`ELEMENT_READERS`, `packages/tsir/src/builtins/catalogue.ts`), and `front/src/lower/module-init.ts` knows it as an element read. So today `xs.at(-1)` is either refused as an unmodelled call or, if it reaches the translator as an `extCall`, emitted without a row. T-BLT-13 must not "fix" the bracket by leaving `.at()` nowhere; and the reviewer's requirement is that the two constructs be separately tested with Node.

## Findings addressed
- **C03.15** (new, `.tasks/FINDINGS.md`): the `.at()` half, closed in full together with T-BLT-13.

## Decision
- **D-03:** one catalogue row per built-in keyed by resolved origin, one `FACADE` entry per form (T-BLT-07). This task adds rows; it does not change the mechanism.

## Read first
- `packages/translate/src/facade.ts` (T-BLT-07): the row shape (`emit`, `monadic`, `receiver`), how `Array#prototype.indexOf`/`slice` rows are written; and the forms recorded by T-BLT-06 (`libCall.form`).
- `packages/tsir/src/builtins/catalogue.ts`: `ELEMENT_READERS` (`at` already there as a fact), the result relation, `throws` semantics (T-BLT-04: "can this call throw for an operand the front admits", the same reading under which `Array#at` was classified).
- `packages/front/src/lower/expr.ts` `lowerCall` / `unmodelledCallShape`: what `xs.at(0)` becomes today (record the actual output first).
- `lean/TsLean/Array.lean:55`, `lean/TsLean/String.lean:385`, spec 014 section 3 and 012 section 4, `GridArray.lean` atIndex rows.
- T-BLT-13's `Tests/IndexSemantics.lean` (the differential row between `getIndex` and `atIndex`).

## Deliverables
1. **Audit first (in the handoff):** what `xs.at(i)` and `s.at(i)` do on `main` after T-BLT-13 (refused with which code, or emitted with which text). If a lowering already exists by then (filed work landed since), this task converts the existing path into the catalogue row and does not add a second one.
2. **Catalogue and facade:** a row for `lib:es/Array#prototype.at`, `lib:es/ReadonlyArray#prototype.at` and `lib:es/String#prototype.at`: result type `T | undefined`, result relation consistent with `ELEMENT_READERS` (an element of the receiver), `throws` per T-BLT-04's reading, and a `FACADE` entry that emits `TsLean.Array.atIndex` / `TsLean.JsString.atIdx` (monadic, because both are `JsResult`).
3. **Consumers of the catalogue stay in agreement:** ownership facts (the element-reader fact already exists; the parity/classification tests of T-BLT-04 and the exhaustive-lib gate must pass with the new rows), and the SMT encoder either encodes `.at()` or reports it as unsupported as it does for other unmodelled rows; the choice is recorded.
4. **`packages/translate/test/at-call.test.ts` and `fixtures/at-call/`:** the Node-vs-Lean differential test (Interface), including the rows that put `.at()` and `[]` side by side on the same inputs.
5. **`lean/TsLean/Tests/IndexSemantics.lean`:** the `.at()`/bracket differential rows added by T-BLT-13 are extended with the `s.at(i)` string rows if T-BLT-13 did not include them; no existing row changes.

## Interface
```ts
// packages/translate/src/facade.ts (shape per T-BLT-07)
// FACADE["Array#prototype.at"]  -> TsLean.Array.atIndex  (monadic, receiver first)
// FACADE["String#prototype.at"] -> TsLean.JsString.atIdx (monadic, receiver first)
// Invariants: .at(-k) counts from the end; out of range => none; the bracket `index`
// node never reaches these rows (T-BLT-13).
```
Tests (`at-call.test.ts`, Lean-compiled through `lean()`; Node value computed fresh):
- `last(xs: number[])` = `xs.at(-1)`: non-empty (the last element), empty (`undefined`).
- `atIdx(xs: number[], i: number)` = `xs.at(i)` over `{0, 1, 2, 3, -1, -3, -4, NaN, Infinity, -Infinity}`.
- The fractional index: Node truncates, Lean fails `nonIntegral`; the test asserts the documented Lean outcome and that the declaration is not silently given a value (this is the one row where the two intentionally differ, labelled as such, matching `GridArray.lean`).
- `strLast(s: string)` = `s.at(-1)` and `s.at(i)` over the same index set.
- **The pair row:** `both(xs: number[]) = [xs[-1], xs.at(-1)]` and the string equivalent: Node gives `[undefined, last]`, Lean must give `[none, some last]`. This pins "each construct has its own semantics" in one place.
- Under a chain: `o?.a.at(-1)` follows T-BLT-12's chain helper if merged (the row is `todo`-skipped with a pointer otherwise); `xs[0]?.at(-1)` on `string[]`.
- Lean-side control: the probe rejects a guard that gives `none` for `xs.at(-1)`.

## Instructions
1. Rebase on merged T-BLT-13, T-BLT-07 and T-BLT-08. Record the audit (Deliverable 1) and the current output for `xs.at(-1)`.
2. Write the fixture and test first; the `.at(-1)` rows must fail (refusal or missing row).
3. Add the catalogue row and the `FACADE` entry; keep the exhaustive-lib and catalogue-parity gates green.
4. Run `pnpm exec vitest run packages/translate packages/tsir packages/front`; check corpus/golden movement and regenerate with the D-11 generators if it moves (justify digest claims-part changes). Regenerate the trackers.

## Tests replaced (deleted / moved)
- **New at the interface:** `at-call.test.ts`.
- **Deleted:** none; a test that pins `.at()` as unmodelled or refused (`rg -n "\\.at\\(" packages/*/test --glob "*refus*"`) is rewritten to the emitted expectation and listed in the handoff.
- **Kept unchanged (regression guards):** `index-semantics.test.ts` (T-BLT-13), `GridArray.lean`, the catalogue classification and exhaustive-lib tests, `facade.test.ts` (extended only by the new rows).

## Acceptance criteria
- [ ] `pnpm exec vitest run packages/translate/test/at-call.test.ts` -> passes; every `#guard` agrees with the Node value except the labelled fractional row; the pair row is `[undefined, last]` in Node and `[none, some last]` in Lean.
- [ ] The test fails before the change (refusal or missing row), control recorded in the handoff.
- [ ] `rg -n "atIndex|atIdx" packages/translate/src` -> matches only in the `.at()` `FACADE` entries (the bracket path was moved off them by T-BLT-13).
- [ ] The exhaustive-lib gate and catalogue tests pass: `pnpm exec vitest run packages/tsir packages/front` exits 0.
- [ ] Mutation expectations, each recorded with KILLED or SURVIVED and a reason for any survivor: (M1) point the `.at()` row at `getIndex` KILLED by the `xs.at(-1)` and pair rows; (M2) point the string row at `JsString.get` KILLED by `s.at(-1)`; (M3) swap array and string function names KILLED by the string rows; (M4) emit the row non-monadic KILLED by Lean elaboration; (M5) remove the catalogue row KILLED by the exhaustive-lib gate and the test; (M6) fold `NaN` to out-of-range KILLED by the `NaN` row.
- [ ] `pnpm exec vitest run packages/translate` exits 0; no unjustified change under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/`.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **Do not reintroduce the bracket bug through the row.** The `index` node must never route through the `.at()` row (T-BLT-13 asserts it); the pair row is the guard.
- **Fractional index.** `atIndex` fails `nonIntegral` for `frac` (a model failure, by design: JS truncates and the model erased the value). Do not "fix" it here; it is a documented limit, labelled in the test.
- **Element-reader facts.** The catalogue already treats `at` as an element reader for ownership; the new row must not change that fact (a changed ownership fact is a separate decision).
- **Chains.** `o?.a.at(i)` is T-BLT-12's helper's job; this task adds no chain-specific code.

## Out of scope
- The bracket `index` node (T-BLT-13) and nested options from element-returning rows (T-BLT-15).
- Other missing array/string rows (`with`, `findLastIndex` variants, ...): each its own catalogue row.
- Changing `atIndex`/`atIdx` semantics (fractional index) or the SMT index encoding.
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
