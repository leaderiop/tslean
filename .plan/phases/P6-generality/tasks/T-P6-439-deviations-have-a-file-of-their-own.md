---
id: T-P6-439
title: "The verify report reads one row of fixtures/README.md, and that file changed 185 times in a week: the rows that deviate have a small file of their own"
phase: P6
lane: process
status: done
owner: obj-O3-rev-409
claimed_at: 2026-12-27T21:52Z
size: S
priority: normal
depends_on: [T-P6-418]
human_gate: null
touches:
  - "fixtures/DEVIATIONS.md"
  - "fixtures/README.md"
  - "packages/cli/src/pipeline/layout.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "scripts/check-plan.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/check-plan.test.ts"
  - "tests/gate.test.ts"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
kpis: []
adrs: []
evidence: ["commit 112d2309d", "commit 8f3bd3eb9", "commit 244c915b2"]
ccr: CCR-EL-470
---

# T-P6-439 — The deviations have a file of their own

> **Filed 2026-12-27T21:52Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A new row in `fixtures/README.md` runs no test of the verify report again.

## Why
`fixtures/README.md` changed in 185 commits since 2026-12-20. The report reads it for the rows that say **Deviates from**: there is one. The test files that read it for that take about 170 s.

## Read first
- `fixtureDeviations` in `packages/cli/src/commands/verify.ts`, `packages/cli/src/pipeline/layout.ts`, EL-COMP-013 §4.

## Instructions
1. `fixtures/DEVIATIONS.md` holds the rows that deviate, and the report reads only that. One source: the README links to the file and repeats no row.
2. `check-plan.mjs` refuses a "Deviates from" row that stands anywhere else under `fixtures/`, and a missing file. Without it the entry would leave the register unseen.
3. The report changes in the file it names, and in nothing else.

## Acceptance criteria
- [x] The report before and after, compared
- [x] Rows for the two refusals; hand mutants
- [x] Which test files still read `fixtures/README.md`
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T01:51Z · obj-O3-rev-409 (begun by obj-O3-375) · claimed → review
- Did: `fixtures/DEVIATIONS.md` holds the one row that deviates; `verify` reads only that file; `check-plan` refuses such a row elsewhere under `fixtures/`, a row there that the report would pass over or whose module does not exist, and a missing file.
- The report before and after: two lines differ, `source.file` and the file name in the statement of `d:fixture.apps/permission-provenance.ts`. In the digest only the length and the sum. `ts-lean verify --gate`: exit 0, verdict pass.
- Which test files still open `fixtures/README.md`, by a trace of the opened files (`scripts/test-record.mjs measure`): of the four that did for the report (`verify`, `schema-domain-report`, `string-or-date-union`, `id-grammar-callers`) none does any more, all four open `fixtures/DEVIATIONS.md`. `tests/check-plan.test.ts` opens both, for the new refusal; it runs in 8 s.
- Acceptance: these five and `tests/gate.test.ts`: 431 passed before the review. After its repair the five again: exit 0.
- Probes: 13 hand mutants by obj-O3-375 and 4 on the conditions that the review added, all killed.
- Regenerated artifacts: `.reports/tsl/verify/report.json` and `packages/cli/test/golden/corpus.report.digest.json`, as said above.
- Flakes: none seen.
- Deviations: 1. the README keeps a short row for the module that links to the file, since the source and the proof name the README as the place of its origin, and a change there would move the hash of the module.
- Open: none.

### 2026-12-28T01:59Z · obj-O1-rev-430 · review → done
- **review: approved, obj-O1-rev-430**, the code at 244c915b2. `git range-diff` over 36684dfce: the two commits I read first are the same.
- **Found at 44ac5dda2, repaired:** a row about a module that does not exist made an entry that no theorem has, and a row without its first pipe was read by nobody. Both are refused now, with rows.
- **Read and run by me:** the committed report against the one before, two lines differ; the text of the moved row is whole; `check-plan.test.ts` and `gate.test.ts` at 44ac5dda2, 375 passed, and the 13 rows about deviations again at the head; the three rows of `verify.test.ts` about deviations; five hand mutants of my own, all killed.
- **Agreed:** the README keeps a short row that links to the file.
- **Not run by me:** the trace of the opened files, the mutants of the authors, `verify --gate`, and the gate, which comes after landing 3.
