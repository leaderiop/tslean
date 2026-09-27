---
id: T-P1-11
title: "Lean canary and toolchain upgrade policy"
phase: P1
lane: lean
status: claimed
owner: omp-lean-p1-07
claimed_at: 2026-09-27T04:30:14Z
size: S
priority: normal
depends_on: [T-P1-09]
human_gate: null
touches:
  - "scripts/lean-canary.sh"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-E4]
adrs: [ADR-EL-011]
evidence: []
ccr: CCR-EL-107
---

# T-P1-11 — Lean canary and toolchain upgrade policy

> **Status:** `todo` · **Size:** S · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-09](T-P1-09-spec-facade.md)
> **Unblocks:** [T-P1-EXIT](T-P1-EXIT-p1-exit.md), [T-P4-08](../../P4-drt/tasks/T-P4-08-nightly-ci.md)

## Goal

`sh scripts/lean-canary.sh [toolchain]` copies the Lean sources to a temp dir, builds `TsLean` (+ examples) on the given toolchain (default: the latest release/RC available via elan) and reports pass/fail and deprecation warnings. The DoD records the upgrade policy tied to H-7.

## Why

R-1: Lean's VC API is moving right now (`Std.WP`). A canary tells us early what an upgrade would break, and the facade (T-P1-09) confines the fix.

## Read first

- [DECISIONS-NEEDED H-7](../../../DECISIONS-NEEDED.md)
- [EV-12, EV-21](../../../../.research/evidence/EVIDENCE-LOG.md)

## Deliverables

- the script
- a DoD policy note + a CCR row

## Instructions

1. Use `elan toolchain install` only inside the temp dir's `lean-toolchain`. Never modify the repo's pin.

## Acceptance criteria

- [ ] `sh scripts/lean-canary.sh leanprover/lean4:v4.34.1` prints a result summary (pass/fail + warning counts)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The canary may need network access to install toolchains. Report `skipped (offline)` instead of failing.

## Out of scope

- Actually upgrading (needs H-7)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
