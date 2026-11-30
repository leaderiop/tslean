---
id: T-FLOW-27
title: "A call that omits a trailing optional parameter passes `none` for it (ill-typed Lean, 0 refused)"
phase: FLOW
lane: translate
status: in-progress
owner: wf7-impl-T-FLOW-27
claimed_at: 2026-11-30T00:10:24Z
size: S
priority: normal
depends_on: [T-FLOW-26, T-FLOW-17]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/omitted-optional-argument.test.ts"
  - "packages/translate/test/fixtures/omitted-optional-argument/**"
  - "packages/translate/test/wellformed.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.21]
fulfils: []
relates: [T-FLOW-17, T-FLOW-25]
---

# T-FLOW-27 — A call that omits a trailing optional argument

> **Filed 2026-10-10 under PROTOCOL §6.5** ([claude-filer-flow17-chk35-gaps]) from the T-FLOW-17 reviewer's handoff (gap (a), "to be filed"). Pre-existing on main; loud (Lean rejects the module), not a silent miscompile. Order: V8 on `packages/translate/src/expr.ts` after T-FLOW-26 (which follows T-FLOW-25, T-FLOW-17, T-BLT-25/31/32/34 and T-CHK-25).

## Goal
`optParam(n)` for `optParam = (n: number, g?: Fn) => ...` lowers to Lean that elaborates and agrees with Node: the omitted optional parameter receives `none`. Or the shape is refused with a located code. No module with `0 refused` that Lean rejects.

## Why
Reproduced 2026-10-10 on main at 54e86f71 (`extractProgram` + `translate` + real Lean, scratchpad scripts):

```ts
export type Fn = (x: number) => number
export const optParam = (n: number, g?: Fn): number => (g === undefined ? n : g(n))
export const callOmit = (n: number): number => optParam(n)
```

`translate()` reports both `emitted`; the Lean of `callOmit` is `let optParam_6 ← TsLeanCorpus.B.optParam n` and Lean reports `Type mismatch: optParam n has type Option (JsNum -> JsResult ?m JsNum) -> JsResult ?m JsNum but is expected to have type JsResult ε ?m`. The same holds for a non-function optional parameter (`(n: number, k?: number)` called as `optNum(n)`), so it is every trailing optional parameter, not only function-typed ones. The call with the argument present (`optParam(n, (x) => x + 1)`) emits `(some (fun ...))` and elaborates. The translator's call case (`emitArgs`, `case "call"`) emits exactly the arguments TSIR carries; the callee's signature (`moduleFunctionSig`) is known and has more parameters.

## Findings addressed
- **C01.21** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02 Decision 6:** the translator pads from the callee's declared signature; nothing is left to Lean's unification. Decide in step 1 whether the padding is in the translator (the callee's signature is available there) or in the front's call lowering (the TSIR then carries an explicit `undefined`); prefer the translator, and amend `touches` per §6.3 if the front is chosen.

## Read first
- `packages/translate/src/expr.ts` `case "call"` and `emitArgs`; `moduleFunctionSig`; T-FLOW-17 handoff (gap (a)).

## Deliverables
- Missing trailing parameters whose type is `Option _` get `none` in the call (same for `libCall`-free program callees; a library callee is unchanged); a missing parameter that is NOT optional cannot occur (TypeScript rejects it), and the translator refuses (a located code) if it ever does rather than emitting a short call.
- `omitted-optional-argument.test.ts` + fixture: Node-vs-real-Lean rows for omitted, present and explicit `undefined` arguments, a function-typed and a plain optional, two trailing optionals with one given, a local lambda callee, a recursive group, and a text row.

## Instructions
1. Reproduce; decide translator vs front; red first.
2. Implement; mutation (padding removed, padding on the wrong side, `none` for a non-optional, off-by-one with two optionals): each fails a named test.
3. Translate suite, five generators `--check`, census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `omitted-optional-argument.test.ts`.
- **Deleted (waste):** none.
- **Kept unchanged (regression guards):** `callee-option-unwrap.test.ts`, `flow-conversions.test.ts`.

## Acceptance criteria
- [ ] `optParam(n)` and `optNum(n)` elaborate and agree with Node (Node-vs-Lean rows).
- [ ] Mutations as in step 2 each fail a named test.
- [ ] Goldens, corpus and census unchanged or justified; generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- `x ?? e` over a lambda constant (T-FLOW-25); a module constant initialised by a call (`TSL-E502`, specified: spec 008 "Make it a function").

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
