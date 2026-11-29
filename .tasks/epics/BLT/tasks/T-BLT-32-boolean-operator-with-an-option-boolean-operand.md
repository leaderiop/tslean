---
id: T-BLT-32
title: "`c || p` with `c: boolean` and `p: boolean | undefined` emits `if or_l_N` over an `Option Bool` that Lean rejects, and `c && p` is refused: lower both with the JavaScript value semantics"
phase: BLT
lane: translate
status: review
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
- [x] `pnpm exec vitest run packages/translate/test/truthiness.test.ts` exits 0; on `main` the new rows fail (the three `||` shapes with a Lean type mismatch on `Option Bool` and the three `&&` shapes with `TSL-E500`); control output recorded in the handoff.
- [x] Mutation probes, each recorded KILLED or SURVIVED with the killing test: (M1) revert to the unconverted-type test (`if or_l_N` over the option) → KILLED by `orIf`/`orVal` elaboration; (M2) swap the two arms → KILLED by every cell; (M3) the `||` constant is `some false` → KILLED by `(true, u)`; (M4) the `&&` constant is `some true` → KILLED by `(false, *)`; (M5) the right operand's bindings placed before the test → KILLED by `shortOr`/`shortAnd`; (M6) restore the `&&` refusal → KILLED by `andVal`; (M7) apply the new shape when the left operand is a `number` → KILLED by the unchanged T-P2-41 rows (`0 || p` still refuses or behaves as before).
- [x] `rg -n "if or_l_[0-9]+ then or_l_" packages/translate/test` → no match in any expected-output snapshot (the ill-typed form is gone).
- [x] The five `gen-*.mjs --check` generators exit 0 (byte-identical), or each change is justified; DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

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

### 2026-11-29T21:00Z · wf4-impl-T-BLT-32 · in-progress → review
- Did: `c || p` (`c: boolean`, `p: boolean | undefined`) now elaborates and agrees with Node. `valueLogic` tests the left binding at the type it actually landed at (the result's `Option Bool`, `some v => v`, which is `c`), not at `c`'s TSIR `bool`. The ill-typed `if or_l_N then` is gone. `c && p` stays refused TSL-E500 by kind, pinned by a test. The `&&` half is filed as **T-FLOW-32** (finding C01.26, plan commit `eaa12bbc` on main), following this task's Decision clause "stop under §10 and file it, and refuse `c && p` by kind in the meantime with a test". Diff: `packages/translate/src/expr.ts` (+6/-1); `truthiness.test.ts`; `fixtures/truthiness/{input.ts, bool-and-option.ts, tsconfig.json}`.
- **Deviation (reviewer, please judge): the plan conflicts with D-02 Decision 8c.** Deliverable 1 and the Decision say to convert the constants (`some true` / `some false`) "at the conversion point (`convert.ts`)". My first cut (commit `2d49693c`, kept in history) did that: `boolLogic` called `conversion(`/`applyConversion(`/`siteOf(` from `expr.ts`. It passed every Node-vs-Lean row and M1–M7. It then failed `packages/translate/test/conversion-point-guard.test.ts` (T-FLOW-07, D-02 8c): R2 and R3 allow those calls only inside `expr.ts#emitExpr` (plus `stmt.ts#emitKeptIndex` for `siteOf`). Changing that guard's allow-list would weaken a gate and override D-02 (§11.4, §15), so I withdrew it (`1731b089`). What remains:
  - `||`: the left operand already HAS a flow site (`self` → result), so it is converted once in `emitExpr` (`let or_l := (some c)`). The binding is tested as that option, and it is the result exactly when `c` is `true`. That meets the Goal (no `if` over `Option Bool`, Node agreement, `p` only in the else arm) without a second conversion point. The emitted shape is `let or_l := (some c); if (match or_l with | some v => v | none => false) then or_l else p`, not the literal `if c then some true else p` of the Interface.
  - `&&`: `flows.ts` declines `logic.l` under `and`, so the falsy `c` has no site to be converted at. This is exactly the Decision's "needs a flow site in `programFlows`" branch, which T-FLOW-32 now owns. Finding C03.39 is therefore closed for `||` only, and T-FLOW-32/C01.26 carries the `&&` remainder.
  - Same bug class, found by probe and filed in T-FLOW-32 (out of scope here per Decision/Pitfalls): `(n: number, p: number | undefined) => n || p` is emitted ill-typed on main and on this branch alike (`match (some n) with | TsLean.JsNum.int 0 …`). `0 || p` emits `if false then …` (well-typed, unchanged). `"" && p` stays TSL-E500 (unchanged).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/truthiness.test.ts packages/translate/test/conversion-point-guard.test.ts` → exit 0, 13 passed. On main's `expr.ts` (mutant M0 = `git show main:packages/translate/src/expr.ts`) the new `||` rows fail: 8× `Application type mismatch` (`Option Bool` in an `if`). The `&&` shapes are TSL-E500 on main, which is what the kept refusal pin asserts (before the deviation, `.../scratchpad/wf4-impl-T-BLT-32/red-on-main.log` recorded `andIf: TSL-E500 … no single Lean carrier`). Controls (`optOrBool`, `optOrOpt`, `optAndBool`, `optAndOpt` over the grid): Node-vs-Lean rows pass, and their declaration text equals the snapshot recorded on main @ 47a5e119 (`CONTROLS_ON_MAIN`). Fresh-name suffixes are normalised to `_N` because the module-wide counter shifts when other declarations change.
  - Mutations (`scratchpad/.../run-mutations-T-BLT-32.sh`, `mutate2-T-BLT-32.py`, final design):
    - M1 test at `c`'s `bool` type → KILLED (8× Lean type mismatch; `orIf`/`orVal`/`orCoal`/`shortOr`).
    - M2 arms swapped for the bool-left `||` → KILLED (`orIf`/`orCoal`/`orVal` cells, e.g. `(false, some true)`, `(true, none)`).
    - M3 truthy arm `(some false)` → KILLED (`orVal true none`, `orIf true *`, `orCoal true *`).
    - M4 (`&&` constant `some true`): N/A, `&&` is not lowered (T-FLOW-32).
    - M5 right-operand bindings before the test → KILLED by `shortOr(true, 1)`.
    - M6 drop the `&&` refusal for a bool left operand → KILLED by the refusal pin (`andIf`/`andVal`/`andCoal`/`shortAnd`).
    - M7 apply the landed-type test when the left operand is a `number` → **SURVIVED**. It is equivalent on every T-P2-41 row, since for a non-option result the landed type is the TSIR type. Its only effect is to make the ill-typed `n || p` well-typed (T-FLOW-32), never to widen a refusal.
    - First cut (converted constants), M1–M7 all KILLED.
  - `rg -n "if or_l_[0-9]+ then or_l_" packages/translate/test` → exit 1, no match.
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples` `--check` → all exit 0, byte-identical (49 goldens, 132 corpus files). DRT `pr`: `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out .tmp/drt-pr` → exit 0, `drt: PASS (seed 1592606800)`, 88 functions, 17003 cases, divergences 0, flaky 0, harness 0; `pr.json` cmp-identical to `.reports/tsl/drt/pr.json`.
  - `pnpm check` (detached, rebased on main @ eaa12bbc, load ~24): exit 1. Vitest 313 files, 10766 tests, 4 failures: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, and `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored …)". That test's fake lake reported `lake env lean --version` as `""`: it failed because I had exported `PATH=$HOME/.elan/bin:$PATH` into the check's shell (it also fails alone with that export). Re-run alone with the default environment (load 6.43): `pnpm exec vitest run packages/cli/test/oracle-build.test.ts` → 22 passed. Every other step ok, including 10-plan-lint, 14-determinism, 53-loop-examples, 72-tsir-goldens, 74-corpus-lean, 77-regeneration, 80-lake-oracle, 80-drt-pr, 83-builtin-ids and 90-report-claims. baseline-only: yes (plus the environment-induced oracle-build failure, passing alone).
  - `node scripts/check-plan.mjs` → exit 0 (525 tasks valid; stale-tracker warnings only, by design on a branch).
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`. `pnpm exec vitest run packages/translate` → 84 files, 983 passed. `git diff --stat main...HEAD` → only `touches` paths and this task file; no tracker edits.
- Tests replaced: none deleted. `rg -n "no single Lean carrier" packages/translate/test` found no existing pin to rewrite. The T-P2-41 rows, `optional-chain-calls.test.ts` and `conversion-point-guard.test.ts` are unchanged and green.
- Open: T-FLOW-32 (C01.26) lowers `c && p` and fixes `n || p`. If the reviewer or owner prefers a D-02 amendment that sanctions converting a constant outside a site, the first cut `2d49693c` is a ready reference.
