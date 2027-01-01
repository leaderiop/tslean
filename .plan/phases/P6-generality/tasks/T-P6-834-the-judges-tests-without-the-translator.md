---
id: T-P6-834
title: "Three dear tests do not read the translator that they never run"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2027-01-01T15:26Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/src/types.ts"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/read-goldens.ts"
  - "packages/cli/src/pipeline/corpus-place.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "scripts/check-report-claims.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-834 — Three dear tests do not read the translator that they never run

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

`verdict`, `library-takes-no-part` and `report-wide` of packages/cli run again only when something changed that they use.

## Why

They never call the translator, and import all of it, 145 files. So each change of it runs them again: 5,087, 3,995 and 1,123 s a day, about 134 s per landed task.

## Plan

Imports only. An entry `@ts-lean/translate/without-translation` with what readers of source maps and types need, as `@ts-lean/drt/without-runner` has it. The part of `corpusTarget` that names places and builds goes into a module of its own; the two tests give the steps that extract and translate themselves, as they do now.

## Acceptance

- [ ] None of the three tests loads a module of the translation
- [ ] No row of a test changes but for the name of that function


## Handoff log
