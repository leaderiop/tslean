---
id: T-P1-14
title: "Native-checker lowering hardening (panic bisect)"
phase: P1
lane: lean
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T07:45:00Z
size: L
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/test/hardening.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-131
---

# T-P1-14 — Native-checker lowering hardening (panic bisect)

> **Status:** `claimed` · **Size:** L · **Lane:** lean · **Priority:** high
> **Depends on:** []
> **Unblocks:** TSL-C1 re-measurement; the P0-exit known limitation

## Goal

31 of 42 qadi core modules panic the native TypeScript checker during per-declaration lowering (project open is always clean; identical on main at the P0 exit — see `.plan/reports/P0-exit.md` §1 gate 8 and the registered known limitation). Bisect the panicking lowering paths, classify every panic, and for each class either fix the lowering (guarded, honest refusal instead of a native fault) or register the class as a known limitation. The census's per-file worker isolation stays the safety net; success is the panic set shrinking and TSL-C1 re-measuring against the 40.8 % baseline.

## Why

The P0-exit evidence chain caps measurable qadi extraction at ~24 % of declarations because a checker fault kills a whole module. 08 D-1's type-valid-input-only contract requires honest refusals, never native faults.

## Read first

- `.plan/reports/P0-exit.md` (gate 8 + known-limitation entry)
- `.reports/tsl/census/qadi.json` (the 31 extraction-failed rows)

## Deliverables

- panic classification table (per class: repro file, faulting API, lowering path)
- guards/refusals per fixable class (new TSL-E codes registered in 008 where needed) with negative tests in `packages/front/test/hardening.test.ts`
- census re-run: the panic set size before/after

## Instructions

1. Reproduce per file first (`QADI_SRC=… node scripts/tsl-census.mjs`), then bisect inside ONE worker file with the smallest reproducible input; a caught native fault can desync the RPC channel, so bisect in fresh child processes.
2. Every guard must refuse with a registered TSL-E code and a negative test; never swallow into silence.

## Acceptance criteria

- [ ] the classification table exists in the handoff (per class: file, faulting API, path, disposition)
- [ ] `QADI_SRC=… node scripts/tsl-census.mjs` re-run: panic rows strictly fewer than 31, with before/after in the handoff
- [ ] every new refusal code has a registered row in 008 and a negative test
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A caught panic leaves the RPC channel desynced ("name mismatch for response") — never retry in the same process; bisect in fresh children.
- Do not widen the unification/planner walk to "fix" extraction volume — fix faults, not the dialect (dialect growth is 09/10's lane).

## Out of scope

- Raising the extraction RATE beyond de-faulting (that is 09/10 and P2)
- The census tooling itself (T-P0-13)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
