---
id: T-P6-590
title: "The reader of imports misses no import that TypeScript sees"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-29T00:49Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record.mjs"
  - "scripts/check-gate-readers.mjs"
  - "tests/test-record.test.ts"
  - "tests/import-reader.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-590 — The reader of imports misses no import that TypeScript sees

> **Filed 2026-12-29T00:49Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order. Reviewer: a6787355dd8cca3ec. It lands with the gate of ae1bee9ebdd48c5d7.

## Goal
`staticImports` in `scripts/lib/test-record.mjs` finds every import that TypeScript's own parser finds. It helps to decide which test results are used again, so an import that it misses can hide a fault.

## Why
Found in the review of T-P6-520. After `export type A = number` without a semicolon, an `import { x } from "./x.ts"` on the next line is read as one import of types with it, and left out. No file outside `fixtures/` has such a place on 2026-12-29. A traced run lists the file that it opened all the same; a test with declared inputs (`declared-inputs.mjs`) has no trace.

## Instructions
1. One reader, on main; T-P6-520 uses it too, so it also gives the names that an import takes and where it stands.
2. Not only this form: compare it with TypeScript's parser over every source file of the repository with `fixtures/`, and over generated files that put each form of an import after each kind of statement, with and without a semicolon, a comment and a line break.
3. An import that TypeScript sees and the reader does not is a red row. Where the reader cannot be exact it takes too much, or it says that it does not know, and the test runs.

## Acceptance criteria
- [ ] The row with the exported type: red before
- [ ] The comparison over the repository, and over the generated files: nothing is missed
- [ ] What the reader takes too much, counted; how many lists of the test files grow by it
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
