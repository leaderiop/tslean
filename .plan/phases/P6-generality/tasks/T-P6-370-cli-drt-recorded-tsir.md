---
id: T-P6-370
title: "CLI and DRT tests that only need TSIR read the recording"
phase: P6
lane: evidence
status: claimed
owner: wf198-impl-T-P6-370
claimed_at: 2026-12-26T22:49Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/cli/test/support/recorded.ts"
  - "packages/drt/test/support/recorded.ts"
  - ".plan/reports/P6-cli-test-inputs.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-370 — CLI and DRT tests that only need TSIR read the recording

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
Only the tests about the whole pipeline run the whole pipeline.

## Why
The CLI tests use 1,710 processor seconds of a full check, and about two thirds of them start both the front end and the translator.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. List every CLI and DRT test file with what it really checks and what it needs, slowest first.
2. Move the ones that check a report, a level or a comparison onto the recording; amend `touches` with the file names first.
3. Keep the comparison with Node on real TypeScript.

## Acceptance criteria
- [ ] The table is in the report, with seconds before and after
- [ ] No test about the pipeline as a whole was moved
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
