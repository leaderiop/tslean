---
id: T-BLT-10
title: "Lower `.length` under an optional chain through the built-in length rows"
phase: BLT
lane: translate
status: claimed
owner: impl-T-BLT-10
claimed_at: 2026-10-04T20:04Z
size: S
priority: normal
depends_on: [T-FLOW-04, T-OUT-01]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/optional-length.test.ts"
  - "packages/translate/test/fixtures/optional-length/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.13]
fulfils: []
relates: [T-BLT-07, T-CHK-10]
---

# T-BLT-10 — Lower `.length` under an optional chain through the built-in length rows

## Goal
`xs[0]?.length ?? 0` (with `xs: number[][]` or `string[]`) and the chain continuation `o?.a.length ?? 0` translate to Lean that elaborates and agrees with Node. The array and string `length` rows (`TsLean.Array.length`, `TsLean.JsString.length`, both returning `JsNum`) are used under `?.` exactly as they are on a plain receiver.

## Why
Found by the T-CHK-10 reviewer, unfiled. The failure is loud (a Lean build error, never a wrong value), hence priority `normal`. Verified on `main` @ 233ae44b with the `lean-probe` harness (`extractProgram` then `moduleText`, then `lean()`), fixture:

```ts
export function firstLen(xs: number[][]): number { return xs[0]?.length ?? 0 }
export function optLen(o: { readonly a: number[] } | undefined): number { return o?.a.length ?? 0 }
```

Extraction succeeds (`status: "extracted"`, no codes). The translator emits, for `firstLen`:

```lean
return (TsLean.Logic.nullish (_root_.Option.map (fun o => o.length) idx_1) (fun () => (TsLean.JsNum.int 0)))
```

and Lean rejects it:

```text
error: Type mismatch
  o.length
has type
  Nat
but is expected to have type
  JsNum
error: (kernel) declaration has metavariables '…Input.firstLen'
```

`o.length` is Lean's `List.length : Nat`; the built-in row returns `JsNum`. The sibling `string[]` case (`xs[0]?.length`) elaborates today, because `JsString.length` happens to be a structure-style projection that is already `JsNum`; do not rely on that (test it as a regression guard). The chain continuation `o?.a.length` fails differently:

```lean
return (TsLean.Logic.nullish (_root_.Option.map (fun o => o.a) o).length (fun () => (TsLean.JsNum.int 0)))
```
```text
error(lean.invalidField): Invalid field `length`: The environment does not contain `Option.length` …
  Option.map (fun o => ?m.7) o
```

Cause, in `packages/translate/src/expr.ts` (`case "field"`, about lines 685-704): the `expr.optionalChain` branch comes first and always emits the generic projection `(fun o => o.<name>)`, so the `length` rows (`expr.name === "length" && expr.obj.type.k === "array"` / `"str"|"lit"`) that follow are never reached under `?.`. A chain continuation (`o?.a.length`: a non-`?.` link whose receiver is an `option` that the checker accepted only because the chain short-circuits) reaches the plain-field path with an `Option` receiver and projects `length` off the `Option` itself.

## Findings addressed
- C03.13: both shapes fixed; the `length` rows are applied under `?.` and across chain continuations.

## Decision
- D-03 (the built-in rows are the one source of how a built-in lowers): `length` is a built-in member row; the optional-chain path must go through it instead of a generic projection. This task does not re-decide the catalogue; it fixes the one site that bypasses the rows today. T-BLT-07 later moves the whole `field` case behind `FACADE`; it keeps this task's tests.

## Read first
- `packages/translate/src/expr.ts`: `case "field"` (the `optionalChain` branch and the two `length` rows right after it), `isOptionFieldOf`, `projName`.
- `packages/front/src/lower/expr.ts:319-337`: how `optionalChain` is recorded on `field` nodes (only the `?.` link carries it).
- `lean/TsLean/Array.lean:35` (`Array.length : JsNum`), `lean/TsLean/String.lean:105` (`JsString.length : JsNum`).
- `packages/translate/test/loops.test.ts` and `test/support/lean-probe.ts`: the Node-vs-Lean differential pattern to copy.

## Deliverables
- `packages/translate/src/expr.ts`: in `case "field"`, when the (unwrapped) receiver type is `array` / `str` / `lit` and `name === "length"`, the optional-chain branch maps the built-in row over the option (`_root_.Option.map TsLean.Array.length o` / `TsLean.JsString.length`), not `fun o => o.length`. A non-`?.` field whose receiver type is `option` of an array/string (the chain continuation) is lowered the same way, mapped over the option, so `o?.a.length` is `Option.map TsLean.Array.length (Option.map … o)` (or one fused map). Other continuation members that reach the plain path with an `option` receiver are audited: any that project off the `Option` itself get the same treatment or a loud refusal, and the audit result is recorded in the handoff log.
- `packages/translate/test/fixtures/optional-length/{input.ts,tsconfig.json}`: the fixture functions below.
- `packages/translate/test/optional-length.test.ts`: the Lean-compiled differential test.

## Interface
No interface change. `emitExpr`'s `field` case keeps its signature; only the emitted Lean for `?.length` and `?.a.length` changes.

## Instructions
1. Add the fixture with: `firstLen(xs: number[][])` (`xs[0]?.length ?? 0`), `firstStrLen(xs: string[])`, `optLen(o: {a: number[]} | undefined)` (`o?.a.length ?? 0`), `optStrLen(o: {s: string} | undefined)`, `maybeLen(xs: number[] | undefined)` (`xs?.length`, result `number | undefined`, checked with `=== undefined`), and a chain that is present and absent in the middle (`o?.a[0]?.length`).
2. Write the test first and watch it fail on `firstLen` and `optLen` with the errors in *Why* (control row, as `loops.test.ts` does).
3. Fix the `field` case as in *Deliverables*. Keep the existing non-chain `length` rows untouched.
4. Run the test; run the whole translate suite for goldens and corpus movement (none is expected).

## Tests replaced (deleted / moved)
- **New at the interface:** `optional-length.test.ts`: rows (Node value vs `#guard` on the emitted Lean, through `lean()` from `support/lean-probe.ts`) for `firstLen([[1,2],[3]])` = 2, `firstLen([])` = 0, `firstLen([[]])` = 0, `firstStrLen(["abc"])` = 3, `firstStrLen([])` = 0, `optLen({a:[1,2,3]})` = 3, `optLen(undefined)` = 0, `optStrLen` both ways, `maybeLen` both ways, and the middle-absent chain. Each Node value is computed fresh by importing the fixture, never hard-coded only.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `loops.test.ts`, `array-index-callbacks`, `set-has` and the other Node-vs-Lean suites; the TSIR goldens and Lean corpus stay byte-identical.

## Acceptance criteria
- [ ] The two failing repros compile: `pnpm exec vitest run packages/translate/test/optional-length.test.ts` → passes, with every row's Lean `#guard` agreeing with the Node value.
- [ ] The test fails on the pre-fix `expr.ts` with `Type mismatch … Nat … JsNum` (control row recorded in the handoff log).
- [ ] No corpus or golden churn: `pnpm exec vitest run packages/translate` → exits 0; `git diff --stat` shows no change under `fixtures/golden/`, `lean/TsLeanCorpus/`.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- `JsString.length` already elaborates under `?.`; the string row must stay a regression guard, not a "fixed" case.
- `Option.map` takes the function first, `Option.bind` the option first (see the comment in the `optionalChain` branch); every Lean core name stays `_root_`-qualified (T-P2-55).
- Do not widen to `Map#size` / `Set#size` unless the audit shows the same bypass; if it does, fix it here with its own test row.

## Out of scope
- Moving the `field` case behind `FACADE` / forms: T-BLT-07.
- Any change to the Lean library's `length` definitions.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
