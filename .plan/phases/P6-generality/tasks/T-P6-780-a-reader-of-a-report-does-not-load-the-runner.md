---
id: T-P6-780
title: "A reader of a comparison's report does not load the worker that runs programs"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T12:04Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/drt-local-time.test.ts"
  - "packages/cli/test/drt-nothing-compared.test.ts"
  - "packages/cli/test/drt-zones.test.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/zones-against-node.test.ts"
  - "packages/drt/package.json"
  - "packages/drt/src/given-time.ts"
  - "packages/drt/src/index.ts"
  - "packages/drt/src/pools.ts"
  - "packages/drt/src/report.ts"
  - "packages/drt/src/run-zone.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/without-runner.ts"
  - "packages/drt/src/zones.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/clock-reads.test.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "packages/drt/test/endless-cases.test.ts"
  - "packages/drt/test/error-throws.test.ts"
  - "packages/drt/test/fixtures/date-zones/run-zone.ts"
  - "packages/drt/test/handed.test.ts"
  - "packages/drt/test/instance-walk.test.ts"
  - "packages/drt/test/module-form.test.ts"
  - "packages/drt/test/mutation.test.ts"
  - "packages/drt/test/probe.test.ts"
  - "packages/drt/test/record-wider-value-plain.test.ts"
  - "packages/drt/test/related-values.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/schema-gate.test.ts"
  - "packages/drt/test/starved-worker.test.ts"
  - "packages/drt/test/stopped-worker.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "scripts/drt-mutation.d.mts"
  - "scripts/fetch-nightly-report.mjs"
  - "scripts/lib/drt-ceilings.mjs"
  - "scripts/lib/drt-mutant-run.mjs"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/changes/CCR-EL-783.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/traceability.md"
  - "tests/drt-ceilings.test.ts"
  - "tests/id-grammar-callers.test.ts"
  - "tests/import-layers-cli.test.ts"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-783
---

# T-P6-780 — A reader of a comparison's report does not load the worker that runs programs

> **Filed under PROTOCOL §16** (O7), by the coordinator's order of 2026-12-31 on the cli suite.

## Goal
A change of `packages/drt/src/tsrunner.ts` or `run.ts` runs again the test files that run programs, and not those that read a report.

## Why
A test file runs again when a module that it loads has changed. `@ts-lean/drt` has one entry, which loads the worker. So `tsrunner.ts` is on the list of all 105 cli files of the measured run, and 47 of them never run a program with it: they read `DRT_REPORT_FORMAT`, the zones or the settings of the compile cache. Over the ten landings that were measured this is about 3,900 of 63,900 processor seconds, all of it in one landing.

## Scope
1. The report, the literals for the generator and the zone of a run leave `run.ts` for modules of their own. The code is moved, not changed.
2. An entry `@ts-lean/drt/without-runner` with everything but the runs; cli takes from it what it can.
3. Not here: `analyze` loads the probe although it needs it only for a replay.

## Acceptance criteria
- [ ] Every line of `run.ts` is in one of the new files or still there; what went is named.
- [ ] A row: `verify`, `report` and `translate` do not reach `tsrunner.ts` by the imports that are always loaded, and `drt` does.
- [ ] The number of cli test files that no longer have `tsrunner.ts` on their list, counted.
- [ ] Every changed test file is green on the final head.
