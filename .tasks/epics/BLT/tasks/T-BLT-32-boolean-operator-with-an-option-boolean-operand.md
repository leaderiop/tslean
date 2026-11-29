---
id: T-BLT-32
title: "`c || p` with `c: boolean` and `p: boolean | undefined` emits `if or_l_N` over an `Option Bool` that Lean rejects, and `c && p` is refused: lower both with the JavaScript value semantics"
phase: BLT
lane: translate
status: in-progress
owner: wf4-impl-T-BLT-32
claimed_at: 2026-11-29T19:01:26Z
size: S
priority: normal
depends_on: [T-BLT-12, T-FLOW-16, T-FLOW-17, T-BLT-25, T-BLT-29, T-BLT-31, T-OUT-08, T-CHK-25, T-PIPE-07]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/fixtures/truthiness/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.39]
fulfils: []
relates: [T-P2-41, T-BLT-12, T-FLOW-05, T-FLOW-16]
---

# T-BLT-32 — A boolean operator with an `Option Bool` operand

> **Filed 2026-10-08 under PROTOCOL §6 step 5 / §6.5** from the T-BLT-12 reviewer's "Open" item 2 (merged on `main` @ 7b41ee7e; `[claude-gapfiller2]`). **Checked first:** `rg -n "or_l_|single Lean carrier|boolean \| undefined|valueLogic" .tasks/epics .plan/phases` finds T-P2-41 (done; it introduced `valueLogic`), T-BLT-12's handoff (the report itself) and nothing open; T-FLOW-05 owns the conversion point, not this operator. It is filed under BLT because T-BLT-12 found it (the chain `o?.a.includes(x)` yields exactly such a `boolean | undefined`), but it reproduces with plain parameters and no built-in.

## Goal
`c || p` and `c && p` with `c: boolean` and `p: boolean | undefined` translate to Lean that elaborates and agrees with Node: `c || p` is `true` when `c` and `p` otherwise (`undefined` when `p` is), `c && p` is `p` when `c` and `false` otherwise; `p` is evaluated only on the path that reaches it. No `if` is ever applied to an `Option Bool`.

## Why
Reproduced on `main` @ 4db179b9 (scratch fixture, `extractProgram` + `translate()`, Lean 4 via `lake env lean`):

```ts
export function orIf(c: boolean, p: boolean | undefined): number { if (c || p) return 1; return 0 }
export function orVal(c: boolean, p: boolean | undefined): boolean | undefined { return c || p }
export function orCoal(c: boolean, p: boolean | undefined): boolean { return (c || p) ?? false }
export function andIf(c: boolean, p: boolean | undefined): number { if (c && p) return 1; return 0 }
export function andVal(c: boolean, p: boolean | undefined): boolean | undefined { return c && p }
export function andCoal(c: boolean, p: boolean | undefined): boolean { return (c && p) ?? false }
```

- `orIf`, `orVal`, `orCoal` are `emitted` (0 refused) with `let or_l_2 := (some c)` then `if or_l_2 then or_l_2 else p`; Lean says `error: Application type mismatch: The argument or_l_2 has type Option Bool but is expected to have type Prop`. Loud, never a silent value, but a module that extracts and translates cleanly is rejected only by `lake env lean` (and `ts-lean verify` fails late).
- `andIf`, `andVal`, `andCoal` are refused `TSL-E500` ("`&&` over a `bool` and a `option` value with a `option` result has no single Lean carrier"): sound, but the program is valid TypeScript with a total JavaScript meaning (`false` or `p`).
- Control (correct today; must stay byte-identical): `p || c`, `p || q`, `p && c`, `p && q` (the option is the LEFT operand, or both are).
- Cause (`packages/translate/src/expr.ts`, `valueLogic` and the `logic` case): the operands are converted to the result's Lean type at their flow sites, so the bool left operand `c` is bound as `some c` (an `Option Bool`), but the truthiness test is built from the left operand's unconverted TSIR type (`truthiness(left, expr.l.type, ctx)` with `bool`), i.e. `if or_l_2`. For `&&` the left operand is "no flow site" (the early refusal compares `tyOf(expr.l.type)` with `tyOf(expr.type)`), though its falsy value is exactly what becomes the result.

## Findings addressed
- C03.39: closed in full (both operators).

## Decision
- **Semantics (ECMA-262 §13.13, no new spec text):** `a || b` is `a` if truthy else `b`; `a && b` is `b` if `a` truthy else `a`; the right operand is evaluated only on the path that reaches it. For a `bool` left operand the truthy value of `||` is `true` and the falsy value of `&&` is `false`, so the constants are exact: `c || p` ≡ `if c then some true else p`, `c && p` ≡ `if c then p else some false`.
- **Where:** the fix stays in the translator (`valueLogic` / the `logic` case), using the conversion point T-FLOW-05 made (`convert.ts`): the constant is converted to the result type there, not hand-wrapped. If the implementer finds the `&&` left operand needs a flow site in `programFlows` (a field-role row in `@ts-lean/tsir`), that is T-FLOW territory: stop under PROTOCOL §10 and file it, and refuse `c && p` by kind in the meantime with a test (the current refusal) rather than leaving it unspecified; the preferred route is the constants above, which need no flow site.
- A left operand that is neither `bool` nor an option (`0 || p`, `"" && p`) keeps today's behaviour (`TSL-E500` "no single Lean carrier" unless the result type admits it); this task does not widen it.

## Read first
- `packages/translate/src/expr.ts`: the `logic` case (`consumesOption`, `valueOperands`, the `TSL-E512` to `TSL-E500` rewrite), `valueLogic`, `truthiness`, `testDoc`, `conditionalBinding`.
- `packages/translate/src/convert.ts` (the conversion point) and `spec/components/016-construct-coverage.md` rows `BinaryExpression` (`&&`, `||`).
- T-P2-41 (the non-boolean logic semantics, done) and its tests for the unchanged shapes.

## Deliverables
1. `valueLogic` tests a bool left operand by its own Bool, and builds the result as `if c then <converted true | p> else <p | converted false>`, with the right operand's bindings inside the arm that evaluates it (`bindMonadic` + `conditionalBinding`, as the other shapes).
2. The `&&` refusal for a `bool` left operand and an option result is removed; any other shape that still has no carrier keeps its refusal.
3. A new block of rows in `packages/translate/test/truthiness.test.ts` (already in `SPAWNING_TESTS`, T-TRK-02 rule (d); it is the home of the `a || b` / `a && b` value-semantics rows, T-P2-41) with the functions added to `packages/translate/test/fixtures/truthiness/input.ts` (the six functions above plus the evaluation-order rows below), Node vs Lean through `lean()`.

## Interface
```ts
// packages/translate/src/expr.ts (module-internal)
// logic(or,  l: bool, r: option<bool>)  =>  if <l> then some true else <r>       (r's bindings only in the else arm)
// logic(and, l: bool, r: option<bool>)  =>  if <l> then <r> else some false      (r's bindings only in the then arm)
// Invariant: no emitted `if` / `match` condition has type `Option Bool`.
```

## Instructions
1. Reproduce on `main` (the table above); write the test and fixtures first; `orIf`, `orVal`, `orCoal` fail to elaborate and `andIf`, `andVal`, `andCoal` are refused (control).
2. Implement; run `pnpm exec vitest run packages/translate`; run the generators in check form (nothing in the corpus uses the shape; if a golden or the corpus moves, list it in `touches` and justify it).

## Tests replaced (deleted / moved)
- **New at the interface:** the option-operand rows in `truthiness.test.ts`. Rows (Node values fresh; `u` is `undefined`): `orIf`, `orVal`, `orCoal`, `andIf`, `andVal`, `andCoal` over `(c, p)` in `{true,false} x {true,false,u}` (six cells each); controls `p || c`, `p || q`, `p && c`, `p && q` over the same grid with the emitted text byte-identical to `main` (snapshot of the declaration text, recorded before the change); evaluation order: `shortOr(c: boolean, x: number): boolean | undefined { return c || (x + 0.5 > 1 ? true : undefined) }` and `shortAnd` likewise: with `c = true` (or `false` for `&&`) the model-faulting right operand (`x + 0.5` is not an integer) is NOT evaluated and Lean is `.ok`, with the other `c` it is evaluated and Lean must not be `.ok` (`lean: "error"`, Node returns a value); a control whose contradicting guard is rejected.
- **Deleted:** none expected; a test that pins the `&&` refusal of a bool left operand with an option right operand is rewritten to the new rows and listed (`rg -n "no single Lean carrier" packages/translate/test`).
- **Kept unchanged (regression guards):** T-P2-41's non-boolean logic tests, `optional-chain-calls.test.ts` (`two`, `andShort`, `orShort`), the Node-vs-Lean suites, goldens, corpus.

## Acceptance criteria
- [ ] `pnpm exec vitest run packages/translate/test/truthiness.test.ts` exits 0; on `main` the new rows fail (the three `||` shapes with a Lean type mismatch on `Option Bool` and the three `&&` shapes with `TSL-E500`); control output recorded in the handoff.
- [ ] Mutation probes, each recorded KILLED or SURVIVED with the killing test: (M1) revert to the unconverted-type test (`if or_l_N` over the option) → KILLED by `orIf`/`orVal` elaboration; (M2) swap the two arms → KILLED by every cell; (M3) the `||` constant is `some false` → KILLED by `(true, u)`; (M4) the `&&` constant is `some true` → KILLED by `(false, *)`; (M5) the right operand's bindings placed before the test → KILLED by `shortOr`/`shortAnd`; (M6) restore the `&&` refusal → KILLED by `andVal`; (M7) apply the new shape when the left operand is a `number` → KILLED by the unchanged T-P2-41 rows (`0 || p` still refuses or behaves as before).
- [ ] `rg -n "if or_l_[0-9]+ then or_l_" packages/translate/test` → no match in any expected-output snapshot (the ill-typed form is gone).
- [ ] The five `gen-*.mjs --check` generators exit 0 (byte-identical), or each change is justified; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **A truthy `bool` is `true`, and only that.** Do not reuse the generic "left value" binding (`some c`) as the `||` result without testing the Bool; that is the bug.
- **`p`'s own `undefined` is the result's `none`.** `c || p` with `c = false`, `p = undefined` is `undefined`, one `none`; never `some none`.
- **Do not widen the refusal set.** `0 || p`, `"" && p` and union results keep their current verdict.

## Out of scope
- A flow site for the `&&` left operand in `programFlows` (T-FLOW epic), unless Decision says stop.
- Non-boolean left operands (T-P2-41's domain).
- Option-typed callees and `f?.(x)` (T-FLOW-17).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
