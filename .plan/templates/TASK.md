---
id: T-<PHASE>-<NN>
title: "<imperative title>"
phase: <PHASE>
lane: <process|front|lean|translate|drt|smt|adapters|evidence|legacy>
status: todo
owner: null
claimed_at: null
size: <S|M|L>
priority: <critical-path|normal>
depends_on: []
human_gate: null
touches:
  - <path or glob>
kpis: []
adrs: []
evidence: []
---

# T-<PHASE>-<NN> — <title>

## Goal
<one or two sentences: the observable outcome>

## Why
<context; cite EV-/ADR-/research sections; what breaks without it>

## Read first
- <files, spec sections, research docs, with line anchors>

## Deliverables
- <exact files created/modified and what each contains>

## Instructions
1. <concrete, ordered steps; name functions, commands, data shapes>

## Acceptance criteria
- [ ] <verifiable statement> — `<command>` → <expected result>
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- <known traps, with the evidence id that revealed them>

## Out of scope
- <what NOT to do here, and which task does it>

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
