---
id: T-P6-284
title: "A constant whose computation narrows an object literal to `Record<string, unknown>` is refused TSL-E502"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-218, T-P6-227, T-P13-03, T-P6-362]
human_gate: null
touches:
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/src/model-run/library/keyed.ts"
  - "packages/translate/test/unknown-elements-in-constants.test.ts"
  - "packages/translate/test/fixtures/unknown-elements-in-constants/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-284 — a plain object read out of the carrier in a constant

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf186-impl-T-P6-218. Loud: a located refusal. Not fixed there: T-P6-227 held `model-run.ts`.

## Goal
The reference run of a constant reads a plain object of `unknown` values out of the carrier, as the emission does.

## Why
```ts
function isObject(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null && !Array.isArray(v) }
function size(r: Record<string, unknown>): number { return 3 }
function take(v: unknown): number { return isObject(v) ? size(v) : 0 }
export const OBJECT = take({ a: "x" })
```
is refused `TSL-E502`: "reading `v` (an `unknown` value narrowed to a kind it does not hold)". Since T-P6-218 the literal is a plain object of the carrier, which the run holds as a map (`isMap`). `EXTRACTS["TsLean.Unknown.asObj"]` accepts a record only (`isRec`). Before T-P6-218 the literal was a record, refused `TSL-E512`.

## Read first
- `packages/translate/src/model-run.ts`: `EXTRACTS`, `extracted`, `holds` (its `map` case), `ownEntriesRow`
- `packages/translate/test/unknown-elements-in-constants.test.ts`: the test on `objects.ts`, which pins this refusal

## Instructions
1. Red first: the constant above; a read of a key of the narrowed object, present and absent; `Object.keys`, `values` and `entries` of it; a nested object; an object where the program claims a list or a text, which stays refused.
2. A plain object is what `asObj` answers. A `Map` never reaches the carrier (no conversion builds one): show it with a row.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/unknown-elements-in-constants.test.ts` → exit 0, red before the fix, each emitted constant judged against Node in real Lean
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A record held by a name at an `unknown` place (no conversion: its type does not name every key).

## Handoff log

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-362: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T22:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `model-run.ts` was split by T-P6-362. The task now names `model-run/claims.ts`, `model-run/library/keyed.ts`; the table old name → new module is in the handoff of T-P6-362. The claim narrows or adds as the code asks.
