---
id: T-P6-208
title: "A function whose result is annotated with a type alias that is a variant of a union gets another record than the variant, and a return of its call as the union is rejected by Lean"
phase: P6
lane: front
status: in-progress
owner: wf189-impl-T-P6-208
claimed_at: 2026-12-26T04:08Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/context.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/fixtures/result-annotated-variant/**"
  - "packages/translate/test/result-annotated-variant.test.ts"
  - "packages/translate/test/fixtures/result-annotated-variant/**"
  - "packages/front/test/effect-type-alias.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/effect-type-alias/input.ts"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-404                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-208 — the result of a function is not the variant its annotation names

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf172-impl-T-P6-203: found by the probe of that task, in plain code with no type predicate. Loud: the whole module fails in Lean.

## Goal
One TypeScript type has one TSIR record, whether it is read at a parameter, a result, a call or a constant.

## Why
```ts
type UA = { readonly k: "a"; readonly n: number }
type UU = UA | { readonly k: "b"; readonly s: string }
function make(n: number): UA { return { k: "a", n } }
export function asUnion(n: number): UU { return make(n) }
export const a = make(1)
```
The result of `make` is recorded as a structural record that holds the tag (`RecordKN-4abc3ffd2811`), while the calls of `make`, the constant `a` and a parameter annotated `UA` are the variant's record (`UUA`, without the tag). The flow sites compare the type of the call with the target and convert nothing, so Lean gets a `RecordKN` where a `UUA` is wanted: "Application type mismatch" in `asUnion` and in `a`. With `interface UA` in place of the alias every type is the same record and both elaborate.

The same reading types a cast (added 2026-12-25 by wf182-impl-T-P6-223, from its probes): `x as UA` is the structural record that holds the tag, whatever `x` is, a true `UA` included. `Array.of(a as UA)[0]?.k` passes that record to an external declared to give back the variant's: "don't know how to synthesize implicit argument", and the module is lost. `Effect.succeed(a as UA)` is refused (`TSL-E500`, the channel is the variant's record).

## Read first
- `packages/front/src/lower/module.ts`: how the result of a function is typed, beside its parameters
- `packages/front/src/types/map-type.ts`, `collect.ts`: when a member of a union becomes a variant's record, and what a type mapped before that gets

## Instructions
1. Record it red: the two declarations above, a method, a lambda, a cast (`a as UA`) given to an external call and to `Effect.succeed`, a result inside an array, an option and a `Promise`; each with the union declared before and after its use.
2. Find why a result is typed apart from a parameter, and make both one reading. Do not add a conversion that hides two records of one type.
3. The TSIR of the corpus may change: list every golden that does, with the reason.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/result-annotated-variant.test.ts packages/translate/test/result-annotated-variant.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reference run of a constant (T-P6-203).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
