---
id: T-P6-100
title: "`const x = xs[i]` over `unknown[]`, then `typeof x === \"string\"`: the emitted Lean reads the name as if it were already a string"
phase: P6
lane: translate
status: review
owner: wf136-impl-T-P6-100
claimed_at: 2026-12-23T13:16Z
size: S
priority: normal
depends_on: [T-P6-90, T-P6-97]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-100 — a name bound to an element of `unknown[]`

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf134-impl-T-P6-90.

## Goal
A name bound to an index read of `unknown` elements and narrowed by `typeof` emits Lean that compiles and agrees with Node, or is refused.

## Why
Measured with `noUncheckedIndexedAccess` on; extracted with no diagnostic, emitted with no refusal, rejected by Lean:

```ts
export function f(xs: unknown[], i: number): number { const x = xs[i]; if (typeof x === "string") return x.length; return -1 }
```

"Application type mismatch: The argument `x_some_2` has type `Unknown` but is expected to have type `JsString`". The declaration keeps the option the read returns, and the read of the name unwraps that option without taking the string out of the carrier. The failure is loud (the module does not build), never a wrong value. With the flag off, T-P6-90 keeps such a name refused (`TSL-E246`).

## Read first
- `narrow` in `packages/translate/src/expr.ts` (§8.1 hub), `declaredIndexKeepsOption` in `packages/translate/src/convert.ts`, T-P0-45, T-P6-90 (`bindName` in `packages/front/src/lower/stmt.ts`)

## Instructions
1. Record the failure red through the real compiler, for a string, a number, a boolean, `null` and `undefined`, and for a name of an array pattern.
2. An out-of-range read is the carrier's `undefined`, as an element that is `undefined` is.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/unknown-element-names.test.ts` → exit 0: Node-vs-Lean rows for each kind of instruction 1, out-of-range reads included
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- The same names with the flag off.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T13:37Z · wf136-impl-T-P6-100 · in-progress → review
- Did: `undefined` is a value of the `unknown` carrier, so an element that is not there is `.undef` and no option is kept. `readsCarrierElement` (`types.ts`) is the one type question; `declaredIndexKeepsOption` (`convert.ts`) no longer keeps an option for such a read, and `emitIndex` emits `(getIndex xs i).getD .undef`. The name is then a local typed `unknown`, and the existing tests, matches and narrowings of the carrier apply. A read in place at a narrowed kind (`typeof xs[i] === "string" ? xs[i].length : 0`) goes through the kind's extractor (`carrierAt`). `v[k]` of a narrowed object had the same defect and has the same fix.
- **Wrong values on `main`, now refused TSL-E500.** The task calls the failure loud; two shapes that read the element in place at a type that is no kind of the carrier were silent. Run in Lean on the emission of `main`:
  - `xs[i] === undefined ? "undefined" : typeof xs[i]` gave "object" for `"ab"` (Node: "string")
  - `if (xs[i] === null || typeof xs[i] === "string") { const x = xs[i]; return x === null ? "null" : "string" }` gave "string" for `null` (Node: "null")
- Acceptance:
  - `npx vitest run packages/translate/test/unknown-element-names.test.ts` → exit 0, 5 passed. With the `src` of `main`: 4 of 5 fail ("Application type mismatch", "Type mismatch"); the control passes. Rows: string, number, boolean, `null`, `undefined`, array, object, `Date`, at in-range, out-of-range, negative, fractional, `NaN` and infinite indexes; names of array patterns, of a parameter pattern, `let`, closures and loops
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 223 files, 3405 passed
  - `pnpm check` exits 0 → deferred to §9 step 5
- Mutations (each applied by hand, run on the new test): 18 of 18 killed. M16 survived the first run; the assertions on each operand of `isMonadic` were added for it.
  - the `let` keeps the option; the element branch of `emitIndex` removed; an absent element `null`; a property read not narrowed; the carrier always, or never, extracted; no refusal → the Node-vs-Lean rows, the text test
  - an option receiver not looked through → the chain test, the type-rule test
  - an alias of the receiver, of the option's payload or of the element not followed; an `unknown` receiver dropped; every array element taken as the carrier → the type-rule test
  - `isMonadic`: the branch, the narrowing, both operands, the receiver, the index removed → the type-rule test
- Gates, each → exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-100`; `--check` of `gen-tsir-goldens` (53), `gen-corpus-lean`, `gen-loop-examples`; `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53, 74, 75, 76, 79, 83, 84, 85, 86, 88, 89; 13 root guard test files (524 passed).
- Those runs precede a rebase over plan commits only; the new test and `vitest-projects` were re-run after it, exit 0.
- Regenerated artifacts: unchanged. Flakes: none.
- hub packages/translate/src/expr.ts: clean (no co-holder on `main`).
- Deviations: `touches` amended on `main` (+`types.ts`) before the edit. The front refuses `xs?.[i]` over `unknown[] | undefined` and reads of a `Record<string, unknown>` (TSL-E101), so the optional receiver is tested on a TSIR module changed by hand; a `Record` read is unchanged.
- Open: T-P6-107 filed (and added to T-P6-EXIT): a constant whose initialiser binds such an element that is `null` or absent is still refused TSL-E502 by `model-run.ts`, which T-TRK-47 holds. Loud, never a wrong value.
