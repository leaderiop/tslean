---
id: T-M0-09
title: "Determinism double-run gate"
phase: M0
lane: process
status: in-progress
owner: codex-implement-m0-09
claimed_at: 2026-09-26T10:39:18Z
size: M
priority: normal
depends_on: [T-M0-01]
human_gate: null
touches:
  - "scripts/check-determinism.mjs"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
  - "scripts/check-steps/14-determinism.mjs"
  - "scripts/qadi-census.mjs"
kpis: [TSL-S6]
adrs: []
evidence: [EV-03]
ccr: CCR-EL-099
---

# T-M0-09 — Determinism double-run gate

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md), [T-P0-11](../../P0-front-end/tasks/T-P0-11-tsir-serialize-determinism.md)

## Goal

`pnpm check` runs extraction and emission for every fixture **twice, in separate processes**, and fails on any byte difference. With `QADI_SRC` available, the qadi census is also run twice and diffed. The script grows a `--tsir` mode in P0.

## Why

A non-deterministic extraction count happened once (leaked mutable context, commit `f7e7a4f`) and was caught only by a manual double run (EV-03). Determinism is a hard gate for the new pipeline (TSL-S6).

## Read first

- [EV-03 determinism incident](../../../../.research/evidence/EVIDENCE-LOG.md)
- `scripts/qadi-census.mjs`
- `spec/scripts/check-source-maps.mjs` (the existing determinism check for maps)

## Deliverables

- `scripts/qadi-census.mjs` gains `--out <dir>` (default unchanged), so the determinism double run writes to temp dirs and never overwrites the tracked `.reports/pilot/` evidence (review I17)
- `scripts/check-determinism.mjs`: spawns `node` twice per fixture on the legacy extract+emit path (write to two temp dirs; compare bytes); with `QADI_SRC` set or `../qadi/packages/core/src` present, runs the census twice and compares JSON. Option `--tsir` is reserved (exits 0 with 'not yet' until T-P0-11)
- a check-step module and a DoD row + CCR

## Instructions

1. Reuse the extraction entry points that `scripts/run-check.mjs` uses. Write to `os.tmpdir()` subfolders and compare with `Buffer.equals`.
2. Print a per-file summary and exit 1 on the first difference, showing the file and the first differing byte offset.
3. If qadi is absent, print `qadi census: skipped (no checkout)`. Don't fail.

## Acceptance criteria

- [ ] `node scripts/check-determinism.mjs` exits 0 on `main`
- [ ] Injecting nondeterminism (e.g. temporarily adding `Date.now()` to an emitted comment on a scratch branch) makes it exit 1. Describe it in the handoff; don't commit it
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Run the two passes in **separate processes**. The historical bug was module-level state leaking between declarations, which an in-process double call might not reproduce identically.

## Out of scope

- TSIR determinism (T-P0-11 extends this script)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
