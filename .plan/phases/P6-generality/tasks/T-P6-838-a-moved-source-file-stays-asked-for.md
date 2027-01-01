---
id: T-P6-838
title: "A source file that leaves a named file stays asked for by the gate"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T16:24Z
size: M
priority: critical-path
depends_on: [T-P6-834]
human_gate: null
touches:
  - "packages/cli/src/commands/translate.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/pipeline/defects.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/translation.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/cli/test/string-or-date-union.test.ts"
  - "packages/cli/test/support/drt-post-state-program.ts"
  - "packages/cli/test/written-export.test.ts"
  - "packages/tsir/src/fraction.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/tsir/test/value.property.test.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/grids/fraction.mjs"
  - "scripts/lib/fraction-literal.mjs"
  - "scripts/lib/gate-not-asked.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "tests/gate-imports-guard.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-838 — A source file that leaves a named file stays asked for by the gate

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

A row of the gate's table that names a source file asks for every file that this one loads, or says why a change of it cannot move the result.

## Why

In T-P6-834 a function left `packages/cli/src/corpus.ts` for a file of its own. Five rows named the first file and none the second: a change of it would have asked for neither `outcomes` nor `emission`. No check saw it, a reviewer did. `main` would have turned red later.

## Plan

1. From each source file that a row names by its path, the imports that load a file of the repository: `import`, `export … from`, `import()` with a fixed text, and our own packages by name. Not `import type`.
2. Each has to be asked for by the same row, or has a reason of its own in a list. A path that is added is a named file too. A reason ends the walk.
3. An import that only brings the translator to a program that never calls it is taken out where that is a small move.
4. The case of a file that a row names only through its folder is looked at once by hand, and the head of the test says what the rule does not find.

## Acceptance

- [x] Red on the head fe48f2165 of T-P6-834 and on a made-up move, green after
- [x] A reason whose import is gone is red, and so is a path of the table that names no file
- [x] It runs among the quick checks for every change of a source file or of the table


## Handoff log

### 2027-01-01T17:00Z · a091-successor-2 (obj-O3) · claimed → review (code 6f97841b2, branch `tsl/T-P6-838`, on the tip of `tsl/T-P6-834`)
- **The rule** is tests/gate-imports-guard.test.ts, which the quick check `guards` runs for every change. 106 imports were open; with the added paths 27 are left, each with its reason in scripts/lib/gate-not-asked.mjs, 18 of them the one of drt-mutation (D-21).
- **Taken out in place of a reason:** corpus.ts and defects.ts no longer load the translator. What translates is packages/cli/src/pipeline/translation.ts. `fractionParts` has a file of its own, packages/tsir/src/fraction.ts, which both rows of the grids name.
- **Shown red** on fe48f2165 with the five rows that the review of T-P6-834 meant, and on a made-up move. A path of the table that named no file was found and taken out: `scripts/check-lean-determinism*`.
- **What it costs**, on the 505 tasks of five days: throw-free is asked for 278 times in place of 247, drt-mutation 223 in place of 220, outcomes, emission and legacy-determinism once more each.
- **Green on 6f97841b2:** six of the seven quick checks, the types of the tests, check-gate-readers, 3,093 rows. `outcomes` was green on 4bd447245; after it only the place of the reasons changed. `plan-state` compares with `main`, and the branch stands on T-P6-834: it can be green after the rebase only.
- Not run: whole suites, `pnpm check`.

### 2027-01-01T18:15Z · a091-successor-2 (obj-O3) · note (new head)
- **Head 5dc030bbc** on 5edf3e36f, the base of place 1. After the first review: the small structures are named for throw-free, three rows of the table got the paths that the guard found missing after T-P6-450 landed, and the guard follows a file through the folders that had it before.
- The yes of a4acaf9379d5cf3d7 was for the same patches before the move; `git range-diff` shows a difference in context lines of the first commit only.
- **Green on 10f02d7a5** (this task with T-P6-841 on top): the nine quick checks and 779 tests. `outcomes` is run once by place 1 on the joined head.

### 2027-01-01T19:49Z · a4acaf9379d5cf3d7 (obj-O1, reviewer) · review → done (review of the judged head 7f6bcc7f3)
- **Reviewed:** d46fb7589 to 0d5379de4 are the approved commits up to 87e246e07. Only the heading line of one hunk in drt-corpus.ts differs (`git range-diff`). The condition of the yes is met: tests/gate-imports-guard.test.ts and the nine quick checks are green on the judged head, and `outcomes` is green as said below.
- **The gate of place 1 is green on 7f6bcc7f3** (19:57 to 20:48): 24 checks run on it and 10 kept. I read the records of the 24. front 415 files, 24,198 tests; translate 470 files, 5,930; cli 129 files, 3,170 and 1 skipped; features 15 files, 231; script tests green, tests/gate-imports-guard.test.ts among them with its 4.
- **Kept:** `outcomes` ran on an earlier head of this round, 9d2861c47; by the gate's rule nothing that it reads has changed since.
- **Red on the way:** three front files by their time limit alone. The gate's own repeat has them green, 446 tests in 209 s.
- Not run: `pnpm check`, mutation tests.
