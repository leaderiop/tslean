---
id: T-P1-13
title: "Fix Lean RC canary toolchain name (RC build fails: invalid toolchain name)"
phase: P1
lane: lean
status: review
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

### 2026-09-27T09:22Z · omp-lean-p1-06 · in-progress -> review
- Did: `scripts/lean-canary.sh` — without an argument the candidate toolchain is now resolved
  live from the Lean GitHub releases feed (curl, 20 s cap): the newest `vX.Y.Z-rcN` release
  candidate, else the newest release, passed to elan as the fully qualified
  `leanprover/lean4:<tag>`; when the feed cannot be fetched the script reports
  `canary: skipped (offline) — cannot resolve the latest candidate toolchain` and exits 0.
  This removes the exit-identified defect: the old default `leanprover/lean4` is not a valid
  elan toolchain name (`invalid toolchain name`), so the canary never actually built an RC.
  Header usage comment updated to match. The explicit-argument override, the temp-dir
  isolation (the repo pin is never read or modified), the install/already-installed/skip
  logic and the build + deprecation reporting are unchanged.
- Acceptance:
  - Real end-to-end default run (task instruction 3): `sh scripts/lean-canary.sh` →
    `canary: toolchain leanprover/lean4:v4.35.0-rc3`, `canary: build pass`,
    `canary: deprecation warnings 22`, exit 0 — a real RC is resolved, installed and built.
  - Override path preserved: `sh scripts/lean-canary.sh leanprover/lean4:v4.34.1` →
    `canary: build pass`, `canary: deprecation warnings 7`, exit 0.
  - Offline path: feed unreachable (simulated with a dead proxy) → `canary: skipped (offline)
    — cannot resolve the latest candidate toolchain`, exit 0.
  - Repo isolation: `lean-toolchain` pin still `leanprover/lean4:4.34.0` after all runs;
    worktree and primary `git status` clean.
  - `pnpm check` exit 0 on the branch; `node scripts/check-plan.mjs` exit 0; no `spec/`
    changes → no CCR row; `git diff --stat main...HEAD` confined to touches
    (`scripts/lean-canary.sh` + this task file); no generator in task so determinism n/a.
- Evidence: branch `tsl/T-P1-13-lean-canary-toolchain`, the canary script commit and this
  review flip; runs executed in the worktree at the branch HEAD.
- Deviations: none from the task. Observation for the record: the deprecation counts (22 on
  4.35.0-rc3, 7 on 4.34.1) are real signal from merged TsLean code (the `if_pos`/`if_neg`
  family from T-P1-06/T-P1-10-era proofs); migrating to `ite_eq_left`/`ite_eq_right` is a
  future cleanup outside this task's touches.
- Open: none.
- Next: T-P4-08 schedules the canary (nightly); the P1 gate row 6 can be measured green at
  the next exit that runs it.
