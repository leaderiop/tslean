---
id: T-P6-584
title: "The published number of qadi is that of the whole core, made by a command, compared by a step and typed by nobody"
phase: P6
lane: evidence
status: in-progress
owner: obj-O9
claimed_at: 2026-12-28T23:59Z
size: M
priority: normal
depends_on: [T-P6-512]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "scripts/lib/qadi-figure.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-steps/88-qadi-e2e-fresh.mjs"
  - "scripts/check-steps/README.md"
  - ".reports/tsl/census/qadi-e2e.json"
  - "tests/qadi-e2e-fresh.test.ts"
  - "tests/qadi-figure-guard.test.ts"
  - "tests/check-plan.test.ts"
  - "tests/test-tree-purity.test.ts"
  - "scripts/check-plan.mjs"
  - "vitest.config.ts"
  - ".github/README.md"
  - "tests/tsl-census-e2e.test.ts"
  - "tests/step-record.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/vitest-projects.test.ts"
  - "docs/README.md"
  - "docs/tslean-showcase.html"
  - "spec/process/definitions-of-done.md"
  - "spec/changes/CCR-EL-573.md"
  - ".plan/OBJECTIVES.md"
  - ".plan/KPI-GATES.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-573
---

# T-P6-584 — One published number for qadi

> **Filed 2026-12-28T23:59Z under PROTOCOL §16** by obj-O9, a slice of O9, on the coordinator's order after T-P6-512.

## Goal
Whoever reads a number about qadi reads what a user gets who opens the project as a whole, with the commit and with what is counted, and the number is today's.

## Why
T-P6-512 found that the census counts each file alone: 112 of 986, against 115 of 995 for the core as one project. The coordinator decided: the published number is that of the whole core, including what Lean accepts. It has a file, `.reports/tsl/census/qadi-e2e.json`, which is old (74 of 991) and which nothing compares. The census keeps its own number, for the comparison over time.

## Instructions
1. The file is made by one command from the pinned commit of qadi, never by hand and never from `../qadi` as it stands.
2. A check step makes it anew and compares, and is reused like the others when nothing under it has changed. Measure first what it costs in the full check; over about 30 s of processor time, look whether step 89 or the census step opens the same project already.
3. Every live place that prints a number of qadi takes it from there, with the commit and what is counted: extracted, translated, accepted by Lean, proven. A guard finds one typed by hand. A dated record of the past stays as it is.
4. Say of tempo, zod, luxon and the others whether a published number stands for files alone or for the whole project.

## Acceptance criteria
- [ ] The command gives the same bytes twice, and with another commit or a changed file in `../qadi`
- [ ] The step is red for a changed number, a file of another commit and a run that fails; its cost is in the handoff
- [ ] The guard is red for a number of qadi typed into a live document, and for a block that is not what the file says
- [ ] Point 4 is answered in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
