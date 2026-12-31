---
id: T-P6-780
title: "A reader of a comparison's report does not load the worker that runs programs"
phase: P6
lane: process
status: done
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
- [x] Every line of `run.ts` is in one of the new files or still there; what went is named.
- [x] A row: `verify`, `report` and `translate` do not reach `tsrunner.ts` by the imports that are always loaded, and `drt` does.
- [x] The number of cli test files that no longer have `tsrunner.ts` on their list, counted.
- [x] Every changed test file is green on the final head.

### 2026-12-31T12:21Z · obj-O7 · claimed → review
**Code** on `tsl/O7-drt-report`, ending in ae67a78b8.
- `report.ts` (the report, its texts, merging, blind spots, the pin), `pools.ts` (the literals for the generator), `run-zone.ts` (the zone of a run) leave `run.ts`: 2,319 lines become 1,542. `RETRY_FACTOR` and `DEFAULT_SETTLE_MS` are in `given-time.ts`. `without-runner.ts` is the new entry, and `index.ts` is that entry with the runner, the runs and the probe.
- Compared line by line with the old `run.ts`, imports aside: two headings of sections and the second export of `verdictLabel` (with its comment) went, nothing else. New `export` words: `sortedRecord`, `FAULT_WARNING`, `withZone`, `byKey`, `finalizeReport`.
- cli: `claims`, `analyze`, `report`, `verify`, `drt-corpus` and `oracle-build` take from the new entry. `drt`, `against-node` and `replay-target` run programs and keep the whole one.

**The row** `tests/import-layers-cli.test.ts`: `verify`, `report`, `translate` and the new entry do not reach `tsrunner.ts`, and `drt` does. With `verify.ts` pointed back at `@ts-lean/drt` the row of `verify` is red.

**Counted**: of the 105 cli files that have `tsrunner.ts` on their list (records of 1b6d254ec), 47 no longer reach it, 4,377 of 7,627 s of running time. This follows the imports of every cli source that the run opened; it is not a new recording.

**Not in the title**: the name of a recording holds the manifest of its package, so the new line in `packages/drt/package.json` gave three recordings new names. Their text is the same (sha256 of the unpacked files).

**Checks**
- Every changed test file, and the guards that name `run.ts`: 27 files, 24 green, and three stopped in their preparation because of those names (99514646a without its rebase). With the recordings these three, seven files of cli and the new row: 11 files, 345 tests green. After that only the list in `vitest.config.ts` and plan files changed.
- On ae67a78b8: gate parts `static-steps` and `source-readers` green, the new row green. The second was red before, because the new file was not on the list of `vitest.config.ts`.
- Types of the packages and of the tests, `check-lean-seam`, the three spec checks: green, before the last two commits.
- Not run: the other files of drt and cli. The gate of the landing has them.

### 2026-12-31T12:32Z · obj-O1-rev-430 · review → done (head 7d602a9d4)
- **Verdict:** approved, no repair asked.
- **A pure move, checked in three ways.** Block by block: what differs between the old and the new `packages/drt/src` is imports, five new `export` words, the headings of sections, the second export of `verdictLabel` and the place of two constants. By running both: the 126 exports of the package are all there with the same text of each function and the same data, and the 5 new names are those the author gives. The three recordings with a new name hold the same bytes when unpacked.
- **No cycle of values:** `report.ts` and `run-zone.ts` take only types from `run.ts`.
- **Run on this head, one at a time through `low.mjs`, all green:** `import-layers-cli` 5, `run` 53, `module-form` 11, `date-zones` 9, `clock-reads` 8, `stopped-worker` 85, `claims` 200, and `verify`, `drt-nothing-compared`, `drt-zones`, `t-p5-08-adapter-boundary`, `drt-mutation-key`, `drt-ceilings`, `fetch-nightly-report`; the types of the packages and of the tests; the static steps.
- **The mutant report:** `--check-fresh --scope program` holds. The new files are inputs that all results share, so a report measured before this lands is named as older, and does not fail.
- **Not run:** `pnpm check` (the sentinel, PROTOCOL §9.2). Whole suites: in the gate.
