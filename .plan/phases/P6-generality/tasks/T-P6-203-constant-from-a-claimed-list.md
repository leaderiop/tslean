---
id: T-P6-203
title: "A module constant that reads `xs ?? d` where a false predicate claims `xs` is refused TSL-E502, although the emitted function is right"
phase: P6
lane: translate
status: in-progress
owner: wf172-impl-T-P6-203
claimed_at: 2026-12-25T10:12Z
size: S
priority: normal
depends_on: [T-P6-197]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/fixtures/array-claimed-nils/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-203 — the reference run is stricter than the function at `xs ?? d`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by the orchestrator, from the review of T-P6-197 (its handoff log records the limit and filed no task). Loud, never a wrong value.

## Goal
The reference run accepts a module constant exactly when the term the translator emits for it has a value in Lean, for every form that takes a value a false predicate claims.

## Why
T-P6-197 made the emitted code and the reference run (`packages/translate/src/model-run.ts`) follow the same choice for a container that a false predicate claims holds only nils. One form is left where they differ: `xs ?? d` passes `xs` on without reading its contents, and the emitted function gives Node's answer, but a constant made from the same call is refused `TSL-E502`. A reference run that disagrees with the emitted term is a second reading of the same rule.

## Read first
- `claimsContents`, `receiver`, `holds` and the rule for `??` in `packages/translate/src/model-run.ts`; the same rule in `packages/translate/src/expr.ts` (T-P6-191, T-P6-197)
- The handoff log of T-P6-197 (the 560 probed constants)

## Instructions
1. Record the refusal red: a constant from `xs ?? d` with a false claim of `xs`, for a claimed `null`, a claimed `undefined`, and both.
2. Make the reference run read the contents where, and only where, the emitted term does. Fix the rule, not the one operator: compare the two for every other form that passes a claimed value on without reading it (`||`, `&&`, `? :`, an argument, a field, a return, an element of a literal), and cover each that differs.
3. Keep refused every constant that Lean fails: a constant accepted wrongly is a soundness bug, a constant refused wrongly is not.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/array-claimed-nils.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for the constants
- [ ] A row for each form of instruction 2, or a line in the handoff that says why it does not differ
- [ ] The refused rows of T-P6-191 and T-P6-197 are unchanged
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What the emitted functions do (T-P6-191, T-P6-197).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
