---
id: T-BLT-31
title: "Select the call form on the payload of an option receiver, so `o?.a.includes(x)`, `o?.a.find(f)`, `o?.s.split(\",\")`, `o?.st.has(k)` and `xs?.map(f)` are `libCall`s with rows, not opaque externals, and the chain-versus-member result is decided once"
phase: BLT
lane: front
status: done
owner: wf3-impl-T-BLT-31
claimed_at: 2026-11-29T13:27:09Z
size: M
priority: normal
depends_on: [T-BLT-12, T-BLT-14, T-BLT-15, T-BLT-24, T-BLT-25, T-BLT-29, T-FLOW-16, T-FLOW-17, T-FLOW-21, T-CHK-13, T-CHK-25, T-OUT-08, T-PIPE-07]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/at-call.test.ts"
  - "packages/translate/test/nonnull-in-chain.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/fixtures/optional-chain-calls/**"
  - "packages/tsir/test/option-receiver-forms.test.ts"
  - "packages/front/test/optional-chain-forms.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.38]
fulfils: []
relates: [T-BLT-03, T-BLT-06, T-BLT-07, T-BLT-10, T-BLT-12, T-BLT-14, T-BLT-15, T-FLOW-06, T-FLOW-17]
---

# T-BLT-31 — Select the call form on the payload of an option receiver

> **Filed 2026-10-08 under PROTOCOL §6 step 5 / §6.5** from the T-BLT-12 implementer's and reviewer's "Open" item 1 (merged on `main` @ 7b41ee7e; handoff in `.tasks/epics/BLT/tasks/T-BLT-12-optional-chain-method-calls.md`; `[claude-gapfiller2]`). **Checked first:** `rg -n "selectForm|parameterTypes|optionalResult|option receiver|payload of an option" .tasks/epics/*/tasks/*.md .plan/phases` finds T-BLT-03/06/07/12 (done), T-BLT-14/15 (the `.at` row and the nested option on the translator side), T-FLOW-06 (done, the flow facts), T-FLOW-17 (a call on an option-typed *callee*, not receiver). No open task makes the *front* select a form for a member call whose receiver is an option. Not folded into T-BLT-12 (merged) because that task is the translator half and was reviewed and approved as such; this is the front/catalogue half it named.

## Goal
A member call that is part of an optional chain (`o?.a.includes(x)`, `o?.a.find(f)`, `o?.s.split(",")`, `o?.st.has(k)`, `o?.m.get(k)`, `xs?.map(f)`, `o.a?.slice(1)`) is recorded by the front as a `libCall` with the form its row selects **on the payload of the option receiver**, not as an opaque `extCall`. The callbacks and value arguments of the call are typed from the payload (so exactness and the flow sites see them), and the **chain-versus-member result** (the row's own result `U` versus the chain's `U | undefined`) is decided in one place in `@ts-lean/tsir/builtins`, so a member whose own result is an option (`reduce` with an option accumulator, `find` over `(T | undefined)[]`) is flattened, never wrapped into `Option (Option _)`. The `FORMED` second pass of `optional-chain-calls.test.ts` (which re-types the extractor's `extCall`s into `libCall`s) is replaced by the extractor's own module.

## Why
- `selectForm` is called by `lowerCall` (`packages/front/src/lower/expr.ts`, the `selectForm(row, { receiver: receiver.type, ... })` call) with the receiver's type. For `o?.a.includes(x)` that type is `option(array)`, and every `accepts` in `packages/tsir/src/builtins/forms.ts` tests `call.receiver.k` (`array`, `tuple`, `set`, `str`), so the call is `unmodelled` and becomes an opaque `extCall`. T-BLT-12 lowers those calls correctly, but only as externals: no `FACADE` row (argument layouts, `slice`'s absent end, a set's key kind, `find`'s flatten) runs on a real chain, and the `libCall` branch of `emitOptionalChainCall` is reachable only from a foreign `tsir/0.3` document (the T-BLT-12 reviewer's finding). The external is a model-less constant for Lean (`#eval` does not reduce it); the row is an evaluated call.
- `parameterTypes` in `packages/tsir/src/builtins/flow-facts.ts` returns every argument untyped (`receiverParts(owner, self)` is `undefined` for an `option` self), so a callback handed to a call on an option receiver has no flow site: exactness is blind to what that callback receives (T-FLOW-06's contract is "typed from the receiver"). Its `"accumulator"` / `"result"` sources also read `call.type`, which on a chain is the chain's type `U | undefined`, not the member's `U`.
- The chain type collapses. A chain records `U | undefined`; when the member's own result `U` is itself an option (`o?.a.reduce<number | undefined>(f, undefined)`: member `number | undefined`, chain `number | undefined`), the type does not say whether `none` is the member's or the chain's. JavaScript cannot tell them apart either (one `undefined`), so the right Lean is one `Option` (flatten). T-BLT-12 settles it with a per-row flag (`FacadeRow.optionalResult`, only the two `Array.find` rows), which is correct for those rows and wrong for any other row whose result depends on its argument types: an option accumulator would be wrapped into `Option (Option _)`, a loud Lean type error today (the reviewer, Open 1). Selecting forms on the payload makes that reachable from the extractor, so the rule must be a function of the row and the types, decided once.
- The reviewer kept a broader set of Node-vs-Lean probe rows (ternary, `&&`/`||`, lambda, nested argument, `.length`, name collisions, loops, statements) only in a session scratchpad. They are the regression guard for exactly this change and are copied below as required committed rows.

## Findings addressed
- C03.38: closed (the front half of C03.14).

## Decision
- **D-03 (the rows decide how a built-in lowers).** The form is selected once, in the front, from the row and the lowered types (D-03 §3 "Decide once"); the translator reads the recorded form. The payload of an option receiver is the receiver for the purpose of the row.
- **No schema change (D-10 §5).** `tsir/0.3` stays; a second schema change needs a superseding decision (BLT README "Risks"). So the node keeps its shape: `receiver` is the chain expression (type `P | undefined`), `type` is the expression's (chain) type. The member's own result is **derived from the row and the types by one function in `@ts-lean/tsir/builtins`** (name it `memberResultOf`; the shape: given the builtin, the payload receiver type, the argument types and the call's recorded type, return the row's own result type), read by `parameterTypes` (accumulator/result sources), by `FormCall.result` in the front, and by the translator in place of `optionalResult`. It is NOT "strip `undefined` off the chain type" (that is the collapse above). Rows whose result is an option for every instantiation (`find`, `findLast`, `at`, `pop`, `shift`, `Map#get`) say so on the row; a row whose result is a function of its arguments (`reduce`/`reduceRight`: the seed's type) reads them; every other row's result is the non-option the chain wraps. If the implementer finds this cannot be done without a TSIR field, stop under PROTOCOL §10 (a superseding decision and a separate `tsir/0.4`); do not add one here.
- **Which calls unwrap.** The receiver is unwrapped for selection when the call is part of an optional chain: the checker flags the call node (`NodeFlags.OptionalChain`), which covers `o?.a.f(x)` (receiver is a chain), `o.a?.f(x)` and `xs?.f(x)` (the `?.` guards the member access of an option-typed receiver). A receiver whose type is an option for any other reason (a hand-built TSIR, a `!`-less read that the checker already narrowed) is NOT unwrapped: `selectForm` keeps rejecting it, and the call stays an opaque external.
- **The three refusals T-BLT-12 left stay** (`TSL-E500`: a tuple chain receiver, both node kinds; a chain whose recorded result is neither an option nor `undefined`/`void`/`null`): they are listed in spec 008 by T-BLT-33, not changed here.

## Read first
- `packages/front/src/lower/expr.ts`: `lowerCall` (the `receiver` lowering and the `selectForm` call, `callShapeFacts`), `lowerOpaqueCall`, how a chain's `field` node records `optionalChain`.
- `packages/tsir/src/builtins/forms.ts`: `FormCall`, `selectForm`, every `accepts` that reads `call.receiver`; `deriveLibCallForm` (the checker-free derivation shared with the `tsir/0.2` migration: it must agree with the front on a payload receiver, `packages/tsir/test/form-migration.test.ts`).
- `packages/tsir/src/builtins/flow-facts.ts`: `parameterTypes`, `receiverParts`.
- `packages/translate/src/expr.ts`: `emitOptionalChainCall`, `chainPayload`, the `libCall` and `extCall` cases that use it; `packages/translate/src/facade.ts`: `FacadeRow.optionalResult`, `facadeMonadic`.
- `packages/translate/test/optional-chain-calls.test.ts`: `FORMED`, `FORMS`, the "review pins" block, `standIn`.
- T-BLT-12's handoff (the shapes, the 75 reviewer probes, mutants), T-BLT-10's `lengthRowOf`, T-BLT-15 (a nested option on a plain receiver is its).

## Deliverables
1. **`memberResultOf`** in `@ts-lean/tsir/builtins` (the file that owns the row's result relation, `catalogue.ts` or `forms.ts`), the single place that says whether a row's own result is an option for the instantiation. `FacadeRow.optionalResult` is deleted; `emitOptionalChainCall` asks `memberResultOf` (wrap when the member result is not an option, flatten when it is). `rg -n "optionalResult" packages` has no match afterwards.
2. **`selectForm` on the payload.** In `lowerCall`, when the call is an optional-chain call and the receiver's type is an `option`, the receiver type passed to `selectForm` is the payload (`some`) and `FormCall.result` is the member's result (`memberResultOf`), not the chain's. `deriveLibCallForm` unwraps the same way, so `form-migration.test.ts` keeps agreeing with the front.
3. **`parameterTypes` on the payload.** An option `self` of an optional-chain call is replaced by its payload for `receiverParts`; the `"accumulator"` / `"result"` sources use `memberResultOf`. Callbacks and value arguments get their flow sites.
4. **The translator** keeps `emitOptionalChainCall` as the one place that plumbs a chain (T-BLT-12) and reads the recorded form's row on the payload; the `extCall` branch stays for the shapes no form accepts.
5. **The required rows below**, committed as `packages/translate/test/fixtures/optional-chain-calls/broad.ts` and rows in `optional-chain-calls.test.ts`, run on the extractor's own module (no re-typing); the old `FORMED` second pass is deleted (it was the stand-in for this task) and its "review pins" cases are kept, now on real `libCall`s.
6. **`packages/front/test/optional-chain-forms.test.ts`** and **`packages/tsir/test/option-receiver-forms.test.ts`** (see Tests).
7. **Corpus effect.** Expected byte-identical (no corpus module calls a member through an optional chain); if `fixtures/golden/tsir/**` or `lean/TsLeanCorpus/**` move, list them in `touches` (a PROTOCOL §6.3 amendment), justify each change in the handoff, and regenerate with the generators in order (TSIR goldens, Lean corpus, digest).

## Interface
```ts
// @ts-lean/tsir/builtins (names indicative; the signature is what matters)
export function memberResultOf(
  builtin: { ref: BuiltinRef; row: BuiltinRow },
  payloadReceiver: TsirType | null,   // the receiver with a chain's option removed, or the plain receiver
  argTypes: readonly TsirType[],
  callType: TsirType,                 // the recorded type of the call (the chain's, when it is a chain call)
): TsirType                           // the row's own result: an option iff the member can return undefined
// Invariants:
//  - for a call that is not a chain, memberResultOf(...) equals callType (no behaviour change)
//  - for a chain call, callType is `option(memberResultOf(...))` or `memberResultOf(...)` when that is already an option
//  - the translator wraps iff memberResultOf is not an option; it flattens iff it is
```

## Instructions
1. Reproduce on `main`: the `.tmp` extractor run of `o?.a.includes(x)`, `o?.a.find(f)`, `o?.s.split(",")`, `o?.st.has(k)` records `extCall`s (`rg`/print the node kinds); record the table. Write the front, tsir and translate tests first; they fail (control).
2. Land deliverable 1 with the `find` rows ported (behaviour-preserving, `facade.test.ts` pins updated), then 2 and 3, then flip the translate tests (5).
3. Run `pnpm exec vitest run packages/tsir packages/front packages/translate`, the five `gen-*.mjs --check` generators, DRT `pr` (0 divergences), the qadi census `cmp` against a clean main worktree back to back (the extraction output moves: record each moved module and why), then `pnpm check` once.

## Required committed rows (the T-BLT-12 reviewer's probes, previously only in a scratchpad)
`broad.ts` (all of it extracts and translates `emitted` on `main`; verified 2026-10-08). `A = { a: number[] }`, `OA = { a: (number | undefined)[] }`, `S = { s: string }`, `M = { m: Map<string, number | undefined> }`, `A3 = { a?: { b?: { c: number[] } } }`, `AS = { a: { b?: { c: string } } }`. Every row is run in Node and in Lean (`#guard`), values computed fresh; `lean: "error"` means Lean must NOT be `.ok` (the model fails where Node does not).

```ts
export function argFault(o: A | undefined, x: number): number | undefined { return o?.a.indexOf(x + 0.5) }
export function argIdx(o: A | undefined, ys: number[], n: number): number | undefined { return o?.a.indexOf(ys[n]!) }
export function three(o: A3 | undefined, x: number): boolean | undefined { return o?.a?.b?.c.includes(x) }
export function mixed(o: AS | undefined): string | undefined { return o?.a.b?.c.toUpperCase() }
export function nullRecv(o: A | null, x: number): boolean | undefined { return o?.a.includes(x) }
export function capture(o: A | undefined, k: number): number[] | undefined { return o?.a.map((x) => x + k) }
export function cbFault(o: A | undefined): number[] | undefined { return o?.a.map((x) => x + 0.5) }
export function eachUnit(o: A | undefined, k: number): void { o?.a.forEach((x) => { x + k }) }
export function eachVal(o: A | undefined): void | undefined { return o?.a.forEach((x) => x + 1) }
export function lookupOpt(o: M | undefined, k: string): number | undefined { return o?.m.get(k) }
export function findNonPred(o: OA | undefined): number | undefined { return o?.a.find((x) => x !== undefined && x > 3) }
export function coalesce(o: A | undefined, x: number): number { return o?.a.indexOf(x) ?? -1 }
export function cond(o: A | undefined, x: number): string { if (o?.a.includes(x)) return "yes"; return "no" }
export function tern(o: A | undefined, c: boolean, x: number): number | undefined { return c ? o?.a.indexOf(x + 0.5) : 0 }
export function andShort(o: A | undefined, c: boolean, x: number): boolean { return c && (o?.a.includes(x + 0.5) ?? false) }
export function orShort(o: A | undefined, c: boolean, x: number): boolean { return c || (o?.a.includes(x + 0.5) ?? false) }
export function inLambda(os: (A | undefined)[], x: number): (number | undefined)[] { return os.map((o) => o?.a.indexOf(x)) }
export function inLambdaFault(os: (A | undefined)[], x: number): (number | undefined)[] { return os.map((o) => o?.a.indexOf(x + 0.5)) }
export function viaIdx(os: A[], i: number): boolean | undefined { return os[i]?.a.includes(1) }
export function getO(o: A | undefined): A | undefined { return o }
export function viaFn(o: A | undefined, x: number): boolean | undefined { return getO(o)?.a.includes(x) }
export function stmt(o: A | undefined, x: number): number { const r = o?.a.indexOf(x); if (r === undefined) return -2; return r }
export function chain2(o: A | undefined): number | undefined { return o?.a.map((x) => x + 1).indexOf(3) }
export function bang(o: A | undefined, x: number): number { return o?.a.indexOf(x)! }
export function two(o: A | undefined, p: A | undefined, x: number, y: number): boolean | undefined { const r = o?.a.includes(x); const s = p?.a.includes(y + 0.5); return r && s }
export function nestedArg(o: A | undefined, p: A | undefined, x: number): number | undefined { return o?.a.indexOf(p?.a.indexOf(x + 0.5) ?? 0) }
export function lenOf(o: S | undefined, n: number): number | undefined { return o?.s.repeat(n).length }
export function collide(o: A | undefined, v_1: number, res_2: number, chain_1: number): number | undefined { return o?.a.indexOf(v_1 + res_2 + chain_1) }
export function loopy(os: (A | undefined)[], x: number): number { let n = 0; for (const o of os) { if (o?.a.includes(x)) n = n + 1 } return n }
export function strs(o: S | undefined): string | undefined { return o?.s.toUpperCase().toLowerCase() }
// new in this task: the chain-versus-member result
export function reduceOpt(o: A | undefined): number | undefined { return o?.a.reduce<number | undefined>((acc, x) => (acc === undefined ? x : acc + x), undefined) }
export function findOpt(o: OA | undefined): number | undefined { return o?.a.find((x) => x === undefined) }
// new in this task: the direct optional-call spellings
export function viaMember(o: { a?: number[] }, x: number): boolean | undefined { return o.a?.includes(x) }
export function viaParam(xs: number[] | undefined, k: number): number[] | undefined { return xs?.map((x) => x + k) }
export function setHas(o: { st: Set<string> } | undefined, k: string): boolean | undefined { return o?.st.has(k) }
export function splitIt(o: S | undefined): string[] | undefined { return o?.s.split(",") }
```

Rows (input vectors; `A1 = {a:[1,2,3]}`; Node values from the 2026-10-08 reviewer run in parentheses):
- `argFault`: `(undefined,1)` (undefined; the argument `x + 0.5` is NOT evaluated); `(A1,1)` lean error (Node `-1`).
- `argIdx`: `(undefined,[1],5)` (undefined); `(A1,[1,2],1)` (1); `(A1,[1,2],5)` lean error (Node `-1`; the `!` is an `assumeCast`, a model failure on a miss).
- `three`: `undefined`, `{}`, `{a:{}}` (all undefined), `{a:{b:{c:[1]}}}` with `1` (true) and `2` (false).
- `mixed`: `undefined`, `{a:{}}` (undefined), `{a:{b:{c:"x"}}}` ("X"). `nullRecv`: `(null,1)` (undefined), `(A1,1)` (true), `(A1,9)` (false).
- `capture`: `(undefined,1)` (undefined), `(A1,10)` ([11,12,13]). `cbFault`: `undefined` (undefined), `{a:[]}` ([]), `A1` lean error.
- `eachUnit`: `(undefined,1)`, `(A1,1)` (both unit/undefined). `eachVal`: `undefined`, `A1` (both undefined).
- `lookupOpt`: `(undefined,"k")`, `({m: Map{}},"k")`, `({m: Map{k:undefined}},"k")` (undefined), `({m: Map{k:3}},"k")` (3), `({m: Map{k:3}},"z")` (undefined).
- `findNonPred`: `undefined` (undefined), `{a:[undefined,1,5,9]}` (5), `{a:[undefined]}` (undefined).
- `coalesce`: `(undefined,1)` (-1), `(A1,2)` (1), `(A1,9)` (-1). `cond`: `(undefined,1)` ("no"), `(A1,1)` ("yes"), `(A1,9)` ("no").
- `tern`: `(undefined,true,1)` (undefined), `(A1,false,1)` (0), `(A1,true,1)` lean error (Node `-1`).
- `andShort`: `(undefined,true,1)` (false), `(A1,false,1)` (false), `(A1,true,1)` lean error (Node false). `orShort`: `(undefined,true,1)` (true), `(A1,true,1)` (true), `(undefined,false,1)` (false), `(A1,false,1)` lean error (Node false).
- `inLambda`: `([undefined,A1,{a:[]}],2)` ([undefined,1,-1]). `inLambdaFault`: `([undefined,undefined],2)` ([undefined,undefined]), `([undefined,A1],2)` lean error.
- `viaIdx`: `([A1],0)` (true), `([A1],3)` (undefined). `viaFn`: `(undefined,1)` (undefined), `(A1,1)` (true).
- `stmt`: `(undefined,1)` (-2), `(A1,2)` (1), `(A1,9)` (-1). `chain2`: `undefined` (undefined), `{a:[1,2]}` (1), `{a:[1]}` (-1). `bang`: `(A1,2)` (1) and the `none`/miss row asserted as a Lean model failure (Node would throw a TypeError: see T-BLT-33).
- `two`: `(undefined,undefined,1,1)` (undefined), `(A1,undefined,1,1)` (undefined), `(undefined,A1,1,1)` lean error (the `s` statement is evaluated before `&&`).
- `nestedArg`: `(undefined,undefined,1)`, `(undefined,A1,1)` (both undefined: the inner argument is not evaluated when the outer chain is absent), `(A1,undefined,1)` (-1), `(A1,A1,1)` lean error.
- `lenOf`: `(undefined,-1)` (undefined), `({s:"ab"},2)` (4), `({s:"ab"},-1)` Node throws, Lean error. `collide`: `(undefined,1,2,3)` (undefined), `({a:[6]},1,2,3)` (0).
- `loopy`: `([undefined,A1,A1,{a:[]}],2)` (2). `strs`: `undefined`, `{s:"aBc"}` ("abc").
- `reduceOpt`: `undefined` (undefined), `{a:[]}` (undefined: the member's own `undefined`), `{a:[1,2,3]}` (6). `findOpt`: `undefined`, `{a:[1]}`, `{a:[undefined]}` (all undefined). Neither is `Option (Option _)` in the emitted Lean (`rg -n "Option \(Option" ` on the emitted module has no match).
- `viaMember`: `({},1)` (undefined), `({a:[1]},1)` (true), `({a:[1]},2)` (false). `viaParam`: `(undefined,1)`, `([1,2],10)` ([11,12]). `setHas`: `(undefined,"a")`, `({st:Set{"a"}},"a")` (true), `({st:Set{"a"}},"b")` (false). `splitIt`: `undefined`, `{s:"a,b"}` (["a","b"]).

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/front/test/optional-chain-forms.test.ts`: the extractor records a `libCall` (form id per call, asserted by name) for every spelling in Goal on a real fixture, an `extCall` for a call no form accepts on the payload (a non-ES receiver, `thisArg`), the recorded `receiver` is the chain (type `P | undefined`) and `type` the chain type; a call that is not part of an optional chain is unchanged (byte-identical TSIR).
  - `packages/tsir/test/option-receiver-forms.test.ts`: `selectForm` / `deriveLibCallForm` agree on a payload receiver; `memberResultOf` over every row class (option-always: `find`, `at`, `pop`, `shift`, `Map#get`; argument-dependent: `reduce` with a seed of `number`, of `number | undefined`; plain non-option rows); `parameterTypes` types a callback of `o?.a.map(f)` from the element and a `reduce` callback's accumulator from the member result, not the chain's.
  - The required rows above in `optional-chain-calls.test.ts` on the extractor's own module, plus a control test whose contradicting guard is rejected.
- **Deleted (waste once the interface tests exist):** the `FORMED` second pass of `optional-chain-calls.test.ts` and its `FORMS` re-typing table (the stand-in for this task); `FacadeRow.optionalResult` and its `facade.test.ts` pin (replaced by the `memberResultOf` pin).
- **Kept unchanged (regression guards):** the "review pins" cases of `optional-chain-calls.test.ts`, `optional-length.test.ts`, `index-semantics.test.ts`, `nested-option.test.ts` (T-BLT-15), `form-migration.test.ts`, the Node-vs-Lean suites, goldens, corpus.

## Acceptance criteria
- [x] `pnpm exec vitest run packages/front/test/optional-chain-forms.test.ts packages/tsir/test/option-receiver-forms.test.ts packages/translate/test/optional-chain-calls.test.ts` exits 0; on `main` the first two fail and the third records `extCall`s for the extractor's module (control recorded in the handoff).
- [x] Every row above agrees with Node (`#guard`), including the `lean: "error"` rows; `reduceOpt` and `findOpt` elaborate with no nested option; `rg -n "optionalResult" packages` → no match.
- [x] Mutation probes, each recorded KILLED or SURVIVED with the killing test (a survivor needs a reason or a new row): (M1) `selectForm` receives the option, not the payload → KILLED by `optional-chain-forms.test.ts`; (M2) unwrap applied to an option receiver that is not part of an optional chain → KILLED by the unchanged-TSIR row; (M3) `memberResultOf` strips `undefined` off the chain type instead of using the row → KILLED by `reduceOpt` (member `number | undefined`); (M4) the `find` rows lose their option-always property → KILLED by `found` / `findOpt`; (M5) a `reduce` seed of type `number` classed option → KILLED by the `reduceOpt` vs a `number` seed row (wrap expected); (M6) `parameterTypes` keeps every argument untyped for an option receiver → KILLED by `option-receiver-forms.test.ts`; (M7) `parameterTypes` types the accumulator from the chain type → KILLED by the accumulator row; (M8) `deriveLibCallForm` does not unwrap → KILLED by `form-migration.test.ts` (extended with a chain) ; (M9) `FormCall.result` is the chain type → KILLED by the `Set.has` / `split` rows or a form that reads `result`; (M10) the argument bindings moved before the option test (T-BLT-12's M1) → KILLED by `argFault`/`tern`/`andShort`/`nestedArg`.
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `gen-lean-grids.mjs --check`, `gen-lean-tokens.mjs --check` exit 0, or each change is listed in `touches` and justified (D-11); DRT `pr` 0 divergences.
- [x] The qadi census `cmp` against a clean `main` worktree, back to back: identical, or every moved module is listed with its new `libCall` form in the handoff.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not strip `undefined` to find the member result.** `U | undefined` with `U` an option is the collapse that makes a type-only rule wrong; the rule is row plus types (Decision).
- **A foreign `tsir/0.3` document may already carry a `libCall` with an option receiver** (`validateLibCall` accepts it); keep accepting it, and keep the translator's handling of an `extCall` receiver that the front could not select.
- **Evaluation order is T-BLT-12's, not new.** Receiver bindings, then the option test, then the argument bindings and the row inside the `some` branch; do not touch `emitOptionalChainCall`'s shape except for the wrap/flatten decision.
- **The census moves for a real reason.** Each module whose `extCall` becomes a `libCall` changes its TSIR (and `module.externals`); list them, do not hide them.
- **`Array.find` over `(T | undefined)[]` on a plain receiver already yields `Option (Option T)`** (T-BLT-15's), independent of this task.

## Out of scope
- The translator's chain plumbing (T-BLT-12, done) and the nested option on a plain receiver (T-BLT-15).
- Optional call syntax on a callee (`f?.(x)`, T-FLOW-17).
- The doc sentence for the in-chain `!` and the spec 008 E500 triggers (T-BLT-33).
- A TSIR field for the member result (a superseding decision and `tsir/0.4`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T00:00Z · wf3-impl-T-BLT-31 · in-progress (paused: implementer context budget exhausted; NOT yet review)
- Did: deliverables 1-6. `ownResultOf` + `memberResultOf` in `packages/tsir/src/builtins/forms.ts` (row table `OWN_RESULT`: find/findLast/at/pop/shift/String#at/Map#get/WeakMap#get option-always; reduce/reduceRight `seed` = the callback's accumulator PARAMETER, else the seed's type; every other row = the chain's payload). `FacadeRow.optionalResult` deleted; the translator's libCall chain branch wraps iff `memberResultOf` is no option (and a `void` chain is `unit`, as the extCall branch already was). `lowerCall` judges an optional-chain call (`isOptionalChainCall`: a `?.` on the callee's left spine, no parentheses; syntactic decode of the OptionalChain flag, since `lower/expr.ts` may not read flag enums: front hygiene) on the payload via `formCallOf`. `deriveLibCallForm` unwraps an option receiver the same way. `parameterTypes` replaces an option self by its payload and reads accumulator/result from `memberResultOf`. `broad.ts` (all required rows + `reduceNum`) and `forms.ts` fixtures; the `FORMED`/`FORMS`/`withForms` re-typing pass deleted from `optional-chain-calls.test.ts`, its formed test now asserts the extractor's own libCalls.
- Repro on main (Instructions 1): the extractor's kinds for `broad.ts` were all `extCall` (T-BLT-12 handoff; the M1 mutant below restores main's selection and fails 7/9 front rows). On the branch every call that has a form is a libCall; externals remain only for members with no form on any receiver: `forEach`, `Map#get`, `repeat`, `toUpperCase`, `toLowerCase`.
- Acceptance:
  - `pnpm exec vitest run packages/front/test/optional-chain-forms.test.ts packages/tsir/test/option-receiver-forms.test.ts packages/translate/test/optional-chain-calls.test.ts packages/translate/test/facade.test.ts` → exit 0 (9 + 18 + 12 + 36 passed). Control: the libCall control guard (`reduceOpt` contradicted) is rejected (status != 0); on main the two new files cannot import `memberResultOf`/do not exist.
  - Every broad row (101 vectors, Node values computed fresh, `lean: "error"` rows included) passes `#guard`; every broad function is `emitted`; `Option (Option` absent from the emitted module; `rg -n "optionalResult" packages` → exit 1 (no match).
  - Mutations (`.tmp/mut.sh`, restore after each): M1 KILLED (front 7 failed); M2 SURVIVED: equivalent for valid TS (a member call on an option-typed receiver outside an optional chain is a checker error, and `extractTypeValid` refuses such projects; a hand-built TSIR has no front); M3 KILLED (tsir + the Lean broad row); M4 (`Array#find` loses option-always) KILLED (5 failed: facade pin, tsir, Lean); M5 (seed `number` classed option) KILLED (3 failed); M6 KILLED (2 failed); M7 KILLED (1 failed); M8 (derive does not unwrap) KILLED (6 failed, in `option-receiver-forms.test.ts`, not `form-migration.test.ts`, which is outside touches); M9 (`FormCall.result` = chain type) SURVIVED: equivalent today, no instance form's `accepts` reads `call.result` (only the Map/Set constructors, never chain calls); M10 (argument bindings before the option test) KILLED by the broad Lean rows.
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (2 tracker-stale warnings, by design on a branch).
  - Generators `--check`: gen-tsir-goldens 0, gen-corpus-lean 0, gen-loop-examples 0, gen-lean-grids 0, gen-lean-tokens 0 (corpus byte-identical, as Deliverable 7 expected).
  - `pnpm exec vitest run packages/tsir packages/front packages/translate` → 8404 passed, 2 failed: `oracle.test.ts` "no request that Node diverged on … (T-TRK-03)" (known, T-TRK-36; load 18.6) and `at-call.test.ts` (fixed, below; re-run alone 8/8 passed).
  - `git diff --stat main...HEAD`: only touches paths (after the amendment below); no tracker edits.
- Deviations: (1) touches amended (PROTOCOL §6.3): `packages/translate/test/at-call.test.ts`: its extractor test asserted the `.at` call on a chain was an external; the front now records `Array.at` (the intended effect), so the regex reads `TsLean.Array.atIndex v_N`. Its `withForms` pass is now a no-op for the chain module and could be deleted by a follow-up. check-plan reports no V8/V9 overlap. (2) `memberResultOf` keeps the interface's signature (plus an optional resolver); callers pass the call type unchanged for a non-chain call rather than the function detecting one. (3) The reduce accumulator is the callback's first parameter, not its result (`(acc, x) => acc === undefined ? x : acc + x` returns `number`): the first version read the result and `reduceOpt` was refused TSL-E512.
- Open (NOT done, why the task is not yet `review`): DRT `pr` (0 divergences), the qadi census `cmp` against a clean main worktree, and `pnpm check`. A resuming implementer runs these three, ticks the last boxes, and sets `review`.

### 2026-11-29T18:20Z · wf3-impl-T-BLT-31 (continued by wf4-impl-T-BLT-31) · in-progress → review
- Hand-over: the first implementer session (wf3-impl-T-BLT-31) ran out of context after deliverables 1-6 (93b616d1); this session (wf4-impl-T-BLT-31) continued as that implementer, keeps `owner: wf3-impl-T-BLT-31`, and ran the three open acceptance items. No reviewer findings were open.
- Did: rebased onto `main` 413e729d (99 commits since the old base; no textual conflict). One semantic conflict: `packages/translate/test/nonnull-in-chain.test.ts` (T-BLT-33, merged meanwhile) pinned `o?.a.find(f)!.toFixed()`'s `find` as the external `ext_es_Array_prototype_find_*`; the front now selects the `Array.find` row on the payload (this task's intended effect), so its regex reads `TsLean.Array.findM`. The rest of that pin (two chain matches, the `-- assumeCast a:nonNull` marker between them, no `getDM`/`failModel`) is unchanged and spec 016's sentence stays true. Touches amended (PROTOCOL §6.3): `packages/translate/test/nonnull-in-chain.test.ts`; its owner T-BLT-33 is `done`, no open task lists it, `check-plan` reports no V8/V9/V10.
- Acceptance (all on the rebased branch, HEAD 63b796f8 before this commit):
  - `pnpm exec vitest run packages/front/test/optional-chain-forms.test.ts packages/tsir/test/option-receiver-forms.test.ts packages/translate/test/optional-chain-calls.test.ts packages/translate/test/facade.test.ts packages/translate/test/at-call.test.ts packages/tsir/test/form-migration.test.ts packages/translate/test/nonnull-in-chain.test.ts` → first run 1 failed (the nonnull-in-chain pin above), after the fix exit 0 (nonnull-in-chain 8/8; the other six files 111 passed).
  - `rg -n "optionalResult" packages` → exit 1 (no match).
  - Generators `--check`: gen-tsir-goldens 0 (49 byte-identical), gen-corpus-lean 0 (132 byte-identical), gen-loop-examples 0, gen-lean-grids 0, gen-lean-tokens 0. Corpus byte-identical (Deliverable 7), so no regenerated artifact moves and the digest is untouched.
  - DRT `pr`: `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out .tmp/drt-pr` → exit 0, `drt: PASS (seed 1592606800)`, 88 functions, 17003 cases, agree 14991, outside the model 2012, divergences 0, flaky 0, harness 0; `pr.json` cmp-identical to the tracked `.reports/tsl/drt/pr.json`.
  - qadi census: `node --experimental-strip-types scripts/tsl-census.mjs` on the branch, then in a clean detached worktree of `main` 413e729d (`git worktree add --detach ../tsl-census-main-BLT31 main`, removed afterwards), back to back, same `../qadi` HEAD a3ac039a on both runs: both exit 0, `cmp` of the two `qadi.json` exit 0 (IDENTICAL; no moved module). Both differ from the tracked `.reports/tsl/census/qadi.json` by the known live-qadi drift (T-TRK-16/T-TRK-29); restored with `git checkout` in both trees, not committed.
  - `pnpm check` (detached, `.tmp/full-check.log`, load 10.6 at start, peak ~90): exit 0, `run-check: all steps passed`; vitest 311 files, 10610 tests, the only failures the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (a fourth match is the self-test control line); steps 10-plan-lint, 14-determinism, 53-loop-examples, 72-tsir-goldens, 74-corpus-lean, 77-regeneration, 80-lake-oracle, 80-drt-pr, 83-builtin-ids, 90-report-claims all ok. The oracle.test.ts T-TRK-03 timing test passed (T-TRK-36). baseline-only: yes.
  - Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → 0 (524 tasks valid, 2 tracker-stale warnings, by design on a branch).
  - `git diff --stat main...HEAD`: 15 files, all in touches (after the amendment); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing.
- Deviations: the touches amendment above (in addition to the earlier `at-call.test.ts` one). M2 and M9 remain recorded SURVIVED as equivalent (previous entry).
- Open: none. / Next: reviewer; `at-call.test.ts`'s `withForms` pass is a no-op for the chain module and could be deleted by a follow-up.

### 2026-11-29T20:30Z · wf4-rev-T-BLT-31 · review → done
- Reviewer: wf4-rev-T-BLT-31 (not the implementer). Branch HEAD e87b5ba6 before this commit; merge base = `main` 413e729d, so no rebase was needed. R4: the task lists no regenerated artifact and the generators report byte-identity, so nothing was regenerated and the digest is untouched.
- §9.1 diff: 15 files, all in `touches`. The two touches amendments (`at-call.test.ts`, `nonnull-in-chain.test.ts`) are justified. Each pin expected an external for a chain call the front now selects a row for (`Array.at`, `Array.find`), which is this task's intended effect. The rest of each pin is unchanged. `check-plan` reports no V8/V9/V10 conflict. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Decision followed: no TSIR field, `memberResultOf` in `@ts-lean/tsir/builtins` (forms.ts), unwrap only for an optional-chain call (`isOptionalChainCall`). `FacadeRow.optionalResult` deleted, `FORMED`/`FORMS` deleted, review pins kept. The libCall chain branch now accepts a nil-typed chain (`unit`), as spec 008's E500 wording ("neither an option nor `undefined`/`void`/`null`") already states. The implementer read the accumulator from the callback's first parameter instead of the seed. I accept this deviation: the seed `undefined` of `reduceOpt` has type `undef`, not the accumulator's type. Reviewer probe: `reduce((acc: number | undefined, x) => (acc ?? 0) + x, 0)` on a chain, where the annotation is wider than TS's `U = number`. It flattens, the row runs over the `Option` accumulator (seed `some 0`), and Lean `#guard`s agree with Node: `[1,2,3]` → `some 6`, `[]` → `some 0`, absent → `none`. The same holds for `reduce<number>(…)`.
- §9.2 acceptance, re-run from the branch:
  - `pnpm exec vitest run packages/front/test/optional-chain-forms.test.ts packages/tsir/test/option-receiver-forms.test.ts packages/translate/test/optional-chain-calls.test.ts packages/translate/test/facade.test.ts packages/translate/test/at-call.test.ts packages/tsir/test/form-migration.test.ts packages/translate/test/nonnull-in-chain.test.ts` → exit 0, 7 files, 119 passed. Control: mutant R1 (main's selection on the option) fails 13 tests, including the front libCall rows and the libCall control guard.
  - `rg -n "optionalResult" packages` → exit 1 (no match).
  - Generators `--check`: gen-tsir-goldens 0 (49 byte-identical), gen-corpus-lean 0 (132 byte-identical), gen-loop-examples 0, gen-lean-grids 0 (4015 guards up to date), gen-lean-tokens 0.
  - DRT `pr`: check-step 80-drt-pr of the full run below → ok, 88 functions, 17003 cases, agree 14991, outside the model 2012, divergences 0, flaky 0, harness 0.
  - qadi census: `node --experimental-strip-types scripts/tsl-census.mjs` on the branch, then in a clean detached worktree of `main` 413e729d, back to back. Both used the same `../qadi` HEAD a3ac039a and both exited 0. `cmp` of the two `qadi.json` → 0, identical, so no module moved. The tracked file was restored in both trees and the census worktree removed.
- §9.3 reviewer mutations (each restored; the 7 files above):
  - KILLED: R1 never unwrap (13 failed); R3 `isOptionalChainCall` does not walk through a call link (1, the libCall pin); R5 `memberResultOf` strips `undefined` for every row (13); R6 the seed case ignores the callback parameter (3, including the Lean broad rows); R7 the translator always wraps (4, Lean); R8 flow facts read the accumulator from the chain type (2); R9 flow facts keep the option self (3); R10 `deriveLibCallForm` does not unwrap (6); R12 `Array#reduce` dropped from `OWN_RESULT` (4); R13 `String#at` dropped (4).
  - SURVIVED: R2 (unwrap without the chain test). It is equivalent. Probe: a narrowed `if (xs !== undefined) xs.includes(1)` and `if (o.a) o.a.includes(1)` record a non-option receiver, so no type-valid program reaches it.
  - SURVIVED: R4 (no walk through `!` in the chain). It is a test gap only: a probe shows `o?.a!.includes(x)` is a libCall with the branch code, and the mutant would degrade it to the opaque external, which is not unsound.
  - SURVIVED: R11 (`unit` → `wrap` for a nil-typed libCall chain). It cannot be reached from the front, because no form returns `void`. Only hand-built TSIR reaches it.
  - The implementer's M2/M9 equivalence claims are confirmed: M2 as R2 above, and M9 because only the Map/Set constructor forms read `call.result`.
- §9.4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → 0 (524 tasks valid, 2 tracker-stale warnings, by design on a branch).
- §9.5 full gate, once on the final tree (detached, `.tmp/full-check.log`): exit 1.
  - vitest: 311 files, 10610 tests, 4 failed. Three of them are the KNOWN-FAILURE `evaluate-decision.differential` tests.
  - The fourth is `packages/cli/test/oracle-build.test.ts` › "processProgramOracleAsync (SIGTERM ignored …)": the fake lake's `lake env lean --version` returned `""`, the documented fake-lake load flake in a package this task does not touch.
  - §11.10 re-runs of that file alone: it failed 4 more times at load 26–27. It then passed 22/22 twice at load 14.0, passed with a different TMPDIR, and passed 2/2 on a clean `main` worktree.
  - Every other step passed, including 10-plan-lint, 14-determinism, 53-loop-examples, 72-tsir-goldens, 74-corpus-lean, 77-regeneration, 80-lake-oracle, 80-drt-pr, 83-builtin-ids and 90-report-claims.
  - baseline-only: yes. The only other failure is the known load flake, which was re-run alone and passed, as recorded above.
- Open (follow-ups, not blocking):
  - (1) pin `o?.a!.f(x)` as a libCall (R4);
  - (2) a hand-built test for a nil-typed libCall chain (R11);
  - (3) `at-call.test.ts`'s `withForms` pass is a no-op for the chain module (implementer's note);
  - (4) `form-migration.test.ts` was not extended with a chain, because it is outside `touches`: M8/R10 are killed in `option-receiver-forms.test.ts` instead.

### 2026-11-29T21:10Z · wf4-rev-T-BLT-31 · done (re-check after rebase onto moved main)
- `main` moved 413e729d → 56449ee2 after the first full run. The new commits are T-CHK-30, T-TRK-35 and plan claims. They touch `packages/front` (a comment in `types.ts` and a new test) and `packages/cli` tests, so §9 requires the full gate again because `front` is this task's package. Rebased with no conflict; nothing to regenerate (R4).
- `pnpm check` on the rebased tree (detached, `.tmp/full-check.log`, load 13 at start): exit 0, `run-check: all steps passed`.
  - vitest: 312 files, 10632 tests; the only failures are the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (ratchet OK: 0 unexpected failures). The oracle-build flake did not recur.
  - 80-drt-pr ok: 88 functions, 17003 cases, divergences 0.
  - `node scripts/check-plan.mjs` → 0.
  - baseline-only: yes.
