---
id: T-P6-40
title: "The frozen RETIRED census rows are pinned whole by a test (fields no rendered row shows can change silently today)"
phase: P6
lane: process
status: in-progress
owner: wf33-impl-T-P6-40
claimed_at: 2026-12-02T00:38:01Z
size: S
priority: normal
depends_on: [T-P6-29]
human_gate: null
touches:
  - "tests/census-generality.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-40 — retired census rows cannot drift

> **Found by:** T-P6-29's reviewer (wf30, 2026-12-01, non-blocking finding 1).

## Goal

T-P6-29 froze the last rows of luxon and compare-versions in a `RETIRED` constant, from which `retired.md` is generated. Fields that no rendered row shows (`errorDiagnostics`, `unattributedDiagnostics`, `project`, `valueRate`, `summary.reexport`/`refused`) could be edited with no test or `--check` failing. Pin the whole literal against its source of truth: the census rows at commit 11abcc5b, read with `git show` in the test (or a committed snapshot of those rows if the test must stay offline from git history; justify the choice).

## Acceptance criteria

- [ ] `npx vitest run tests/census-generality.test.ts` green
- [ ] mutating any one field of `RETIRED`, including the unrendered ones, fails the test (cite 3 such mutations)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- From T-P6-29's review.
