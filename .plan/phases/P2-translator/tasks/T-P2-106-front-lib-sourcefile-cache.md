---
id: T-P2-106
title: "Front test-harness lib SourceFile cache (CONDITIONAL on T-P2-102), with identical front mutant statuses"
phase: P2
lane: front
status: in-progress
owner: wf40-impl-T-P2-106
claimed_at: 2026-12-03T06:52:49Z
size: M
priority: normal
depends_on: [T-P2-102]
human_gate: null
touches:
  - "packages/front/test/support/extract-cache.ts"
  - "packages/front/test/support/lib-cache.ts"
  - "packages/front/test/lib-cache.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-106 — Front test-harness lib SourceFile cache (conditional)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 13. **CONDITIONAL on T-P2-102:** start only if its table ranks TypeScript lib parsing / program creation in front tests among the dominant cost sources; otherwise the claimer records the evidence and sets the task `dropped` with the reason.

## Goal

Front's test harness parses the TypeScript `lib.*.d.ts` SourceFiles once per worker and reuses them across programs, and front's mutant statuses stay identical.

## Why

If every front test builds a fresh program that re-parses the standard library (T-P2-102 measures this), each of front's roughly 25,000 mutants pays that cost over its covering tests. D-15 allows the change only with identical mutant statuses at the same commit.

## Read first

- T-P2-102's table; `packages/front/test/support/extract-cache.ts`; T-P2-16's dry-run figures for front (25,211 mutants, dry run over 5 min).

## Deliverables

- `packages/front/test/support/lib-cache.ts`: a per-worker cache of lib SourceFiles keyed by file name and TypeScript version, used by `extract-cache.ts`'s compiler host; the cache never holds a user source.
- `packages/front/test/lib-cache.test.ts`: the cache is hit, and a program built through it gives the same diagnostics and TSIR as one built without it.

## Acceptance criteria

- [ ] the start condition recorded with T-P2-102's figure
- [ ] identical front mutant statuses at the same commit on every affected test group, compared by mutant key (T-P2-94); recorded
- [ ] the speed-up is measured and recorded in the handoff
- [ ] `npx vitest run packages/front` green
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Production code in `packages/front/src`; translate fixtures (T-P2-105).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-106" (conditional); record D-15.
