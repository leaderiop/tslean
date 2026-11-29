---
id: T-BLT-34
title: "Valid TypeScript that translates but Lean rejects: `xs[i] ?? d` with `d: number | undefined`, `reduce<number | undefined>((a, x) => x ?? a, undefined)` (TSL-E512) and `xs.filter(x => x !== undefined)` (inferred type predicate) lower with the JavaScript semantics, with Node-vs-Lean rows; an optional chain over a literal `undefined`/`null` receiver (`(undefined as {n: number} | undefined)?.n`) gets a typed `none`; and a new element-reading FACADE row cannot forget `elementResult`"
phase: BLT
lane: translate
status: review
owner: wf5-impl-T-BLT-34
claimed_at: "2026-11-29T19:59:50Z"
size: M
priority: normal
depends_on: [T-BLT-15, T-BLT-31, T-BLT-32]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/fixtures/nested-option/gaps/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.41, C03.42, C03.43]
fulfils: []
relates: [T-BLT-12, T-BLT-14, T-BLT-15, T-BLT-31, T-BLT-32, T-FLOW-05, T-FLOW-16, T-OUT-08]
---

# T-BLT-34 — Option shapes that translate but Lean rejects, and the `elementResult` pin

> **Filed 2026-10-08 under PROTOCOL §6 step 5 / §6.5** from the T-BLT-15 reviewer's "Open" items 2 and 3 (merged on `main` @ c1f16e31; handoff in `.tasks/epics/BLT/tasks/T-BLT-15-nested-option-never-reaches-lean.md`; `[claude-gapfiller3]`). **Checked first:** `rg -n "Logic\.Nullish|Nullish|filterM|type predicate|TSL-E512" .tasks/epics .plan/phases` finds T-FLOW-05/06/07/16 (the conversion point, which REFUSES an unconvertible flow with `TSL-E512`; none of them lowers a `reduce` whose accumulator is an option or a filter by type predicate), T-BLT-32 (`c || p` with an `Option Bool` operand: a different operator and different cause) and T-BLT-15 itself (reported these, fixed none: "independent of this task"); `rg -n "elementResult" .tasks/epics` finds only T-BLT-15. No open task covers either item. Both items 2 and 3 are in the translator's option handling and share a test home, so one task (item 3 is a few lines of test in `facade.test.ts`, which T-BLT-31 also edits: the order edge below).

## Goal
1. The three programs below translate to Lean that elaborates and agrees with Node on every row of the acceptance grid. Each is valid TypeScript; today each is rejected loudly (Lean elaboration error or `TSL-E512`), never a silent wrong value (reproduced on `main`, below).
   - `xs[i] ?? d` with `xs: number[]`, `d: number | undefined`, result `number | undefined`: `xs[i]` when it is present (not `undefined`), else `d`.
   - `xs.reduce<number | undefined>((a, x) => x ?? a, undefined)`: an accumulator that is an option, folded with `??`.
   - `xs.filter(x => x !== undefined)` over `(number | undefined)[]`, declared `number[]`: TypeScript infers the type predicate `x is number`, so the result elements are the present values, in order.
2. A new FACADE row whose Lean result is `Option E` for the receiver's element `E` cannot be added without deciding `elementResult` (T-BLT-15's reviewer mutant M13: a pure, non-monadic element-reading row that forgets `elementResult: true` is NOT killed by any test today, because every current element reader (`find`, `find:idx`, `at`) is monadic and the pin in `facade.test.ts` is a hard-coded list).

4. An optional chain (or any `Option.map`/`Option.bind` call) whose receiver is the bare literal `undefined`/`null` translates to Lean that elaborates: `(undefined as {n: number} | undefined)?.n` must not emit `Option.map (fun o => o.n) none` with an untyped `none`.

## Why
Reproduced on `main` @ c1f16e31 (scratch fixture, `extractProgram` + `translate()`, then `lake env lean`; all three functions extract and translate without a refusal at the project level):

```ts
export function nullishUndef(xs: number[], i: number, d: number | undefined): number | undefined { return xs[i] ?? d }
export function reduceOpt(xs: number[]): number | undefined { return xs.reduce<number | undefined>((a, x) => x ?? a, undefined) }
export function filterDefined(xs: (number | undefined)[]): number[] { return xs.filter(x => x !== undefined) }
```

- `nullishUndef` emits `TsLean.Logic.nullish (TsLean.Array.getIndex xs i) (fun () => d)`; Lean: `Type mismatch d has type Option JsNum but is expected to have type JsNum`. The `Nullish (Option α) α` instance (`lean/TsLean/Logic.lean`) returns `α`, so the right operand must be an `α`; a right operand that is itself an option has no instance. It reproduces for plain `number[]` (no nested option), so it is not a T-BLT-15 regression. Cause: `valueLogic`/the `??` case in `packages/translate/src/expr.ts` picks `Logic.nullish` by the left operand alone.
- `reduceOpt` is emitted as `-- TSL-E512: function reduceOpt: self at body[0].value.args[0].body.r: num | undefined → num has no conversion`: the callback's result is typed from the receiver's element (`num`) instead of the accumulator type argument (`num | undefined`), so the conversion point (T-FLOW-05) refuses the flow. Sound (a located refusal), but a valid program with a total meaning.
- `filterDefined` emits `let filterM_1 ← TsLean.Array.filterM (fun (x : Option JsNum) => do pure (!(x).isNone)) xs; return filterM_1`; Lean: `Type mismatch filterM_1 has type List (Option JsNum) but is expected to have type List JsNum`. The front records the call's type as `number[]` (the predicate narrowed it) but the row returns the receiver's own element type.
- The silent-wrong class around these shapes is closed by T-BLT-15 (`xs[i] === undefined` over optional elements); these three are the loud remainder it reported.
- Item 4 (**filed 2026-10-08 under PROTOCOL §6.5 from the T-CHK-31 reviewer's unfiled probe, finding C03.43; `[claude-gapfiller4]`**; reproduced on `main` @ fcd33bfd, scratch fixture, `extractProgram` + `translate()`, then `lake env lean`; the project translates with no refusal; unrelated to `switch`, `main`'s `stmt.ts`/`expr.ts` fail identically):

```ts
export function optLit(): number | undefined { return (undefined as { n: number } | undefined)?.n }
export function litNone(): number | undefined { const o = undefined as { n: number } | undefined; return o?.n }
export function litNull(): number | undefined { return (null as { n: number } | null)?.n ?? undefined }
export function litNum(): number | undefined { return (undefined as number[] | undefined)?.length }
// control, elaborates today (the receiver is a typed parameter):
export function optProp(o: { n: number } | undefined): number | undefined { return o?.n }
```

  `optLit` emits `return (_root_.Option.map (fun o => o.n) none)`; Lean: `error(lean.invalidField): Invalid field notation: Type of o is not known; cannot resolve field n`. `litNone` (the `const` is inlined) fails the same way; `litNull` wraps the same term in `Logic.nullish`; `litNum` emits `Option.map TsLean.Array.length none` and Lean reports `don't know how to synthesize implicit argument α` (x3). A loud elaboration failure, never a silent wrong value. Cause: `undefinedDoc` (`packages/translate/src/expr.ts`, "The value of `undefined` at a type position") returns the bare `ident("none")` for an option type, and the optional-chain emission (`Option.map` / `Option.bind` around line 1319, and the `length` row at line 472) uses the receiver's document as an argument whose type Lean must infer from `none` alone; with a typed receiver (a parameter, a call result) the argument fixes `α`, with a literal one nothing does. The fix is a typed `none` at the receiver position (an ascription `(none : Option T)` built from the receiver's recorded type) or, equivalently, the chain's constant-fold of a statically-`none` receiver to its `undefined` result; the implementer picks, the rows pin the behaviour and the controls stay byte-identical.
  **Interaction with T-FLOW-16** (`x as T` from an option to its payload, claimed, same `expr.ts`/`convert.ts`): the cast `undefined as {n: number} | undefined` is option to option, so it is NOT an unwrap and keeps lowering to `none` under T-FLOW-16; the reachable shapes after T-FLOW-16 merges are (a) the same rows above (the receiver is still a literal), and (b) the new unwrap shapes `(undefined as {n: number})?.n` / `(xs[i] as {n: number} | undefined)?.n`, where the cast of a literal `undefined` to the payload type becomes a model failure (`getDM failModel`) before the chain runs and so no bare `none` reaches `Option.map`. This task must therefore re-run the rows after T-FLOW-16 (it is not in `depends_on`: T-FLOW-16 does not change the literal-`undefined`-at-option-type emission, so the failure reproduces with or without it; if T-FLOW-16 merges first and moves the emitted text of `optLit`, the rows are re-recorded, not the task re-scoped).
- Item 3 reproduces as a mutation: add `pureAt: { ...receiverFirst("TsLean.Array.atPure"), optionalResult: true }` to a scratch `FACADE` (no `elementResult`) and `pnpm exec vitest run packages/translate/test/facade.test.ts` stays green; the element would be read unjoined over `(W | undefined)[]` (a nested option, the T-BLT-15 class).

## Findings addressed
- C03.41: closed in full (the three shapes).
- C03.42: closed.
- C03.43: closed in full (a literal `undefined`/`null` receiver of an optional chain or an `Option.map`-lowered call).

## Decision
- **Semantics (ECMA-262 §13.13.2 `??`, §23.1.3.8 `Array.prototype.filter`, §23.1.3.24 `reduce`, no new spec text):** `a ?? b` is `a` unless `a` is `null` or `undefined`, in which case it is `b`; `b` is evaluated only on that path. `filter` keeps the elements for which the callback is truthy, in order. `reduce` threads the accumulator, whose type is the type argument (or the initial value's type).
- **`??` with an option right operand:** the result is an option; the emission is `match l with | some v => some v | none => r` (the right operand's bindings only in the `none` arm), with `r` converted to the result type at the conversion point (T-FLOW-05), not hand-wrapped. A right operand that is not an option keeps today's `Logic.nullish` form byte-identical (controls). One absent value (spec 008 `TSL-E123`): the result of `xs[i] ?? d` is never `some none`; the left operand `(number | undefined)[]` read is already joined (T-BLT-15), so `xs[i] ?? d` over optional elements has the same rows.
- **`reduce` accumulator:** the callback's result flow site is typed from the accumulator type, as it is for `reduce` with a non-option accumulator today; the front already records the type argument, so the fix is in whichever of `facade.ts`/`expr.ts` or the flow-fact row decides the callback's result type. If the cause is in `packages/tsir/src/builtins/flow-facts.ts` or the front lowering, that is T-BLT-31's territory: amend `touches` under PROTOCOL §6.3 and order after it (the edge below already does).
- **`filter` with a type predicate:** an INFERRED predicate (the callback body is exactly a narrowing the checker proved) lowers to `filterM` followed by an unwrap of the present payloads (`List.filterMap id`, or the equivalent single pass), preserving order and evaluating the callback once per element. An EXPLICIT user predicate `(x): x is number => ...` is the author's claim: a present-payload unwrap is a recorded `nonNull`-style assumption in the report (as `assumeCast`), and an element for which the predicate holds but the value is absent cannot occur unless the claim is false, in which case the Lean result is a model failure, not a wrong list. The implementer picks the spelling; the rows below pin the behaviour. A `filter` without a predicate keeps the receiver's element type (control, byte-identical).
- **Item 3 spelling:** derive, do not list. Every `FACADE` row with `optionalResult: true` must either declare `elementResult: true` or be named in an explicit allow-list in `facade.test.ts` with a one-line reason (`String.at`: a string's element is a string; `Map.get`/`Set` rows if any: the value type is not the receiver's element), so a new optional-result row forces a decision at the test, and a row added to the allow-list must keep its reason accurate. The existing hard-coded "exactly find, find:idx, at" test becomes the positive half.

## Read first
- `packages/translate/src/expr.ts`: the `logic` case and `valueLogic` (`??`), `consumesOption`, `elementOptionOf`, `flattenOption`, the `libCall` case (`FACADE[form].elementResult`), the callback result typing for `reduce`/`filter` rows.
- `packages/translate/src/facade.ts` (`FacadeRow`, `optionalResult`, `elementResult`, the `reduce`/`filter` rows), `packages/translate/test/facade.test.ts` (the T-BLT-15 test at the end), `lean/TsLean/Logic.lean` (`Nullish`, `nullish`).
- `packages/translate/src/convert.ts` (where `TSL-E512` comes from) and T-FLOW-05/16's handoffs.
- T-BLT-15's handoff (audit table, "Open", reviewer's own probes) and `packages/translate/test/nested-option.test.ts` + `fixtures/nested-option/` (the harness: `guardsOf`, `guardFor`, `lean()`).

## Deliverables
1. `packages/translate/src/expr.ts` (and `facade.ts` or the row that types the `reduce` callback result, as found): the three lowerings in Decision, and the typed `none` at a literal `undefined`/`null` receiver of an optional chain (Why, item 4). `lean/TsLean` is NOT changed (an `Option`-right-operand `match` needs no new library function; if one is genuinely needed, stop under PROTOCOL §10 and file it, do not add an axiom).
2. `packages/translate/test/fixtures/nested-option/gaps/{input.ts,tsconfig.json}`: the three functions above plus the row functions below; the fixture's `tsconfig.json` is the one of `fixtures/nested-option` (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
3. A new describe in `packages/translate/test/nested-option.test.ts` (already in `SPAWNING_TESTS`, so `vitest.config.ts` is not touched), one reproduction fixture per gap, Node vs Lean through the existing harness. Rows (Node values fresh; `u` is `undefined`; indexes {0, 1, 2, 3, -1, -4, NaN, 1.5}):
   - `nullishUndef(xs, i, d)` over `xs` in {`[]`, `[1]`, `[1, 2, 3]`} x `d` in {`u`, 0, 7}; `nullishChain` (`o?.xs[i] ?? d` with `o` absent / present); `nullishOpt` over `(number | undefined)[]` (`ys[i] ?? d`, an element `u` takes `d`); `nullishNum` (a non-option `d`: control, emitted text byte-identical to `main`); evaluation order: `nullishLazy(xs, i, x)` with `d` replaced by a model-faulting expression (`x + 0.5 > 1 ? 1 : u`): not evaluated when the left is present (Lean `.ok`), evaluated otherwise (Lean must not be `.ok`); a control whose contradicting `#guard` is rejected.
   - `reduceOpt(xs)` over `[]` (returns `undefined`), `[1]`, `[1, 2]`; `reduceOptInit(xs, d)` with a present initial value; `reduceNum` (`reduce<number>`: control, byte-identical); a callback that returns the accumulator unchanged on a miss.
   - `filterDefined(ys)` over `[]`, `[u]`, `[1, u, 2]`, `[u, u]`; `filterExplicit(ys)` with `(x): x is number => x !== undefined`; `filterLie(ys)` with a predicate that claims `x is number` for `x !== 3` over `[u]` (the lying explicit predicate: Lean must be a model failure, never a list containing an absent value; Node returns `[undefined]`, labelled `lean: "model fault"`); `filterPlain` (no predicate: control, byte-identical); callback evaluation count (a counting callback through a captured array is refused by the front, so use `filterOrder` whose callback faults on one element).
   - Item 4 (a describe of its own, one fixture): `optLit`, `litNone`, `litNull`, `litNum` (each returns `undefined` in Node; the Lean `#guard` is `.ok none`, which only runs if the module elaborates, so the row fails on `main` with the Lean error of Why); the control `optProp` over `undefined` and `{n: 1}` (emitted text byte-identical to `main`); a literal receiver in a call position (`(undefined as {f(): number} | undefined)?.f()`, the chain-call form T-BLT-12 lowers with `Option.bind`/`match`, if the front extracts it; otherwise record the verdict in the handoff); and an emitted-text assertion that no `Option.map`/`Option.bind` argument is a bare `none` (`rg -n "Option\.(map|bind) [^)]*\) none\b"` on the new module finds nothing).
4. `packages/translate/test/facade.test.ts`: the derived pin of Decision "Item 3 spelling": every `optionalResult` row declares `elementResult` or is in the allow-list with a reason; the allow-list has no entry that is not an `optionalResult` row (no dead entries); a test-local table with a pure `optionalResult` row lacking `elementResult` fails the checker (the checker is a small exported pure function in `facade.ts` or a test helper, so the mutation is observable without editing `FACADE`).
5. `.tasks/epics/BLT/README.md` is updated by the filing commit, not by this task.

## Interface
```ts
// packages/translate/src/expr.ts (module-internal)
// a ?? b  with b : option<T>, a : option<T> or T | undefined   =>  match a with | some v => some v | none => b      (b's bindings in the none arm only)
// a ?? b  with b : T                                           =>  TsLean.Logic.nullish a (fun () => b)             (unchanged, byte-identical)
// xs.filter(p) with p an (inferred or explicit) predicate x is W over (W | undefined)[]  =>  the present payloads of xs.filterM p, in order
// reduce<R>(f, init) with R an option                          =>  f's result is converted to R (the accumulator), not to the element type
//
// packages/translate/src/facade.ts (test-visible)
// elementResultViolations(rows, allow): readonly string[]   // forms with optionalResult and neither elementResult nor an allow entry
```

## Instructions
1. Reproduce on `main` (the table in Why): write the fixture and the rows first; the three shapes fail (Lean error, `TSL-E512`, Lean error); the controls pass byte-identical. Write the `facade.test.ts` pin first and watch the scratch-table mutant survive on the unmodified test file.
2. Implement; run `pnpm exec vitest run packages/translate`; run the five generators in check form (nothing in the corpus should move; if a golden or the corpus moves, list it in `touches` and justify it).
3. Re-run T-BLT-15's rows unchanged (`nested-option.test.ts` existing describes) and T-BLT-32's `truthiness.test.ts` if it has merged.

## Tests replaced (deleted / moved)
- **New at the interface:** the rows of Deliverable 3 in `nested-option.test.ts`; the derived pin in `facade.test.ts`.
- **Deleted:** none expected; a test that pins the `TSL-E512` refusal of `reduce<number | undefined>` or the Lean error of the filter shape is rewritten to the new rows and listed (`rg -n "reduce<number \| undefined>|x !== undefined" packages/translate/test`).
- **Kept unchanged:** every existing row of `nested-option.test.ts`, `at-call.test.ts`, `optional-chain-calls.test.ts`, the goldens and the corpus.

## Acceptance criteria
- [x] `pnpm exec vitest run packages/translate/test/nested-option.test.ts packages/translate/test/facade.test.ts` exits 0; on `main` the new rows fail as in Why (the `??` and `filter` rows with a Lean type mismatch, the `reduce` row with `TSL-E512`), and the Node-vs-Lean rows of the Instructions agree on every cell after the change (the grid is recorded in the handoff with the row counts).
- [x] Mutation probes, each recorded KILLED or SURVIVED with the killing row: (M1) `??` with an option right operand falls back to `Logic.nullish` → KILLED by `nullishUndef` elaboration; (M2) the arms swapped → KILLED by every cell; (M3) the right operand's bindings placed before the `match` → KILLED by `nullishLazy`; (M4) the result wrapped `some (…)` (a nested option) → KILLED by `nullishOpt` with an element `u`; (M5) a non-option right operand takes the new `match` → KILLED by the byte-identical control `nullishNum`; (M6) the `reduce` callback result converted to the element type again → KILLED by `reduceOpt`; (M7) the `filter` unwrap keeps absent payloads or reverses the order → KILLED by `filterDefined` `[1, u, 2]`; (M8) the lying explicit predicate yields a list with an absent value → KILLED by `filterLie`; (M9) a `filter` without a predicate unwraps → KILLED by the control `filterPlain`; (M10, was T-BLT-15's M13) a scratch pure `optionalResult` row without `elementResult` → KILLED by the derived pin; (M11) a dead allow-list entry → KILLED by the no-dead-entries row; (M12) the allow-list reason removed → KILLED by the reason check; (M13) `undefinedDoc` reverted to the bare `none` at a chain receiver → KILLED by `optLit`/`litNone`/`litNum` (Lean elaboration error); (M14) the typed `none` applied to every `none` (including the typed-receiver control) → KILLED by the byte-identical control `optProp`; (M15) the ascription's type taken from the chain's RESULT type instead of the receiver's → KILLED by `optLit` (Lean type mismatch).
- [x] `rg -n "Option \(Option" packages/translate/test/fixtures/nested-option/gaps` finds nothing, and the emitted text of every new module has none (asserted).
- [x] The five `gen-*.mjs --check` generators exit 0 (byte-identical), or each change is justified; `lake build TsLean TsLeanCorpus TsLeanProofs` exits 0 (no Lean library change expected); DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **One absent value.** `xs[i] ?? d` where the element and `d` are both `undefined` is `undefined`, one `none`; never `some none`. Do not reuse the left binding `some v` for the result without checking the left operand's own type (`Option W` from T-BLT-15's joined read versus `W`).
- **The right operand of `??` is lazy.** Convert it inside the `none` arm.
- **Do not widen refusals.** `a ?? b` with a union result, a non-option left operand (`0 ?? d`) and every shape T-P2-41 refuses keep their current verdict.
- **A type predicate is not a cast.** An inferred predicate is proved by the checker; an explicit one is an author claim (recorded), and a false claim must fail the model, never produce a list that violates its own type.
- **`T-BLT-31` and `T-BLT-32` edit the same files.** Whoever merges second rebases; the order edges make this task the third.
- **A typed `none` must not change typed receivers.** `o?.n` with `o` a parameter, a call result or a `const` initialised from one stays byte-identical (goldens, corpus); the ascription is only for a receiver that is the literal. Do not ascribe with a type the front recorded as `unknown`/`never`; a literal `undefined` receiver of type `undefined` alone (no payload type) has no field to read and is not this shape.

## Out of scope
- `c || p` / `c && p` with an `Option Bool` operand (T-BLT-32), form selection on an option receiver (T-BLT-31), the spec 008 notes (T-BLT-33).
- Generics instantiated with `T | undefined` (T-BLT-15 refuses the monomorphised body TSL-E500 and the callers TSL-E507, by design).
- `switch` lowering (the T-CHK-31 reviewer's probe was found there but is independent of it), and the T-FLOW-16 unwrap itself (the cast of an option to its payload).
- A Lean-side `Nullish` instance for an option right operand (rejected: the instance class has the payload as an `outParam`, one instance per left type).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T21:00Z · wf5-impl-T-BLT-34 · in-progress → review
- Did:
  - `packages/translate/src/expr.ts`: (1) `a ?? b` with an option (or `undefined`) right operand, an option left operand and an option result is `optionNullish`: `(match a with | some v => some v | none => b)`, or, when `b` has bindings, `let nullish_N ← match a with | some v => pure (some v) | none => do <b's bindings>; pure b` (b only in the `none` arm; one option level). A right operand at the left's payload type keeps `Logic.nullish` byte-identical. (2) `a ?? b` with a left operand that is never nullish (Lean value no `Option`, `neverNullish` type) and an option right operand is `a` alone (b unreachable, ECMA-262 §13.13.2): this is what fixes `reduce<number | undefined>((a, x) => x ?? a, …)` (Deviation 1). (3) `filter`/`filter:idx` whose receiver elements are `W | undefined` and whose recorded result elements are `W` (a type predicate) binds `filterM`, then `TsLean.Array.mapM (fun kept_N => kept_N.getDM (failModel unsupported))`: the present payloads in order, callback once per element; an absent element kept by a false explicit claim is a model failure (Deviation 2). (4) `typedNone`: the `assumeCast` of a literal `undefined`/`null` to an option type is `(none : <the cast's Lean type>)` (Deviation 3); an `opaque` payload and every other value are unchanged.
  - `packages/translate/src/facade.ts`: `optionResultForm(form)` (the catalogue's `ownResultOf(...) === "option"`) and `elementResultViolations(rows, allow, optionResult = optionResultForm)` (Deviation 4).
  - Tests: `nested-option.test.ts` gains two describes (T-BLT-34 rows, controls, contradicting-guard control; literal receivers) and a `"model fault"` row label in `guardFor`; fixtures `fixtures/nested-option/gaps/{input.ts,tsconfig.json}` and `gaps/literal/{input.ts,tsconfig.json}` (tsconfig = `fixtures/nested-option`'s). `facade.test.ts`: the derived pin (allow-list `String.at` with its reason) and the scratch-table checker test; the hard-coded "find, find:idx, at" test stays as the positive half.
- Grid (all agree with Node through the real Lean compiler, 317 `#guard` rows in `gaps` + 6 in `gaps/literal`): `nullishUndef` 72 (xs {[], [1], [1,2,3]} x idx {0,1,2,3,-1,-4,NaN,1.5} x d {u,0,7}); `nullishChain` 48 (o {u, {xs:[1,2]}, {xs:[]}} x idx x d {u,7}); `nullishOpt` 80 (the five `NUMS` arrays of optionals x idx x d {u,7}); `nullishNum` 48 (control); `nullishLazy` 24 (present left: `.ok`, absent left: model fault); `reduceOpt`/`reduceOptInit`/`reduceNum`/`reduceKeep` 20 (xs {[], [1], [1,2], [3,1], [2,0,5]}); `filterDefined`/`filterExplicit`/`filterPlain` 15 (ys {[], [u], [1,u,2], [u,u], [3,1]}); `filterLie` 5 (model fault exactly when an element is `u`; Node returns `[undefined]` for `[u]`); `filterOrder` 5 (model fault exactly when an element is `1`); literal: `optLit`, `litNone`, `litNull`, `litNum` (`.ok none`), `optProp` over `u` and `{n: 1}`.
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/nested-option.test.ts packages/translate/test/facade.test.ts` → exit 0, 2 files, 52 passed.
  - On `main`'s `expr.ts` (branch tests, `git show main:packages/translate/src/expr.ts` swapped in) `-t T-BLT-34` → 3 of 5 fail as in Why: the rows (Lean `Type mismatch` on the `??` and `filter` defs, `reduceOpt`/`reduceOptInit` emitted as `-- TSL-E512 … num | undefined → num has no conversion`), the contradicting-guard control (module does not elaborate), and the literal describe (`don't know how to synthesize implicit argument α` x3 and the bare-`none` regex); the controls test PASSES on `main` (byte-identical `nullishNum`, `reduceNum`, `reduceKeep`, `filterPlain`; `optProp` pinned in the literal describe).
  - Mutations (`.../scratchpad/wf5-impl-T-BLT-34/mutate-T-BLT-34.py`, each patch applied alone and reverted): M1 KILLED (rows: Lean elaboration); M2 KILLED (rows, contradicting control); M3 KILLED (rows: `nullishLazy` present cells not `.ok`); M4 KILLED (rows + nested-option guard); M5 KILLED (rows, byte-identical controls `nullishNum`); M6 (the never-nullish branch removed, i.e. `TSL-E512` again) KILLED (rows: `reduceOpt`); M7 (reverse) KILLED (rows: `filterDefined [1,u,2]`); M8 (`List.filterMap id`, dropping the absent value) KILLED (rows `filterLie`, contradicting control); M9 KILLED (rows + controls `filterPlain`); M10 (checker skips the forgotten-row rule) KILLED (scratch-table test); M10b (`Array.at` loses `elementResult` in FACADE) KILLED (three facade tests); M11 (`"Array.map"` added to the allow list) KILLED; M12 (reason `""`) KILLED; M13 (`typedNone` returns the bare `none`) KILLED (literal describe: Lean error); M14 (every chain receiver ascribed, typed ones too) KILLED (`optProp` byte-identity); M15 (ascription from the function's RESULT type) KILLED (literal describe: Lean error). 16 run, 16 killed, 0 survivors.
  - `rg -n "Option \(Option" packages/translate/test/fixtures/nested-option/gaps` → no match (exit 1); both new describes assert `not.toMatch(/Option \(Option/)` on the emitted modules, and the literal describe asserts no `Option.(map|bind) … none` argument.
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` → exit 0 each (49 goldens and 132 corpus files byte-identical; grids up to date; tokens match; loop examples ok).
  - `lake build TsLean TsLeanCorpus TsLeanProofs` → exit 0 (106 jobs). No `lean/` change.
  - `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out .tmp/drt-pr` → exit 0, `drt: PASS`, divergences 0.
  - `pnpm exec vitest run packages/translate` → exit 0, 86 files, 1000 passed (includes `at-call`, `optional-chain-calls`, T-BLT-32's `truthiness.test.ts`, every existing `nested-option` describe, unchanged).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (526 tasks valid; stale-tracker warnings only, by design on a branch).
  - `pnpm check` (detached, branch @ the commit before this entry, load ~12-15) → exit 1: vitest 315 files, 10783 tests, 4 failed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored …)" (fake lake reported `lake env lean --version` as `""`, the known flake). Re-run alone: `pnpm exec vitest run packages/cli/test/oracle-build.test.ts` → 22 passed (load 3.90). Every check step other than vitest ok (incl. 10, 49-53, 72-79, 80-drt-pr `divergences 0`, 80-lake-oracle, 81-85, 90).
  - `git diff --stat main...HEAD` → only `touches` paths plus this task file; no tracker on the branch.
- Baseline-only: yes (plus the `oracle-build` flake, passing alone).
- Probes: the 16 mutations above. `litCall` (`(undefined as {f(): number} | undefined)?.f()`) is refused by the front, `TSL-E213`, so the chain-call form never reaches the translator: the literal describe pins that verdict.
- Regenerated artifacts: unchanged (goldens, corpus, digest inputs untouched).
- Flakes: `packages/cli/test/oracle-build.test.ts` (as above), passed alone, load 3.90 3.90/13.22/14.61.
- Evidence: `.tmp/` logs in the worktree (not committed); this entry.
- Deviations:
  1. **`reduce` cause.** The Decision places the `reduce` fix in the callback's result typing. The callback result IS already converted to the accumulator at its flow site (the emission `… >>= fun r => pure (some r)` existed). The `TSL-E512` came from INSIDE the callback: TypeScript types `x ?? a` over a `number` `x` as `number` (the left's type), so the right operand `a : number | undefined` had no conversion to `number`. Fixed in the `??` lowering (the right operand is unreachable), no `facade.ts`/`flow-facts.ts` change, no T-BLT-31 territory. Keeps the Goal and the semantics of the Decision.
  2. **Explicit vs inferred predicate.** TSIR records no difference between `x => x !== undefined` and `(x): x is number => …` (the lambda node and its `fn` type are identical; checked on the fixture TSIR), and the front is outside `touches`. Both lower to the same unwrap, which is a model failure on an absent kept element: sound for a lying claim (never a list that violates its type), and unreachable for an inferred predicate. The report-level assumption record the Decision asks for an explicit predicate is NOT produced (it needs a front-recorded assumption id); this is the same treatment as narrowing by a user type guard today (`getDM` with `NARROW_FAIL`, unrecorded). Reviewer: accept, or file a front task for recording explicit-predicate assumptions.
  3. **`litNone` is no longer inlined** on today's `main` (`let o := none`; the Why recorded the inlined form @ fcd33bfd). A typed `none` only at the chain receiver would not reach it, and `stmt.ts` is outside `touches`; so the ascription is at the cast of the literal (`assumeCast`), which covers the receiver, the `const` and `?? undefined` (`litNull`) at once. Corpus byte-identical (no literal-`undefined`-as-option cast in the corpus).
  4. **`optionalResult` no longer exists** (T-BLT-31 moved the judgement to the catalogue's `ownResultOf`). `elementResultViolations(rows, allow, optionResult?)` takes the predicate as a third, defaulted parameter (the catalogue's judgement), so the scratch-table mutant is observable without editing `FACADE` or the catalogue. The allow list is `{ "String.at": <reason> }` (no `Map.get`/`Set` row is an option-result form).
- Open:
  - Filed **T-BLT-37** (C03.46, plan commit 98d43e27 on `main`): `x ?? d` with a never-nullish left and a NON-option `d` (`x: number, d: number`) still emits `Logic.nullish x …`, which Lean rejects (no `Nullish JsNum` instance; reproduced). Not lowered here because `packages/translate/test/expr.test.ts` (outside `touches`) pins `Logic.nullish` on a hand-built `x ?? 5`.
  - A `filter` by a type predicate under an optional chain (`o?.ys.filter(x => x !== undefined)`) goes through `emitOptionalChainCall` and is not unwrapped: not reproduced as a row (not in the task's grid); a loud Lean type mismatch if reached.
- Next: reviewer re-runs the acceptance from a clean checkout of the branch; R4 generators expected byte-identical.
