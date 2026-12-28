---
id: T-P6-542
title: "Every compiler option has a class: what it can do to types and values, and where that is handled"
phase: P6
lane: front
status: claimed
owner: obj-O1-rev-262
claimed_at: 2026-12-28T18:17Z
size: M
priority: critical-path
depends_on: [T-P6-541]
human_gate: null
touches:
  - "packages/front/src/compiler-options.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/compiler-options.test.ts"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/program-config.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/changes/CCR-EL-531.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-531
---

# T-P6-542 — Every compiler option has a class

> **Filed 2026-12-28T18:17Z under PROTOCOL §16** by obj-O1-rev-262, a slice of O1, on the coordinator's order, with T-P6-541.

## Goal
No option of the tsconfig can make a result false without somebody having looked at it.

## Why
`noCheck` was found by chance (T-P6-541), as `allowJs` and `@ts-nocheck` were before. The gate reads the options it was told about, one at a time; a new version of TypeScript can add another one, and nobody would know.

## Instructions
1. A table in the code with every option that the pinned TypeScript knows, each with its class: no effect on types or values; must have a certain value; changes what the program does and is modelled; refused. Where one is handled elsewhere, the table names the place.
2. An option without a class is refused by name. A test compares the table with the list of the pinned TypeScript, so that an update makes it red.
3. Look in particular at `skipLibCheck`, `skipDefaultLibCheck`, `noLib`, `lib`, `types`, `typeRoots`, `paths`, `customConditions`, `useDefineForClassFields`, `experimentalDecorators`, `erasableSyntaxOnly`, `isolatedModules`, `verbatimModuleSyntax`, `jsx`, `target`, `module`, `esModuleInterop`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`: each class is shown by a program, not by the name of the option.
4. Another false result gets a task of its own, and the coordinator is told at once.

## Acceptance criteria
- [ ] The table holds every option of the pinned TypeScript and no other, a test
- [ ] An option without a class refuses the project and is named, a row
- [ ] For each option of instruction 3 a program that shows its class, or the place that holds it
- [ ] Nothing is newly refused without a cause: counted over the fixture projects and the libraries
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
