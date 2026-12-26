---
id: T-P6-288
title: "A constant of the program's own object named `Schema` is taken for Effect schema wiring, so every use of it is refused; one of Effect's under another name is refused"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/schema-wiring-origin.test.ts"
  - "packages/front/test/fixtures/schema-wiring-origin/**"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-288 — schema wiring is told by the name of an object

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf186-impl-T-P6-212`, from a probe of the neighbours of T-P6-212. No wrong value: a lost constant that is not reported at its own declaration, and a refusal.

## Goal
Whether a constant is Effect schema wiring is decided by what it calls, not by how the callee is spelled.

## Why
The lowering of a constant (`// Schema wiring (T-P1-16)` in `packages/front/src/lower/module.ts`) gives the outcome `typeOnly`, with no code, to every initializer whose callee text starts with `Schema.`. Measured on 2026-12-26:
```ts
const Schema = { make: (n: number): number => n + 1 }
export const own = Schema.make(3)           // typeOnly, no diagnostic: the program's own number
export const useOwn = (): number => own     // TSL-E217, "uses own, and it is not extracted"
```
```ts
import * as S from "effect/Schema"
import { Schema as Sx } from "effect"
import { Struct, Number as Num } from "effect/Schema"
export const viaS = S.Struct({ a: S.Number })     // TSL-E401
export const viaX = Sx.Struct({ a: Sx.Number })   // TSL-E401
export const viaN = Struct({ a: Num })           // TSL-E213
```
The last three are `typeOnly` when the namespace is called `Schema`. The types `typeof viaS.Type` and so on map in every spelling.

## Read first
- The branch named above; `effectApiOf` and the resolved origins in `packages/front/src/adapters/effect.ts` and `packages/front/src/origin.ts`; EL-COMP-018, *Revision 1.1*

## Instructions
1. Record the outcomes of the forms above red, with a class or an object of another package named `Schema`, a call chain (`Schema.Struct(…).annotate(…)`), a call of a call, and a constant that is no call (`const Str = Schema.String`).
2. Decide by the declared origin of the callee's root (Effect's `Schema` module), whatever names it. A constant of the program is lowered as any other.
3. Look for the same test by spelling elsewhere in `packages/front/src/lower` and settle it here when it has the same cause.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/schema-wiring-origin.test.ts` → exit 0, red before the fix: the outcome of each form
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, or each changed file is explained
- [ ] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0, or the census is regenerated and its delta explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The type of a Schema constant: T-P6-212.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
