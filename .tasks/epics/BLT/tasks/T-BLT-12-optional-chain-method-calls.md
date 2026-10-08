---
id: T-BLT-12
title: "Lower method calls on an optional-chain receiver (`o?.a.map(f)`, `o?.s.toUpperCase()`, `o?.m.get(k)`) instead of refusing them"
phase: BLT
lane: translate
status: review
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
- [x] The three shapes elaborate and agree with Node: `pnpm exec vitest run packages/translate/test/optional-chain-calls.test.ts` → passes, every row's `#guard` agrees with the Node value.
- [x] The test fails on the pre-change `expr.ts` with the `TSL-E500` refusal (control recorded in the handoff).
- [x] The refusal is gone: `rg -n "optional-chain receiver" packages/translate/src` → no match for the two messages (or only for a documented, still-refused shape listed in the handoff).
- [x] Short-circuit pinned: the absent-chain row with a failing argument returns `undefined` in Lean and in Node; the present-chain row fails identically.
- [x] Mutation expectations, recorded with KILLED or SURVIVED and a reason for any survivor: (M1) evaluate the arguments before the option test KILLED by the short-circuit row; (M2) drop the flatten (`Option.map` where `Option.bind` is needed) KILLED by `lookup`; (M3) bind the effect outside the `some` branch KILLED by the short-circuit row; (M4) apply the row to the `Option` receiver (the pre-T-BLT-10 shape) KILLED by every row; (M5) restore the refusal KILLED by the updated `optional-length` test; (M6) emit `pure none` for the present case KILLED by the present rows.
- [x] Stale comments fixed: `rg -n "atIdx|atIndex" packages/translate/test/optional-length.test.ts packages/translate/test/fixtures/optional-length` -> no match; the fallibility table at the top of `translate/src/expr.ts` no longer lists `index` as unconditionally monadic and states the narrowing condition `isMonadic` uses.
- [x] `pnpm exec vitest run packages/translate` exits 0 and `git diff --stat` shows no change under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/` (generators only, if anything moves, with the D-11 justification).
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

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

### 2026-10-08T08:40Z · impl-T-BLT-12 · in-progress → review
- Did: a method call on an optional-chain receiver is now lowered, not refused. One helper, `emitOptionalChainCall` (`packages/translate/src/expr.ts`), used by both the `libCall` and the `extCall` case: the chain's `Option` is matched, `none` gives `none` (or `()` for a void member) with the arguments NOT evaluated, and the argument bindings, the row/external application on the unwrapped payload `v_N` (a fresh name) and the wrapping are inside the `some` branch. A pure row with pure arguments is `_root_.Option.map (fun v => row v args) r`. Result shapes: `wrap` (the row returns `U`, the chain `some U`), `flatten` (the application already returns the chain's `Option`: one `none` for "the member returned undefined" and "the chain was absent"), `unit` (the chain's value is `undefined`). The receiver is found through aliases (`chainPayload`, `types.resolve`) and is never re-wrapped (`o?.a?.b.f()`, `xs[i]?.f()`, `o?.a.map(f).includes(x)` pass the inner `Option` as it is).
  - `facade.ts`: `FacadeRow.optionalResult` (only `Array.find` and `Array.find:idx`; pinned in `facade.test.ts`) tells the helper to flatten instead of wrap; `facadeMonadic` reads the row on the payload.
  - `externals.ts`: `externalSignature` takes the payload of an option receiver as `p0` and the chain's own type as the result, so `collectExternalSignatures` (External.lean) and the emitter name the same constant. The external of a chain call is therefore declared `(p0 : payload) … : JsResult ε (Option U)`, not the plain call's signature (different hash from the unchained call).
  - Stale comments (deliverable 5): the fallibility table at the top of `expr.ts` now puts `index` under "pure unless an operand is monadic or the read is narrowed" with the exact `isMonadic` condition (`!(isOptionType(type) || isNilType(type))`, `tupleReadNarrows` for tuples); `optional-length.test.ts` names `TsLean.JsString.get`. `rg -n "atIdx|atIndex" packages/translate/test/optional-length.test.ts packages/translate/test/fixtures/optional-length` -> no match (rg exit 1).
  - Tests: `optional-chain-calls.test.ts` (5 tests) + fixture `fixtures/optional-chain-calls/`; `optional-length.test.ts` refusal test updated to "emitted" and now also elaborates the module in real Lean; `facade.test.ts` +2; `vitest.config.ts` SPAWNING_TESTS +1.
- Acceptance (real exit codes):
  - `pnpm exec vitest run packages/translate/test/optional-chain-calls.test.ts` exit 0, 5 passed: 57 Node-vs-Lean `#guard` rows on the extractor's module (externals implemented by the probe on the members' library models: `mapM`, `JsString.toUpperCase`, `JsMap.get`, `JsSet.has/hasM`, `slice`, `includesM`, `indexOfM`, `findM`, `atIndex`, `repeat`, the same way `collection-constructors.test.ts` does for `Map#get`) and the same rows for every call that has a form (map, find, slice, includes:num, indexOf:num, Set.has, number set) with the `extCall`s turned into the `libCall`s a form-selecting front end would record, run against the real `FACADE` rows; fresh Node values; a control test whose contradicting guard is rejected (status != 0); hand-built TSIR for the unit result, tuple receivers, a non-optional chain result (both node kinds) and an alias to an option.
  - Control (pre-change `expr.ts`/`facade.ts`/`externals.ts` from 4f4117c7 put back, tests kept): `vitest run optional-chain-calls.test.ts optional-length.test.ts` exit 1, 5 failed / 3 passed; the first failure is the `TSL-E500` refusal (`the external call \`x:es/Array#prototype.map\` on an optional-chain receiver … has no emission`, for all of `mapped upper lookup has slice sliceAll includes indexOf found atFirst lazyArg deep nested single viaAlias viaIndex chained`). Sources restored (`git checkout`).
  - `rg -n "optional-chain receiver" packages/translate/src`: the two old messages are gone; what remains is comments plus the two refusals below (a chain whose recorded result is not `T | undefined`).
  - `pnpm exec vitest run packages/translate` first run (load 188 to 300, other agents): 627 passed, 1 failed: `array-index-callbacks.test.ts` with `result.status` null (the 200 s `lean` spawn timeout, "context canceled"); rerun alone at load 188 to 131: exit 0, 3 passed (PROTOCOL §11 rule 10, load-only). The later full run covers every translate file again, green.
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (470 tasks; the two tracker-stale warnings are the by-design branch state); `pnpm exec vitest run tests/vitest-projects.test.ts` exit 0, 7 passed.
  - Generators, check form: `gen-corpus-lean` exit 0 (129 byte-identical), `gen-tsir-goldens` exit 0 (48 byte-identical), `gen-loop-examples` exit 0, `gen-lean-grids` exit 0, `gen-lean-tokens` exit 0. Nothing moved, so no regeneration and no D-11 digest step; the DRT pr/nightly reports are a function of those artifacts and cannot move, so they were not re-run.
  - Census `cmp` of `.reports/tsl/census/qadi.json`, branch vs a clean main worktree (fb40a793), back to back: the first main run differed at one module (`extraction-failed` panic row, the known native-checker panic noted in the census header); the second main run vs the branch run: `cmp` exit 0, identical. The repo's tracked qadi.json was restored in both worktrees (`git checkout`), not committed. Writes outside the worktrees: only the known `../qadi/node_modules/.cache/tsl-census/*.json` per-file tsconfigs (rewritten with identical content, four runs). Nothing else under `../qadi`. (My diff cannot move extraction: nothing under `packages/front`, `packages/tsir` changed.)
  - `pnpm check` exit 0 (`run-check: all steps passed`), ratchet "8758 tests, 0 unexpected failure(s), 3 known failure(s) still failing" (the evaluate-decision differential). Required: the diff touches `vitest.config.ts`. Run at start load 41 (polled 60 s); load then rose to 70 to 140 from other agents. A FIRST full run, started after polling 40 minutes with the load never below 50 (106 at start), failed step 60 `typecheck-packages` with `optional-chain-calls.test.ts(131,7): TS2322` — a type error of mine in the new test's set-term helper, not load; fixed (`reduce<string>`), the test and `typecheck:packages` rerun, then the full run above.
- Tree: `d5b07256c3b726162dc3b9c1af30a99b52ff242d` (code at 8cf4b68b), base: main fb40a793 (branch point 4f4117c7).
- Baseline-only: yes (the 3 known failures only).
- Probes: 22 mutants of the new code/tests, `mutate.py` in the session scratchpad, each run against the three test files, all KILLED after one added row: M1 argument bindings before the option test (KILLED by `guarded`, `lazyArg` in both runs); M2a extCall flatten -> wrap (KILLED by `lookup` et al: `Option (Option _)`); M2b libCall find wrapped (KILLED by `found` in the libCall run only); M3 argument bindings also in the absent branch (KILLED by `guarded`/`lazyArg`); M4a row applied to the Option receiver, libCall (KILLED by the libCall run, every row); M4b external applied to the Option receiver (KILLED by every extCall row and the unit/optional-length tests); M5, M5b the refusal restored for extCall / libCall (KILLED by `optional-length` "emitted", the hand-built rows, the extractor run); M6a `pure none` in the present case, wrap (KILLED by the libCall run's present rows), M6b the same for flatten (KILLED by the extCall run, the control); M7 unit absent branch `none` (KILLED by the unit test); M8 `Option.map` -> `Option.bind` (KILLED by the `Set.has` row); M9 alias not followed (KILLED by the alias test); M10 external keeps the Option receiver (KILLED by both runs); M11 `facadeMonadic` ignores the payload (KILLED by the new facade test); M12 `find` loses `optionalResult` (KILLED by the facade pin and `found`); M13 libCall non-option result not refused (KILLED by the `badLib` row); M14 libCall tuple check reads the option (KILLED by the `pairLib` row); M15 payload name not fresh (KILLED by the libCall run); M16 `Set.has` row reads the Option type (first SURVIVED: the string-set key is the default; added `hasNum` (Set<number>, fallible `hasM`) rows -> KILLED); M17 unit chain treated as flatten (KILLED by the unit test); M18 receiver bindings dropped (KILLED by both runs). Sources restored byte-identical after every run (`git status` clean). The tests' own Lean control is `control: a guard that contradicts Node is rejected`. Survivors: none.
- Regenerated artifacts: unchanged (goldens, corpus, digest; see the generators above). Claims-part diff of the digest: not applicable.
- Flakes: `array-index-callbacks.test.ts` timed out once in the full translate run at load 188 to 300 (lean spawn status null) and passed alone (load 131); no other.
- Evidence: this entry; commits e37bd7c6 .. 8cf4b68b on `tsl/T-BLT-12-optional-chain-method-calls`.
- Deviations: (1) `touches` amended (PROTOCOL §6.3): `packages/translate/src/externals.ts` (the external's signature of a chain call), `packages/translate/test/facade.test.ts`, `vitest.config.ts` (the new test spawns Lean: SPAWNING_TESTS). No other open task claims them. (2) The task assumed the nodes are `libCall`s with a row; since T-BLT-03 the front records `o?.a.f(x)` as an opaque `extCall` for EVERY member (`selectForm` rejects an `Option` receiver: every `accepts` tests `receiver.k`), including the members that have a form. So the extractor-faithful tests run against externals the probe implements; the `FACADE` rows on the payload (the argument layouts: `slice`'s absent end `Array.length v`, `Set.has`'s key kind, `find`'s flatten) are exercised by re-typing the extractor's `extCall`s into the `libCall`s a form-selecting front end would record. The libCall branch is therefore not reachable from today's front (it is from a hand-written or foreign `tsir/0.3` document, which `validateLibCall` accepts). (3) "the failure propagates exactly as Node does": Node throws a RangeError (`"ab".repeat(-1)`); Lean's external for `repeat` fails with a model error (a throw would need an `ε` value the generic external cannot build), so the row asserts "`.error`", not the thrown value. A user `throw` in the argument cannot be used: a function that calls an external and throws a number is refused TSL-E240 by the front (UNKNOWN_THROWN + number). (4) Ran the census `cmp` and the full check although the task text does not name them (the orchestrator brief did).
- Open (to file by the separate filer):
  1. FRONT (soundness-neutral, completeness): select the form on the payload of an option receiver (`selectForm` unwrap, or `lowerCall` passes the payload type) so `o?.a.includes(x)`, `o?.a.find(f)`, `o?.s.split(",")` become `libCall`s with their rows instead of opaque externals. Needs: `BUILTIN_FLOW_FACTS.parameterTypes` to type the callbacks from the payload (today an option receiver makes every argument untyped/opaque), and a decision on `accumulator`/`result` sources since the chain's recorded type `U | undefined` collapses when `U` is itself an option (the reason `optionalResult` is a row property here, not derived from the type). Touches `packages/tsir/src/builtins/{forms,flow-facts}.ts` and `packages/front/src/lower/expr.ts` (claimed by T-SRC-05 at the time of this work).
  2. Optional call syntax and narrowed option callees (out of scope, audited: they do NOT share the helper): `f?.(x)` (`a1`) and `if (f !== undefined) return f(x)` (`a13`), with `f` a local of type `Option (fn)`, emit `let r ← f x` — `f` is an `Option`: Lean "Function expected" (loud elaboration error, `status: emitted` in the translator). The TSIR `call` node carries no optional-call marker, and the node's type collapses, so `?.()` and a narrowed call cannot be told apart in the translator; fix needs a marker in the front (or `narrow`ing the callee like `narrow()` does for `var`). `o.m?.()` / `o?.m(x)` with a function-valued record field are refused by the front (TSL-E213). 
  3. Audit of other option-to-non-option sites in `emitExpr`: `index` on a chain receiver (`o?.a[i]`, T-BLT-10/13: handled); `field` on an optional tuple (`t?.[0]`, `o?.t.length`): refused TSL-E500 (existing); `xs[i]?.[0]` with `xs: (T[] | undefined)[]` emits `Option.bind (getIndex …)` that Lean rejects as an application type mismatch (nested option, pre-existing, T-BLT-15's); `call` through a function value: item 2.
  4. Remaining refusals of this lowering (TSL-E500, named): a chain receiver that is a tuple (the array members do not apply to a product), for both node kinds; a chain call whose recorded type is not `T | undefined` (an option) or `undefined`/`void`/`null` (cannot be the value of an optional chain; defensive, hand-built TSIR only). `spec/components/008-tsl-diagnostics.md`'s E500 trigger list names neither; a one-clause addition would be a CCR-EL row (none made here: no normative spec doc changed).
- Next: T-BLT-14 (`at`) and T-BLT-15 (nested option) build on `emitOptionalChainCall`; adding a row whose Lean result is an option needs `optionalResult: true` in `FACADE`. `isMonadic` / the fallibility table agree: libCall is `facadeMonadic` (now on the payload), a chain call with a pure row and pure arguments is the pure `Option.map`.
