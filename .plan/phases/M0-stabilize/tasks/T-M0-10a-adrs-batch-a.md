---
id: T-M0-10a
title: "Author ADR-EL-001…006 (Proposed)"
phase: M0
lane: process
status: in-progress
owner: codex-b
claimed_at: 2026-09-26T09:13:28+02:00
size: M
priority: normal
depends_on: [T-M0-01]
human_gate: null
touches:
  - "spec/decisions/001-*.md"
  - "spec/decisions/002-*.md"
  - "spec/decisions/003-*.md"
  - "spec/decisions/004-*.md"
  - "spec/decisions/005-*.md"
  - "spec/decisions/006-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-001, ADR-EL-002, ADR-EL-003, ADR-EL-004, ADR-EL-005, ADR-EL-006]
evidence: []
ccr: CCR-EL-092
---

# T-M0-10a — Author ADR-EL-001…006 (Proposed)

> **Status:** `in-progress` · **Size:** M · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-10b](T-M0-10b-adrs-batch-b.md), [T-M0-11](T-M0-11-workspace-skeleton.md), [T-P0-01](../../P0-front-end/tasks/T-P0-01-tsir-schema.md)

## Goal

Six ADRs (001 idiom freeze, 002 workspace layout, 003 TS 7 checker front-end, 004 TSIR contract, 005 origin recognition, 006 type-valid input) exist in `spec/decisions/` with status **Proposed**, registered in `index.yaml`, following harness template T-5, with one CCR row for the batch **cited in each ADR's header** (so `check-ccr` finds a citation outside spec/README.md).

## Why

`spec/decisions/index.yaml` is empty (`entries: []`). The architecture change is the largest decision in the project's history and must enter the normative record before implementation (harness CC-P3: Proposed before implementation, Accepted on landing).

## Read first

- [decisions/README.md](../../../decisions/README.md) (titles and sources)
- `.harness/20-appendices/templates.md` T-5 and T-12
- `.harness/10-cross-cutting/change-control.md` CC-P3
- [../../../../.research/08-review.md](../../../../.research/08-review.md)
- [../../../../.research/10-c4-model.md §6](../../../../.research/10-c4-model.md)

## Deliverables

- `spec/decisions/001-grow-by-constructs-not-idioms.md`, `002-workspace-package-layout.md`, `003-ts7-checker-front-end.md`, `004-tsir-versioned-contract.md`, `005-recognize-by-declaration-origin.md`, `006-type-valid-input-only.md`
- `index.yaml` entries (`id`, `title`, `status: Proposed`, `file`)
- a CCR row

## Instructions

1. For each ADR: **title = the decision sentence** (from the catalogue). Context: the problem + evidence ids. Decision: concrete, with a type/code sample where it has a shape. Alternatives considered: at least two, each with the reason it lost (e.g. oxc/Rust for 002, from `.research/02`). Consequences: positive / negative / trade-off accepted.
2. Add the entries to `index.yaml` in the format of the other registries (look at `spec/components/index.yaml`).
3. Run the registry, link and CCR checks.

## Acceptance criteria

- [ ] `node spec/scripts/check-registries.mjs` exits 0
- [ ] `node spec/scripts/check-links.mjs` exits 0
- [ ] `node spec/scripts/check-ccr.mjs` exits 0
- [ ] every new ADR has `Status: Proposed` and at least two alternatives
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Nothing may cite a Proposed ADR as evidence of behaviour (template T-5 rule).
- ADR numbers are contiguous and are authored in order 001→017 across batches a/b/c (EL-PROC-01 §3). `check-registries` doesn't check gaps, so this rule is on you (review I6).

## Out of scope

- Flipping to Accepted (phase exits)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
