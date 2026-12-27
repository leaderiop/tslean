---
id: T-P6-299
title: "A local builder that is frozen or sealed as it is returned is refused: `return Object.freeze(out)`"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27T03:30:04+01:00
size: S
priority: normal
depends_on: [T-P6-294]
human_gate: null
touches:
  - "packages/front/test/fixtures/sealed-builders/**"
  - "packages/front/test/sealed-builders.test.ts"
  - "packages/translate/test/restricted-on-return.test.ts"
  - "packages/translate/test/fixtures/restricted-on-return/**"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/restricted-on-return.test.ts"
  - "packages/front/test/fixtures/restricted-on-return/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/value-sources.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-434
---

# T-P6-299 — restricted on return

> **Filed 2026-12-26 by wf191-impl-T-P6-294**, while implementing T-P6-294 (measured before its change, at fc4d6a946; the change does not move it).

## Goal
A builder that is restricted after its last write, as it leaves the function, extracts.

## Why
```ts
export function build(): readonly number[] { const out = [1]; out.push(2); return Object.freeze(out) }   // Node: [1, 2]; TSL-E313 today
```

`Object.freeze`, `Object.seal` and `Object.preventExtensions` write their first argument, and the bare local is no fresh storage, so the call is refused `TSL-E313` and the local is no builder. `return Object.freeze([...out])` extracts. T-P6-294 asked to keep "a builder that is sealed after its last write" accepted; only the copy ever was.

The call hands the local out exactly as `return out` does (a move): no statement of the frame runs after it, but a `finally` can.

## Read first
- `packages/front/src/lower/receiver-mutation.ts#admittedLocalBuilders` (the `return` case) and `#findReceiverMutations`, `packages/front/src/value-sources.ts#restrictsItsOperand`, spec 007 §4a *The owned local builder*

## Instructions
1. Red first: the three members, on an array, a `Map` and a `Set`; nested (`Object.freeze(Object.seal(out))`); through a cast; in a lambda's own frame; in a `try` whose `finally` reads or updates the builder.
2. Read `return <restricting call>(x)` as the move `return x` is. Every other place for the call (a statement before another write, an argument, a stored value) stays refused.
3. The result is restricted: `writableResults` must leave the function out for an array, so a caller that pushes to the result stays refused.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/restricted-on-return.test.ts packages/front/test/sealed-builders.test.ts` → exit 0, red before the change, every row run in Node
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of the frozen state.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T14:15Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the move out of the frame is one function (`returnedLocal`), read by the lowering, the ownership analysis and the fact of writable results.

### 2026-12-27T14:38Z · obj-O5 · claimed → review
The handoff is in T-P6-344: one branch, `tsl/O5-built-by-calls`, and one entry for both tasks. `readInFinally` stays refused, `TSL-E239`: the call may throw, and that is the reason, not the read.

### 2026-12-27T21:00Z · obj-O5-rev-3 · approved, review → done
The review is in T-P6-344: one branch, one entry for both tasks. `readInFinally` is accepted since T-P6-322, which knows that `push` throws nothing; it runs in Lean against Node.
- **Gate of the train** (T-P6-344, T-P6-299, T-P6-302, T-P6-262, T-P6-322 in one branch, `node scripts/gate.mjs`) on 83e52ed82: 29 checks green, tree 91362bf10. Suites: front 12421, translate 5022, tsir 2394, cli 1095, drt 759, smt 365 passed. Not run here: the full `pnpm check`, which the sentinel makes after the merge.
