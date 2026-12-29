---
id: T-P6-632
title: "The exchange format between Node and Lean has `Date` and `null`, so the date functions of a library are compared"
phase: P6
lane: drt
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T15:57Z
size: L
priority: critical-path
depends_on: [T-P6-314, T-P6-610]
human_gate: null
touches:
  - "packages/tsir/src/value.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/tsrunner.ts"
  - "lean/TsLean/Oracle.lean"
  - "packages/cli/test/dates-against-node.test.ts"
  - "spec/components/009-drt-encoding.md"
kpis: [TSL-S3, TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-632 — `Date` and `null` in the exchange format

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7-rev-421 on the coordinator's order (the objective of T-P6-314), from the first run of that task.

## Goal
A function that takes or gives a `Date`, or a value that may be `null`, runs in Node and in Lean on the same inputs.

## Why
In the trial run of T-P6-314, 47 of the 67 values of tempo that go end to end were not run: `tsl-value/0` has no form for a `Date`, and `null` alone (an option whose `none` is `null`) has none either. Nearly the whole score of that library rests on functions that no test has compared.

## Instructions
1. A `Date` is its time value (EL-COMP-007 §10, realm.7). **An invalid `Date` (NaN) is a value of the format and is drawn often**; so are the largest and smallest time values, and dates around a change of the local offset.
2. **`null` and `undefined` stay apart** on both sides, in every type that has one, the other or both. An answer `null` where the model says `undefined` is a difference.
3. A `Date` that a call changes is seen: the arguments after the call are compared as today. Say what holds when one `Date` is given twice.
4. A regular expression stays out. The report gives the reason.
5. **Inputs that reach the work** (coordinator, 2026-12-29). `fixedLengthByOffset` of tempo threw in all 200 cases and `parseNumber` of std-semver in 193. They get inputs that the library itself passes to them, from its tests or its callers, and not ones chosen by hand to come out equal.
6. For every function that `Date` and `null` open, the page says how many cases gave a value. One that only threw is not counted as compared.
7. Run the three libraries again, and raise the guarded numbers of T-P6-314.

## Acceptance criteria
- [ ] An invalid `Date` crosses in both directions, and a model that takes it for a valid one is found
- [ ] A model that gives `undefined` for `null`, and the reverse, is found
- [ ] `fixedLengthByOffset` and `parseNumber` return in a good part of the cases, with inputs of the library's own
- [ ] The number of compared declarations per library, before and after, by name
- [ ] Any difference from Node is told to the coordinator at once and filed before this task closes
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
