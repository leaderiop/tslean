---
id: T-P6-143
title: "The `TSL-E509` row of the diagnostics spec names the carriers with no codec (`unknown`, `RegExp`, `Date`, an Effect value)"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-TRK-55]
human_gate: null
touches:
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit (PROTOCOL §8)
---

# T-P6-143 — the `TSL-E509` row and the carriers with no codec

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-rev-T-TRK-55`, the reviewer of T-TRK-55, whose `touches` hold no spec file.

## Goal
The `TSL-E509` row of `spec/components/008-tsl-diagnostics.md` states every type the translator refuses to throw under the opaque error carrier.

## Why
The row lists the types with no `tsl-value/0` form and then says "Any other thrown value … is thrown as its encoding". Since T-TRK-55 (and since T-P6-07 for `RegExp`) a thrown value that holds an `unknown`, a `RegExp`, a `Date` or an Effect value is `TSL-E509` too: its form is `raw`, but its Lean carrier is no `TslValue` (`noCodecReason`, `packages/translate/src/codec.ts`). The behaviour is right; the text is behind it.

## Read first
- `noCodecReason` in `packages/translate/src/codec.ts`, `thrownValue` in `packages/translate/src/stmt.ts`
- `packages/translate/test/no-codec-agreement.test.ts`; `spec/components/009-drt-encoding.md` §7.3; `spec/components/012-jsstring-semantics.md` (the `RegExp` sentence)

## Instructions
1. Add the four carriers to the row, and say that the oracle gives the same reason.
2. Add the CCR-EL entry of PROTOCOL §8.

## Acceptance criteria
- [ ] The `TSL-E509` row names `unknown`, `RegExp`, `Date` and Effect values
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or deferred to the sentinel, §9.2)

## Out of scope
- Any change of the translator.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
