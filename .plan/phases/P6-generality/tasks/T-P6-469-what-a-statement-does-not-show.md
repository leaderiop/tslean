---
id: T-P6-469
title: "Under a statement the report names each constant and instance of the proof library that the text does not show: with an `LE Nat` that always holds, `f n ≤ 5` looks right and says nothing"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-465]
human_gate: null
touches:
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/**"
  - "docs/getting-started.md"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-496
---

# T-P6-469 — What a statement does not show

> **Filed 2026-12-28T04:08Z under PROTOCOL §16** by obj-O2, on the coordinator's order, from T-P6-465 (point 4 of its second list).

## Goal
A reader of a PROVEN statement sees every meaning that the proof library, and not Lean or the translated program, gave to it.

## Why
T-P6-465 prints a statement with Lean's own notation. Lean's notation leaves out instances and coercions. A library that declares `instance : LE Nat := ⟨fun _ _ => True⟩` proves `f n ≤ 5` for every `f`, and the report shows the text of the true claim. `OfNat`, `HAdd`, `BEq`, `Coe` and implicit arguments hide the same way.

## Read first
- `packages/cli/src/lean/introspect.ts`; `spec/components/013-tsl-report.md` §3 *What a proof library can change*

## Instructions
1. The introspection lists, for each theorem, the constants declared in the proof library that its type contains and that the printed text does not have by name.
2. The report carries the list, and the text summary prints it under the theorem. A theorem with none has no new line.
3. Decide with the corpus proofs whether instances of `TsLean` belong there too, and say why.

## Acceptance criteria
- [ ] Rows with a real `verify`: a library's `LE Nat`, `OfNat Nat 5`, `HAdd`, a coercion, an implicit argument; and a library with none of them
- [ ] The paragraph of the spec that says it is not covered is replaced
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
