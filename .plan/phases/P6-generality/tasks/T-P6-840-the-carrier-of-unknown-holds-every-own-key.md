---
id: T-P6-840
title: "`TsLean.Unknown` holds what is there: the further own keys of a list, and which keys of an object are hidden"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-839]
human_gate: null
touches:
  - "lean/TsLean/Value.lean"
  - "packages/translate/src/convert.ts"
  - "packages/drt/test/**"
  - "packages/front/src/no-prototype.ts"
  - "proof/TsLeanProofs/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-849.md"
  - "packages/drt/src/arbitrary.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-024]
evidence: []
ccr: CCR-EL-849
---

# T-P6-840 — The carrier of `unknown` holds every own key

> **Filed 2027-01-01** by obj-O7 on the order of the coordinator: step 2 of T-P6-839, the clean form.

## Goal
In `TsLean.Unknown` a list carries its further own keys, and an object says which of its keys are hidden. A theorem over an `unknown` parameter then speaks of all such values. The entries of T-P6-839 for an `unknown` fall away. A match that becomes an `unknown` brings `index`, `input` and `groups` with it, and its refusal falls away. A typed list keeps its entry, since its Lean type has no room for them.

## Instructions
1. **Study first, and send it to the coordinator before anything is built:** what changes in `Value.lean`, in the theorems over `unknown` that exist, in the reader and writer of drt, and in the time that Lean takes.
2. Then the change, with the rows of T-P6-839 as they must read after it.

T-P6-828 stands on the same carrier and comes after this task.

## Handoff
