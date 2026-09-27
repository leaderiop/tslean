---
id: T-P4-01
title: "tsl-value/0 canonical value encoding (TS and Lean)"
phase: P4
lane: drt
status: claimed
owner: omp-lean-p1-07
claimed_at: 2026-09-27T04:52:09Z
size: L
priority: normal
depends_on: [T-P0-01, T-P1-06, T-P1-08]
human_gate: null
touches:
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value.test.ts"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Tests/Value.lean"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-109
---

# T-P4-01 — tsl-value/0 canonical value encoding (TS and Lean)

> **Status:** `todo` · **Size:** L · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P0-01](../../P0-front-end/tasks/T-P0-01-tsir-schema.md), [T-P1-06](../../P1-lean-core/tasks/T-P1-06-jsstring.md), [T-P1-08](../../P1-lean-core/tasks/T-P1-08-map-set-math-object.md)
> **Unblocks:** [T-P4-02](T-P4-02-lean-oracle.md), [T-P4-03](T-P4-03-arbitraries.md), [T-P4-04](T-P4-04-ts-runner.md)

## Goal

One JSON encoding (`tsl-value/0`) represents every TS value the model supports, **losslessly** for the comparison's purposes: numbers as tagged `{int:"…"}|{frac:"…"}|"NaN"|"+Inf"|"-Inf"|{negZero:true}`, strings as UTF-16 unit arrays when they contain lone surrogates, `undefined` distinct from a missing key, records with declared key order, union variants by tag, maps/sets as ordered entry lists, and shared references as ids. Encoders/decoders exist in TS and in Lean (`Lean.Json`) with round-trip tests.

## Why

Plain `JSON.stringify` erases −0, turns NaN/∞ into `null`, can't express `undefined` or identity, and mangles lone surrogates, so a naive comparison would miss exactly the bugs DRT exists to catch (review T10d, R-10).

## Read first

- [08 D-8](../../../../.research/08-review.md)
- [JsNum semantics](../../../reference/JSNUM-semantics.md)
- Lean core `Lean.Json` API

## Deliverables

- `value.ts` (encode/decode, guided by a TsirType)
- `Value.lean` (the same, for JsNum/JsString/List/records via generated instances; the translator emits `ToTslValue`/`FromTslValue` instances per record/union in P4-02)
- spec 009 + a CCR row
- round-trip tests on both sides over a shared golden file of values

## Instructions

1. −0: the TS encoder emits `{negZero:true}`; the Lean model has no −0, so the **comparator** treats `negZero` = `int 0` except where the spec says sign-observing (refused anyway). Document this in 009.

## Acceptance criteria

- [ ] `pnpm vitest run packages/tsir/test/value.test.ts` passes
- [ ] `lake build TsLean` passes the Lean round-trip `#guard`s
- [ ] the shared golden value file decodes identically on both sides
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- JSON can't hold a lone surrogate reliably across tools, which is why strings with lone surrogates use the unit-array form.

## Out of scope

- Generators (T-P4-03)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
