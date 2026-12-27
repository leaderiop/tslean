---
id: T-P6-432
title: '`d["x"]` of a dictionary from outside is proven `undefined` when `d` has no own key `x`, and Node reads it from the prototype of `Object.create({ x: 1 })`; no assumption says so'
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-27T21:26Z
size: M
priority: critical-path
depends_on: [T-P6-421]
human_gate: null
touches:
  - "packages/front/src/no-prototype.ts"
  - "packages/front/test/dictionary-prototype.test.ts"
  - "packages/front/test/fixtures/dictionary-prototype/**"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/translate/test/fixtures/unknown-prototype/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/unknown-prototype.test.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-468
---

# T-P6-432 — A key read of a dictionary that has a prototype of its own

> **Filed 2026-12-27T21:19Z under PROTOCOL §16** by obj-O9; found by obj-O7 in the review of T-P6-421, run again in the front and in Node by obj-O9.

## Goal
What Lean proves about a key read of a dictionary from outside rests on an assumption that the report states.

## Why
`f = (d: Readonly<Record<string, number>>) => d["x"] ?? 0` is accepted, and so is `d[k]`. `f(Object.create({ x: 1 }))` is 1 in Node. The model reads own keys only (`JsMap.ownGetM`), so for a dictionary without own keys the result is 0. The register has the nine realm assumptions and nothing else. `a:realm.6` says that *declared* properties are own; `x` is not declared. A name of `Object.prototype` is no such case: there the model stops.

## Instructions
1. Decide first, in EL-COMP-007 §10, which of two it is: a located entry for each value from outside that such a read can get to, as `a:prototype` does for an `in`; or a sentence in `a:realm.6` with a located reliance at the read, as for a spread. Nearly every program with a dictionary has such a read, so count the entries on the corpus and on the generality projects before the choice.
2. Every other question to a dictionary that sees the prototype, if TSLean accepts it, with its answer here.
3. A dictionary the program makes itself needs no entry. `JSON.parse` neither.

## Acceptance criteria
- [ ] `packages/front/test/dictionary-prototype.test.ts` → exit 0, red before the change
- [ ] The text is false of `Object.create({ x: 1 })` and true of `{}`
- [ ] Hand-applied mutants of each branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)
## Out of scope
- An `in` of an `unknown` value: T-P6-421.
## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
