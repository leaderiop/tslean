---
id: T-P6-216
title: "Reads of a tuple that are refused: `t?.[1]`, `t?.length`, and `t.length` where a member is `unknown`"
phase: P6
lane: translate
status: in-progress
owner: wf177-impl-T-P6-216
claimed_at: 2026-12-25T16:59:36Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/translate/src/expr.ts"
  - "packages/front/test/reads-of-an-absent-tuple.test.ts"
  - "packages/front/test/fixtures/reads-of-an-absent-tuple/**"
  - "packages/translate/test/reads-of-an-absent-tuple.test.ts"
  - "packages/translate/test/fixtures/reads-of-an-absent-tuple/**"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/fixtures/tuples/refused.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - "packages/translate/test/fixtures/optional-element-both-nils/refused.ts"
  - "packages/front/test/optional-list-of-unknown.test.ts"
  - "packages/front/test/fixtures/optional-list-of-unknown/refused.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-216 — reads of an absent tuple

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-210: found by the probe of that task, with no `?.` in play unless said. Loud: a located refusal.

## Goal
A member and the length of a tuple are read through `?.` at each nil, and the length of a tuple does not depend on the types of its members.

## Why
```ts
export function member(t: readonly [string, number] | undefined): number | undefined { return t?.[1] }
export function arity(t: readonly [string, unknown]): number { return t.length }
```
is refused: `member` TSL-E500 "a read `t?.[k]` of an optional tuple has no emission (a tuple is a product, not a list)", `arity` TSL-E101. A member is a projection of the payload, as a field of a record is, and `(o?.f)` is emitted; the length is the arity.

## Read first
- `packages/translate/src/expr.ts`: `emitTupleRead`, `receiverTuple`, the `field` case (the tuple receiver, the chained field), `chainOption`
- `packages/front/src/lower/unknown-uses.ts`: the `field` case

## Instructions
1. Red first: a member and the length, at `undefined`, `null` and both, with a member that is `unknown`, one that may be `undefined`, and one that may be `null` (its two nils would be kept apart: refused, located, as for a field).
2. Emit the projection over `chainOption`; a member that is `unknown` is the carrier (`carrierAt`).

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/reads-of-an-absent-tuple.test.ts packages/translate/test/reads-of-an-absent-tuple.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1 that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reads of a list and of a record field through `?.` (T-P6-210).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
