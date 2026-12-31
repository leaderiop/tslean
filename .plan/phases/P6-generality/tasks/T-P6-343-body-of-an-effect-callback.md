---
id: T-P6-343
title: "A callback of an Effect row with a block body, a default, a pattern or a name (`Effect.map(e, f)`) is refused TSL-E500"
phase: P6
lane: translate
status: claimed
status: review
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
- [x] `npx vitest run packages/translate/test/effect-callback-body.test.ts` → exit 0, red before the change; each function gives Node's value in real Lean, or is refused
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The data-last form `Effect.map(f)` (`TSL-E401`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T19:47Z · obj-O5 · claimed
- The comparison with Node shows that `Effect.flatMap` hands its fiber to a function whose `length` is 1: `(x, y = 60)` gets no 60. So a further parameter is absent for `map`, `catch` and `catchTag`, and is refused for `flatMap`.
- `packages/translate/src/expr/ext-call.ts`: the update of a list that a callback's block makes was refused as an external call; one line moves.
- `conversion-point-guard.test.ts` names the one function of `effect.ts` that asks for a conversion; that function has another name now.

### 2026-12-31T20:14Z · obj-O5 · handoff
- **Rule.** The callback of `map`, `flatMap`, `catch` and `catchTag` is a function written in the call (expression, block, default, pattern, further parameter) or a function of the program by its name, which is `(x) => f(x)`.
- **A further parameter is absent, but not for `flatMap`.** Effect hands its fiber to a function whose `length` is 1, so `(x, y = 60)` gets no 60 and `(x, ...r)` no empty list. Node shows it, a row keeps it, and `flatMap` refuses each further parameter (TSL-E500).
- **Found on the way, wrong on main.** `Effect.map(e, (x) => log(x))` with a `log` that gives nothing was accepted and Lean rejected it (`Unit` for `JsVoid`). The result of `map`'s callback is converted to the row's success type now; a conversion that fills a field is refused (TSL-E512).
- **`ext-call.ts`.** The update of a list or a set that the block makes was refused as an external call. One line moved.
- **Still refused.** A `throw` or `try` in a callback, a function that a local or an expression gives, and a function read at another type than declared.
- **Mutants by hand.** 13 of 13 red (two needed further rows: a list made in the block, a block left at its end).
- **Gain.** No declaration of qadi is freed: the censuses do not change. The 24 places have other causes before this one.
- **Not run.** `pnpm check`. Spec 011 has the rule (CCR-EL-794).
- **Checks green.** Types, test types, front hygiene, spec changes, goldens, corpus, gate readers, recordings, the three censuses, the Lean scenarios, the related tests and guards. Measured on the base before T-P6-323; the merge with main has no conflict.
- **Open when this was written.** The panic files and the construct coverage were still running.
