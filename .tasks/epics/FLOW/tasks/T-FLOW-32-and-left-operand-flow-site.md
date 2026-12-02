---
id: T-FLOW-32
title: "The left operand of `&&` is a flow site when it is a `boolean` and the result is optional, so `c && p` (`p: boolean | undefined`) lowers; and `n || p` tests a converted left operand at the type it landed at"
phase: FLOW
lane: translate
status: review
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
- [x] `pnpm exec vitest run packages/translate/test/truthiness.test.ts packages/translate/test/conversion-point-guard.test.ts packages/tsir/test/flows.test.ts` exits 0; on `main` the new rows fail.
- [x] Mutations recorded: the `&&` constant arm `some true` → KILLED by `(false, *)`; arms swapped → KILLED; right-operand bindings before the test → KILLED by `shortAnd`; the decline restored → KILLED.
- [x] The five `gen-*.mjs --check` generators exit 0; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A non-boolean falsy left value (`0`, `""`, `NaN`) is not one constant; the site stays declined for it unless its own type equals the result's (T-P2-41's domain).
- `p`'s own `undefined` is the result's `none`, never `some none`.

## Out of scope
- `"" && p`, `0 && p` with a differing result type (keep `TSL-E500`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02T16:45Z · wf36-impl-T-FLOW-32 · in-progress → review
- Did:
  - `packages/tsir/src/flows.ts`: new exported `logicLeftFlows(logic)` (the one rule): `logic.l` is a `self` site unless `op = "and"`, and under `and` exactly when the left operand is `boolean` / a boolean literal and the result is not. The `self` case reads it (the blanket `and` decline is gone). `flows.test.ts`: new row (bool, `lit false`, `lit true` left under an `Option Bool` result → `self` site at the result; boolean result → no site; `num`/`str` left → no site, `targetOf` undefined); the old row title now says "non-boolean and".
  - `packages/translate/src/expr.ts`: the `logic` case computes `landed = logicLeftFlows(expr) ? expr.type : expr.l.type` and passes it to `valueLogic`. The `&&` refusal now fires only when the LANDED type's Lean type differs from the result's (so `c && p` passes; `n && p` stays TSL-E500). T-BLT-32's `boolLeftOr` is generalised: the binding is tested in the shape it landed in (an `Option` wrap when the landed type is an option and the left is not), with the payload tested at the left operand's OWN type. No new conversion call: `c` is converted by `emitExpr` at its new flow site (conversion-point guard unchanged, green).
  - Fixtures: `bool-and-option.ts` deleted, its four functions moved into `input.ts` (and the tsconfig `files` list trimmed), plus `numOrOpt` (`n || p`), `strOrOpt` (`s || p`) and `zeroOrOpt` (`0 || p`, `p: 5 | undefined`).
  - `truthiness.test.ts`: T-BLT-32's "`c && p` is refused TSL-E500 by kind" pin deleted; Node-vs-Lean rows added: `andIf`/`andVal`/`andCoal` over the six `(c, p)` cells, `shortAnd(false, 1)` (ok, `some false`) and `shortAnd(true, 1)` (the faulting right operand runs), `numOrOpt` 5x3, `strOrOpt` 2x3, `zeroOrOpt` x2; the T-BLT-32 "emits every shape" test lists the new functions (controls unchanged); new interface pin "`n && p` ... stays refused TSL-E500" (Pitfalls / Out of scope).
- Local deviation (keeps the Goal and D-02; for the reviewer): the Decision says the test "reads the type the left operand LANDED at". Taken literally (truthiness at the site's target) it is WRONG for a narrowed result: the checker drops the left operand's falsy part from the result type (`0 || 5` is typed `5`; `0 || p` for `p: 5 | undefined` is `5 | undefined`), so the test folds to `true` and returns the falsy `0`. The first cut did exactly that and `constant-initialiser-17.test.ts` caught it (`OR_TAKEN = 0 || 5` emitted `if true then or_l`; Lean: `decide (OR_TAKEN = JsNum.int 5)` did not evaluate to true). The implementation therefore reads the landed SHAPE (the `Option` wrap the site conversion added) and keeps the left operand's own type for the payload; `zeroOrOpt` pins it (mutation M7). When the landed Lean type equals the left's, this is byte-identical to `main` (every golden and corpus file unchanged).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/truthiness.test.ts packages/translate/test/conversion-point-guard.test.ts packages/tsir/test/flows.test.ts` → exit 0, 3 files, 1108 passed. Red first on the branch before the `expr.ts` change (flows row: `expected [] to have a length of 1`; truthiness: `-- TSL-E500: function andVal: \`&&\` over a \`bool\` and a \`option\` value ...` and `andIf: TSL-E500 ...` instead of `emitted`), i.e. the new rows fail on `main`.
  - Mutations (`$scratch/wf36-impl-T-FLOW-32/mutate-T-FLOW-32.py`, each applied alone, the three acceptance files run, reverted): M1 `&&` falsy arm → `some true` (boolean left) → KILLED by the Node-vs-Lean rows `andIf(false, *)` (Lean: `decide (v = JsNum.int 0)` did not evaluate to true); M2 `&&` arms swapped → KILLED (Node-vs-Lean rows + "emits every shape"); M3 right-operand bindings before the test → KILLED by `shortAnd(false, 1)` (Node-vs-Lean rows); M4 the decline restored in `flows.ts` → KILLED (flows row + Node-vs-Lean rows + non-vacuity test); implementer's own: M5 `logicLeftFlows` ignores the result type → KILLED (flows row, boolean result); M6 ignores the left type → KILLED (flows rows + `n && p` pin); M7 payload tested at the landed type → KILLED (`zeroOrOpt` rows); M8 no `Option` wrap (test at own type) → KILLED (Node-vs-Lean rows, ill-typed); M9 the `&&` refusal removed → KILLED (`n && p` pin); M10 `landed` ignores the flow site → KILLED. One equivalent mutant found and removed from the code: routing the consumed `Option` of `a || b` into `landed` (it never changed the test or the refusal, which is `&&`-only).
  - Generators: `gen-tsir-goldens --check` (51 byte-identical), `gen-corpus-lean --check` (138 byte-identical), `gen-lean-grids --check`, `gen-lean-tokens --check`, `gen-loop-examples --check` → all exit 0. DRT `pr` (check-step `80-drt-pr`) → exit 0: 107 functions, 20803 cases, divergences 0, flaky 0, harness 0, 0 rises vs the pin.
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, `schema.ts` or vitest config in the diff).
  - `node scripts/check-plan.mjs` → exit 0 (620 tasks valid; warnings only: stale trackers, as expected on a branch, and the T-P6-21/T-P6-37 overlap, not mine).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; generators above; affected vitest files above.
- Pre-review gate (§7): `npx vitest run packages/tsir` → 31 files, 1919 passed; `npx vitest run packages/translate` → 117 files, 2059 passed (final tree). Also `npx vitest run packages/front` (task Instruction 2) → 115 files, 7490 passed. Check-steps, one module at a time: `71-census-freshness` 0, `71-tsir-determinism` 0, `72-tsir-goldens` 0, `73-assumptions` 0, `74-corpus-lean` 0 (re-run on the final tree), `75-lake-corpus` 0 (74 jobs, axioms clean), `80-drt-pr` 0. Steps 74/75/80 ran before the last `expr.ts` commit, which only removed an equivalent variable; 74 re-run after it is byte-identical, so 75 and 80 read identical inputs.
- `git diff --stat main...HEAD`: 8 files, all inside `touches` (`packages/tsir/src/flows.ts`, `packages/tsir/test/flows.test.ts`, `packages/translate/src/expr.ts`, `packages/translate/test/truthiness.test.ts`, `packages/translate/test/fixtures/truthiness/**` incl. the deletion and the tsconfig) plus this task file; no tracker edits on the branch.
- Load: the first full translate run under load ~50-70 failed only `constant-initialiser-17.test.ts`, which was a real bug of the first cut (above), deterministic alone, fixed; no flakes.
- Open: none. Next: T-FLOW-EXIT can count C01.26 closed.


### 2026-12-02T17:25Z · wf36-rev-T-FLOW-32 · review → in-progress (changes requested)
- Reviewed: branch head ce79e588 vs main e5725e82. §9 step 1: diff inside `touches` (8 files), tracker diff empty. Step 2: `pnpm exec vitest run packages/translate/test/truthiness.test.ts packages/translate/test/conversion-point-guard.test.ts packages/tsir/test/flows.test.ts` → exit 0, 3 files, 1108 passed (load 34.6). The `landed` deviation (shape from the site, payload at the left operand's own type) is sound for the option shapes and is accepted; the `n && p` pin is accepted.
- Step 3 (throwaway probes at the interface, `extractTypeValid` + `translate` on a scratch fixture, the branch vs main's `flows.ts`/`expr.ts`, then `lake env lean` on the emitted module) found a regression, so steps 4-5 were not run:
- Findings:
  - [ ] **F1 (regression: refused → emitted ill-typed Lean).** `logicLeftFlows` makes a `boolean` `&&` left operand a site whenever the result is not boolean, including a UNION result; `valueLogic` then computes `landed = expr.type`, so the `&&` refusal (`tyOf(landed) !== tyOf(expr.type)`) can never fire for a boolean left operand, and the truthiness test is not given the union shape. Five shapes refused TSL-E500 on main now report `emitted` and do not elaborate (`lake env lean`: `Type mismatch` / `Application type mismatch`):
    `(c: boolean, n: number) => c && n` (emits `let and_l := Sum_NumberOrBoolean.boolean c; if and_l then …`, a Sum in an `if`),
    `(c: boolean, s: string) => c && s`,
    `(c: boolean, n: number | undefined) => c && n` (result `Option Sum_NumberOrBoolean`; `match and_l with | some v => v` returns a Sum as Bool),
    the same with an explicit `: number | boolean | undefined` annotation, and
    `(c: boolean, p: number | undefined) => c && p`. Also `(c: boolean, n: number | boolean) => c && n` (main: refused) now emits.
    Fix: the site and the emission must agree on the shape the task names (Goal / title: the result is OPTIONAL with the left's Lean type as payload). Either restrict `logicLeftFlows` under `and` to a result that is an `option` whose payload is boolean (resolving aliases), or keep the site and make `valueLogic` refuse TSL-E500 whenever the resolved landed type is neither the left's Lean type nor an `option` whose payload has the left's Lean type (that guard also covers F2). Add rows pinning `c && n` (`n: number`) and `c && n` (`n: number | undefined`) refused TSL-E500 (or, if you choose to support them, Node-vs-Lean rows), and a flows row for the chosen site rule; record the mutation that removes the new guard and its killing test.
  - [ ] **F2 (same class, pre-existing on main, Deliverable 2 "any left operand converted at its site").** `(n: number, s: string) => n || s` is emitted on main and on the branch as `let or_l := Sum_StringOrNumber.number n` tested by `JsNum` patterns (ill-typed): the left operand landed at a union, and the test still reads its TSIR type. The F1 guard (refuse when the landed shape is not the left's type or `Option` of it) fixes it too; pin it with a refusal row. If you judge it out of scope instead, file it per §6 step 5 and say so in the handoff.
- Checked correct by inspection of the emitted Lean (no change needed): `true && p`, `a && b && p`, `a && (b && p)`, `(a && p) || q`, `!(c && p)`, `(c && p) ?? true`, `const x: boolean | undefined = c && p`, `c && p` with `p: boolean | null`, `n || p` with `p: number | null`, an aliased `type M = number | undefined` left of `||` (tested at its own option type, no double wrap).
- Mutations run: none beyond the probes (bounced at step 3). baseline-only: n/a (no full check run).

### 2026-12-02T17:50Z · wf36-impl-T-FLOW-32 · in-progress → review (review fixes F1, F2)
- Did (fix chosen: the reviewer's second option, one guard for F1 and F2; the `flows.ts` site rule is unchanged):
  - `packages/translate/src/expr.ts#valueLogic`: before binding, the left operand's landing is checked against its own Lean type (`own`): it is tested at its own type when `tyOf(landed) = own`, in the `Option` wrap when the resolved landing is an `option` whose payload's Lean type is `own` (`c && p`, `c || p`, `n || p`, `0 || p`), through the existing `optionL` path for `x || 0`; anything else is refused `TSL-E500 the left operand of \`&&\`|\`||\` (\`<own>\`) lands at the result's \`<landed>\`, neither its own Lean type nor an \`Option\` of it: no single Lean carrier`. The wrap condition now also requires the payload match (it was `at.k = option && l.k ≠ option`); a redundant conjunct found while writing it (`tyOf(landed) ≠ own`, implied by the payload match) was not kept.
  - Why not restrict the site: `false` does land at a `Sum` result (the site and its conversion are correct); what fails is the TEST of the binding, so the refusal belongs where the test is built, and the same guard covers `||` (F2), which has no `&&`-only site rule to restrict.
  - New fixture `packages/translate/test/fixtures/truthiness/no-carrier.ts` (added to that tsconfig's `files`): `boolAndNum` (`c && n`, `n: number`), `boolAndStr`, `boolAndOptNum` (`n: number | undefined`, = the reviewer's `c && p` with `p: number | undefined`), `boolAndOptNumAnnotated` (`: number | boolean | undefined`), `boolAndNumOrBool` (`n: number | boolean`), `numOrStr` (`n || s`, F2) and `boolOrNum` (`c || n`, same class, also emitted ill-typed on main).
  - `truthiness.test.ts`: new test "a left operand that lands at a union result is refused TSL-E500, never emitted ill-typed (T-FLOW-32 review F1/F2)": every fixture function refused with the message above (op, own type, the `Sum_…` / `(Option …` landing). F2 is fixed here (pinned by `numOrStr`), not filed.
  - `flows.test.ts`: the `and` row now also pins the chosen rule: a `boolean` left operand under a non-boolean, non-option result (`num`) IS a `self` site; whether it can be tested there is `valueLogic`'s decision.
- Acceptance / tests:
  - `pnpm exec vitest run packages/translate/test/truthiness.test.ts packages/translate/test/conversion-point-guard.test.ts packages/tsir/test/flows.test.ts` → exit 0, 3 files, 1109 passed (load ~33). The new refusal test fails at the previous head's `expr.ts` (= mutation M11 below).
  - Mutations (`$scratch/wf36-impl-T-FLOW-32-fix/mutate-fix.py`, each alone, acceptance files + `constant-initialiser-17.test.ts`, reverted): M11 the new guard removed → KILLED by the new union-refusal test; M12 the guard ignores `optionL` → KILLED (T-P2-41 Node-vs-Lean rows, "emits every shape"); M13 the wrap never taken → KILLED (Node-vs-Lean rows, "emits every shape", non-vacuity test); M14 the wrap ignores the payload type (the previous head's condition) → KILLED by the new union-refusal test (`boolAndOptNum*`).
  - Pre-review gate (§7): `npx vitest run packages/translate` → 117 files, 2060 passed; `npx vitest run packages/tsir` → 31 files, 1919 passed. Check-steps one at a time: `12-fixture-types` 0, `72-tsir-goldens` 0 (51 byte-identical), `74-corpus-lean` 0 (138 byte-identical: no corpus file uses a refused shape), `75-lake-corpus` 0 (74 jobs, axioms clean), `80-drt-pr` 0 (107 functions, 20803 cases, 0 rises vs the pin, PASS). `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples` `--check` → 0.
  - Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (620 tasks valid; warnings: stale trackers on a branch).
  - `pnpm check` exits 0 → deferred to §9 step 5.
- Diff vs the previous review head: `expr.ts`, `truthiness.test.ts`, `flows.test.ts`, `fixtures/truthiness/{no-carrier.ts,tsconfig.json}`, this file; all inside `touches`; no tracker edits.
- Open: none.

### 2026-12-02T16:41Z · wf36-rev-T-FLOW-32 · review → in-progress (changes requested, second review)
- Reviewed: branch head 34efd730 vs main 9a376e2d (merge-base e5725e82). §9 step 1: diff inside `touches` (9 files incl. this one), `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. F1 and F2 of the first review are fixed as described (the seven `no-carrier.ts` shapes are refused TSL-E500). Step 2: `pnpm exec vitest run packages/translate/test/truthiness.test.ts packages/translate/test/conversion-point-guard.test.ts packages/tsir/test/flows.test.ts` → exit 0, 3 files, 1109 passed (load ~24).
- Step 3 (throwaway probe at the interface: 18 one-function fixtures under the worktree's `.tmp/rprobe/`, `extractTypeValid` + `translate`, `lake env lean` on every emitted module, once on the branch and once with main's `expr.ts` + `flows.ts` swapped in, then restored) found two regressions, so steps 4-5 were not run:
- Findings:
  - [ ] **F3 (regression: emitted well-typed and correct on main → refused on the branch).** `(c: boolean, n: number | undefined) => c || n` and `(c: boolean, x: number | null) => c || x` (result `Option Sum_NumberOrBoolean`). Main (T-BLT-32's `boolLeftOr`) tests the binding at the LANDED type: `let or_l_1 := (some (Sum_NumberOrBoolean.boolean c))`, `match or_l_1 with | some v => (match v with | .number v => … | .boolean v => v) | none => false`, `lake env lean` exit 0, and it agrees with ECMA-262 §13.13 (`c` true → `some (.boolean true)`, else `Option.map .number n`). The branch refuses both: `TSL-E500 the left operand of \`||\` (\`Bool\`) lands at the result's \`(Option …Sum_NumberOrBoolean)\`, neither its own Lean type nor an \`Option\` of it`. The new guard requires the `Option` payload to be the left's own Lean type, which drops every union payload that main handled. No test pins this shape, so the suite stays green. Fix: restore it (and pin `c || n` with `n: number | undefined` with Node-vs-Lean rows). A sound rule: when the left operand landed as a VARIANT of a union (the landing is `U`, or `Option U`, and `U` is a union with a variant of the left's own Lean type), test the binding at the landed type. A `Sum`'s truthiness is decided per variant and the left keeps its own variant tag, so the narrowing pitfall of the first cut (`0 || 5` typed `5`) does not arise. Check a literal-narrowed left (`n: 0 | 1`, `n || s`) when you do it. The same rule would also let `c && n`, `n || s` and `c || n` emit instead of being refused; that is your choice, but each shape is either Node-vs-Lean rows or a TSL-E500 pin, and the handoff says which.
  - [ ] **F4 (regression: refused on main → emitted ill-typed).** `(c: boolean, p: boolean | undefined, q: number) => (c && p) || q`. Main refuses it (the inner `c && p` is refused). The branch emits `let or_l_2 := Option.map (fun x => Sum_NumberOrBoolean.boolean x) (…)` then `match or_l_2 with | some v => v | none => false`, i.e. a `Sum` used as a `Bool`; `lake env lean`: `Type mismatch` (line 64). Root cause: the new guard exempts the `optionL` path (`a || b`, optional `a`, non-optional result) entirely, and that path also lands at `Option <result>` and then tests the payload at the left's own type. Already ill-typed on main for `(x: number | undefined, s: string) => x || s` and `(x: number | undefined, b: boolean) => x || b`, both still emitted ill-typed on the branch (same `Type mismatch`). The branch now reaches that hole from a newly emitted `c && p`. This is the class F2 named ("any left operand converted at its site"). Fix: under `optionL`, apply the same rule as the rest of the guard: the payload's Lean type equals the result's (main's documented `x || 0` contract), or it lands as a variant (F3's rule, tested at the landed type), or it is refused TSL-E500. Pin `(c && p) || q` and `x || s` (`x: number | undefined`, `s: string`) by rows or refusals, and record the mutation that drops the `optionL` exemption.
- Checked correct on the branch (no change needed): `c && p` with `p: boolean | null` and `p: true | undefined`, `a && (b && p)` (emitted, elaborate); `n || s` with `s: string | undefined`, `x || s` with both optional, `c || n` with `n: number` (refused; main emitted them ill-typed); `s || p` (`string | undefined`) now elaborates (on main: `Invalid field units`); `false && p`, `s && p` refused as on main.
- Mutations run: none (bounced at step 3). baseline-only: n/a (no full check run). Load during the probes: 24 → 67 (1-min).

### 2026-12-02T18:20Z · wf36-impl-T-FLOW-32 · in-progress → review (review fixes F3, F4)
- Did (the reviewer's suggested rule, one function for both findings; `flows.ts` unchanged):
  - `packages/translate/src/expr.ts`: new `landedTest(expr, landed, optionL, ctx)` builds the left operand's truthiness test in the shape it LANDED in, or returns `undefined` (then `valueLogic` refuses TSL-E500 `the left operand of \`||\`|\`&&\` (\`<own>\`) lands at the result's \`<landed>\`, neither its own Lean type, an \`Option\` of it, nor a variant of a union: no single Lean carrier`). The left value is held as: itself (landed at its own Lean type); `some a` (an `Option` whose payload has its Lean type: `c || p`, `c && p`, `n || p`); `.<tag> a` (a `typeofUnion` with a member of its `typeof` tag: `c || n`, `c && n`, `n || s`, `s || n`), or `some (.<tag> a)` (an `Option` of such a union: `c || n` with `n: number | undefined` / `number | null`, F3); under `optionL` (`a || b`, optional `a`, non-optional result) `Option` of the result, whose payload either has the result's Lean type (`x || 0`, main's contract) or is the variant of its tag (`x || s`, `x || b`, `(c && p) || q`, F4). The `optionL` exemption is gone: anything else under `optionL` is refused too. The union test matches every constructor; the left's own arm is tested at the left operand's OWN type (the checker narrows the member: `c && n` is `false | number`, `s || n` for `s: "" | "a"` is `"a" | number`, so the member's type would fold the test to a constant; mutation M16), the other arms (unreachable: the binding carries the left's own tag) by their member's `ToBoolean`.
  - F3 literal-narrowed left: `(n: 0 | 1, s: string) => n || s` (and `n || b`) is refused by the front-end at extraction, so it never reaches the translator; the narrowed case that does reach it is `strLitOrNum` (`s: "" | "a"`, result `"a" | number`), pinned by Node-vs-Lean rows.
  - Fixtures: `input.ts` gains `boolOrNum`, `boolOrOptNum`, `boolOrNullNum`, `boolAndNum`, `boolAndStr`, `boolAndOptNum`, `boolAndOptNumAnnotated`, `boolAndNumOrBool`, `numOrStr`, `strOrNum`, `strLitOrNum`, `numOrOptStr`, `optOrStr` (`x || s`), `optNumOrBool` (`x || b`), `boolAndOptBoolOr` (`(c && p) || q`). `no-carrier.ts` now holds only the shapes still refused: `optOrOptStr` (`x || s`, both optional: emitted ill-typed on main) and `unionOrBool` (`(x: number | string, b: boolean) => x || b`: a union left operand rebuilt into a wider union).
  - `truthiness.test.ts`: new slots `u` / `U` (a `typeofUnion` value / an optional one, built and matched by the `typeof` constructor, `.number` / `.string` / `.boolean`, so no generated `Sum_…` name is spelled; `o` also takes `null`); `UNION_LANDED_ROWS`: 94 Node-vs-Lean rows over the 15 functions above, in the existing real-Lean test; the refusal test now pins the two `no-carrier.ts` shapes; "emits every shape" lists the 15 functions.
  - Each shape the review names, and where it ended: `c && n` (`n: number`, `string`, `number | undefined`, annotated, `number | boolean`) → Node-vs-Lean rows; `n || s` → rows (plus `s || n`, `s || n` narrowed, `n || s` with `s: string | undefined`); `c || n` (`n: number`, `number | undefined`, `number | null`) → rows; `(c && p) || q` → rows; `x || s` (`x: number | undefined`, `s: string`) → rows (plus `x || b`); `x || s` with both optional and a union left of `x || b` → TSL-E500 pins.
- Acceptance / tests:
  - `pnpm exec vitest run packages/translate/test/truthiness.test.ts packages/translate/test/conversion-point-guard.test.ts packages/tsir/test/flows.test.ts` → exit 0, 3 files, 1109 passed (load ~49).
  - Probe (throwaway, `.tmp/iprobe/`, `extractTypeValid` + `translate` + `lake env lean`): all 15 new shapes emitted, module `lake env lean` exit 0; `optOrOptStr` and `unionOrBool` refused with the message above.
  - Mutations (`$scratch/wf36-impl-T-FLOW-32-fix/mutate-f3f4.py`, each alone; acceptance files + `constant-initialiser-17.test.ts`; reverted): M15 the `optionL` exemption restored (payload tested at its own type, no union rule) → KILLED by the Node-vs-Lean test (F4 rows ill-typed) and the non-vacuity test; M16 the left's own arm tested at the member type → KILLED by the Node-vs-Lean rows (`boolAndNum`, `strLitOrNum`); M17 no variant rule → KILLED (Node-vs-Lean rows, "emits every shape"); M18 the `Option`-of-union landing dropped → KILLED (same two); M19 `optionL` payload only at the result's Lean type (no union) → KILLED (same two); M22 the refusal removed (fallback: test at the left's own type) → KILLED by the refusal test; M24 the own-Lean-type branch removed → KILLED (four tests incl. `constant-initialiser-17`); M25 the `Option` landing never taken → KILLED (three tests). Survivor M26 (the other members' arms tested `false` instead of by their own `ToBoolean`) is equivalent on every reachable input: those arms are unreachable, the binding is built by `convert.ts#intoTypeofUnion` with the left operand's own tag. Two guards of the first draft had equivalent mutants and were removed instead of kept untested: a "union has the left's tag" check (a union without the tag has no conversion into it, so the flow site refuses first) and a `none = both` check (an option of both has no Lean carrier; the front-end refuses it, TSL-E123), and a duplicated own-type shortcut (now `asHeld`'s first branch, M24). The `optionL` `k === "option"` test is a compiler narrowing (`optionL` implies it).
  - Pre-review gate (§7): `npx vitest run packages/translate` → 117 files, 2060 passed; `npx vitest run packages/tsir` → 31 files, 1919 passed. Check-steps one at a time (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step …`): `12-fixture-types` 0, `71-census-freshness` 0, `72-tsir-goldens` 0, `74-corpus-lean` 0 (138 corpus files byte-identical), `75-lake-corpus` 0, `80-drt-pr` 0 (107 functions, 20803 cases, divergences 0, flaky 0, harness 0). `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples` `--check` → 0.
  - Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → exit 0 (620 tasks valid; warnings: stale trackers on a branch, the T-P6-21/T-P6-37 overlap, not mine).
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception in the diff).
- Diff vs the previous review head: `expr.ts`, `truthiness.test.ts`, `fixtures/truthiness/{input.ts,no-carrier.ts}`, this file; all inside `touches`; no tracker edits. Load during the gate: 39-62 (1-min); no flakes seen.
- Open: none.

### 2026-12-02T21:55Z · wf36-impl-T-FLOW-32 · in-progress → review (rebase only, third review cut short)
- Did: no implementation change. The third review stopped before its mutation probes returned anything, and no finding was open. I rebased onto `main` `7c8199f0` (merge-base was `e5725e82`), and the 10 branch commits applied cleanly. `main` had changed `packages/front/src/{diagnostics,project,tsapi,types}.ts` and translate tests outside touches, so I re-ran the acceptance tests and the gates on the rebased tree.
- Acceptance / tests (rebased tree):
  - `pnpm exec vitest run packages/translate/test/truthiness.test.ts packages/translate/test/conversion-point-guard.test.ts packages/tsir/test/flows.test.ts` → exit 0, 3 files, 1109 passed.
  - Pre-review gate (§7): `npx vitest run packages/translate` → 119 files, 2066 passed. `npx vitest run packages/tsir` → 31 files, 1919 passed. Check-steps, one at a time (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step …`): `12-fixture-types`, `71-census-freshness`, `72-tsir-goldens`, `74-corpus-lean`, `75-lake-corpus` and `80-drt-pr` all exit 0. The DRT `pr` run covered 107 functions and 20803 cases, with 0 divergences, 0 flaky and 0 harness errors.
  - Generators: `gen-tsir-goldens`, `gen-corpus-lean`, `gen-lean-grids`, `gen-lean-tokens` and `gen-loop-examples` all exit 0 with `--check`.
  - Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (620 tasks valid; its only warnings are the stale trackers expected on a branch).
  - `pnpm check` exits 0: deferred to §9 step 5.
  - Mutations: unchanged (the code is the same as the previous handoff's).
- Load (1-min) was 17 to 50 during the run. No flakes.
- Open: none.
