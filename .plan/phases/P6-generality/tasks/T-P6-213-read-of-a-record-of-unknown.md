---
id: T-P6-213
title: "A property read of a `Record<string, unknown>` (`d[k]`, `d.q`) is refused TSL-E101"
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
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/translate/src/expr.ts"
  - "packages/front/test/record-of-unknown-read.test.ts"
  - "packages/front/test/fixtures/record-of-unknown-read/**"
  - "packages/translate/test/record-of-unknown-read.test.ts"
  - "packages/translate/test/fixtures/record-of-unknown-read/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-213 — read of a record of unknown

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-210: found by the probe of that task, with no `?.` in play unless said. Loud: a located refusal.

## Goal
A property of a string-keyed plain object whose values are `unknown` is read as the carrier, absent or not, with no nil and through `?.` at each nil.

## Why
```ts
function show(v: unknown): string { return typeof v === "string" ? v : typeof v }
export function read(d: Record<string, unknown>, k: string): string { return show(d[k]) }
```
is refused: "an `unknown` value used as the object of an element read" (`d.q`: "of the property read `.q`"). The same read of a `Record<string, number>` is modelled (`TsLean.JsMap.ownGetM`, T-P2-158). `admittedShape` passes the bag through and no read of it is admitted, and the emission gives an option where the carrier holds `undefined` itself.

A constant that does the read is judged by `packages/translate/src/model-run.ts#ownRead`. Since T-P6-220 an own key that holds `undefined` or `null` is a value of `unknown` there; a key the object does not own still fails, as `getDM` does in the emission of today. If this task emits `undefined` for it, that row changes with it (a constant would be refused without need, never wrong).

## Read first
- `packages/front/src/lower/unknown-uses.ts`: the `index` and `field` cases, `presentType`
- `packages/translate/src/expr.ts`: `emitPlainObjectRead`, `carrierAt`, the `unknown` arm of the chained field (T-P6-210)
- `packages/front/test/fixtures/optional-list-of-unknown/refused.ts`: the rows that pin the refusal; amend `touches` before you edit them

## Instructions
1. Red first: a computed key, a literal one and a name, with no nil and with each; an absent key, a key present with `undefined`, a key every object inherits (a model failure, as today).
2. Admit the read in the rule that admits a list, and emit it as the carrier, narrowed as an element is. If the spec text of `TSL-E101` ("a read or an update of a map of it") changes, reserve a CCR in the claim. An update stays refused.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/record-of-unknown-read.test.ts packages/translate/test/record-of-unknown-read.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1 that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reads of a list and of a record field through `?.` (T-P6-210).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
