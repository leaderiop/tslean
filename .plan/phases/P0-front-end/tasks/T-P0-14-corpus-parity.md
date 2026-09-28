---
id: T-P0-14
title: "Corpus TSIR goldens and the parity report"
phase: P0
lane: front
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T00:56:53Z
size: M
priority: normal
depends_on: [T-P0-12, T-P0-09, T-P0-19]
human_gate: null
touches:
  - "fixtures/golden/tsir/**"
  - "scripts/gen-tsir-goldens.mjs"
  - ".plan/reports/P0-parity.md"
  - "fixtures/README.md"
  - "scripts/check-steps/72-tsir-goldens.mjs"
kpis: [TSL-C1, TSL-S6]
adrs: [ADR-EL-001]
evidence: []
---

# T-P0-14 — Corpus TSIR goldens and the parity report

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-12](T-P0-12-cli-extract.md), [T-P0-09](T-P0-09-lower-generators.md), [T-P0-19](T-P0-19-monomorphization.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md), [T-P0-17](T-P0-17-ts-canary.md), [T-P2-09](../../P2-translator/tasks/T-P2-09-corpus-lean.md), [T-P0-22](T-P0-22-p0-normative.md)

## Goal

Every `fixtures/apps/*.ts` has a TSIR golden (or a documented refusal), a gate checks that regenerated goldens are byte-identical, and `reports/P0-parity.md` lists, per fixture: legacy result, new result, and for every regression a justification category.

## Why

Parity is the strangler-fig safety net (ARCHITECTURE §5). A regression is acceptable only with a justification: ill-typed input, the unsound Nat semantics, or a construct deliberately deferred (R-8).

## Read first

- [ARCHITECTURE §5](../../../ARCHITECTURE.md)
- `.reports/data/extraction-dashboard.json` (legacy per-fixture status)

## Deliverables

- `scripts/gen-tsir-goldens.mjs` (`--check` mode for the gate)
- goldens under `fixtures/golden/tsir/`
- a check-step module (`--check`)
- `reports/P0-parity.md` with a table and a justification legend
- fixtures README provenance rows for the golden directory

## Instructions

1. Regressions (legacy accepted, new refuses) each get one of: `ill-typed`, `nat-semantics`, `deferred:<task-id>`, `bug:<task-id>`. A `bug` must have a follow-up task created.
2. TSIR goldens exclude **advisory** diagnostics, which depend on the local TypeScript patch (review I4).

## Acceptance criteria

- [ ] `node scripts/gen-tsir-goldens.mjs --check` exits 0 inside `pnpm check`
- [ ] `reports/P0-parity.md` has no regression without a justification
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't 'fix' parity by adding fixture-specific code to the front-end. That re-creates idioms (ADR-EL-001).

## Out of scope

- Lean translation (P2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
