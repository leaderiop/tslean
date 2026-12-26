---
id: T-P6-237
title: "An alias of an Effect type (`type ES = Effect.Effect<string>`) is mapped to an Effect of the alias: `Effect<Effect<string>>`"
phase: P6
lane: front
status: in-progress
owner: wf185-impl-T-P6-237
claimed_at: 2026-12-26T01:04:51Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/effect-type-alias.test.ts"
  - "packages/front/test/fixtures/effect-type-alias/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/effect-type-alias.test.ts"
  - "packages/translate/test/fixtures/effect-type-alias/**"
  - "fixtures/README.md"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-237 — alias of an Effect type

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf182-impl-T-P6-223, from its probes. Loud (`TSL-E512` at the function), never a wrong value.

## Goal
A function annotated with an alias of `Effect.Effect<A, E, R>` has the type the alias names.

## Why
```ts
import { Effect } from "effect"
type ES = Effect.Effect<string>
export function alias(n: string): ES { return Effect.succeed(n) }
```

The result is extracted as `Effect<Effect<string, never, never>, never, never>`, and the function is refused: "result at body[0].value: pkg:effect/Effect#Effect → pkg:effect/Effect#Effect has no conversion". `type EF = Effect.Effect<string, never, never>` gives the same. With the type written in place the function is emitted.

`adapters/effect.ts#mapEffectType` maps each channel at the node of the whole type, which is the reference to the alias: the channel `string` is then read as the alias itself. To be confirmed: T-P2-78 describes the same reading of the text of a node.

## Read first
- `packages/front/src/adapters/effect.ts`: `mapEffectType`, `mapChannel`
- `packages/front/src/types/map-type.ts`: how an alias is found at a node
- T-P2-78 (a literal whose text is the name of an alias)

## Instructions
1. Red first: the two aliases above, as a result, a parameter, a local and a record field; an alias with an error and a requirement channel; a generic alias (`type R<A> = Effect.Effect<A, string>`); aliases of `Result` and `Option`, which `mapEffectType` maps the same way.
2. A channel is mapped as the type it is, not as the name written where the whole type stands.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/effect-type-alias.test.ts packages/translate/test/effect-type-alias.test.ts` → exit 0, red before the fix, with rows that run the computation in Node and in Lean
- [ ] `gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The emission of the rows of the Effect adapter.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
