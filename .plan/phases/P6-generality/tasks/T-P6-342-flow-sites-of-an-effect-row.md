---
id: T-P6-342
title: "The value given to a row of `Effect` is at no flow site: a conversion that fills an optional field, or lands in a channel, is refused"
phase: P6
lane: translate
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T06:23Z
size: S
priority: normal
depends_on: [T-P6-243, T-P6-258, T-P6-806]
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/effect-row-flows.test.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/test/effect-row-flows.test.ts"
  - "packages/translate/test/fixtures/effect-row-flows/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/011-effect-adapter.md"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/effect-row-flows.test.ts"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/effect-callback-body.test.ts"
  - "packages/translate/test/effect-callback-parameter.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-824.md"
  - "packages/translate/src/effect-types.ts"
  - "packages/translate/test/fixtures/effect-gen-emission/**"
  - "packages/translate/test/fixtures/effect-callback-body/**"
  - "packages/translate/test/fixtures/effect-callback-parameter/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/*effect-row-flows*"
  - "vitest.config.ts"
  - "scripts/effect-releases.mjs"
  - "scripts/effect-releases-programs.mjs"
  - "tests/effect-releases.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-824
---

# T-P6-342 — flow sites of an Effect row

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-258. A refusal, never a wrong value.

## Goal
What a program gives to a row of `Effect` lands at a declared type through the one enumeration of flow sites, so that the front end checks it for an excess own key and the translator converts it.

## Why
```ts
interface N { readonly n: number }
interface O { readonly n: number; readonly z?: number }
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "C"; readonly v: number }
export const gains = (): Effect.Effect<number> => Effect.map(Effect.succeed({ n: 1 }), (x: O) => x.z ?? 7)   // TSL-E512
export const channel = (v: number): Effect.Effect<never, U> => Effect.fail<U>({ _tag: "A", v })              // TSL-E500
```
T-P6-258 converts the value a row hands to its callback, but refuses a conversion that fills a field with `none` (`gains`): the value may have a `z` of another type, and `missingOnWidening` is asked only at a flow site. The argument of `succeed` and `fail` is refused where its type is not the one of the channel (`channel`), for the same reason (EL-COMP-011 §10, v0).

## Read first
- `packages/translate/src/effect.ts`: `parameterOf`, the `Effect#succeed` branch
- `packages/tsir/src/flows.ts`: `operationParameter` (T-P6-240 gave the arguments of a port operation their flow site)
- `packages/front/src/ownership/exact.ts`: `lambdaResultGap`, the reader of the sites on the front side

## Instructions
1. Red first: the two functions above, an exact value and one that is not, each row that takes a callback, a list, an option.
2. The sites are enumerated in `flows.ts`, for every row, by what the row hands over or stores. No second enumeration in the translator.
3. A value that may hold an excess key stays refused.

## Acceptance criteria
- [ ] `npx vitest run packages/tsir/test/effect-row-flows.test.ts packages/translate/test/effect-row-flows.test.ts` → exit 0, red before the change; each function gives Node's value in real Lean, or is refused
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The injection of an error channel into a wider union (EL-COMP-011 §4).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
