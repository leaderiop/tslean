---
id: T-FLOW-32
title: "The left operand of `&&` is a flow site when it is a `boolean` and the result is optional, so `c && p` (`p: boolean | undefined`) lowers; and `n || p` tests a converted left operand at the type it landed at"
phase: FLOW
lane: translate
status: in-progress
owner: wf36-impl-T-FLOW-32
claimed_at: "2026-12-02T15:25:21Z"
size: S
priority: normal
depends_on: [T-BLT-32, T-BLT-34, T-BLT-35, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-FLOW-31, T-VAL-08, T-OUT-14, T-OUT-23, T-P5-10, T-P2-36, T-P6-08, T-P6-14, T-P0-36]
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/fixtures/truthiness/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.26]
fulfils: []
relates: [T-BLT-32, T-P2-41, T-FLOW-05, T-FLOW-07]
---

# T-FLOW-32 — A flow site for the `&&` left operand that becomes the result

> **Filed 2026-11-29 under PROTOCOL §6 step 5 / §10** by the T-BLT-32 implementer (`[wf4-impl-T-BLT-32]`), as T-BLT-32's Decision prescribes ("If the implementer finds the `&&` left operand needs a flow site in `programFlows` … that is T-FLOW territory: stop under PROTOCOL §10 and file it, and refuse `c && p` by kind in the meantime with a test"). **Checked first:** `rg -n "logic.l|left operand of .and|c && p|no single Lean carrier" .tasks/epics .plan/phases` finds T-BLT-32 (the report) and T-P2-41 (done), nothing open.

## Goal
`c && p` with `c: boolean` and `p: boolean | undefined` translates to Lean that elaborates and agrees with Node (`p` when `c`, else `false`; `p` evaluated only when `c`), with the falsy `c` converted to the optional result at a flow site through the one conversion point. And `n || p` (`n: number`, `p: number | undefined`), which `main` emits ill-typed, elaborates and agrees with Node.

## Why
- T-BLT-32's Decision converts the constants (`some true`, `some false`) "at the conversion point (`convert.ts`)". The T-FLOW-07 source guard (`packages/translate/test/conversion-point-guard.test.ts`, D-02 Decision 8c) allows `conversion(` / `applyConversion(` / `siteOf(` only inside `expr.ts#emitExpr` (and `stmt.ts#emitKeptIndex` for `siteOf`): a constant converted outside a flow site is a second conversion point. T-BLT-32 therefore lowers `c || p` through the left operand's EXISTING flow site (`logic.l` lands at the result: `let or_l := (some c)`, tested as that `Option Bool`, `some v => v`), and keeps `c && p` refused TSL-E500 by kind: `packages/tsir/src/flows.ts` (the `self` rule) declines `logic.l` under `&&` ("`a && b` yields `a` only when it is falsy, a primitive: the left operand of `and` is no flow"), so there is no site to convert the falsy `c` at.
- A `boolean` falsy value is exactly `false`, which DOES land at the result when the result is an option of a boolean, so the decline is too broad for that shape.
- Same bug class, found while probing T-BLT-32's mutation M7 (main @ 47a5e119 and the T-BLT-32 branch alike): `(n: number, p: number | undefined): number | undefined => n || p` is emitted (0 refused) as `let or_l_1 := (some n)` then `match or_l_1 with | TsLean.JsNum.int 0 => false …`, a `JsNum` pattern over an `Option JsNum` (ill-typed; `lake env lean` rejects it). The left operand landed converted at its site, but the truthiness test reads its unconverted TSIR type. T-BLT-32 fixed only the `boolean` left operand (its Decision forbids widening to non-boolean ones).

## Findings addressed
- C01.26: closed in full.

## Decision
- D-02 (flow positions; Decision 8c, one conversion point): the falsy left value of `&&` that becomes the result is a flow site in `programFlows` (`self` rule, target the parent's type) when its type is `boolean` (or a boolean literal) and the result's is not; the translator converts it there (`emitExpr`), never by a second conversion call. ECMA-262 §13.13 for the values.
- The truthiness test of a value-returning `||` / `&&` reads the type the left operand LANDED at (its site's target when it has one), not its TSIR type.

## Read first
- `packages/tsir/src/flows.ts` (the `self` case, the `logic.l` decline under `and`); `packages/tsir/test/flows.test.ts` (the per-field sweep).
- `packages/translate/src/expr.ts`: the `logic` case and `valueLogic` (T-BLT-32's `boolLeftOr` test type and the `&&` early refusal).
- `packages/translate/test/conversion-point-guard.test.ts` (must stay unchanged and green).
- T-BLT-32's handoff (the first cut and why it was withdrawn).

## Deliverables
1. `flows.ts`: `logic.l` under `and` is a site when the left operand is a `boolean` and the result is not; `flows.test.ts` pins it (and that a non-boolean `&&` left operand is still no site).
2. `expr.ts#valueLogic`: the `&&` early refusal no longer fires for that shape; the test reads the landed type (generalising T-BLT-32's `boolLeftOr` to both operators and to any left operand converted at its site, e.g. `n || p`).
3. `truthiness.test.ts`: the `bool-and-option.ts` refusal pin is replaced by Node-vs-Lean rows (`andIf`, `andVal`, `andCoal` over the six cells; `shortAnd` evaluation order), plus `n || p` rows.

## Instructions
1. Reproduce: T-BLT-32's refusal pin in `truthiness.test.ts`, and `n || p` failing to elaborate.
2. Implement test-first; run `pnpm exec vitest run packages/tsir packages/front packages/translate`, the five `gen-*.mjs --check` generators (nothing in the corpus uses the shape) and DRT `pr`.

## Tests replaced (deleted / moved)
- **New at the interface:** the `&&` and `n || p` rows in `truthiness.test.ts`; the `flows.test.ts` site row.
- **Deleted:** T-BLT-32's "`c && p` is refused TSL-E500 by kind" pin (replaced by the rows).
- **Kept unchanged (regression guards):** `conversion-point-guard.test.ts`, T-P2-41's and T-BLT-32's rows, the goldens, the corpus.

## Acceptance criteria
- [ ] `pnpm exec vitest run packages/translate/test/truthiness.test.ts packages/translate/test/conversion-point-guard.test.ts packages/tsir/test/flows.test.ts` exits 0; on `main` the new rows fail.
- [ ] Mutations recorded: the `&&` constant arm `some true` → KILLED by `(false, *)`; arms swapped → KILLED; right-operand bindings before the test → KILLED by `shortAnd`; the decline restored → KILLED.
- [ ] The five `gen-*.mjs --check` generators exit 0; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A non-boolean falsy left value (`0`, `""`, `NaN`) is not one constant; the site stays declined for it unless its own type equals the result's (T-P2-41's domain).
- `p`'s own `undefined` is the result's `none`, never `some none`.

## Out of scope
- `"" && p`, `0 && p` with a differing result type (keep `TSL-E500`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
