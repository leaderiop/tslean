---
id: T-P6-151
title: "EL-COMP-007 §6 states that exactness does not excuse a member an instance finds on its prototype"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-110, T-P6-141]
human_gate: null
touches:
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-151 — the widening rule of the spec and a class's prototype

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-impl-T-P6-141`. The spec file was held by the active T-P6-110.

## Goal
The *Widening* paragraph of EL-COMP-007 §6 describes the refusal T-P6-141 added.

## Why
The paragraph refuses a widening "unless the value is exact". Since T-P6-141 a class instance, exact or not, is refused `TSL-E305` when the missing optional field is a method or a get accessor of its class or of a base: JavaScript finds it on the prototype, and the translation fills it with `none`.

## Read first
- `inheritedOnWidening` in `packages/front/src/ownership/exact.ts`; the handoff of T-P6-141

## Instructions
1. State the rule in §6 beside the exactness condition, with a CCR-EL row in the change history.

## Acceptance criteria
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Any code change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
