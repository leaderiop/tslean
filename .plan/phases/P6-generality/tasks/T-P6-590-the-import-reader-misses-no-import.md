---
id: T-P6-590
title: "The reader of imports misses no import that TypeScript sees"
phase: P6
lane: process
status: done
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

### 2026-12-29T01:17Z · obj-O2 · review → done (head d2bf388bf)
- **Did:** read both commits. The first head had five faults: no row in the gate table, the order of the endings, a value import taken for one of types when braces ran over the end of a text, an escape that ended the reader, and forms that neither the reader nor the comparison saw. All are closed in d2bf388bf. No code changed by me.
- **Acceptance:** the row with the exported type, and the comparison over the repository and the made-up texts, are there and green. The author counted one of 1142 lists that grows, none shorter; I did not count again. The last criterion is left to the sentinel.
- **Tree:** 9d1f848d2ab1424d31d2f62299b6e85b8e724235
- **Probes:** 19 texts with unusual gaps, brackets and escapes, and texts or comments that open an import of types: each read rightly, or as one of values. Four long inputs (60,000 names, 20,000 open imports, 20,000 brackets): 2 ms at the most.
- **Gate table:** accepted as an exception with its reason: a source with a form that no made-up text has is found by the full check, not by the gate.
- **Mutants:** ten by hand on 7a926ec15; two of the five that stayed green asked for rows, which are there now (the author saw them red), three are harmless.
- **Commands:** import-reader, test-record, declared-inputs, vitest-projects, gate-readers: 246 of 246 on d2bf388bf.
- **Not run:** whole suites, `pnpm check`.
- **Valid for:** one move, if `git range-diff` shows only "=".
- **Baseline-only:** none. **Regenerated artifacts:** none. **Flakes:** none seen.
- **Next:** the gate of ae1bee9ebdd48c5d7. Every key of the test reuse changes once.
