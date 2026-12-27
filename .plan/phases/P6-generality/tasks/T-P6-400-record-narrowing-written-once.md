---
id: T-P6-400
title: "The narrowing of a record inside a claimed type is written out on every path to it: the Lean text has a size exponential in the depth of the type"
phase: P6
lane: translate
status: claimed
owner: obj-O7
claimed_at: 2026-12-27T10:14Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/test/record-narrowing-once.test.ts"
  - "packages/translate/test/fixtures/record-narrowing-once/**"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-400 — the narrowing of a record, written once

> A slice of O7, filed and claimed 2026-12-27T10:14Z by obj-O7 from the line about `elementNarrowing` under O7 (found by T-P6-388).

## Goal
A pair of records that a claim narrows is written once in the emitted Lean, however many paths lead to it.

## Why
A list of a record under n levels that each mention the next twice, filtered by a predicate that claims `v: number` of `v: number | undefined` at the end: 0.17 MB of Lean for 8 levels, 3.0 MB for 12, 12.8 MB for 14.

## Read first
- `packages/translate/src/expr/element-narrowing.ts`
- The handoff of T-P6-274: the same decision on the output (a limit in size, the text below it unchanged)

## Instructions
1. Red first: a bound on the size of the text, not on the time.
2. From a size on, a pair met more than once is a function named by a `let`. Below it the text stays. State the limit and its reason, and test its edge.
3. Force each form: the same values, order and faults, against Node in real Lean.
4. The scripts of the repository close the same theorems in both forms.
5. Measure the size of the text and the time of Lean before and after.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/record-narrowing-once.test.ts` → exit 0, the bound red before the fix
- [ ] No program of the repository changes (`scripts/compare-outputs.mjs`)
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The conditional that gives a tag (line under O7) and the types without a declaration (T-P6-382): other causes, see the log.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T10:14Z · obj-O7 · filed and claimed
- **Three causes, not one.** Here the same *function* is written at each place that applies it: a local function says it once. In T-P6-382 it is a *type* that has no name in TSIR. For the conditional that gives the tag it is the *rest of the literal* that is written in both branches: the check of the tag has to take the value the conditionals give. No `let` of a term covers the three.
- This one first: a record that mentions another twice (`start` and `end`, `billing` and `shipping`) is common. The tag changes `emitSpreadMerge`, which `tsl/O5-one-type-of-a-union` changes too, so it waits for that merge.
- Shared with T-P6-262 (claimed): `element-narrowing.ts`, where that task changes one message of `elementNarrowing`.
