---
id: T-OUT-11
title: "A function that calls a record field of function type is emitted generic in `ε` while the field's Lean type is `JsResult TslValue _`: Lean rejects it (`Type mismatch`), translation reports 0 refused"
phase: OUT
lane: translate
status: in-progress
owner: impl-T-OUT-11
claimed_at: 2026-10-10T10:46Z
size: S
priority: normal
depends_on: [T-FLOW-17]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/oracle.ts"
  - "vitest.config.ts"
  - "packages/translate/test/fixtures/callee-option-unwrap/input.ts"
  - "packages/translate/test/record-fn-field-error-type.test.ts"
  - "packages/translate/test/fixtures/record-fn-field-error-type/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.8]
fulfils: []
relates: [T-FLOW-17, T-OUT-08, T-FLOW-15]
---

# T-OUT-11 — A function that calls a record field of function type has the wrong error type

> **Filed 2026-10-08 under PROTOCOL §6.5** from the T-FLOW-17 implementation (`[claude-flow17-implementer]`), found while probing the "local from a property" form of an optional callee. Pre-existing on `main`, independent of options. Loud (Lean rejects the module), not a silent miscompile; `ts-lean verify` on such a project fails late.

## Goal
Every function that applies a function value read from a record field elaborates under `lake env lean` and agrees with Node, or is refused with a located code. No module with `0 refused` that Lean rejects.

## Why
- A record shape is a plain `structure` (`TsLeanCorpus.Shapes.Shape_g_…`): it cannot be generic in `ε`, so a function-typed field is `g : TsLean.JsNum → TsLean.JsResult TsLean.TslValue TsLean.JsNum`. A function that never throws is emitted generic (`def f {ε : Type} … : TsLean.JsResult ε _`, `funs.ts#errorTypeOf`: `generic` unless `ProgramIndex.throws`). Its body applies the field, `g n : JsResult TslValue _`, where `JsResult ε _` is expected: `Type mismatch … JsResult TslValue JsNum … expected JsResult ε ?m`.
- Reproduced on `main` @ ac0d64c6 with no option anywhere: `export const recordFieldValue = (o: { readonly g: (n: number) => number }, n: number): number => { const g = o.g; return g(n) }` extracts (`extracted`, `emitted`) and fails in Lean; the same function with a `throw 7` on one path (so its error type is `TslValue`) elaborates. `packages/translate/test/fixtures/callee-option-unwrap/refused.ts#recordFieldValue` is the probe (T-FLOW-17 keeps `viaProperty` elaborating by making the reader throw).
- The same mismatch is expected wherever a field's function value reaches a place typed under the function's own `ε`: passed to a library callback (`xs.map(o.g)`), returned, stored in a local of a lambda type.

## Findings addressed
- **C10.8** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-05 (emission never produces ill-typed Lean for a program the front accepts):** the reader's error type is derived from the program, not from the function alone (`errorTypeOf` takes the program's `throws` closure, T-P2-55). The choice between the two fixes below is the implementer's, recorded in the handoff: (a) a function that applies, passes on or returns a function value read from a record field has the error type `TslValue` (the closure treats the read as a thrower), or (b) the shape of a function-typed field is refused with a located `TSL-E5xx` code. (a) keeps the programs the front accepts.

## Read first
- `packages/translate/src/funs.ts#errorTypeOf` (`:57-66`), `packages/translate/src/program.ts` (`ProgramIndex.throws`, the closure), `packages/translate/src/types.ts` (`leanType` of a `fn`), `packages/translate/src/shapes.ts`.
- `packages/translate/test/fixtures/callee-option-unwrap/refused.ts` and T-FLOW-17's `viaProperty`.

## Deliverables
1. The fix chosen above, in `funs.ts` / `program.ts` only (no second site that decides an error type).
2. Tests (`record-fn-field-error-type.test.ts` + fixtures, Node vs Lean): a record field of function type applied directly, via a local, narrowed from an optional field (`o.g === undefined ? … : g(n)`), passed to `xs.map`, returned; each with the field present; and the control that a function with no function-typed field stays generic (`{ε : Type}`, text unchanged).

## Instructions
1. Reproduce with `lean` (the control table of the shapes before the change).
2. Test first, then the fix; `pnpm exec vitest run packages/translate`; `gen-corpus-lean --check`, `gen-tsir-goldens --check` (expected unchanged unless a corpus function reads such a field: list any), then `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `record-fn-field-error-type.test.ts`. **Deleted:** none. **Kept:** `callee-option-unwrap.test.ts` (its `viaProperty` may then drop the `throw`), the generic-`ε` rows.

## Acceptance criteria
- [ ] The shapes elaborate and agree with Node (or are refused, located) — `pnpm exec vitest run packages/translate/test/record-fn-field-error-type.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED: the closure ignores the field read -> KILLED by the Lean rows; a function with no function-typed field becomes `TslValue` -> KILLED by the control row.
- [ ] Corpus and TSIR goldens byte-identical or each change justified; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not make every function opaque.** A generic `{ε}` function composes with every caller's error type; only a function that really meets the `TslValue` field type changes.
- **The shape cannot carry `ε`.** Do not parameterise the canonical shapes (the corpus is byte-identical to its goldens).

## Out of scope
- Optional callees (T-FLOW-17); the nullish and cast shapes.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
