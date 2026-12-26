---
id: T-P6-258
title: "The callback of an Effect row that declares another parameter type than it is given emits Lean that does not elaborate"
phase: P6
lane: translate
status: claimed
owner: wf190-impl-T-P6-258
claimed_at: 2026-12-26T15:38:12+01:00
size: S
priority: normal
depends_on: [T-P6-225]
human_gate: null
touches:
  - "packages/translate/src/effect.ts"
  - "packages/translate/test/effect-callback-parameter.test.ts"
  - "packages/translate/test/fixtures/effect-callback-parameter/**"
  - "fixtures/README.md"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/fixtures/effect-gen-emission/refused.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-417                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-258 — parameter of an Effect callback

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf183-impl-T-P6-225, from the review of that task. Older than it: no type predicate is needed. The whole module is lost, never a wrong value.

## Goal
The value an Effect row hands to its callback is converted to the parameter the callback declares, as the argument of any other call is.

## Why
```ts
interface L { readonly v: number | undefined; readonly n: number }
interface V { readonly v: number | undefined }
export function mapped(l: L): Effect.Effect<number> { return Effect.map(Effect.succeed(l), (x: V) => x.v ?? 0) }
export function flatMapped(l: L): Effect.Effect<number> { return Effect.flatMap(Effect.succeed(l), (x: V) => Effect.succeed(x.v ?? 0)) }
export function optional(n: number): Effect.Effect<number> { return Effect.map(Effect.succeed(n), (x: number | undefined) => x ?? 0) }
export function caught(l: L): Effect.Effect<number> { return Effect.catch(Effect.map(Effect.fail(l), () => 1), (x: V) => Effect.succeed(x.v ?? 0)) }
```

`mapped` is emitted as `mapM (fun (x : Record_V) => …) (succeed l : EffM Unit Empty Record_L)`: the function takes a `Record_V` and the computation gives a `Record_L`, so Lean rejects the module. `effect.ts#callback` writes the binder at the declared type and never compares it with `param`, the type of the value the row hands over. The argument of a row is at no flow site, so nothing converts it.

## Read first
- `packages/translate/src/effect.ts`: `callback`, `atSuccess`, the check of the handler in `Effect#catchTag`
- `packages/translate/src/convert.ts`: `conversion`, `etaFunction` (the same case for a callback of `map`); `packages/tsir/src/flows.ts`: `operationParameter` (T-P6-240 gave the arguments of a port operation their flow site)
- `packages/translate/src/held-types.ts`: `#lackedByCallback`, which refuses a parameter that asks for a field only a claim gives

## Instructions
1. Red first: the four functions above, a list, a variant into its union, a parameter with a default, a destructured one, `Effect.catchTag`, and each row under `yield*`.
2. Convert the value once, in `callback`, for every row, with the one conversion point. If the flow site has to be in `flows.ts`, amend `touches` first, as the front end reads that file too.
3. Where no conversion exists, refuse the function (`TSL-E512`), so that the module elaborates.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/effect-callback-parameter.test.ts` → exit 0, red before the fix; each function gives Node's value in real Lean, or is refused and the rest of the module elaborates
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A field that only a type predicate gives the value (T-P6-225: refused).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
