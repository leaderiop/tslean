---
id: T-P6-838
title: "A source file that leaves a named file stays asked for by the gate"
phase: P6
lane: process
status: claimed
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

- [ ] Red on the head fe48f2165 of T-P6-834 and on a made-up move, green after
- [ ] A reason whose import is gone is red, and so is a path of the table that names no file
- [ ] It runs among the quick checks for every change of a source file or of the table


## Handoff log
