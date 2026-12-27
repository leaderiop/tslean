---
id: T-P6-412
title: "A function that takes or returns an `unknown` value is never compared with Node: the value has no form on the wire"
phase: P6
lane: drt
status: claimed
owner: obj-O9
claimed_at: 2026-12-27T19:15Z
size: L
priority: critical-path
depends_on: [T-P6-411]
human_gate: null
touches:
  - ".reports/tsl/drt/ceilings.json"
  - ".reports/tsl/drt/divergences.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/nightly.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/unknown-values.test.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/no-codec-agreement.test.ts"
  - "packages/translate/test/oracle-parity-end-to-end.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/unknown-codec.test.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/translate/test/unknown-passthrough-params.test.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/tsir/test/unknown-value.test.ts"
  - "scripts/drt-mutation.mjs"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "tests/drt-mutation-survivors.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-455
---

# T-P6-412 — `unknown` on the wire

> **Filed 2026-12-27T18:33Z under PROTOCOL §16** by obj-O9, on the coordinator's order. Case of O4; O9 names it too.

## Goal
Every exported function that takes or returns an `unknown` value is compared with Node.

## Why
31 exported functions of 10 corpus modules are not run, all for the reason `UNKNOWN_NO_CODEC` in `packages/translate/src/codec.ts`, and all 171 mutants that are not compared are theirs. The model `TsLean.Unknown` is an ordinary data type and can run. The refusal says that the wire has no `null`; it has one since T-P6-56. T-P6-314 needs this too.

## Read first
- `TsLean.Unknown` in `lean/TsLean/Value.lean`, with `getProp`: a key that is not there is a model failure
- `encodeUntypedAt` in `packages/tsir/src/value.ts`, EL-COMP-009 §1, §7.3 and §8.7
- The line about a thrown dictionary under O1 in `.plan/OBJECTIVES.md`

## Instructions
1. Encode and decode `Unknown` in Lean and in TypeScript. A value of `Unknown.other` (a function, a symbol, a bigint, a `Date`, a `Map`, a class instance) has no form: name it in the report.
2. The generator draws what a caller may pass and the wire can carry: also `undefined`, NaN, the infinities, -0, empty and nested lists and objects, and keys such as `__proto__` and `constructor`. It draws keys and paths of the same case from the value, so that most reads find their key.
3. No case holds one object twice; the encoding keeps the key order that JavaScript gives.
4. A divergence is a false result: to the coordinator at once, with a smallest program.
5. Lower the ceilings of T-P6-411 in the same commit.

## Acceptance criteria
- [ ] The three new test files → exit 0, red before the change
- [ ] Each of the 31 functions runs, or its remaining reason is named
- [ ] Each of the 171 mutants has a verdict from compared cases, or the reason is named; the share of cases outside the model per function is in the handoff
- [ ] A row for each kind of value in item 2, in both directions
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Reading `unknown` values in more programs: T-P13-03.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
