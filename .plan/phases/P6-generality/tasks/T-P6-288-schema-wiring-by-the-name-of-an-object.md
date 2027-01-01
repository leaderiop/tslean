---
id: T-P6-288
title: "An Effect function imported under the name of another is modelled as that other one; and a schema of Effect is told by the spelling `Schema.`"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2027-01-01T01:14Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/schema-wiring-origin.test.ts"
  - "packages/front/test/effect-import-names.test.ts"
  - "packages/front/test/refused-type-takes-its-users.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/fixtures/schema-wiring-origin/**"
  - "packages/front/src/predicate-uses.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/front/test/type-predicates-named.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-schema-wiring/**"
  - "packages/front/test/fixtures/effect-import-names/**"
  - "packages/front/test/fixtures/refused-type-takes-its-users-rows/schema.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/Apps/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/qadi-e2e.json"
  - "docs/unsupported-features.md"
  - ".reports/tsl/census/generality/census.json"
  - ".reports/tsl/census/generality/report.md"
  - "fixtures/provenance/**"
  - "spec/changes/CCR-EL-806.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/components/011-effect-adapter.md"
  - ".github/README.md"
  - ".plan/KPI-GATES.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-806
---

# T-P6-288 — what belongs to Effect is told by the program's spelling

> **Widened 2027-01-01** by obj-O6, on the order of the coordinator: the first fault below is a silently wrong model, found while this task was read. What was filed
> is the second.

## The wrong model
The adapter takes the name of an Effect function from the program's import and not from the module of Effect that exports it. Both are extracted without a diagnostic (main at 37555f14c):
```ts
import { fail as succeed } from "effect/Effect"
export const w1 = (): Effect.Effect<never, number> => succeed(1)
// Node: `Effect.runSyncExit(w1())` is a failure with the error 1. The model: `pkg:effect/Effect#succeed`, a success with the value 1.
```
```ts
import { succeed as sync } from "effect/Effect"
export const w4 = (): Effect.Effect<() => number> => sync(() => 1)
// Node: the effect gives the function. The model: `pkg:effect/Effect#sync`, which runs the function and gives 1.
```
A name that is no row of the adapter (`import { succeed as good }`) is refused TSL-E401, and so is a re-export of the project under a new name.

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
- [ ] `npx vitest run packages/front/test/effect-import-names.test.ts` → exit 0, red before the fix: each renamed import is the function that Effect exports, in both directions, by a namespace, through a file of the project, as a default export
- [ ] `npx vitest run packages/front/test/schema-wiring-origin.test.ts` → exit 0, red before the fix: the outcome of each form
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, or each changed file is explained
- [ ] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0, or the census is regenerated and its delta explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The type of a Schema constant: T-P6-212.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
