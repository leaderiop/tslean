---
id: T-P3-07
title: "Ownership corpus: positive and negative fixtures"
phase: P3
lane: front
status: in-progress
owner: wf9-impl-T-P3-07
claimed_at: 2026-11-30T04:33:54Z
size: M
priority: normal
depends_on: [T-P3-08]
human_gate: null
touches:
  - "fixtures/ownership/**"
  - "packages/front/test/ownership-corpus.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C5]
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-07 — Ownership corpus: positive and negative fixtures

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-08](T-P3-08-ownership-integration.md)
> **Unblocks:** [T-P3-EXIT](T-P3-EXIT-p3-exit.md), [T-P3-09](T-P3-09-p309-normative.md)

## Goal

`fixtures/ownership/{positive,negative}/*.ts` hold one fixture per rule counterexample from the spec (negative, with its expected `TSL-E3xx` in the file name) and one safe variant each (positive). A test asserts the exact codes.

## Why

The corpus is the P3 gate (KPI-GATES row 1) and later the regression net when P8 relaxes rules.

## Read first

- `spec/components/007-ownership-tier1.md`

## Deliverables

- fixtures + provenance rows + test

## Instructions

1. Each negative fixture has a comment with the JS behaviour that a naive functional translation would get wrong.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/ownership-corpus.test.ts` passes
- [ ] every rule in the spec has ≥ 1 negative and ≥ 1 positive fixture
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep the fixtures type-valid under `fixtures/tsconfig.json` (extend its include), or they're refused for the wrong reason (TSL-E001).

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
