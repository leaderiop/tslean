---
id: T-M0-19
title: "Settle the committed-dashboard generatedAt tension"
phase: M0
lane: legacy
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T07:19:13Z
size: S
priority: normal
depends_on: [T-M0-EXIT]
human_gate: null
touches:
  - "spec/scripts/extraction-dashboard.ts"
  - "scripts/qadi-census.mjs"
  - ".reports/data/extraction-dashboard.json"
  - ".reports/pilot/qadi-census.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-M0-19 — Settle the committed-dashboard generatedAt tension

## Problem

The committed `.reports/data/extraction-dashboard.json` and
`.reports/pilot/qadi-census.json` carry a `generatedAt` field that changes on
every regeneration, but both files are tracked. Every `pnpm check` run rewrites
them (the PROTOCOL §6.1 warning), every regenerating task must choose between
committing a timestamp (safety rule 5: no timestamps in committed outputs) and
restoring drift; T-M0-08 committed the dashboard with its timestamp out of
necessity (CCR-EL-112), and the M0 exit report carries the tension as an
observation.

## Deliverables

- pick ONE disposition and land it:
  - **schema fix (recommended)**: drop `generatedAt` from the committed JSON
    (the git commit date IS the generation date) or replace it with the
    measured commit SHA; update both generators and the committed artifacts in
    one change; or
  - **stop-tracking**: `.gitignore` both JSONs and have consumers regenerate;
    update whatever reads them from disk (check for readers first —
    `grep -rn "qadi-census.json\|extraction-dashboard.json" --include="*.mjs"
    --include="*.ts" --include="*.md"`).
- whatever readers exist must pass `pnpm check` unchanged.

## Acceptance criteria

- [ ] `pnpm check` twice in a row leaves `git status` clean (no generatedAt
      drift after the first regeneration).
- [ ] no committed JSON contains a wall-clock timestamp.
- [ ] `pnpm check` exits 0 on the branch.

## Out of scope

- Changing what the dashboard/census MEASURE.
