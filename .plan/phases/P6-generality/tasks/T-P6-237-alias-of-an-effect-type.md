---
id: T-P6-237
title: "An alias of an Effect type (`type ES = Effect.Effect<string>`) is mapped to an Effect of the alias: `Effect<Effect<string>>`"
phase: P6
lane: front
status: review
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
- [x] `npx vitest run packages/front/test/effect-type-alias.test.ts packages/translate/test/effect-type-alias.test.ts` → exit 0, red before the fix, with rows that run the computation in Node and in Lean
- [x] `gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The emission of the rows of the Effect adapter.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T01:31Z · wf185-impl-T-P6-237 · in-progress → review
- Two causes, not one:
  - **A name at a node stands for the whole type the node names.** `mapType` looks the alias up by the text of `at`, and a part of a type (a channel of an `Effect`) is mapped at the node of the whole. New `namesTypeAt` (`map-type.ts`): the lookup answers only when the node refers to the module's own top-level declaration and the type mapped is the whole type of the node. The second half fixes the channels; the first half fixes a neighbour of the same cause, `<Num>(x: Num): Num` beside `type Num = number`, whose instance at `string` had the result `num`.
  - **A `Result` and an `Option` were known by the alias symbol of the library, which an alias of one replaces** (`type OS = Option.Option<string>` has the alias `OS`; `OS | undefined` has none). They were refused `TSL-E401`/`TSL-E102` as unions of records. New `effectUnionOf` / `mapEffectUnion` (`effect.ts`) know them by the declarations of their two members, with the same channels; `mapEffectType` and `mapUnion` ask it. The same rule therefore admits the types beside a nil, in place too (`o?: Option.Option<string>`, before `TSL-E401`): an option of the library's option, `undefined` apart from `Option.none()`, compared with Node in Lean. The two branches that read the name are gone.
- The lookup by text stays: over the 359 front, translate and corpus fixture projects it changes the mapping of one kind of type, an alias that is also a variant of a union (`s as A`); a row pins it.
- Acceptance (final tree, rebased on `6f302c00d`):
  - `npx vitest run packages/front/test/effect-type-alias.test.ts packages/translate/test/effect-type-alias.test.ts` → exit 0, 34 passed. Red on the base sources: 26 of the 32 rows of that time failed. 23 rows run in Node and in Lean (8 computations, 15 values).
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 identical; `gen-corpus-lean.mjs --check` → exit 0, 158 identical; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm check` → not run, deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-237` → exit 0. Check-steps 71-census-freshness, 71-tsir-determinism, 73-assumptions, 88-census-generality-fresh → exit 0. `tests/vitest-projects.test.ts` → 7 passed.
- Affected test files: 32 of front (`lower-panic`, `types`, the Effect, async, alias, union and generic ones) → 1003 passed; 25 of translate (the Effect ones, `mutation-expr-s01` to `s10`, `record-identity`, `constant-false-tag-cast`, …) → 341 passed. The package suites were not run (§9.2 rule 1).
- Changed files that need a reason:
  - `.reports/tsl/census/qadi.json`: 96/986 extracted, 539 refused as before. `RenderablePredicate.ts#Classified`, an alias of a `Result`, is refused `TSL-E115` (its channel `RenderableNode`) and no longer `TSL-E102` (a member of the library's record).
  - `types.test.ts`: the row of `TakesAny.a` mapped the type of a field at the name of its interface, and got the refusal of the interface from the lookup by text. It now maps the interface, with the same message.
  - `lower-panic-sweep.ts`: `checker-string-fidelity` reaches one more query, `symbolAt`.
- Mutations (each on the two task files):
  - lookup without `namesTypeAt` → `result` and the other alias rows; own top-level dropped → `shadow__str` and the Lean test; whole type dropped → `result`…; lookup never → "where an alias is named…"; the reference node instead of its name → the same row
  - `mapUnion` without the library's union → `mayField`, `optional`, `nilable`; `mapEffectType` without it → `ofOption`; two members not required → `mayField`…; module of the members not compared → `ended` (`Exit` has a `Success` and a `Failure`); channels not compared → `mixed`; an absent second member not tested → all rows; a refused channel kept → "a channel with no model…"
- Filed: T-P6-267. `o._tag === "Some"` is emitted as `o._tag` on a Lean `Option`, which does not compile. It is on `main` for the type written in place; the aliases now reach it. Loud.
- Left as is: the statement `type P = Promise<string>` is itself refused `TSL-E103` (a Promise has no model, T-P5-05); the async functions annotated with it are extracted (row `promised`).
- Hubs: none held. No spec change: the encoding of EL-COMP-011 §10 is the same.
- During the claim the primary checkout held, for about a minute, uncommitted edits of the files of T-P6-212, not mine. I did not touch them; they were gone after the claim commit, which holds the task file and the tracker only.
