---
id: T-OUT-14
title: "A module constant record literal whose block-bodied lambda field is followed by another field does not parse in Lean (`unexpected identifier; expected '}'`): translation reports 0 refused"
phase: OUT
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-OUT-11, T-BLT-25, T-BLT-31, T-BLT-32, T-BLT-34, T-CHK-25, T-FLOW-25, T-FLOW-26, T-FLOW-27]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/constant-record-lambda-field.test.ts"
  - "packages/translate/test/fixtures/constant-record-lambda-field/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.11]
fulfils: []
relates: [T-OUT-11, T-OUT-12, T-OUT-13]
---

# T-OUT-14 — A constant record literal with a lambda field and a field after it

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-11 implementation (`[impl-T-OUT-11]`), found while adding module-constant rows. Pre-existing on `main`, independent of T-OUT-11. Loud (Lean rejects the module), not a silent miscompile.

## Goal
A module constant whose initialiser is a record literal with a lambda field that needs a `do` block, followed by another field, parses and elaborates under `lake env lean` and agrees with Node, or is refused with a located code.

## Why
- `export interface Holder { readonly g: Fn; readonly k: number }` and `export const A: Holder = { g: (x) => x, k: 1 }` extract and emit (`0 refused`) as
  `def A : …Record_Holder := ({ g := (fun (x : TsLean.JsNum) => do\n    pure x), k := (TsLean.JsNum.int 1) } : …Record_Holder)`
  and `lake env lean` reports `error: unexpected identifier; expected '}'` at the `k` of the line `    pure x), k := …`. A lambda field that is the LAST field of the record parses (`{ a: 1, z: (x) => x }`, T-OUT-11's `HOLDER`), a list of lambdas (`[(x) => x, (y) => y]`) parses, and inside a function body the same literal parses (the enclosing `do` block fixes the layout column): only the top-level `def` of a constant is affected.
- Reproduced on `main` @ T-OUT-11's base with the real Lean compiler. Both field orders fail, because the canonical shape orders the fields (`g`, `k`), not the literal.

## Findings addressed
- **C10.11** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-05 (emission never produces ill-typed Lean for a program the front accepts):** the choice is the implementer's, recorded in the handoff: (a) print a lambda argument of a record literal so the following `, field :=` is not read as part of the `do` block (a `fun … => (do …)` parenthesis, or a line break before the separator), or (b) refuse the shape with a located `TSL-E5xx` code. (a) keeps the programs the front accepts.

## Read first
- `packages/translate/src/expr.ts` (the `object` and `spreadUpdate` cases, `lambda`), `packages/translate/src/print.ts`.
- `packages/translate/test/fixtures/record-fn-field-error-type/input.ts` (`HOLDER`, and the comment on why its lambda is the last field).

## Deliverables
1. The fix chosen above, in `expr.ts` (and `print.ts` only if the printer owns the layout).
2. `constant-record-lambda-field.test.ts` + fixtures (Node vs Lean): a constant record with a lambda field first, in the middle and last; a spread update; a nested record; the control that the same literal inside a function body is unchanged; the committed corpus stays byte-identical or each change is justified.

## Instructions
1. Reproduce with `lean`. 2. Test first, then the fix; `pnpm exec vitest run packages/translate`; `gen-corpus-lean --check`, `gen-tsir-goldens --check`, `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `constant-record-lambda-field.test.ts`. **Deleted:** none. **Kept:** every emitted-text row that matches a lambda inside a record literal in a function body.

## Acceptance criteria
- [ ] The shapes elaborate and agree with Node (or are refused, located) — `pnpm exec vitest run packages/translate/test/constant-record-lambda-field.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED: the separator layout is dropped -> KILLED by the Lean rows; a record literal in a function body changes text -> KILLED by the control row.
- [ ] Corpus and TSIR goldens byte-identical or each change justified; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **The layout rule is Lean's, not the translator's:** probe the printed text with the compiler, never a regex alone.
- **The line bookkeeping of a multi-line constant** is T-OUT-12's; a fix that changes how many lines the constant prints moves it.

## Out of scope
- A constant naming a module function (T-OUT-13); the error type of a record's function field (T-OUT-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
