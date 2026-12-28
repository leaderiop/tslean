---
id: T-P6-541
title: "A project with `noCheck` in its tsconfig is not type-checked, and is accepted"
phase: P6
lane: front
status: claimed
owner: obj-O1-rev-262
claimed_at: 2026-12-28T18:17Z
size: S
priority: critical-path
depends_on: [T-P6-538]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/project.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/changes/CCR-EL-530.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-530
---

# T-P6-541 — `noCheck` switches the checker off

> **Filed 2026-12-28T18:17Z under PROTOCOL §16** by obj-O1-rev-262, a slice of O1, on the coordinator's order. Found by obj-O6 in the review of T-P6-538.

## Goal
A project whose types nobody checked is refused, also when the tsconfig says so.

## Why
`"noCheck": true` makes the checker report no semantic error in any file, TypeScript files too. The project gate does not read it. On main `const n: number = "x" as string` is extracted as a number: a false result without any warning. `// @ts-nocheck`, which does the same for one file, is refused since T-P6-37 (`TSL-E008`).

## Instructions
1. `noCheck` refuses the project at the tsconfig, also when it comes through `extends`. The code is `TSL-E002` or `TSL-E008`, whichever fits the specification.

## Out of scope
- The other options: T-P6-542.

## Acceptance criteria
- [ ] `noCheck` in the tsconfig and through `extends` is refused, `noCheck: false` is not: rows, red on main
- [ ] No fixture project and no library is newly refused, counted
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
