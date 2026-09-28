---
id: T-P0-16
title: "BDD scenarios for `ts-lean extract`"
phase: P0
lane: front
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T00:10:57Z
size: S
priority: normal
depends_on: [T-P0-12]
human_gate: null
touches:
  - "features/ts_lean_extract.feature"
  - "features/ts_lean_extract.steps.test.ts"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
---

# T-P0-16 — BDD scenarios for `ts-lean extract`

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-12](T-P0-12-cli-extract.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md), [T-P0-22](T-P0-22-p0-normative.md)

## Goal

Gherkin scenarios cover the extract contract: a clean project extracts (exit 0); an ill-typed file is refused with TSL-E001 at the right line; a missing `strict` option refuses the project (exit 2); a renamed Effect import is recognized by origin.

## Why

Per-change checklist: new user-visible behaviour needs a scenario tagged `@REQ-EL-NNN` with the five anchors (EL-COUNCIL-04-BDD §3).

## Read first

- `features/*.feature` and `*.steps.test.ts` (the repo's @effect-cucumber style)
- `spec/traceability.md` §5 (REQ tags)

## Deliverables

- the feature file + steps + new REQ-EL ids in traceability + a CCR row

## Instructions

1. Allocate the next REQ-EL numbers per EL-PROC-01 §3.
2. Steps invoke the CLI as a child process on temp projects.

## Acceptance criteria

- [ ] `pnpm vitest run features/ts_lean_extract.steps.test.ts` passes
- [ ] spec gates exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- vitest runs with `isolate: false`, so clean up temp dirs per scenario.

## Out of scope

- Scenarios for translate/verify (P2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
