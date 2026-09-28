---
id: T-P1-19
title: "typeAt diagnostic contract, collect-before-lower ordering, and the union-annotation landing"
phase: P1
lane: lean
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T13:05:00Z
size: L
priority: normal
depends_on: [T-P1-18]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/hardening.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/fixtures/union-capability/"
  - "fixtures/golden/tsir/manifest.json"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-138
---

# T-P1-19 — typeAt diagnostic contract, collect-before-lower ordering, and the union-annotation landing

> **Status:** `claimed` · **Size:** L · **Lane:** lean · **Priority:** high
> **Depends on:** [T-P1-18](T-P1-18-annotation-site-resolution.md)
> **Unblocks:** TSL-C1 re-measurement (E103 below 69)

## Goal

One atomic landing of the three pieces proven in the T-P1-18 diagnosis:
1. **typeAt diagnostic contract:** `expr.ts`'s `typeAt` stops casting mapper diagnostics to `TsirType` — all ~24 call sites propagate the diagnostic (the enclosing expression/function refuses with the mapper's sharp code) instead of silently emitting invalid IR.
2. **Collect-before-lower ordering:** `buildProgram` runs `collectTypeDecls` per file BEFORE `lowerModuleDeclarations`, so alias/ids registrations are live at annotation sites.
3. **The registered-union shortcut:** a checker-constituent re-expansion of a REGISTERED union alias resolves to the union's own ref (`typeToString` prints the alias name; the equality drives the ref).

The 13 corpus tests that pinned the previously-corrupted shapes are updated to the CORRECT shapes (never suppressed), goldens regenerated with the capability, and the census re-run with the determinism proof. Expected: E103 strictly below 69.

## Why

T-P1-18's diagnosis: the ordering fix works but exposed the typeAt cast corruption and the checker-state question; both prerequisites plus the golden regeneration must land together.

## Read first

- T-P1-18's handoff (the full diagnosis + probe evidence)
- T-P1-14's hardening battery

## Deliverables

- the guarded typeAt + ordering + shortcut (this is one landing — the guards without the ordering refuse shapes the ordering makes resolvable)
- the 13 pinned tests updated to the correct shapes, each with its reason in the handoff
- census re-run: E103 before/after (deterministic artifact); goldens regenerated

## Instructions

1. The guards use `"code" in type` narrowing (not casts) — every site returns the diagnostic, propagating the refusal.
2. The 13 test updates record WHAT changed per test in the handoff (declaration moved refused→extracted, code sharpened, manifest growth).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/` passes (all files, including the updated 13)
- [ ] census re-run: E103 strictly below 69, before/after in the handoff; deterministic
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never suppress: a test that cannot be updated to a correct shape is a defect to fix, not an expectation to delete.
- The pre-lowering collection must not change module.types content (the post-lowering call re-runs on the shared caches).

## Out of scope

- The unknown/JSON model (P2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
