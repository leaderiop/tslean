---
id: T-P6-189
title: "`=== null` and the truthiness of a value a false predicate claimed to be a nil answer by the claim"
phase: P6
lane: translate
status: dropped
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P6-179]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/tests-of-a-false-nil-claim.test.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/fixtures/tests-of-a-false-nil-claim/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-189 — tests of a value falsely claimed to be a nil

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf164-impl-T-P6-179`.

## Goal
A comparison with a nil and a truthiness test of a value a type predicate claimed to be `null` or `undefined` give Node's answer, or fail the model. They never give the answer of the claimed nil.

## Why
A silent wrong value, read in the Lean text emitted on T-P6-179's branch:

```ts
type Text = string | number | boolean
const nil = (x: Text | null): x is null => x !== true
export function compared(x: Text | null): boolean { return nil(x) ? x === null : false } // Lean: if nil then true else false
export function truthy(x: Text | null): boolean { return nil(x) ? !x : false } // Lean: if nil then (!false) else false
// compared("ab"), truthy("ab"): Node false, Lean true
```

The same holds with `x: Text | null | undefined` claimed `null`. The `eq` form decides `nil === nil` from the two types (`nilOperandKind`), and a condition tests the read at its claimed type (`conditionOf`, `heldType`): both take the read where it is held (`{ held: true }`), so `narrowedNil` never checks it. T-P6-179 fixed the same for `typeof`, `Array.isArray` and `instanceof`.

## Read first
- `nilOperandKind`, the `eq` form, `conditionOf`, `heldType`, `narrowedNil` and the `typeTest` form in `packages/translate/src/expr.ts`; T-P6-133, T-P6-179, T-P6-180
- the text test of `packages/translate/test/narrowed-to-nil.test.ts` (function `tested`): it pins that such a comparison is not checked

## Instructions
1. Record the failure red: `===`, `!==` with either nil, `!x`, `if (x)`, `&&` and `||` of a local, a field, a tuple member and an array element, each claimed to be a nil.
2. Test the option where it is held, or check the claim. Keep `Run.testsHeld` of `model-run.ts` in step (add it to `touches` if it changes).

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/tests-of-a-false-nil-claim.test.ts` → exit 0, every row run in Node and in the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The refusal of a constant with a false nil claim: T-P6-180.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T06:00Z · orchestrator · todo → dropped (duplicate of T-P6-191)
- T-P6-191 describes the same defect, with more shapes (`x === y`, a tested `||`, the reference run). It takes over this task's union, tuple-member and array-element cases and the row of `narrowed-to-nil.test.ts`. T-P6-EXIT waits on T-P6-191.
