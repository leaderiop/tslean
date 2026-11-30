---
id: T-OUT-14
title: "A record literal whose block-bodied lambda field is followed by another field does not parse in Lean when it is a module constant, a call or method-call argument, an array element, a nested field, a conditional arm or an assigned value (`unexpected identifier; expected '}'`): translation reports 0 refused"
phase: OUT
lane: translate
status: in-progress
owner: wf8-impl-T-OUT-14
claimed_at: 2026-11-30T02:45:10Z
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

# T-OUT-14 — A record literal with a lambda field and a field after it, outside a `let` initialiser, a `return` and a spread source

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-11 implementation (`[impl-T-OUT-11]`), found while adding module-constant rows. Pre-existing on `main`, independent of T-OUT-11. Loud (Lean rejects the module), not a silent miscompile.
>
> **Amended 2026-10-10 (plan commit, from the T-OUT-11 reviewer):** the original filing claimed the failure is limited to a module constant and that "inside a function body the same literal parses". That was wrong: it holds only for a local `const`/`let` initialiser. The same literal as a CALL ARGUMENT inside a function body (`f({ g: (x) => x, a: 0 }, n)`) fails with the same parse error. The reviewer's repro was re-run here against the real Lean compiler and the neighbouring positions probed (table in Why).

## Goal
A record literal with a lambda field that needs a `do` block, followed by another field, parses and elaborates under `lake env lean` and agrees with Node, or is refused with a located code, in EVERY expression position (module constant, call argument, method-call argument, array element, nested record field, conditional arm, assignment right-hand side), not only the module constant.

## Why
- `export interface Holder { readonly g: Fn; readonly k: number }` and `export const A: Holder = { g: (x) => x, k: 1 }` extract and emit (`0 refused`) as
  `def A : …Record_Holder := ({ g := (fun (x : TsLean.JsNum) => do\n    pure x), k := (TsLean.JsNum.int 1) } : …Record_Holder)`
  and `lake env lean` reports `error: unexpected identifier; expected '}'` at the `k` of the line `    pure x), k := …`. A lambda field that is the LAST field of the record parses (`{ a: 1, z: (x) => x }`, T-OUT-11's `HOLDER`) and so does a list of lambdas (`[(x) => x, (y) => y]`).
- **Correction of the original claim.** The failure is NOT limited to the top-level `def` of a constant: it is the position of the literal, not the enclosing declaration. Probed with the real Lean compiler (extractProgram + translate + `lake env lean`, `Holder = { g: Fn; k: number }`, literal `{ g: (x) => x, k: 1 }`, `0 refused` in every row, 2026-10-10):

  | Position | Lean |
  |---|---|
  | module constant `export const A: Holder = { … }` | FAILS |
  | call argument in a function body, `use({ … }, n)` | FAILS |
  | argument of a nested call, `use(id({ … }), n)`; returned `return id({ … })` | FAILS |
  | argument of a callback-bearing method call, `a.concat([{ … }])`, `[1, 2].map((m) => use({ … }, m))` | FAILS |
  | array element, `[{ … }]` (as a call argument or as a local `const a: Holder[] = [{ … }]`) | FAILS |
  | nested record field, `{ h: { … }, z: 2 }` (as a call argument or as a local initialiser) | FAILS |
  | conditional arm, `n > 0 ? { … } : { … }` (local initialiser or call argument) | FAILS |
  | assignment right-hand side, `h = { … }` | FAILS |
  | two lambda fields, `{ f: (x) => x, g: (x) => x }` as a call argument | FAILS |
  | local `const h: Holder = { … }` initialiser | parses |
  | `return { … }` of the literal | parses |
  | spread source, `{ ...{ … }, k: 2 }` and `{ ...b, k: 2 }` | parses |
  | tuple element, `[{ … }, 1]` | parses |
  | lambda field last, `{ a: 1, z: (x) => x }` | parses |

  (Method calls whose argument is a record, `Array.push` and `Map.set`, were probed too but the front refuses them for an unrelated reason, TSL-E313; they are not evidence either way.) Both field orders of the literal fail, because the canonical shape orders the fields (`g`, `k`); the rule is a lambda field that is not the canonical last field.
- The module-constant case was reproduced on `main` @ T-OUT-11's base; the call-argument case was found by the T-OUT-11 reviewer and re-verified when this task was amended.

## Findings addressed
- **C10.11** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-05 (emission never produces ill-typed Lean for a program the front accepts):** the choice is the implementer's, recorded in the handoff: (a) print a lambda argument of a record literal so the following `, field :=` is not read as part of the `do` block (a `fun … => (do …)` parenthesis, or a line break before the separator), or (b) refuse the shape with a located `TSL-E5xx` code. (a) keeps the programs the front accepts.

## Read first
- `packages/translate/src/expr.ts` (the `object` and `spreadUpdate` cases, `lambda`), `packages/translate/src/print.ts`. Compare the printed text of a passing position (a local `let h := ({ g := (fun … => do\n pure x), k := … } : S)`, a `return`) with a failing one (`f ({ g := … } : S) n`): the fix must be at the one place that prints an object literal with a block lambda field, so that every position is covered, not a per-position patch.
- `packages/translate/test/fixtures/record-fn-field-error-type/input.ts` (`HOLDER`, and the comment on why its lambda is the last field).

## Deliverables
1. The fix chosen above, in `expr.ts` (and `print.ts` only if the printer owns the layout).
2. `constant-record-lambda-field.test.ts` + fixtures (Node vs Lean), one fixture row per position of the Why table: a constant record with a lambda field first, in the middle and last; a call argument; a nested-call argument and a returned call; a `concat`/`map` method-call argument; an array element (argument and local); a nested record field (argument and local); a conditional arm (local and argument); an assignment right-hand side; two lambda fields; a spread update. The controls that already parse (local `const` initialiser, `return` of the literal, spread source, tuple element, lambda field last) keep their exact emitted text, or each change is justified; the committed corpus stays byte-identical or each change is justified.

## Instructions
1. Reproduce with `lean`. 2. Test first, then the fix; `pnpm exec vitest run packages/translate`; `gen-corpus-lean --check`, `gen-tsir-goldens --check`, `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `constant-record-lambda-field.test.ts`. **Deleted:** none. **Kept:** every emitted-text row that matches a lambda inside a record literal in a local initialiser, `return` or spread source.

## Acceptance criteria
- [ ] Every failing position of the Why table (module constant, call argument, nested-call argument, method-call argument, array element, nested record field, conditional arm, assignment, two lambda fields) elaborates and agrees with Node (or is refused, located) — `pnpm exec vitest run packages/translate/test/constant-record-lambda-field.test.ts`.
- [ ] The positions that parsed before (local initialiser, `return`, spread source, tuple element, lambda last) are unchanged or each change is justified.
- [ ] Mutation proof, KILLED/SURVIVED: the separator layout is dropped -> KILLED by the Lean rows; a fix that covers only the module-constant position (not the call-argument position) -> KILLED by the call-argument row; a record literal in a local initialiser or `return` changes text -> KILLED by the control rows.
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
