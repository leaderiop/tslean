---
id: T-P6-639
title: "`ts-lean analyze` says \"encoder bug\" of an optional parameter or a tuple that the function does not read"
phase: P6
lane: drt
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T16:56Z
size: S
priority: normal
depends_on: [T-P6-628, T-P6-643]
human_gate: null
touches:
  - "packages/cli/src/replay-target.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/fixtures/analyze-members/**"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-642.md"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-642
---

# T-P6-639 — An input that the query does not read is no encoder bug

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order. Found by a868d9042a7000864 in the review of T-P6-628; it is older than that task.

## Goal
A counterexample of a function with a parameter that the function does not read is replayed, whatever the type of that parameter is; where replay can make no value of the type, the row says that and blames nobody.

## Why
```ts
export const opt = (x: number, y?: number): number => x - 1
export const pair = (f: readonly [(x: number) => number, number], x: number): number => x - 1
```

```
opt   unconfirmed model — not a confirmed bug (encoder bug: reify opt/y: no default for an unbound option input)
pair  unconfirmed model — not a confirmed bug (encoder bug: reify pair/f: no default for an unbound tuple input)
```

The model leaves such a parameter out, and `defaultOf` (`packages/smt/src/reify.ts`) has a value for a number, a text, a list and a record only. For any other type it throws an `EncoderBug`. Nothing is wrong with the encoder, and the counterexample of `opt` is real: it is lost.

## Instructions
1. Red first: the two functions above; an option that is `null`, `undefined` or both; a tuple of numbers; a union of literals and a union of records; a `Map`, a `Set` and a `Date`; each as a parameter and inside a record.
2. Give each type for which there is a simplest value that value (`undefined` or `null` for an option, by what it admits; the default of each member for a tuple; the first member of a union). A value is made only where it is certain that it has the type.
3. Where there is none (a function, a type that ts-lean does not know), `not replayed: <why>`, as T-P6-628 does for a function in a record.
4. What is left of `EncoderBug` in `defaultOf` is only what cannot happen. Say why in the handoff.

## Acceptance criteria
- [ ] The programs of instruction 1: REFUTED with Lean in agreement where a value exists, else `not replayed`; no line says "encoder bug"; red before the change
- [ ] A parameter that the model does bind is never given a default
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Types that the encoder does not read (they make an answer `unknown`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T16:56Z · obj-O6 · todo → claimed
- Claimed. Branch `tsl/T-P6-639` on T-P6-643, which changes the same test and fixture; it lands after it. `CCR-EL-642` is reserved.

### 2026-12-29T17:22Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/cli/src/replay-target.ts`: an optional function is a parameter that can be left out, and `noValue` there refused it.
