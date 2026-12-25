---
id: T-P6-210
title: "`xs?.[0]` on `unknown[] | undefined` is refused TSL-E101 where `xs[0]` on `unknown[]` is accepted"
phase: P6
lane: front
status: in-progress
owner: wf176-impl-T-P6-210
claimed_at: 2026-12-25T12:26:55Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - "packages/front/test/fixtures/unknown-passthrough-params/refused.ts"
  - "packages/front/test/optional-list-of-unknown.test.ts"
  - "packages/front/test/fixtures/optional-list-of-unknown/**"
  - "packages/translate/test/optional-list-of-unknown.test.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - ".reports/tsl/census/qadi.json"
  - "packages/translate/test/fixtures/optional-list-of-unknown/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-210 — an element of an optional list of `unknown` values

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf175-impl-T-P6-207: found by the probe of that task. Loud: a located refusal.

## Goal
`xs?.[i]` on a list of `unknown` values that may be `undefined`, `null` or both is read as `xs[i]` is on the list.

## Why
```ts
function show(v: unknown): string { return typeof v === "string" ? v : typeof v }
function first(xs: unknown[] | undefined): string { return show(xs?.[0]) }
```
is refused: "an `unknown` value used as the object of an element read". The `index` case of the walk admits a receiver that is itself an array or a tuple, and not an option of one. The translator already emits the read: the absent receiver is the carrier's own `undefined` (T-P6-207 tests it on a hand-built TSIR, at both nils).

## Read first
- `packages/front/src/lower/unknown-uses.ts`: the `index` and `field` cases, `admittedShape`, `passthroughRecords`
- `packages/translate/src/expr.ts`: `emitIndex`, `chainOption`; `packages/translate/src/types.ts`: `readsCarrierElement`

## Instructions
1. Record the refusal red for `unknown[]` with `undefined`, with `null` and with both, and for `Record<string, unknown>` under `?.[k]`.
2. Admit the receiver through one rule that looks through its nils, for each chained form that is accepted with no nil (`?.length` too). Keep every other refusal.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/optional-list-of-unknown.test.ts packages/translate/test/optional-list-of-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each nil, an empty list, an element `null` and an element `undefined`
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The `?.` forms on a receiver with both nils (T-P6-207).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
