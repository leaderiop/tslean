---
id: T-P2-142
title: "Port the four RecordUnknownWidening theorems over the emitted stamp/resourceIdentity once T-P0-46 admits the passthrough of an unknown value"
phase: P2
lane: translate
status: in-progress
owner: wf88-impl-T-P2-142
claimed_at: 2026-12-16T02:37:16Z
size: S
priority: normal
depends_on: [T-P0-46, T-P2-25]
human_gate: null
touches:
  - "proof/TsLeanProofs/RecordUnknownWidening.lean"
  - ".plan/reports/P2-proof-port/T-P2-142.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-001]
evidence: []
---

# T-P2-142 — RecordUnknownWidening proof port after the passthrough slice

## Goal

If T-P0-46 admits the passthrough of an `unknown` value on the carrier `TsLean.Unknown` (a parameter returned as it is,
a record field that stores one), `apps/record-unknown-widening.ts#stamp`, `#resourceIdentity` and `#Stamped` extract,
and the four legacy theorems of `proof/Proof/RecordUnknownWidening.lean` (`resourceIdentity_id`, `stamp_id`,
`stamp_attributes`, `stamp_concrete_id`) are stated and proved over the emitted definitions in
`proof/TsLeanProofs/RecordUnknownWidening.lean`. If T-P0-46 keeps the refusal, this task is `dropped` with that reason.

## Why

Filed by T-P2-25 (PROTOCOL §6.5). T-P2-25 made a checker-typed `Record<string, V>` map to the TSIR `map` its alias
declaration maps to; over `unknown` the map holds the carrier, and the `unknown` model of T-P0-45 (H-14) admits only an
inspected `unknown`: the record field `Stamped.attributes` that stores the bag and the parameter `self` that
`resourceIdentity` returns are TSL-E101 (passthrough), the code T-P0-46 decides. The module is refused by the current
design (`.plan/reports/P2-proof-port/T-P2-25.md`), not by a missing mapping.

## Read first

- `.plan/reports/P2-proof-port/T-P2-25.md`, `proof/TsLeanProofs/RecordUnknownWidening.lean`, `proof/Proof/RecordUnknownWidening.lean`.
- `.plan/phases/P0-front-end/tasks/T-P0-46-unknown-passthrough-params.md` (its outcome decides this task).

## Acceptance criteria

- [ ] the four declarations are absent from `refused` in `fixtures/golden/tsir/manifest.json`, and the four theorems are proved over the emitted definitions (`rfl` is expected: identity and projection facts), or the task is dropped with T-P0-46's final-refusal reason
- [ ] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- The passthrough itself (T-P0-46). Inspection of the bag's values (T-P0-45's model).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
