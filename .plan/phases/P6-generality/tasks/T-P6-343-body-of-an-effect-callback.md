---
id: T-P6-343
title: "A callback of an Effect row with a block body, a default, a pattern or a name (`Effect.map(e, f)`) is refused TSL-E500"
phase: P6
lane: translate
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T19:47Z
size: S
priority: normal
depends_on: [T-P6-258]
human_gate: null
touches:
  - "packages/translate/src/effect.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/test/effect-callback-body.test.ts"
  - "packages/translate/test/fixtures/effect-callback-body/**"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/effect-callback-parameter.test.ts"
  - "packages/translate/test/fixtures/effect-callback-parameter/refused.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/changes/CCR-EL-794.md"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-794                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-343 — body of an Effect callback

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-258. A refusal, never a wrong value.

## Goal
Every function a program can hand to a row of `Effect` is emitted, whatever way it is written.

## Why
```ts
const read = (x: V): number => x.v ?? 0
export const block = (l: V): Effect.Effect<number> => Effect.map(Effect.succeed(l), (x) => { return x.v ?? 0 })
export const byDefault = (n: number | undefined): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x: number = 5) => x + 1)
export const pattern = (l: V): Effect.Effect<number> => Effect.map(Effect.succeed(l), ({ v }) => v ?? 0)
export const byName = (l: V): Effect.Effect<number> => Effect.map(Effect.succeed(l), read)
```
Each is refused `TSL-E500`: "whose callback is not an arrow of at most one parameter with an expression body" (`packages/translate/src/effect.ts#callback`). The front end puts a default and a pattern in a block body. An `Effect.gen` block is emitted with statements, so the scope of a body with statements exists.

## Read first
- `packages/translate/src/effect.ts`: `callback`, `parameterOf`, `emitGen`, `effectCallLift` (what a call of a named function needs in the scope)

## Instructions
1. Red first: the four functions, for `map`, `flatMap`, `catch` and `catchTag`, with an early `return` and a loop in a block.
2. A `throw` in a callback is a defect, never a typed failure (EL-COMP-011 §2): it stays refused, as in a block of `Effect.gen`.
3. A second parameter is never given a value by a row: `undefined`, or refused.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/effect-callback-body.test.ts` → exit 0, red before the change; each function gives Node's value in real Lean, or is refused
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The data-last form `Effect.map(f)` (`TSL-E401`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T19:47Z · obj-O5 · claimed
- The comparison with Node shows that `Effect.flatMap` hands its fiber to a function whose `length` is 1: `(x, y = 60)` gets no 60. So a further parameter is absent for `map`, `catch` and `catchTag`, and is refused for `flatMap`.
- `packages/translate/src/expr/ext-call.ts`: the update of a list that a callback's block makes was refused as an external call; one line moves.
- `conversion-point-guard.test.ts` names the one function of `effect.ts` that asks for a conversion; that function has another name now.
