---
id: T-P6-240
title: "The argument of a port operation (`port.op(x)`) is not converted to the type the operation takes: Lean rejects the module"
phase: P6
lane: translate
status: in-progress
owner: wf183-impl-T-P6-240
claimed_at: 2026-12-25T21:50Z
size: S
priority: normal
depends_on: [T-P6-223]
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/translate/src/effect.ts"
  - "packages/tsir/test/port-operation-flows.test.ts"
  - "packages/translate/test/port-operation-argument.test.ts"
  - "packages/translate/test/fixtures/port-operation-argument/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-399
---

# T-P6-240 — argument of a port operation

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf182-impl-T-P6-223, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
An argument of a port operation lands at the parameter type of the operation, converted or refused at its function.

## Why
```ts
import { Context, Effect } from "effect"
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "C"; readonly v: number }
interface B { readonly v: number }
interface X { readonly v: number; readonly z: number }
interface Port { readonly uni: (u: U) => Effect.Effect<string>; readonly wide: (b: B) => Effect.Effect<string> }
export const PortTag = Context.Service<Port>("t/Port")
export function uniA(a: A): Effect.Effect<string, never, Port> { return Effect.gen(function* () { const p = yield* PortTag; return yield* p.uni(a) }) }
export function wideX(x: X): Effect.Effect<string, never, Port> { return Effect.gen(function* () { const p = yield* PortTag; return yield* p.wide(x) }) }
```

Both are emitted with the argument as it is (`p.uni a`), and Lean says "Application type mismatch": every other declaration of the module is lost. The call is a `libCall` (`pkg:effect/Context#Service.op`), and the flow enumeration gives an argument of one a site only from the catalogue of built-ins (`flows.ts#parameter`), which has no row for it. The type of the operation is in the TSIR: it is the type of `expr.receiver`, a function. T-P6-223 gives a value at no site its own type, so what a predicate claims of the argument is checked; it is not converted.

## Read first
- `packages/translate/src/effect.ts`: the case `Context#Service.op`
- `packages/tsir/src/flows.ts`: `parameter`, `callableOf`; who else reads the sites (exactness, SMT)

## Instructions
1. Red first: the two functions above, an optional parameter (`(n: number | undefined)`), a function argument, two arguments, a rest parameter.
2. Prefer a flow site (`parameter`, from the function type of the receiver) over a conversion in `effect.ts`: `convert.ts` is the one place a conversion is emitted, and exactness then sees the flow too.
3. The channel of `Effect.succeed` and `Effect.fail` is refused at its function where a conversion is needed (EL-COMP-011 §4, v0). Say whether that stays.

## Acceptance criteria
- [ ] `npx vitest run packages/tsir/test/port-operation-flows.test.ts packages/translate/test/port-operation-argument.test.ts` → exit 0, red before the fix, with rows that run the computation in Node and in Lean
- [ ] `gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A claimed value as the argument (T-P6-223).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
