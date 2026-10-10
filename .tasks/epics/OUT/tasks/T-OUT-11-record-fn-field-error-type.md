---
id: T-OUT-11
title: "A function that calls a record field of function type is emitted generic in `ε` while the field's Lean type is `JsResult TslValue _`: Lean rejects it (`Type mismatch`), translation reports 0 refused"
phase: OUT
lane: translate
status: done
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
- [x] The shapes elaborate and agree with Node (or are refused, located) — `pnpm exec vitest run packages/translate/test/record-fn-field-error-type.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED: the closure ignores the field read -> KILLED by the Lean rows; a function with no function-typed field becomes `TslValue` -> KILLED by the control row.
- [x] Corpus and TSIR goldens byte-identical or each change justified; DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not make every function opaque.** A generic `{ε}` function composes with every caller's error type; only a function that really meets the `TslValue` field type changes.
- **The shape cannot carry `ε`.** Do not parameterise the canonical shapes (the corpus is byte-identical to its goldens).

## Out of scope
- Optional callees (T-FLOW-17); the nullish and cast shapes.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-10T11:30Z · impl-T-OUT-11 · in-progress → review
- Did: **Choice (a)** of the Decision: the error type is derived from the program. `ProgramIndex.fixedError(fn)` (program.ts) is a superset of `throws`: a function or module constant is fixed to `TslValue` when it READS a value that mentions a function type out of a record field (`field` node whose type reaches a `fn` through array, tuple, option, map and aliases; a reference to a record or union does not count) or WRITES one typed under its own `ε` into a record literal (`object`, `spreadUpdate`, `spreadMerge` props whose function-typed value contains a local/parameter of function type or a call of one), closed over call and value edges across functions AND constants. `errorTypeOf(fn, fixed)` (funs.ts) takes that closure (one site that decides an error type; `oracle.ts#thrownOf` reads the same, so the DRT oracle reports `opaque` for the same functions); `emitConstant` types a fixed constant under `TsLean.TslValue` instead of the auto-bound `ε`. `throws` itself is unchanged (backward-mode lifting still reads it). Choice (b) (refusal) was not taken: it would refuse programs the front accepts.
- Beyond the task text (same class, same decision site, reproduced in real Lean before the fix): (1) the WRITE direction (`storeParam = (f: Fn, n) => ({ g: f, k: n })`, an annotated local, a ternary, `{...o, g: f}`) is the mirror mismatch (`Type mismatch f : JsNum -> JsResult ε JsNum, expected ... TslValue`); (2) a MODULE CONSTANT of function type that reads a field (`const FROM_FIELD: Fn = HOLDER.z`) was emitted under the auto-bound `ε` while `HOLDER.z` is `TslValue`, and everything that reads it (`CHAINED`, `viaFromField`) inherits the fixed type; (3) array/tuple/option/map/alias-typed fields. A local lambda that closes over numbers only, a module function (`{ g: inc }`) and a local call whose NUMBER result is written (`{ k: f(n) }`) stay generic (controls).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/record-fn-field-error-type.test.ts` → exit 0, 7 passed (Node vs real Lean: 130+ `#guard` rows over reads via local/typed local/nested/closure/loop/optional narrowing (present and absent)/`xs.map(o.g)`/returned/array, tuple, alias, map fields/constants, writes via parameter/lambda/typed local/inferred local/ternary/spread update, thrown values compared with Node; control rows keep `{ε : Type}` text; two controls prove the pre-change signature of `viaLocal` and `storeParam` is rejected by Lean with `Type mismatch`; a hand-built-TSIR row pins the alias/cycle/record cases of the index).
  - `pnpm exec vitest run packages/translate` → exit 0, 71 files / 774 tests (before the last test additions; the final tree is covered by the full run below).
  - `pnpm typecheck:packages` → exit 0. `node scripts/check-plan.mjs` → exit 0 (the 2 stale-tracker warnings are the branch's, by design).
  - Generators (`--check`): `gen-tsir-goldens` 48 byte-identical, `gen-corpus-lean` 129 byte-identical, `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples` exit 0. No regeneration (D-11): the corpus holds no function that reads or writes a function-typed record field, so TSIR goldens, Lean corpus and the verify digest are unchanged; the digest test passes inside the full run.
  - `pnpm check` (rebased tree, TMPDIR in the worktree) → exit 0, `run-check: all steps passed`, ratchet `9120 tests, 0 unexpected failure(s), 3 known failure(s) still failing` (exactly the 3 evaluate-decision KNOWN-FAILURE lines, `baseline-only: yes`); step 80 drt-pr ok (0 divergences). My first full run failed `tests/vitest-projects.test.ts` rule (d) (the new test reaches the Lean probe); fixed by the `vitest.config.ts` SPAWNING_TESTS line, then re-run green.
- Mutations (21 run; all KILLED after strengthening; runner in the task scratch `mutate11*.py`, re-runnable over the new test file): M1 read branch off, M2 write branch off, M3 no closure, M4 constants not seeded, M5 constant `errName` always `ε`, M6 array / M7 tuple / M8 option / M17 map ignored, M9 alias ignored, M19 alias cycle guard removed, M20 record refs count, M10 every function fixed (control), M11 local callee ignored, M12 local var ignored, M15 any local var counts, M16 write ignores the field value type, M13 oracle ignores `fixedError`, M14 emitter ignores `fixedError`, M18 throwers not seeded. First run SURVIVED M9, M13, M16, M17, M18; each got a row (hand-built TSIR for alias/cycle/record, oracle `throws` assertion, `buildsFromCall`, `viaMapField`, `callsThrower`) and was KILLED on the re-run. M2, M9, M20 also fail `typecheck:packages` (unused code), noted.
- Deviations (PROTOCOL §6.3): `touches` amended on `main` by plan commit `219a4ed7`: `packages/translate/src/oracle.ts` (reads the same closure), `vitest.config.ts` (SPAWNING_TESTS, rule (d); V8 against T-PIPE-07/T-TRK-14/T-TRK-16/T-TRK-29/T-BLT-21 resolved by making T-PIPE-07, the root of that chain, depend on T-OUT-11), `packages/translate/test/fixtures/callee-option-unwrap/input.ts` (`viaProperty` drops its `throw 7`, as the task allowed; `callee-option-unwrap.test.ts` passes untouched).
- New gaps: **T-OUT-14 / C10.11** (filed by plan commit `f4b1e224` + `ccccb1be`): a module constant record literal with a block-bodied lambda field followed by another field (`const A: Holder = { g: (x) => x, k: 1 }`) is emitted `({ g := (fun x => do\n    pure x), k := ... })` and Lean says `unexpected identifier; expected '}'` (0 refused); a lambda that is the last field, a list of lambdas, and the same literal in a function body parse. Process note: that filing commit first landed with 8 unordered V8 overlaps on `expr.ts` (I committed before `--write` had refused) and `ccccb1be` fixed it two minutes later; `main` was invalid for that one commit. Known from the task files, not new: a constant that names a module function is T-OUT-13 (my fixture avoids it, with a comment); T-OUT-12 is the line bookkeeping.
- Open: none for this task. Next: T-OUT-13 can rely on `fixedError` covering constants (a constant that reads a fixed constant or function is fixed; keep it a dependency order over both kinds). Reviewer: rebase, re-run `pnpm check`, remove `../tsl-T-OUT-11` after the merge.


### 2026-10-10T16:40Z · reviewer-T-OUT-11 · review → done
- Verdict: approved after one in-task fix. Own Node-vs-real-Lean probes (about 75 `#guard` rows, scratch fixture, removed): reads via local, spread-update, optional narrowing, higher-order fields (returning / taking functions), records of records, arrays of functions (`map`, `for of`), recursion and mutual recursion through a field, `xs.map(o.g)`, `filter` over a field, a constant that reads a field before / after the function that uses it, a field-throwing callee with a catching caller, `applyTwice(o.g)` next to `applyTwice(dbl)` (callee stays generic, caller of the field becomes `TslValue`), a write of a parameter function into a record: all elaborate and agree with Node (thrown values compared). Front refusals met on the way (destructuring `TSL-E230`, a direct `o.g(n)` call `TSL-E213`, computed access, `catch (e)` use `TSL-E101`) are unchanged by this task.
- Defect found and fixed here: a function with a DECLARED thrown type (`throw {...} as Err`) that also reads or writes a function field kept `JsResult Record_Err _` while the field is `_ → JsResult TslValue _` (Lean: `Type mismatch g n`, and `f` for the write). `ProgramIndex.meetsFunctionField(fn)` is the field-meeting part of `fixedError` (seed and closure over call/value edges); `errorTypeOf(fn, fixed, meetsField)` returns `opaque` for it even when `fn.throws` is a `ref`; emitter and oracle both pass it. Rows added: `typedRead`, `typedStore`, `typedReadApplied`, `typedStoreApplied`, `typedCaught` (Node's thrown record compared with Lean's `TslValue`), `typedPlain` stays declared.
- Control: with `funs.ts`, `program.ts`, `oracle.ts` from `main`, 4 of 7 tests fail. Mutations beyond the implementer's 21: 18 run (call of a local ignored, local var prefix, first record field skipped, single-pass closure, no opaque override, throwers dropped from the closure, emitter ignores `meetsField`, oracle ignores it, tuple `every`, default `true`, override only for `throws === null`, `meetsField` = `fixed`, module-function call counted, constants not typed fixed, field type check dropped, alias target not followed, closure ignores constants): 17 KILLED, 1 SURVIVED (`"obj" in node` on the `field` node, an equivalent guard: every `field` node has `obj`).
- Gaps seen, filed or noted: T-OUT-14 (C10.11) also reproduces in a function body when the record literal with a block lambda before another field is a CALL ARGUMENT (`f({ g: (x) => x, a: 0 }, n)` → `unexpected identifier; expected '}'`), contrary to the filing text that says a function body parses. Noted in the final report to the caller, not edited here.
