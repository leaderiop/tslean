---
id: T-P0-21
title: "Construct-coverage table (TSL-C4)"
phase: P0
lane: front
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-27T21:25Z
size: M
priority: normal
depends_on: [T-P0-08]
human_gate: null
touches:
  - "spec/components/016-construct-coverage.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "packages/front/test/construct-coverage.test.ts"
kpis: [TSL-C4]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-124
---

# T-P0-21 — Construct-coverage table (TSL-C4)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-08](T-P0-08-lower-functions-modules.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md)

## Goal

`spec/components/016-construct-coverage.md` lists every TS syntax and type construct (from `SyntaxKind` statement/expression/type kinds) with its status (modelled → TSIR node, refused → `TSL-E` code, not applicable), and a test asserts that every `SyntaxKind` the lowering can meet appears in the table.

## Why

TSL-C4 (construct coverage) replaces the 124 idiom-level subset rules with one row per construct (09 G-C). It's due at P0.

## Read first

- `node_modules/typescript/dist/ast/*.d.ts` (`SyntaxKind`)
- [CONVENTIONS §5](../../../CONVENTIONS.md)

## Deliverables

- the spec doc + the coverage test + a CCR row

## Instructions

1. Generate the skeleton from `SyntaxKind` with a scratch script, then fill it in by hand.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/construct-coverage.test.ts` passes
- [ ] spec gates exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep it a table of constructs, never of project idioms.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
