---
id: T-P6-801
title: "A library function that hands out a part of a schema is not quiet: `Struct.get(\"make\")` runs code of the program at load without a word"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2027-01-01T03:10Z
size: S
priority: critical-path
depends_on: [T-P6-288]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/test/schema-wiring-origin.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/front/test/fixtures/schema-wiring-origin/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/census/**"
  - "spec/components/011-effect-adapter.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-809.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-809
---

# T-P6-801 — A library function that hands out a part of a schema is not quiet

> **Filed 2027-01-01 under PROTOCOL §16** (O1) by obj-O6, on the order of the coordinator. Found by a4acaf9379d5cf3d7 in the review of T-P6-288.

## Goal

A constant is schema wiring (`typeOnly`, no code) only when each library function in its initializer is known to run nothing of the program.

## Why

```ts
import { Schema } from "effect"
import { get } from "effect/Struct"
import { apply, pipe } from "effect/Function"
const odd = Schema.String.check(Schema.makeFilter((s: string): boolean => { throw new Error("ran " + s) }))
export const x = pipe(odd, get("make"), apply("abc"), (s) => Schema.Literal(s))
export const seven = (): number => 7
```
In Node the module fails to load. TSLean says `typeOnly` for `x`, translates `seven`, and gives no diagnostic. Before T-P6-288 the constant `x` was refused TSL-E401.

The five silent forms:
1. `pipe(odd, get("make"), apply("abc"), (s) => Schema.Literal(s))`: silent since T-P6-288.
2. `Schema.Literal(pipe(odd, get("make"), apply("abc")))`: silent before it too, as are the next three.
3. `Schema.Literal(get(odd, "make")("abc"))`
4. `Schema.Literal(apply("abc")(get(odd, "make")))`
5. `Schema.Struct({ a: Schema.Literal(pipe(odd, get("make"), apply("abc"))) })`

Found by running more forms in Node, and silent by the same rule: a schema written in place of the name `odd`; `Array.map(["abc"], get(odd, "make"))`; `Struct.evolve` with `apply`; `pipe(S.String, S.declare(isS).make)`; `Effect.runSync(Config.schema(<schema in place>).parse(…))`.

## Plan

1. The functions of `Array`, `Function`, `Option`, `Record`, `String`, `Struct` and `Tuple` that run nothing are listed by function, no longer by module. A function that is not listed has a code.
2. A library function of any other module is given no schema, also not one that is written at its place.
3. The five forms, and the neighbours found by probes, are rows, each compared with Node.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/schema-wiring-origin.test.ts` → exit 0, red before the fix: each form that runs code in Node has a code
- [ ] Each form is refused with a message, or gives what Node gives
- [ ] No wiring that is accepted today is lost: qadi, and the files searched for T-P6-288
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
