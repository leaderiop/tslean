---
id: T-P6-250
title: "A port with an operation that takes an `unknown` refuses every function that requires the port (TSL-E101)"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-240]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/translate/src/effect.ts"
  - "packages/front/test/port-operation-unknown.test.ts"
  - "packages/front/test/fixtures/port-operation-unknown/**"
  - "packages/translate/test/port-operation-unknown.test.ts"
  - "packages/translate/test/fixtures/port-operation-unknown/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-250 — an `unknown` parameter of a port operation

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-impl-T-P6-240, from its probes. Loud: a refusal.

## Goal
A port whose operation takes an `unknown` is a port like any other, and a value passed at that parameter lands in the carrier of `unknown`.

## Why
```ts
interface Open { readonly open: (x: unknown) => Effect.Effect<string>; readonly n: (x: number) => Effect.Effect<string> }
export const OpenTag = Context.Service<Open>("t/Open")
export function readOnly(n: number): Effect.Effect<string, never, Open> { return Effect.gen(function* () { const p = yield* OpenTag; return yield* p.n(n) }) }
```
`readOnly` is refused TSL-E101 although it never calls `open`, and so is every function whose requirement names the port. A parameter `f: (x: unknown) => string` of an ordinary function is admitted, and so is a record of the program with such a field. An operation that logs or stores takes an `unknown` often.

## Read first
- `packages/front/src/adapters/effect.ts`: `servicesRecord`, where the port becomes a field of the services record
- `packages/front/src/types/naming.ts`: the TSL-E101 of a field that holds an `unknown`, and which declarations it spares
- `packages/tsir/src/flows.ts`: `operationParameter` (T-P6-240), the site the argument lands at

## Instructions
1. Red first: a call of another operation of the port, `p.open(n)` for a number, `p.open(x)` for an `unknown`, an operation that answers with an `unknown`, a data field declared `unknown`.
2. Find the rule that refuses the services record and say why it holds for a generic instance and not for a port. If a front file outside `touches` owns it, amend (PROTOCOL §6 step 3).
3. An omitted `x?: unknown` is refused by `effect.ts#absentArgument`: its absent value is the carrier's `undefined`.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/port-operation-unknown.test.ts packages/translate/test/port-operation-unknown.test.ts` → exit 0, red before the fix, with rows that run the computation in Node and in Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An alias of an Effect type (T-P6-237).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
