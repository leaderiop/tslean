---
id: T-BLT-12
title: "Lower method calls on an optional-chain receiver (`o?.a.map(f)`, `o?.s.toUpperCase()`, `o?.m.get(k)`) instead of refusing them"
phase: BLT
lane: translate
status: in-progress
owner: impl-T-BLT-12
claimed_at: 2026-10-08T04:01:26Z
size: M
priority: normal
depends_on: [T-BLT-10, T-BLT-08, T-OUT-03, T-CHK-11]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/test/facade.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/optional-length.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/fixtures/optional-length/calls/**"
  - "packages/translate/test/fixtures/optional-chain-calls/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.14]
fulfils: []
relates: [T-BLT-07, T-BLT-10, T-FLOW-05]
---

# T-BLT-12 — Lower method calls on an optional-chain receiver

> **Filed 2026-10-04 under PROTOCOL §6.5** from the T-BLT-10 implementer's report. It is a new task rather than a deliverable of T-BLT-07 because T-BLT-07 is a behaviour-preserving port of the library tables to `FACADE` whose acceptance is a byte-identical corpus and unchanged Node-vs-Lean suites, and carries its own CCR (spec 014 §6.3); a new lowering with new short-circuit and binding semantics would defeat that review contract. This task builds on the merged `FACADE` rows instead. T-BLT-10 keeps its own tests, and `lengthRowOf` stays the single place where the length rows are chosen.

## Goal
A method call whose receiver is an optional chain (`o?.a.map(f)`, `o?.s.toUpperCase()`, `o?.m.get(k)`, and the same for external calls) translates to Lean that elaborates and agrees with Node: the built-in row is mapped over the option, bound for monadic or fallible rows, and JavaScript's short-circuit holds, so the arguments are evaluated only when the chain is present. The `TSL-E500` refusal that T-BLT-10 introduced for these shapes is replaced by this lowering.

## Why
After T-BLT-10, `translate/src/expr.ts` refuses `libCall` and `extCall` nodes whose `receiver.type.k === "option"` with `TSL-E500` ("the library call `…` on an optional-chain receiver (`o?.a.f(…)`) has no emission", and the `extCall` twin). Before T-BLT-10 the same nodes emitted Lean that does not elaborate (the row applied to an `Option`). The refusal is the safe stop-gap, not the end state: `o?.a.map(f)`, `o?.s.toUpperCase()` and `o?.m.get(k)` are ordinary TypeScript that the front already extracts, with a recorded form. Refusing them is incomplete coverage, and the programme rule is to lower what the model can represent exactly.

Semantics to preserve (ECMAScript optional chaining): `o?.a.f(x)` evaluates `o`; if it is `null`/`undefined` the whole chain, including the evaluation of `x`, is skipped and the result is `undefined`; otherwise it evaluates `o.a.f(x)` as a normal call. So the argument expressions (which may be fallible, may throw, or may bind monadically) belong inside the "present" branch, never evaluated eagerly before the test.

## Findings addressed
- **C03.14** (new, `.tasks/FINDINGS.md`): closed in full.

## Decision
- **D-03 (the built-in rows are the one source of how a built-in lowers):** the lowering reuses the row (`FACADE[form].emit` after T-BLT-07, `libRow` before it is gone) for the call itself and adds only the option plumbing around it. It does not add a second per-built-in table. This task does not re-decide the catalogue.

## Read first
- `packages/translate/src/expr.ts`: the `libCall` and `extCall` cases and the two `receiver.type.k === "option"` refusals; the `field` case's `optionalChain` branch and the length helper (`lengthRowOf`) T-BLT-10 added (the model for mapping a row over an option); `bindMonadic`, `emitArgs`, `isOptionFieldOf`, and the `Logic.nullish` emission.
- `packages/translate/src/facade.ts` (T-BLT-07/08): `FacadeCall`, `FacadeRow.emit` and the `receiver`/`args` layout.
- `packages/front/src/lower/expr.ts:319-337` (how `optionalChain` is recorded on `field` nodes and what the call node carries for a chain receiver): confirm what TSIR says about where the chain starts, so the lowering does not guess it from the type.
- `packages/translate/test/fixtures/optional-length/calls/input.ts` and the refusal test in `optional-length.test.ts` (to be updated).
- `lean/TsLean/Array.lean`, `String.lean`, `Map.lean`, `Set.lean` for the row shapes and their monadic flags; `lean/TsLean/Logic.lean` for `nullish`.

## Deliverables
1. **`packages/translate/src/expr.ts` (and `facade.ts` only if a row needs to expose its pure/monadic/argument layout):** replace both refusals by a lowering with these rules.
   - Receiver `r : Option T` from the chain, call `row(recv, args…)` with result type `U`.
   - Pure row, pure arguments: `_root_.Option.map (fun v => <row v args…>) r` (the Lean core names stay `_root_`-qualified, T-P2-55). Arguments mentioned inside the lambda are not evaluated when `r` is `none`.
   - Monadic row or an argument with monadic bindings (a fallible argument, or a row such as a callback `map` whose lambda can throw): bind in the effect monad, `match r with | none => pure none | some v => do <arg bindings>; let res ← <row v args…>; pure (some res)`, with the argument bindings inside the `some` branch only. The generic option plumbing exists once, as one helper used by `libCall` and `extCall`, not copied per form.
   - Result already `option` (a row such as `Map#get` returning `T | undefined`, or a nested chain): flatten with `Option.bind`/`Option.join` so the Lean type matches the type TSIR records for the call; `undefined` from the row and `undefined` from the short-circuit are the same value in JS and must both be `none`.
   - Receiver reached through further chain links (`o?.a?.b.map(f)`, `o?.a[0]?.s.toUpperCase()`): the receiver expression is already an option of the right depth; the helper does not re-wrap it.
   - A row whose argument layout depends on the receiver's element type (`sort:default`, `Set.has`, `slice` with an absent end that uses `TsLean.Array.length recv`) uses the unwrapped receiver `v`, never the `Option`.
   - Anything the helper cannot lower soundly keeps a located refusal (`TSL-E500` with the form named). Refusals that remain are listed in the handoff with a reason; none is left for "the shape is complicated".
2. **`packages/translate/test/optional-length.test.ts`:** the T-BLT-10 refusal test ("a method call on a chain receiver is refused TSL-E500, never emitted as ill-typed Lean") is updated, not deleted: `mapped` and `upper` now assert `status: "emitted"` and, in the new differential test, Lean-compiled agreement with Node. `plain` stays an emitted regression row. The length rows and their tests are untouched.
3. **`packages/translate/test/optional-chain-calls.test.ts` and `fixtures/optional-chain-calls/`:** the Node-vs-Lean differential test (Interface).
4. **`packages/translate/test/fixtures/optional-length/calls/**`:** the fixture comments that describe the refusal are rewritten to describe the lowering (the functions stay).
5. **Stale comments left by the T-BLT-13 and T-BLT-10 reviews (comment-only; extended into this task on 2026-10-05 under PROTOCOL §6.5 because it already edits both files):**
   - the fallibility table in the doc comment at the top of `packages/translate/src/expr.ts` lists `index` among the monadic forms. Since T-BLT-13 the unchained `index` read is pure (`getIndex` / `JsString.get` return an `Option`); `isMonadic` (`expr.ts`, the `index` case) is true only when an operand is monadic or when the read is narrowed (`!(isOptionType(expr.type) || isNilType(expr.type))`, the `getDM` narrowing bind). Rewrite the table (move `index` to the "pure unless an operand is monadic or the read is narrowed" line) so that it agrees with `isMonadic`, and state the narrowing condition. No code change;
   - the comment in `packages/translate/test/optional-length.test.ts` ("A string receiver goes through `JsString.atIdx`, not the array function.", the `strIdx` rows) names the `.at()` model; since T-BLT-13 the string read uses `TsLean.JsString.get`. Correct the name (and grep that file and `fixtures/optional-length/**` for any other `atIdx` / `atIndex` mention).
   Verification: `rg -n "atIdx|atIndex" packages/translate/test/optional-length.test.ts packages/translate/test/fixtures/optional-length` -> no match; the `isMonadic` doc and function agree (read side by side in the handoff).

## Interface
```ts
// packages/translate/src/expr.ts (module-internal; emitExpr keeps its signature)
// emitOptionalChainCall(receiver: Emitted, call: (recv: string) => { fn; monadic; args },
//                       resultIsOption: boolean, ctx): Emitted
// Invariants:
//  - receiver none  => result none, argument expressions NOT evaluated, no effect run
//  - receiver some v => result is exactly the plain call on v, wrapped in some
//    (flattened when the plain call already returns an option)
//  - the emitted Lean type equals the type TSIR records for the call
```
Tests (`optional-chain-calls.test.ts`, Lean-compiled through `lean()` from `support/lean-probe.ts`, Node value computed fresh by importing the fixture, never hard-coded only):
- `mapped(o: {readonly a: number[]} | undefined)` = `o?.a.map(x => x + 1)`: present `{a:[1,2]}` and absent.
- `upper(o: {readonly s: string} | undefined)` = `o?.s.toUpperCase()`: present and absent.
- `lookup(o: {readonly m: Map<string, number>} | undefined, k: string)` = `o?.m.get(k)`: present with key, present without key (row returns `undefined`), absent (flatten case).
- `has`, `slice`, `includes`, `indexOf` on `o?.a` (rows with argument layouts that read the receiver), and `o?.a.at(0)` or the nearest modelled row if `at` is not.
- Short-circuit: `guarded(o: {readonly a: number[]} | undefined, xs: number[])` = `o?.a.indexOf(xs[99]!)` style arguments whose evaluation would throw or fail (an out-of-range checked access, a division the model refuses at zero, a call into a fallible declaration): absent chain must give `undefined` without running the argument, present chain must propagate the failure exactly as Node does. This row is what pins "arguments only when present".
- A chain nested two deep (`o?.a?.b.map(f)`) and a chain whose continuation is a field then a call (`o?.p.q.toUpperCase()`).
- An `extCall` on a chain receiver (a registered opaque external; the row exists to prove the `extCall` twin is lowered, not refused).
- The Lean-side control: the same probe rejects a guard that contradicts Node.

## Instructions
1. Rebase on merged T-BLT-10, T-BLT-08 and T-OUT-03; re-read the two refusals and the `field` case's chain handling; confirm from `lower/expr.ts` what TSIR records for a chain call (do not infer the chain from the type if the node says it).
2. Write the fixture and test first; they must fail with the `TSL-E500` refusals (record the first output). Add the short-circuit row early; it is the easiest to get wrong.
3. Implement the helper and use it from both cases. Audit the rest of `emitExpr` for other places that hand an `option` receiver to a non-option function (`index`, `field` on a tuple, `call` through a function value) and either route them through the same helper or add a loud refusal; record the audit result in the handoff.
4. Update the T-BLT-10 test as described; run `pnpm exec vitest run packages/translate`.
5. Check for corpus and golden movement (none is expected: no committed corpus input has a method call on a chain receiver; verify with a probe and record it). Regenerate the trackers.

## Tests replaced (deleted / moved)
- **New at the interface:** `optional-chain-calls.test.ts` (Node vs Lean, short-circuit row, flatten row, extCall row).
- **Updated, not deleted:** the refusal test in `optional-length.test.ts` becomes an "emitted" assertion; the TSL-E500 expectation is gone.
- **Kept unchanged (regression guards):** every `length` test of T-BLT-10, `facade.test.ts`, `loops.test.ts`, `array-index-callbacks`, `array-sort`, `set-has` and the other Node-vs-Lean suites, the goldens and the corpus.

## Acceptance criteria
- [ ] The three shapes elaborate and agree with Node: `pnpm exec vitest run packages/translate/test/optional-chain-calls.test.ts` → passes, every row's `#guard` agrees with the Node value.
- [ ] The test fails on the pre-change `expr.ts` with the `TSL-E500` refusal (control recorded in the handoff).
- [ ] The refusal is gone: `rg -n "optional-chain receiver" packages/translate/src` → no match for the two messages (or only for a documented, still-refused shape listed in the handoff).
- [ ] Short-circuit pinned: the absent-chain row with a failing argument returns `undefined` in Lean and in Node; the present-chain row fails identically.
- [ ] Mutation expectations, recorded with KILLED or SURVIVED and a reason for any survivor: (M1) evaluate the arguments before the option test KILLED by the short-circuit row; (M2) drop the flatten (`Option.map` where `Option.bind` is needed) KILLED by `lookup`; (M3) bind the effect outside the `some` branch KILLED by the short-circuit row; (M4) apply the row to the `Option` receiver (the pre-T-BLT-10 shape) KILLED by every row; (M5) restore the refusal KILLED by the updated `optional-length` test; (M6) emit `pure none` for the present case KILLED by the present rows.
- [ ] Stale comments fixed: `rg -n "atIdx|atIndex" packages/translate/test/optional-length.test.ts packages/translate/test/fixtures/optional-length` -> no match; the fallibility table at the top of `translate/src/expr.ts` no longer lists `index` as unconditionally monadic and states the narrowing condition `isMonadic` uses.
- [ ] `pnpm exec vitest run packages/translate` exits 0 and `git diff --stat` shows no change under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/` (generators only, if anything moves, with the D-11 justification).
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **Eager arguments.** The easy implementation emits the call with its argument bindings hoisted before `Option.map`; that changes behaviour exactly when the chain is absent. The argument bindings from `emitArgs` must be placed inside the `some` branch.
- **`undefined` is one value.** `Map#get` absent and a short-circuited chain are indistinguishable in JS; the Lean result must not become `some none` for either. Check the TSIR-recorded result type before choosing `map` vs `bind`.
- **Length stays one place.** Do not re-derive the `length` rows here; `lengthRowOf` (T-BLT-10) remains the only chooser, and a `.length` read still goes through the `field` case.
- **Do not reach into rows' internals.** If `FACADE` rows do not expose enough (pure vs monadic, argument layout), extend `FacadeRow` once (this is why `facade.ts` is in `touches`), do not add a parallel table.
- **Shared file.** `translate/src/expr.ts` is ordered T-BLT-10 → … → T-BLT-08 → T-OUT-03 → this task; if another translator task is filed after, order the pair with `depends_on` in a plan commit.

## Out of scope
- `.length` under `?.` (T-BLT-10, done before this task).
- Moving the `field`/`libCall` cases behind `FACADE` (T-BLT-07, T-BLT-08).
- Optional call syntax on a callee (`f?.()`, `o.m?.()`), unless the audit shows it shares the helper; if it does not, it is listed in the handoff, not silently left.
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
