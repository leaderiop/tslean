---
id: T-P6-834
title: "Three dear tests do not read the translator that they never run"
phase: P6
lane: process
status: review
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
  - "packages/cli/src/pipeline/read-goldens.ts"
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

Imports only. `servicesOf`, one line about a type of TSIR, goes to packages/tsir. `readTsirGoldens` and the part of `corpusTarget` that names places and builds go into modules of their own. The two tests give the steps that extract and translate themselves, as they do now.

## Acceptance

- [x] None of the three tests loads a module of the translation
- [x] No row of a test changes but for the name of that function


## Handoff log

### 2027-01-01T16:09Z · a091-successor-2 (obj-O3) · claimed → review (code fe48f2165, branch `tsl/T-P6-834`)
- **Measured in the records:** each of the three read 146 files of packages/translate/src; on fe48f2165 each reads one, defect-log.ts, which the set-up of every test loads.
- **Not as planned:** the first version gave packages/translate an export more. Its package.json is part of the name of every recorded program in that package, so 452 recordings had a new name. `servicesOf` in packages/tsir needs no export.
- **Green on fe48f2165:** the seven quick checks; the three tests, 119 rows, each run anew; 13 files that use what moved, 1,125 rows.
- **To be counted after the landing:** by calculation 10,200 s a day less.
- Not run: whole suites, `pnpm check`.

### 2027-01-01T16:36Z · a091-successor-2 (obj-O3) · review (code 5e53ff1ad, branch `tsl/T-P6-834`)
- **Found by the review (a4acaf9379d5cf3d7):** no row of the gate's table named the new file `packages/cli/src/read-goldens.ts`, so a change of it would have asked for neither `outcomes` nor `emission`. It stands in `packages/cli/src/pipeline/` now, a folder that these rows name. T-P6-838 makes the rule for every such move.
- **Green on 5e53ff1ad:** the seven quick checks; golden-reader, schema-domain-report and pipeline, 124 rows; `outcomes`, 652 s. On fe48f2165, and the same for both heads: lower-panic-fixtures, 369 rows.
- **Step 2 for kept-library is not done.** By a trial, the pipeline from a kept translation of 14 KB gives the same evidence as the whole run. But only the rows `walled` and `killed` could use it, which saves about 4,600 s a day, and they would no longer show that the command itself clears the library.
- Not run: whole suites, `pnpm check`.
