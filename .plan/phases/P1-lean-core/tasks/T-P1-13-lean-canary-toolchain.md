---
id: T-P1-13
title: "Fix Lean RC canary toolchain name (RC build fails: invalid toolchain name)"
phase: P1
lane: lean
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-27T09:15Z
size: S
priority: normal
depends_on: [T-P1-EXIT]
human_gate: null
touches:
  - "scripts/lean-canary.sh"
created_by: T-P1-EXIT
kpis: []
adrs: []
evidence: []
---

# T-P1-13 — Fix Lean RC canary toolchain name (RC build fails: invalid toolchain name)

> **Status:** `todo` · **Size:** S · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-EXIT](T-P1-EXIT-p1-exit.md)

## Goal

`sh scripts/lean-canary.sh` not only runs but its RC build step succeeds, so the P1 exit gate
row 6 (soft) turns green and RC tracking is meaningful during the P2 proof ports.

## Why

T-P1-EXIT (2026-09-27, commit `515400c`) measured the canary soft row: the script runs and
the deprecation-warning check reports 0, but the RC build step fails with
`error: invalid toolchain name: 'leanprover/lean4'` — the toolchain argument passed to
elan/lake lacks the version tag elan requires (`leanprover/lean4:v<version>` form), so no RC
is ever actually built and the canary cannot warn about RC regressions.

## Instructions

1. Pass a fully qualified elan toolchain name for the RC channel
   (`leanprover/lean4:v4.X.Y-rcN`), or use `elan toolchain install` with the same name the
   nightly/RC release uses.
2. Keep the script's output contract (`canary: …` lines, deprecation-warning count) and keep
   it out of the blocking `pnpm check` path (soft row).
3. Verify a real RC build completes end to end before flipping the gate row.

## Out of scope

- Switching the pinned toolchain (`leanprover--lean4---v4.34.0`) for the main build.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
