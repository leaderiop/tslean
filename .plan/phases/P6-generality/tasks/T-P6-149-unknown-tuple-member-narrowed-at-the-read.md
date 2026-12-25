---
id: T-P6-149
title: "A tuple member of type `unknown` narrowed where it is read: `typeof t[0] === \"string\" ? t[0].length : 0` emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf153-impl-T-P6-149
claimed_at: 2026-12-25T02:12Z
size: S
priority: normal
depends_on: [T-P6-111]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/fixtures/unknown-tuple-member-narrowing/**"
  - "packages/translate/test/fixtures/typeof-value-in-constants/narrowed.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-149 — A tuple member of type `unknown` narrowed where it is read emits ill-typed Lean

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf146-impl-T-P6-111`, who met it in a probe for T-P6-111.

## Goal
A read `t[k]` of a tuple member of type `unknown`, at a kind the checker narrowed it to, extracts that kind from the carrier, as a read of an element of `unknown[]` does.

## Why
Measured on the branch of T-P6-111, through the real Lean compiler:

```ts
function direct(t: [unknown, string]): number { return typeof t[0] === "string" ? t[0].length : -1 }
```

is emitted as `TsLean.JsString.length t.1`, and Lean rejects the module (`t.fst has type Unknown but is expected to have type JsString`). The same read of an `unknown[]` goes through `carrierAt`; `emitTupleRead` never calls it. `const x = t[0]` followed by a test of `x` is right. Loud, never a wrong value, but the whole module does not build.

## Read first
- `emitTupleRead`, `emitIndex`, `carrierAt` and `isMonadic` (case `index`) in `packages/translate/src/expr.ts`; T-P6-100, T-P6-104, T-P6-111

## Instructions
1. Record the constant and the function red.
2. Take the projection through `carrierAt` when the member is `unknown`. The extraction binds, so the tuple case of `isMonadic` must say so.
3. The reference run (`model-run.ts#indexRead`) already narrows such a member. Drop the sentence about the rejected emission from the header of the fixture `typeof-value-in-constants/narrowed.ts`.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/unknown-tuple-member-narrowing.test.ts` → exit 0: every kind, Node against the real Lean compiler, in a `?:`, an `if` and a lambda body
- [ ] `npx vitest run packages/translate/test/typeof-value-in-constants.test.ts` → exit 0
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or deferred to the sentinel, §9.2)

## Out of scope
- A computed tuple index; an optional tuple member (`[string, unknown?]`, refused by the front end).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
