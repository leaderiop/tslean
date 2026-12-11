---
id: T-P0-62
title: "Model `a ** b`: a TSIR operation and a checked `JsNum.pow` (refused TSL-E214 since T-P0-52)"
phase: P0
lane: front
status: in-progress
owner: wf43-impl-T-P0-62
claimed_at: 2026-12-11T02:33:03Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/schema.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/expr-codec-forms.test.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/reify.ts"
  - "lean/TsLean/JsNum*.lean"
  - "lean/TsLean/Tests/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/006-*.md"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "lean/TsLean/Num.lean"
  - "lean/TsLean/Spec.lean"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/exponentiation.test.ts"
  - "packages/translate/test/fixtures/exponentiation/**"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/stmt/input.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - "packages/smt/test/exponentiation.test.ts"
  - "scripts/grids/num.mjs"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-288
---

# T-P0-62 — Exponentiation

> **Status:** `todo` · **Size:** M · **Lane:** front (+ lean, smt) · **Found by:** T-P0-52 (omp-front-58, 2026-09-30).

## Goal

`a ** b` lowered to the TSIR op `floorDiv` until T-P0-52 (`2 ** 3` was `Math.floor(2 / 3)` = 0 in the Lean model and the SMT encoding, 8 in Node — silent); T-P0-52 refuses it (`TSL-E214`). Give it a meaning: a TSIR op (`pow`, a new `NumOp` literal: a new spelling under EL-COMP-005 §8), a checked `TsLean.JsNum.pow` (ECMA-262 Number::exponentiate: `NaN ** 0 = 1`, `1 ** ±Infinity = NaN`, integer results only while safe, a fraction or unsafe result is a model failure), the SMT encoding (or an explicit unsupported), and Node-vs-Lean grid rows.

## Acceptance criteria

- [ ] a Node-derived grid for `**` over the special values and small integers, green in `lake build TsLean.Tests`
- [ ] the translator emits `**`, with Node-vs-Lean rows; the SMT encoder encodes or reports it unsupported
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · note
- T-P0-60 (filed independently for the same `floorDiv` miscompilation) is dropped as absorbed by T-P0-52's refusal. Its instruction 1 names a cheaper route this task may take first: lower `a ** b` to the `lib:es/Math#pow` libCall (same argument order; the facade row is exact for safe integer bases and non-negative exponents and fails `unsupported` otherwise, T-P2-20), which needs no new `NumOp` and no version step; the SMT encoder then reports it unsupported until it encodes `Math.pow`.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/tsir/test/**` → `packages/tsir/test/schema.test.ts`, `packages/tsir/test/version.test.ts`, `packages/tsir/test/expr-codec-forms.test.ts`
