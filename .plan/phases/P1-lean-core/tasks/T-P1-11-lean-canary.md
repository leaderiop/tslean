---
id: T-P1-11
title: "Lean canary and toolchain upgrade policy"
phase: P1
lane: lean
status: review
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

### 2026-09-27T04:52Z · omp-lean-p1-07 · in-progress → review
- Did: `scripts/lean-canary.sh` — copies `lean/` + `lakefile.toml` into a temp dir, writes the candidate toolchain into that copy's own `lean-toolchain` (the repository pin is never read or modified — instruction 1), installs the candidate via `elan toolchain install` (reporting `skipped (offline)` and exiting 0 when it cannot be fetched and is not already installed), builds `TsLean` and `TsLean.Examples` through the elan shim, and prints a summary: `canary: toolchain …`, `canary: build pass|fail`, `canary: deprecation warnings N`; on failure it tails the build log and exits 1. DoD note added after the Toolchain-pins paragraph of EL-PROC-02 (revision 1.87): the H-7 policy — the verification pin stays at Lean 4.34.0 and moves once, when a release ships `Std.WP`, through the `TsLean.Spec` facade migration whose migration note in `lean/TsLean/Spec.lean` is the docking point; a canary result is evidence for that single upgrade, not a merge gate. spec/README.md Change History 1.111 (CCR-EL-107).
- Acceptance: `sh scripts/lean-canary.sh leanprover/lean4:v4.34.1` → `canary: toolchain leanprover/lean4:v4.34.1`, `canary: build pass`, `canary: deprecation warnings 0`, exit 0; repo `lean-toolchain` unchanged (4.34.0) and working tree clean after the run; `pnpm check` on the branch → exit 0 (PNPM-CHECK-EXIT:0, 8 check-steps); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → all exit 0 (CCR-EL-107 registered + cited in EL-PROC-02 1.87); `git diff --stat main...HEAD` confined to the touches list + this task file.
- Evidence: branch commit a5b746c; worktree ../tsl-T-P1-11.
- Deviations: none. (The canary's `skipped (offline)` path is code-reviewed but not exercised here — v4.34.1 was already installed locally; the guard is an install-failure branch with an `elan toolchain list` fallback.)
- Open: none.
- Next: T-P4-08 schedules the canary (nightly, H-10); the Std.WP release triggers the single facade-migration upgrade per the new DoD policy.
