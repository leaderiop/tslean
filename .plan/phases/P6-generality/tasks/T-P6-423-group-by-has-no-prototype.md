---
id: T-P6-423
title: '`"toString" in v` of what `Object.groupBy` makes was proven `true`, and Node answers `false`'
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-27T20:36Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/test/fixtures/no-prototype/**"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/translate/test/fixtures/no-prototype-record/**"
  - "packages/translate/test/no-prototype-record.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: ["2a168d7df", "0dd17df36", "0e079a271"]
ccr: CCR-EL-459
---

# T-P6-423 — What `Object.groupBy` makes, asked `k in v`

> **Filed 2026-12-27T20:36Z under PROTOCOL §16** by obj-O9: the part of T-P6-421 that the coordinator ordered to land first and alone. T-P6-421 stays open for what comes from outside.

## Goal
A program in which an object without a prototype that it makes itself can get to an `in` of an `unknown` value is refused.

## Why
`const v: unknown = Object.groupBy(xs, (): string => "a"); return typeof v === "object" && v !== null && "toString" in v` was accepted. Lean proved that it never answers `false`; Node answers `false`. No caller is needed for it.

## Read first
- `packages/front/src/no-prototype.ts`: what it follows, and the one thing that stops a way (the type)
- spec 007 §10, *An object without a prototype*

## Instructions
1. By origin, not by name: the catalogue marks the built-in (`facts.nullPrototype`). The declaration that calls it is refused where the object can get to the question.
2. Everyday use stays accepted: read by key, through `Object.entries`, answered, asked with `Object.hasOwn`, copied with `Object.fromEntries`.

## Acceptance criteria
- [x] `packages/front/test/no-prototype.test.ts` and `packages/translate/test/no-prototype-record.test.ts` → exit 0
- [x] Hand-applied mutants of each branch are killed
- [x] `node scripts/record-tsir.mjs --check` → exit 0 (the reviewer's run, on the code of the merged train)
- [x] `pnpm check` → deferred to the sentinel, PROTOCOL §9.2

## Out of scope
- An object that comes from outside the program: T-P6-421.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T20:48Z · obj-O9 · claimed → review
- Did: the catalogue marks a built-in whose result has no prototype (`facts.nullPrototype`, true on `Object.groupBy` only). `packages/front/src/no-prototype.ts` follows such an object from the call; where it can get to an `in` of an unknown value, the declaration that calls the built-in is refused with TSL-E214 (CCR-EL-459; spec 007 revision 1.55 §10). Read by key, through `Object.entries`, answered, asked with `Object.hasOwn` and copied with `Object.fromEntries` stay accepted.
- Why: a false result. `f` puts `Object.groupBy(xs, () => "a")` in an `unknown` and asks `typeof v === "object" && v !== null && "toString" in v`. Node answers false; Lean proved `f xs ≠ pure false` (axioms propext and Quot.sound).
- Acceptance: `npx vitest run packages/front/test/no-prototype.test.ts` exit 0, 50 tests; with the reviewer's `packages/translate/test/no-prototype-record.test.ts` 54. `node scripts/record-tsir.mjs --check` exit 0, 425 recordings, on 0a2c897a2 (base c4354cd51); it has to run again on the tree that merges. Steps 50, 74, 75, 77, 81 and 90 exit 0 on the same commit. 22 related test files: 1103 of 1105, the 2 red ones were the golden of the catalogue; it was made again and that file is 13 of 13. No `pnpm check`.
- Tree: b5762c6757372078249f724bc8b1bb73cc5ee68b (fa9728e5e, two commits: mine and the reviewer's); base d2a746bf7.
- Baseline-only: no
- Probes: 42 mutants by hand; 6 survived at first, 8 rows were added, then all 42 were killed. The reviewer wrote 94 hostile programs and found no false result.
- Regenerated artifacts: `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json` (only `nullPrototype` is new); no corpus report and no digest.
- Flakes: none seen
- Evidence: 6aa154608, fa9728e5e (before the rebase)
- Deviations: 1. The work was asked for inside T-P6-421 and got a number of its own to merge first; the commit subjects still say T-P6-421.
- Open: an object that comes from outside the program can lack the prototype too. That is not covered here; it is an assumption in T-P6-421 (CCR-EL-460, branch `tsl/T-P6-421-outside`, not reviewed). `import.meta` had no row when this was written; its row comes with T-P6-421.
- Next: merges after the front train. After the rebase: `record-tsir --check`, then the two test files.

### 2026-12-27T21:04Z · obj-O7-rev-421 · review → done
- Did: reviewed the refusal of obj-O9 (`packages/front/src/no-prototype.ts`, the fact `nullPrototype`, spec 007 §10). Added by the reviewer: `packages/translate/test/no-prototype-record.test.ts` with its fixture, a comment, and the sentence of §10 on a group by a union of names.
- Acceptance: as ticked. The two test files: 54 tests, exit 0. `packages/front` whole: 12,471 tests, exit 0. `packages/tsir` whole: 2,394 tests, exit 0. The mutants (42 killed) are the author's run, not repeated by the reviewer.
- Tree: afdb7a65161b0a832fbbd80c8dd3cf0e67ba3463 before this entry; base acfdd16d4
- Baseline-only: no
- Probes: 94 programs that try to lose the mark on the way to the question (generic functions, class field, closure, spread, second module, async, containers, recursion, nested groups): none is accepted with a false answer. Everyday use stays accepted: read by key, entries, count per group, the groups answered, union keys.
- Regenerated artifacts: `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json`; it differs by the new fact alone, `true` for `Object.groupBy` only
- Flakes: none
- Evidence: this entry
- Deviations: 1. A group by a union of names is a record and stops the way; only the translator (`TSL-E512`) keeps it from an `unknown`. Accepted, and pinned by the reviewer's test. 2. The comments in the code and the tests name T-P6-421, under which the work was made; the spec names T-P6-423.
- Open: values that come from outside the program: T-P6-421.
- Next: whoever gives a record a conversion to `unknown` or to a dictionary changes `#canHold` first.
