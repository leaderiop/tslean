---
id: T-M0-03
title: "Add the repository LICENSE"
phase: M0
lane: process
status: in-progress
owner: codex-b
claimed_at: 2026-09-26T05:00:00+02:00
size: S
priority: normal
depends_on: [T-M0-00]
human_gate: H-1
touches:
  - "LICENSE"
  - "package.json"
kpis: []
adrs: []
evidence: []
---

# T-M0-03 — Add the repository LICENSE

> **Status:** `in-progress` · **Size:** S · **Lane:** process · **Priority:** normal · Human gate: **H-1** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-M0-00](T-M0-00-human-kickoff.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md), [T-P4-06](../../P4-drt/tasks/T-P4-06-test262-subset.md), [T-P6-01](../../P6-generality/tasks/T-P6-01-generality-select.md)

## Goal

The repository has a LICENSE file and a `license` field matching the human's H-1 decision.

## Why

There is no LICENSE file and no `license` field (08 P-10). That blocks the package split (ADR-EL-002), vendoring test262 (T-P4-06) and the generality corpus (T-P6-01) (R-13).

## Read first

- [DECISIONS-NEEDED H-1](../../../DECISIONS-NEEDED.md)
- [08-review P-10](../../../../.research/08-review.md)

## Deliverables

- `LICENSE` (full text of the chosen license)
- `package.json` `"license"` field

## Instructions

1. Wait for H-1.
2. Add the canonical license text verbatim (from the license's official source), with the copyright line the human specifies.
3. Add the SPDX id to `package.json`.

## Acceptance criteria

- [ ] `test -f LICENSE`
- [ ] `node -p "require('./package.json').license"` prints the H-1 SPDX id
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never pick the license yourself (PROTOCOL §11).

## Out of scope

- Third-party notices for test262 (T-P4-07)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
