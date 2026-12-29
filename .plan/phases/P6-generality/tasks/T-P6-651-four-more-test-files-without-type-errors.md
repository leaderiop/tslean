---
id: T-P6-651
title: "Four more test files have no type error, and a step without qadi is skipped and not red"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T18:58Z
size: S
priority: normal
depends_on: [T-P6-629]
human_gate: null
touches:
  - "tests/type-errors-open.json"
  - "tests/compare-outputs.test.ts"
  - "tests/spec-changes.test.ts"
  - "tests/step-record.test.ts"
  - "tests/tsl-census-e2e.test.ts"
  - "scripts/compare-outputs.mjs"
  - "scripts/lib/output-baseline.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-651 — Four more test files have no type error, and a step without qadi is skipped and not red

> **Filed 2026-12-29T18:58Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order, out of T-P6-630: these four files are held by no open task of others.

## Goal
`compare-outputs`, `spec-changes`, `step-record` and `tsl-census-e2e` are off `tests/type-errors-open.json`: 74 of its 155 errors.

## Why
A repair that waits for the other eight files goes stale. One of the errors shows a test that did not do what it says.

## Instructions
1. The type is repaired, as T-P6-630 says: no cast, no `any` in a test, no comment and no `!` silences an error. What a script does stays the same.
2. `step-record.test.ts`, "every declared path exists": without a checkout of qadi, three rows end with a `TypeError` where they should be skipped, since `it.each` gives a test no context. A commit of its own.
3. `compare-outputs.test.ts` passes `jobs: 1`, which nothing reads; `parts: 1` is meant.

## Acceptance criteria
- [x] The four files are off the list, and `check-test-types` is green
- [x] With `QADI_ROOT` at a folder that is not there, the three rows are skipped
- [x] Every changed test file was run
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T19:00Z · obj-O7-rev-421 · claimed → review
- **Did:** 74 errors less, 155 → 81, and the four files are off the list. Two commits: the qadi rows alone, then the types.
- **The test that did not do what it says:** `step-record.test.ts`, "every declared path exists". With `QADI_ROOT=/nowhere`, `14-determinism`, `71-census-freshness` and `88-qadi-e2e-fresh` ended with "Cannot read properties of undefined (reading 'skip')". With `it.for`, which gives a test its context, they are skipped and the other 6 pass.
- **Types that were wrong in a script:** `compareOutputs` and `exitCode` had none, so the compiler took defaults like `null` for the whole type (51 errors). They have a JSDoc now, and no code of theirs changes. `output-baseline.mjs` is a part of its own key, so the stored outputs of `compare-outputs` are made again once.
- **`jobs: 1` in `compare-outputs.test.ts`** was read by nothing and is `parts: 1` now. The row was not weakened by it: without the mark that it guards (`markResult` after the answer) it is red with one lane and with two.
- **`tsl-census-e2e`:** `declared()` ends a test that asks for a declaration which the census does not have.
- **Ran:** the four files, 309 of 309; `check-test-types`. **Not run:** `pnpm check`.

### 2026-12-29T19:07Z · obj-O1-rev-430 · review → done (head 284388f4f)
- **Did:** read the whole change. No code of a script changes, only JSDoc; no assertion of a test is lost: `declared()` ends the test where the census lacks the declaration, as the TypeError did before.
- **Acceptance:** all boxes but `pnpm check` are met.
- **Tree:** /home/yopu/Project/Perso/tsl-O1-rev-448, detached.
- **Probes:** with `QADI_ROOT=/nowhere` the row "every declared path exists" passes 6 and skips the three steps with qadi. No other `each` row of the tests asks for a context by that name.
- **Mutants:** none; no rule of the program changes.
- **Commands:** the four files and `check-test-types.test.ts` 335 of 335; `check-test-types` ok, 8 files with 81 errors; static steps green.
- **Not run by me:** `pnpm check`, macOS, Windows.
- **Limits:** the stored outputs of `compare-outputs` are made again once, because `output-baseline.mjs` is a part of its own key.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move whose range-diff shows only "=".
