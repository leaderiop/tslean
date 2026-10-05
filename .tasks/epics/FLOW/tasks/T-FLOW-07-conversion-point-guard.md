---
id: T-FLOW-07
title: "Replace the black-box widening guard with the conversion-point guard and recorded mutation checks"
phase: FLOW
lane: translate
status: in-progress
owner: impl-T-FLOW-07
claimed_at: 2026-10-05T07:41:10Z
size: S
priority: normal
depends_on: [T-FLOW-04, T-FLOW-05]
human_gate: null
touches:
  - "packages/translate/test/widening-flows.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-202
decision: [D-02, D-10]
findings: [C01.5]
fulfils: []
relates: []
---

# T-FLOW-07 — Replace the black-box widening guard with the conversion-point guard and recorded mutation checks

## Goal
`widening-flows.test.ts` is deleted. `conversion-point-guard.test.ts` proves that record rebuilds and `conversion` are referenced only from `convert.ts` and `emitExpr`, and the handoff records mutations M1–M4 turning the relevant gate red.

## Why
Today the front's exactness lists and the translator's conversions are tied together by only one thing: `packages/translate/test/widening-flows.test.ts` (C01.5), a cross-package black-box test.
- It places a non-exact probe in every TSIR position and translates the program with the front check bypassed.
- Wherever the emitted Lean contains `note := none`, it requires a TSL-E305 from `analyzeExactness`.

It sees only rebuilds that produce that marker, and it cannot see flows the translator does not convert. The T-P3-14 reviewer accepted that a second rebuild helper outside `coerceValue` would go unseen.

After T-FLOW-04 and T-FLOW-05, the property holds by construction:
- every conversion happens at a `programFlows` site through `convert.ts`;
- exactness checks both predicates at every site;
- `convert.test.ts` pairs each absent-field fill with `missingOnWidening`.

What remains is to make sure no second conversion point can appear. That is a **source** guard, like `walk-guard.test.ts`, plus recorded mutations proving each new gate is live. Replace, don't layer: the black-box test goes.

## Findings addressed
- **C01.5**, fully. The cross-package Lean-text guard is replaced by interface tests and a structural guard, and the "second rebuild helper would go unseen" gap is closed.

## Decision
- **D-02 Decision 8:** `widening-flows.test.ts` is deleted. The replacements are:
  - (a) `packages/tsir/test/flows.test.ts`, the per-field sweep (T-FLOW-03);
  - (b) `packages/translate/test/convert.test.ts` (T-FLOW-05);
  - (c) `packages/translate/test/conversion-point-guard.test.ts`, a source guard in the style of `walk-guard.test.ts`: the record-rebuild form, `coerceValue` and `convert` are referenced only from `convert.ts` and `emitExpr`'s single application;
  - (d) `analyzeExactness` tests over synthetic sites (T-FLOW-04).
- **D-02 "Consequences":** mutation checks M1–M4 recorded in the handoff.

## Read first
- `packages/translate/test/widening-flows.test.ts` (295 lines), to know what property is being retired and which positions it swept.
- `packages/tsir/test/walk-guard.test.ts` (T-FLOW-01): `withoutComments`, `sourceFiles`, `violationsIn`. Reuse the same comment-stripping approach; import `withoutComments` from it if it is exported, or copy the 30-line function into a shared `packages/tsir/test/support/source-scan.ts` only if a third user appears. Two users is fine.
- `packages/translate/src/convert.ts`, `packages/translate/src/expr.ts#emitExpr` (T-FLOW-05).
- `packages/tsir/test/flows.test.ts`, `packages/translate/test/convert.test.ts`, `packages/front/test/ownership-exact.test.ts`: the tests that now carry the property.

## Deliverables
- **`packages/translate/test/widening-flows.test.ts`:** deleted.
- **`packages/translate/test/conversion-point-guard.test.ts`** (new). Over `packages/translate/src/**/*.ts`, with comments blanked out:
  - **R1:** the record-rebuild form, a Lean anonymous-structure literal ascribed to a type built from a bound term (`/\(let [A-Za-z_]+ := /` together with `} : ` in the same template literal, or the exact helper `rebuildRecord` if T-FLOW-05 named it), occurs only in `convert.ts`.
  - **R2:** the identifiers `conversion(`, `applyConversion(`, `coerceValue` and `coerceTo` occur only in `convert.ts`, plus exactly one `applyConversion(`/`conversion(` call pair in `expr.ts` inside `emitExpr`. It asserts the count, 1, and that the enclosing function is `emitExpr`, using a small parser over the stripped source that finds the enclosing `function` declaration name.
  - **R3:** `targetOf(` is called only in `expr.ts#emitExpr`.
  - A non-vacuity test: the detector flags a synthetic source containing a second rebuild and a second `conversion(` call.
- **Handoff:** mutations M1–M4, each applied in the worktree, the named gate observed red, then reverted with the tree restored byte-identical (`git diff --stat` empty):
  - **M1:** delete one `FIELD_ROLES` entry (for example `assumeCast.arg`) → `pnpm tsc -p packages/tsconfig.json` fails;
  - **M2:** classify a `flow` field as `operand` (for example `ExprField.value`) → `packages/tsir/test/flows.test.ts` fails;
  - **M3:** add a rebuild outside `convert.ts` (for example in `stmt.ts#assign`) → `conversion-point-guard.test.ts` fails;
  - **M4:** drop a conversion rule in `convert.ts` (for example variant injection from a separate declaration) → `convert.test.ts` fails, **and** the affected e2e probe in `flow-conversions.test.ts` is refused with TSL-E5NN, not ill-typed (show the refusal line).

## Interface
No production interface. The test interface is `violationsIn(file, source): string[]` inside the new guard test, matching `walk-guard.test.ts`'s shape.

## Instructions
1. Check that T-FLOW-04 and T-FLOW-05 are `done`. Before deleting the old test, make sure that each position class it swept has a live replacement. List the mapping in the handoff:
   - statement positions and block hosts → `flows.test.ts` sweep;
   - the five shapes (record, array, option, into-option, nested) → `convert.test.ts` rows and parity;
   - the "bare" variant (inherited result and thrown context) → `flows.test.ts` context-inheritance tests;
   - module constants → `flows.test.ts` constant root;
   - T-P3-15 non-record probes → `ownership-exact.test.ts` sweep.
2. Write `conversion-point-guard.test.ts` (R1–R3 plus non-vacuity), then run it green.
3. Delete `widening-flows.test.ts`.
4. Run M1–M4 in order. After each, record the exact command, the failing test name or compiler error line, then revert.
5. Run `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/translate/test/conversion-point-guard.test.ts`.
- **Deleted (waste):** `packages/translate/test/widening-flows.test.ts`. Its property is carried by `flows.test.ts` (enumeration), `convert.test.ts` (conversion plus parity), `ownership-exact.test.ts` (exactness at every site) and this guard (single conversion point).
- **Kept unchanged (regression guards):** `flows.test.ts`, `convert.test.ts`, `flow-conversions.test.ts`, `ownership-exact.test.ts`, `walk-guard.test.ts`.

## Acceptance criteria
- [ ] Old guard gone — `test ! -e packages/translate/test/widening-flows.test.ts` → exit 0; `rg -n "widening-flows" packages spec .plan/phases --glob '!**/T-P3-1*'` → no match in live code or spec (history files may mention it)
- [ ] Guard green — `pnpm vitest run packages/translate/test/conversion-point-guard.test.ts` → all pass, including non-vacuity
- [ ] Mutations — the handoff records M1–M4, each red with the named gate and each reverted (`git diff --stat` empty after the last revert)
- [ ] Coverage mapping — the handoff maps every position class of the old test to its replacement test (Instruction 1)
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **A too-strict R1 regex** fires on unrelated Lean structure literals, such as structure updates `{ x with … }` in `spreadUpdate` or oracle codecs. Match the rebuild form precisely: a `let`-bound term then an ascribed anonymous structure. Allow-list, with a reason, any other file that legitimately builds a record literal (for example `oracle.ts` codec rendering after T-VAL-05). The allow list is part of the test and is reviewed.
- **A too-loose R2** (a name match anywhere) is vacuous if a helper is renamed. Pin the call count and the enclosing function.
- **Spec mentions.** Spec 007 §6's history text names `widening-flows.test.ts` (CCR-EL-177 row). History rows are immutable; do not edit them. Only live normative text must not depend on the deleted test, and T-FLOW-04 already rewrote §6.

## Out of scope
- Any production change: this task only changes tests.
- Guards for the opaque-call constructor: T-FLOW-08 (`opaque-call-guard.test.ts`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
