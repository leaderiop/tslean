---
id: T-P5-06
title: "JSON adapter"
phase: P5
lane: adapters
status: in-progress
owner: wf9-impl-T-P5-06
claimed_at: "2026-11-30T02:52:59Z"
size: M
priority: normal
depends_on: [T-P1-08, T-P3-04, T-P4-05, T-P2-10]
human_gate: null
touches:
  - "packages/front/src/adapters/json.ts"
  - "lean/TsLean/Lib/Json.lean"
  - "packages/translate/src/adapters/json.ts"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/front/src/registry/json.ts"
  - "spec/components/008-tsl-diagnostics.md"
  # §6.3 amendment (T-P5-06 handoff): JSON.stringify is an ES built-in, so its admission is a catalogue form (D-03), its
  # emission a facade row, its constant reference run a model-run row; the Lean module joins the TsLean import block
  - "lean/TsLean.lean"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/adapter-json.test.ts"
  - "packages/front/test/fixtures/adapter-json/**"
  # the normative text (EL-COMP-011 §12) and its CCR
  - "spec/components/011-effect-adapter.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
  # the DRT acceptance ("DRT green on JSON-using corpus functions"): a corpus module and its regenerated artifacts (D-11, R1/R3)
  - "fixtures/apps/json-keys.ts"
  - "fixtures/README.md"
  - "scripts/run-check.mjs"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/verify.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
kpis: [TSL-C1]
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-248
---

# T-P5-06 — JSON adapter

> **Status:** `in-progress` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P1-08](../../P1-lean-core/tasks/T-P1-08-map-set-math-object.md), [T-P3-04](../../P3-ownership/tasks/T-P3-04-exactness.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md), [T-P2-10](../../P2-translator/tasks/T-P2-10-cli-verify-report.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md), [T-P6-03a](../../P6-generality/tasks/T-P6-03a-generality-proofs-a.md), [T-P6-03b](../../P6-generality/tasks/T-P6-03b-generality-proofs-b.md), [T-P6-03c](../../P6-generality/tasks/T-P6-03c-generality-proofs-c.md)

## Goal

`JSON.parse` becomes a boundary: its result is `unknown`-typed and must be narrowed by verified guards, or cast (ASSUMED). `JSON.stringify` of exact records/arrays/primitives is modelled (key order, number formatting incl. NaN/∞ → `null`, string escaping).

## Why

JSON is the most common trust boundary in business code. The legacy pipeline grew a special Json domain one idiom at a time (CCR-EL-062…065); here it's one adapter.

## Read first

- `spec/components/006-jsnum-semantics.md` (the JSON rows)
- `spec/components/007-ownership-tier1.md` (exactness)

## Deliverables

- the adapter pieces + tests + DRT coverage

## Instructions

1. `JSON.stringify` on non-exact values is refused (T-P3-04 rule).

## Acceptance criteria

- [ ] tests pass; DRT green on JSON-using corpus functions
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `JSON.stringify` escapes lone surrogates as `\uXXXX` (well-formed stringify, ES2019). Model that exactly.

## Out of scope

- A `JSON.parse` reviver

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
