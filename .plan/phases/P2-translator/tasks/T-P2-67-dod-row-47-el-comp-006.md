---
id: T-P2-67
title: "DoD merge-gate 47 names EL-COMP-006 §4 as the fourth specification source of the built-in id gate"
phase: P2
lane: process
status: in-progress
owner: wf29-impl-T-P2-67
claimed_at: "2026-12-01T10:30:12Z"
size: S
priority: normal
depends_on: [T-P2-26, T-P2-16, T-TRK-40]
human_gate: null
touches:
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-272
---

# T-P2-67 — DoD merge-gate 47 names EL-COMP-006 §4

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Found by:** the review of T-P2-26 (wf19-rev-T-P2-26, 2026-12-01), from the implementer's deviation note; filed by wf19-rev-T-P2-26.

## Goal

Row 47 of `spec/process/definitions-of-done.md` (the built-in id gate, `scripts/check-builtin-ids.mjs`, check-step 83) lists the specification sources of rule (b) `form-id` as EL-COMP-014 §6.3, EL-COMP-015 and EL-COMP-012 §6. Since T-P2-26 (CCR-EL-265) the gate also reads EL-COMP-006 §4 (the `Number.isInteger` / `isFinite` / `isNaN` call forms). Row 47 names all four sources, as `scripts/check-builtin-ids.mjs` `SPEC_SOURCES` and `.plan/CONVENTIONS.md` already do.

## Why

T-P2-26 could not edit the file: in-progress T-P2-16 and T-TRK-40 list it in their touches (PROTOCOL §3.4). A merge-gate row that names fewer sources than the gate reads misleads anyone who adds a call form.

## Read first
- `scripts/check-builtin-ids.mjs` (`SPEC_SOURCES`, the rule (b) doc comment)
- `spec/process/definitions-of-done.md` row 47
- `spec/README.md` Change History entry CCR-EL-265

## Deliverables
- `spec/process/definitions-of-done.md`: row 47 names EL-COMP-006 §4 beside the other three sources; Change History entry citing the new CCR.
- `spec/README.md`: the CCR entry (append-only Change History cell, PROTOCOL §8).

## Instructions
1. Reserve a CCR-EL number at claim (§8).
2. Edit row 47 (one clause) and the document's Change History; prepend the CCR entry to `spec/README.md`.

## Acceptance criteria
- [ ] row 47 names EL-COMP-006 §4 — `grep -n '^| 47 ' spec/process/definitions-of-done.md` → the row names EL-COMP-014 §6.3, EL-COMP-015, EL-COMP-012 §6 and EL-COMP-006 §4
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] check-step 11-dod-table exits 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Row 47 is long: change only the source list, keep the rest of the row byte-identical.

## Out of scope
- Any change to `scripts/check-builtin-ids.mjs` or to the specifications it reads (T-P2-26 did that).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
