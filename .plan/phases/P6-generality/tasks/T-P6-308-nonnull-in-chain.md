---
id: T-P6-308
title: "A false `!` inside an optional chain gives `undefined` in Lean where Node throws: `o?.a[0]!.b`, `o?.a.find(p)!.toString()`"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T13:02Z
size: S
priority: critical-path
depends_on: [T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/src/expr/assume-cast.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/model-run/expr/assume-cast.ts"
  - "packages/translate/src/model-run/evaluation.ts"
  - "packages/translate/src/model-run/run.ts"
  - "packages/front/src/lower/expr/assume-cast.ts"
  - "packages/translate/test/nonnull-in-chain.test.ts"
  - "packages/translate/test/fixtures/nonnull-in-chain/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "fixtures/README.md"
  - "packages/translate/src/chain-link.ts"
  - "packages/translate/test/nonnull-in-chain-values.test.ts"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - "packages/translate/src/operations.ts"
  - "packages/translate/test/operations.test.ts"
  - "spec/changes/CCR-EL-441.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-441
---

# T-P6-308 — A false `!` inside an optional chain gives `undefined` in Lean where Node throws: `o?.a[0]!.b`, `o?.a.find(p)!.toString()`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A `!` that is false is a fault inside an optional chain, as it is outside one.

## Why
```ts
o?.a[0]!.b                            // o = { a: [] }: Node TypeError, Lean undefined (a:nonNull.4)
o?.a.find((x) => x > 5)!.toString()   // o = { a: [1] }: Node TypeError, Lean undefined (a:nonNull.1)
```
The chain and the `!` share one nil in the emitted term, so a nil of the element reads as a nil of `o`.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/expr.ts`

## Instructions
1. Red first: both programs, a `!` in the middle and at the end of a chain, on a call result, on an index and on a field.
2. Keep the two nils apart: only a nil of a `?.` receiver short-circuits the chain; a nil under `!` faults.
3. A true `!` and a chain with no `!` emit the same Lean as before.

## Acceptance criteria
- [ ] both programs fault in Lean on the inputs above and equal Node on inputs where `!` is true
- [ ] `npx vitest run packages/front/test/nonnull-in-chain.test.ts packages/translate/test/nonnull-in-chain.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T18:28Z · wf198-impl-T-P6-263 · plan amendment (PROTOCOL §6 step 5)
- Paired with T-P6-384: `chainIndexD` (`chainIndex({ a: [] })`) extracts since T-P6-263 and shows the same wrong value. Claim both and merge both; the fix here makes its row right.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/optional-chain.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/field.ts`, `expr/index-read.ts`, `expr/assume-cast.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-27T13:02Z · obj-O1 · claimed with T-P6-384 (slice of O1)
- The way: the `!` of a chain takes the receiver of its last link apart. A nil receiver skips the chain, as before; with a receiver that is there, a nil under the `!` is the same model failure as under a `!` outside a chain. A chain with no `!` is not touched. `touches` narrowed to that.

### 2026-12-27T20:38Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the guard that lists who imports from `convert.ts`; `expr/assume-cast.ts` does now.
