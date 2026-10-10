---
id: T-OUT-17
title: "A total-looking callee that fails in the model (unsafe integer, non-integral) is a Lean elaboration error at the constant, not a located refusal"
phase: OUT
lane: translate
status: in-progress
owner: impl-out17
claimed_at: 2026-10-10T22:00Z
size: S
priority: normal
depends_on: [T-OUT-15, T-OUT-18]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/fixtures/constant-initialiser-17/**"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-233
decision: [D-05]
findings: [C10.14]
fulfils: []
relates: [T-OUT-15, T-OUT-13]
---

# T-OUT-17 — A total-looking callee that fails in the model (unsafe integer, non-integral) is a Lean elaboration error at the constant, not a located refusal

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-15 implementation (`[impl-out15]`). Coverage, not soundness: the refusal below is conservative and located.

## Goal
A constant whose initialiser reaches an operation that leaves the verified model (`dbl(2 ** 60)`: `ModelError.unsafeNumber`) is refused `TSL-E502` located at the constant, or evaluated when the model has the value, instead of the module failing to elaborate.

## Why
T-OUT-15 evaluates a binding initialiser in `JsResult Empty` and proves the run is `some` with `rfl`. A callee whose run is a model failure (or divergence) therefore makes Lean report `Application type mismatch` at the constant (no value is invented: sound, loud), but the whole module stops elaborating where every other uncoverable form is a located refusal. The class is wider than an unsafe integer (T-OUT-15 review): a non-integral number (`1 / 2`, `0.1 + 0.2`, `Math.floor(1.5)` written directly in an initialiser, e.g. `packages/front/test/fixtures/origin/input.ts#esMathFloor`), `Number.MAX_SAFE_INTEGER + 1`, an overflow of a product, and a `for…of` over a few hundred elements (`maximum recursion depth has been reached`) all make the module fail to elaborate, where `main` refused the constant located. A direct initialiser is as exposed as a callee. The translator cannot run the computation; options are a conservative static check on literal arguments, or a refusal route from `verify`'s Lean log.

## Findings addressed
- **C10.14**: closed by Deliverables.

## Decision
- **D-05:** the choice is the implementer's, recorded in the handoff.

## Read first
- `packages/translate/src/funs.ts#evaluationBlocker`, `#emitConstant`; the handoff of T-OUT-15; `packages/translate/test/constant-calls-function.test.ts`.

## Deliverables
1. Probe real Lean with `dbl(2 ** 60)`, `half(1.5)`-style arguments, `x / 0`. 2. Choose (D-05, implementer): a static argument check for literal-only initialisers, or document the elaboration error as the contract and make `verify` map it to the constant's source span. 3. Test: Node vs real Lean; the failing form is located.

## Acceptance criteria
- [ ] The new test passes against real Lean and Node: `pnpm exec vitest run packages/translate/test/constant-initialiser-17.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED, at least 10.
- [ ] Corpus and TSIR goldens byte-identical or each change justified.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A constant is evaluated once at module load, in source order: a value Lean holds must be the value Node computes, or the refusal stays.

## Out of scope
- The order of constants and functions (T-OUT-13); the rule of T-OUT-15 for throwers, recursion, `while` loops and externals.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
