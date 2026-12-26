---
id: T-P6-294
title: "`push`, `pop` and `sort` on a sealed or frozen local array complete in the model, and Node throws"
phase: P6
lane: front
status: in-progress
owner: wf191-impl-T-P6-294
claimed_at: 2026-12-26T10:45Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/value-sources.test.ts"
  - "packages/front/test/fixtures/sealed-builders/**"
  - "fixtures/README.md"
  - "packages/front/test/sealed-builders.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-409
---

# T-P6-294 — sealed array is no builder

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
A builder is storage the program can still extend and write.

## Why
```ts
export function sealPush(): number { const o = Object.seal([1]); o.push(2); return o.length }   // Node: TypeError, not extensible
```

`value-sources.ts#isFreshStorage` follows the operand that `Object.freeze`, `Object.seal` and `Object.preventExtensions` return, so the local counts as an owned builder and the write is emitted as a concatenation. Lean then proves that the function completes. Field writes on records were protected against this (`isPlainRecordAllocation`, T-P0-48 review F1); array, `Map` and `Set` builders were not (`admittedLocalBuilders`). The three members have no cast in the source for `seal` and `preventExtensions`, so no assumption covers it.

## Read first
- `packages/front/src/value-sources.ts#isFreshStorage`, `packages/front/src/lower/receiver-mutation.ts#admittedLocalBuilders` and `#isPlainRecordAllocation`

## Instructions
1. Red first: `push`, `pop`, `sort`, `splice` after `seal`, `freeze` and `preventExtensions`; through a const, a user function that returns the sealed value, a conditional, and a cast; in a loop that may not run.
2. Use the rule records already have, for every builder kind. Freezing a `Map` or a `Set` does not stop `set` or `add` in JavaScript: keep those accepted and pin them against Node.
3. A builder that is sealed after its last write stays accepted.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/sealed-builders.test.ts packages/front/test/receiver-mutation.test.ts` → exit 0, red before the fix
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of the frozen state.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
