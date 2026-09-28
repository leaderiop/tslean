---
id: T-P3-03
title: "Identity restrictions: primitives only"
phase: P3
lane: front
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-28T09:15:58Z
size: M
priority: normal
depends_on: [T-P3-01]
human_gate: null
touches:
  - "packages/front/src/ownership/identity.ts"
  - "packages/front/test/ownership-identity.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-03 — Identity restrictions: primitives only

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-01](T-P3-01-ownership-spec.md)
> **Unblocks:** [T-P3-08](T-P3-08-ownership-integration.md)

## Goal

`===`/`!==`, `Map`/`Set` keys, `includes`/`indexOf`/`lastIndexOf` arguments and `switch` scrutinees are accepted only when their static type is primitive (num/str/bool/bigint/undef/null/literal/enum). Otherwise the program is refused with a `TSL-E3xx` code.

## Why

Structural equality in Lean ≠ reference identity in JS (review T3; the legacy `===` → `=` audit is T-M0-08). Primitive-only identity is sound and covers most business code.

## Read first

- `spec/components/007-ownership-tier1.md`

## Deliverables

- `identity.ts` + tests (the object `===` counterexample from the spec is refused)

## Instructions

1. Unions of primitives and literals count as primitive. An `option` of a primitive is primitive (`=== undefined` is fine).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/ownership-identity.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `x === undefined` where x is a record-or-undefined is a nullness test, not identity. Allow it (lower it to `typeTest isUndef`).

## Out of scope

- The heap model for identity (P8)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T07:00Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/front/src/ownership/identity.ts` — the R-Identity checker: `isPrimitiveIdentityType` (the primitive domain: num/bigint/str/bool/undef/null/literal, option-of-primitive per the Instructions, string enums via the `isEnumDecl` registry resolver), `checkIdentityEquality` (TSL-E303 on non-primitive `===`/`!==` operands, with the nullness carve-out — a comparison against undefined/null on an option-typed operand is a typeTest, not identity, per the Pitfall), `checkIdentityKey` (TSL-E304 on object-valued Map/Set keys and includes/indexOf/lastIndexOf membership). `packages/front/test/ownership-identity.test.ts` — 16 tests: the primitive domain, every object kind refused (ref/array/map/fn/option-of-record), the pitfall's record-or-undefined nullness cases (both operand orders, undef and null), enum resolution on and off, key/membership refusals, and the spec 007 §5 structurally-equal-records counterexample pinned as a regression. `spec/components/008-tsl-diagnostics.md` 1.7 (CCR-EL-133) — the identity pair pinned to its enforcement module; `spec/README.md` 1.137 — the CCR registered (the Document History register is the check-ccr seam).
- Acceptance: `pnpm vitest run packages/front/test/ownership-identity.test.ts` → 16 passed; spec gates exit 0 (check-ccr/check-registries/check-links/check-doc-examples/check-plan all green); `pnpm check` → exit 0 (83 files / 582 tests; dod-table 27 rows / 14 modules; goldens byte-identical; axiom gates clean).
- Evidence: branch `tsl/T-P3-03-identity`; CCR-EL-133.
- Deviations: `spec/README.md` is outside `touches` — check-ccr rejects any new CCR citation absent from the Document History register, so the register row is the required seam (same justification as the DoD edits in T-P0-14/T-P0-20). The 008 change is additive (revision + history + no new codes — E303/E304 were already registered by T-P3-01 under CCR-EL-132), so the predicted Change-History union conflict with T-P3-02 reduces to a one-line rebase at most. Wiring into the lowering is deliberately NOT here (T-P3-08 owns integration; this module is the checker surface it calls).
- Open: none. T-P3-08 unblocked.
- Next: T-P3-08 integrates `checkIdentityEquality`/`checkIdentityKey` into `lower/expr.ts` (equality sites, Map/Set constructors, includes/indexOf calls) and the `typeTest` nullness lowering.
