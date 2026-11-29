---
id: T-FLOW-25
title: "`n ?? e` with a non-option left operand and a fallible right operand emits `match n with | some v` on a non-option (ill-typed Lean, 0 refused)"
phase: FLOW
lane: translate
status: in-progress
owner: wf5-impl-T-FLOW-25
claimed_at: 2026-11-29T21:16:20Z
size: S
priority: normal
depends_on: [T-FLOW-16, T-FLOW-17, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-CHK-25]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/nullish-non-option-left.test.ts"
  - "packages/translate/test/fixtures/nullish-non-option-left/**"
  - "packages/translate/test/expr.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.19]
fulfils: []
relates: [T-FLOW-16, T-FLOW-05, T-BLT-34]
---

# T-FLOW-25 — `n ?? e` over a non-option `n` with a fallible `e`

> **Filed 2026-10-08 under PROTOCOL §6.5** from the T-FLOW-16 review (`[claude-reviewer-T-FLOW-16]`), found while probing `(x as number) ?? xs[i]!`; the defect is pre-existing and independent of casts (reproduced with `n ?? xs[i]!` for `n: number`). Loud (Lean rejects the module), not a silent miscompile. Order: V8 on `packages/translate/src/expr.ts`, after T-FLOW-16 and T-FLOW-17.

## Goal
Every `a ?? b` whose left operand is not an `Option` and whose right operand needs bindings (a fallible expression: an index read, `x!`, `y as T`, a call) lowers to Lean that elaborates and agrees with Node: the right operand is never evaluated and the left operand is the value (a non-nullish value is returned as it is). Or the shape is refused with a located code. No module with `0 refused` that Lean rejects.

## Why
- `packages/translate/src/expr.ts` `case "logic"`, the `nullish` branch (`:402-417` on `main` @ 7b962400): when `r.bindings.length === 0` the form is `TsLean.Logic.nullish (l) (fun () => r)` (it elaborates for a non-option `l`); otherwise it emits `match <l> with | some v => pure v | none => do …`, which assumes `l : Option _`. For `n : JsNum` Lean reports a type mismatch on `some v`. Reproduced with the real translator: `export const plainN2 = (n: number, xs: number[], i: number): number => n ?? xs[i]!` emits `match n with | some v => pure v | none => …` (also `(a!) ?? xs[i]!` and `(a as number) ?? xs[i]!`, where the assertion makes the left operand a `JsNum`).
- TypeScript accepts the shape (it is a lint warning, `no-unnecessary-condition`, not an error); an assertion in front of a `??` is the usual way to get it.
- T-BLT-34 keeps the verdict of "a non-option left operand (`0 ?? d`)" unchanged; that is the no-bindings form, which elaborates. This task is the other form.

## Findings addressed
- **C01.19** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02:** the left operand's type is read from the TSIR (`expr.l.type`); no new site.

## Read first
- `packages/translate/src/expr.ts` `case "logic"` (`:380-425`) and `valueLogic` (`:960-975`, the `optionL` handling of `||`).
- `packages/translate/test/null-undef.test.ts` and `option-eq.test.ts` (existing `??` rows).

## Deliverables
1. **`expr.ts`:** in the `nullish` branch with bindings, emit the `match` only when `expr.l.type` is an option; for a non-option left operand emit `pure <l>` (the right operand is dead) — or `TsLean.Logic.nullish` with the right operand's bindings inside the lambda, whichever the existing helpers support without a second path. `||` and `&&` already select on `optionL`.
2. **Tests** (`nullish-non-option-left.test.ts` + fixtures, Node vs Lean): `n ?? xs[i]!` (agrees: `n`), `(a!) ?? xs[i]!` (agrees where `a` is defined; model failure where it is not), `(a as number) ?? xs[i] as number`, and the option-left control `o ?? xs[i]!` (unchanged text).

## Instructions
1. Reproduce with `lean`: the three shapes are rejected before the change.
2. Write the test first; run it, `null-undef.test.ts`, `option-eq.test.ts`, `pnpm exec vitest run packages/translate`.
3. `gen-corpus-lean --check` and `gen-tsir-goldens --check` (expected unchanged), then `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `nullish-non-option-left.test.ts`. **Deleted:** none. **Kept:** the option-left `??` rows.

## Acceptance criteria
- [ ] The three shapes elaborate and agree with Node (the model failure of `a!` on `undefined` asserted) — `pnpm exec vitest run packages/translate/test/nullish-non-option-left.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED: the `match` emitted for a non-option left -> KILLED; the option-left form changed -> KILLED by the control row.
- [ ] TSIR goldens and corpus byte-identical or each change justified; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not widen the option-left path.** `xs[i] ?? d` (an option left) keeps its `match`; only the non-option left changes.
- **A right operand that must not run.** For a non-nullish left value, `e` is never evaluated: its model failure (an out-of-range index) must not surface.

## Out of scope
- T-BLT-34's option shapes; casts (T-FLOW-16).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
