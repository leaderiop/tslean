---
id: T-P6-278
title: "An instance of a generic interface that holds an `unknown` (`Box<unknown>`, a port `Repo<unknown>`) is refused TSL-E101"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-250, T-P6-226, T-P13-03]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/test/generic-instance-of-unknown.test.ts"
  - "packages/front/test/fixtures/generic-instance-of-unknown/**"
  - "packages/translate/test/generic-instance-of-unknown.test.ts"
  - "packages/translate/test/fixtures/generic-instance-of-unknown/**"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - "fixtures/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-278 — a generic instance that holds an `unknown`

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf185-impl-T-P6-250, from its probes. Loud: a refusal.

## Goal
`Box<unknown>` is the record of its fields, as an interface that spells the same fields is.

## Why
```ts
interface Repo<T> { readonly save: (x: T) => Effect.Effect<string>; readonly n: (x: number) => Effect.Effect<string> }
export const RepoTag = Context.Service<Repo<unknown>>("t/Repo")
export function gen(n: number): Effect.Effect<string, never, Repo<unknown>> { return Effect.gen(function* () { const p = yield* RepoTag; return yield* p.n(n) }) }
```
Refused TSL-E101, "`unknown` in field `save` of a generic instance, a class, a built-in or a mapped type". The same port written without the parameter is emitted since T-P6-250, and so is a plain record with a field typed `unknown` (T-P0-46). `mapPropertyField` takes `unknownField = false` for every instance (`structural.ts`), whether the `unknown` comes from an argument of the program or from a field the declaration spells `unknown`.

## Read first
- `packages/front/src/types/structural.ts`: `unknownField`; `namedInstanceRecord`
- `packages/front/src/types/naming.ts`: `mapPropertyField`, `passthroughField`
- the handoff log of T-P0-46: why an instance was left out (mutant M4, `unbox` and `unboxEnvelope`)

## Instructions
1. Red first: a parameter, a result and a port of an instance at `unknown`; a field spelled `unknown` in a generic interface at another argument; an alias of an instance; a recursive one.
2. Say what an instance of a generic of the ES library or of a package may hold: `passthroughField` asks who declares the field. A data class and a class stay refused.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/generic-instance-of-unknown.test.ts packages/translate/test/generic-instance-of-unknown.test.ts` → exit 0, red before the fix, with rows that run in Node and in Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A set of `unknown` values: its members are told apart by identity, which the carrier does not hold.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.
