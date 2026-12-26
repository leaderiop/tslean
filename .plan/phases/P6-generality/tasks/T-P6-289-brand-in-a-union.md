---
id: T-P6-289
title: "A branded string as a member of a union (`\"none\" | UserId`, `number | UserId`) is refused TSL-E103"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-257, T-P11-16]
human_gate: null
touches:
  - "packages/front/src/types/brand.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/brand-in-a-union.test.ts"
  - "packages/front/test/fixtures/brand-in-a-union/**"
  - "packages/front/test/literal-or-record-union.test.ts"
  - "packages/translate/test/brand-in-a-union.test.ts"
  - "packages/translate/test/fixtures/brand-in-a-union/**"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-289 — a branded string as a member of a union

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf186-impl-T-P6-257, from its probes. Loud: a refusal.

## Goal
A brand on `string` is `str` as a member of a union too, as it is alone.

## Why
```ts
import type { Brand } from "effect/Brand"
type UserId = string & Brand<"UserId">
export const a = (x: number | UserId): number => (typeof x === "string" ? x.length : x)
export const b = (x: "none" | UserId): number => x.length
export const c = (x: Date | UserId): number => (typeof x === "string" ? x.length : 1)
```
are each refused TSL-E103. `UserId` alone, `UserId | undefined` and `string | UserId` are admitted. `primitiveKind` and the rule of string literals beside `string & {}` ask `isOpenString`, which is true of `{}` alone, and `literal-or-record-union.test.ts` (`besideBrand`, T-P6-109) pins the refusal.

## Read first
- `packages/front/src/types/brand.ts`: `isOpenString`, `brandedStringBase`; `packages/front/src/types/map-type.ts`: `primitiveKind`, `mapUnion`

## Instructions
1. Red first: the three forms above, a brand beside a record, a list and another brand, a brand keyed by a `unique symbol`, and a nil beside each.
2. A probe of wf186-impl-T-P6-257 replaced `isOpenString` by "`brandedStringBase` answers": every form was admitted by the front end, and only `besideBrand` of the four front files on brands and literals changed. Its Lean was not run.
3. `"none" | UserId` as `str` loses the literal to a claim, as `"full" | (string & {})` does: say so in EL-COMP-009.
4. A brand with a string key (`{ readonly _brand: "x" }`) stays refused, as alone.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/brand-in-a-union.test.ts packages/translate/test/brand-in-a-union.test.ts packages/front/test/literal-or-record-union.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A member that adds no value to the union (T-P6-257).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-16, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-16 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-16. When that is done, this task needs only a short review that its own acceptance holds.
