---
id: T-P2-102
title: "Mutation cost profile for translate and front: per-test duration, per-file setup cost, per-mutant worker overhead"
phase: P2
lane: process
status: in-progress
owner: wf38-impl-T-P2-102
claimed_at: 2026-12-03T01:21:16Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - ".reports/tsl/mutation-cost/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-102 — Mutation cost profile

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 13 ("profile first").

## Goal

A ranked table of the dominant cost sources of a mutation run of translate and front, from enumerator and dry-run data, so that every cost fix (T-P2-103..106) is justified by a measurement.

## Why

T-P2-72 measured 11.5 to 31 s per mutant at concurrency 4. D-15 cuts cost only at the root, never by sampling, dropping or weakening tests, and only where a profile justifies it. The audit-cycle projection (T-P2-99) and the staleness bound (T-P2-108) also use these figures.

## Read first

- D-15 Decision 13; T-P2-68/70/72 handoffs; `stryker.config.mjs`, `stryker.config.vitest.mjs`; `packages/translate/test/support/translate-one.ts`, `packages/front/test/support/extract-cache.ts`.

## Deliverables

- `.reports/tsl/mutation-cost/README.md`: the ranked table (cost source, measured share, method), plus raw figures as canonical JSON beside it.

## Instructions

1. Measure per-test duration across covering sets (dry-run per-test timings), per-file setup cost (front extraction, TypeScript program creation, vitest isolation), and per-mutant worker overhead, for translate and front.
2. Grep-verify the number of test files referencing front (extraction) and `translate-one`; record the commands.
3. Rank the sources; say which of T-P2-103..106 each would address. Run nothing that changes `src`, tests or configs.

## Acceptance criteria

- [ ] a ranked table of dominant cost sources at `.reports/tsl/mutation-cost/README.md`
- [ ] grep-verified counts of the test files referencing front or `translate-one`, with the commands
- [ ] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' 'packages/*/test'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Any fix (T-P2-103..106).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-102"; record D-15.
