---
id: T-P6-520
title: "After a change of the front end only the extractions run again: a test whose noted extractions all give the same result keeps its record"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-519]
human_gate: null
touches:
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/front/src/extract.ts"
  - "scripts/lib/noted-extractions.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/noted-extractions.test.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-changes.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-520 — After a change of the front end only the extractions run again

> **Filed 2026-12-28T14:38Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order, from the study in T-P6-519. **Reviewer: af5dd0310fcfda82d, who reviews the design before anything is built.** It starts after the first step of T-P6-519 (the lazy import), not after the whole of it.

## Goal
After a change of the front end, the programs of a test are extracted again, and the test itself runs only when one of the results is another.

## Why
A test of `packages/cli`, `features` or `packages/translate` sees of the front end only what an extraction gives. Today every change of a source of the front end runs all of them again. Elapsed seconds of the files that ran after one comment line in `packages/front/src/lower/expr/call.ts` (T-P6-519; 4,266 s in all):

| | files | seconds | that this could spare, at most |
| --- | --- | --- | --- |
| `packages/cli`, without `verdict` and `library-takes-no-part` | 30 | 981 | about 850 |
| `features` and `packages/translate` | 11 and 24 | 219 and 291 | about 450 |

What it costs to extract the programs again comes off these numbers: 345 programs took 54 s with 8 threads on a loaded computer (T-P6-363).

## Design to be reviewed
1. **The note.** One door notes each extraction that a run asks for: the program, the options, and the hash of the whole result. The door is in the product's own entry, not in the tests.
2. **The whole result:** TSIR, outcomes, findings, reliances, schema domains, or the refusal with its full text and place.
3. **The look-up.** When of all inputs of a record only sources of the front end changed, each noted program is extracted once with the sources as they are, once for all tests that ask for it. If all hashes are equal, the record counts.

## A record may count by its results only if all of this holds; else the file runs
- The run and its child processes loaded the front end through that door alone. The tracer lists every opened file, so an import of an inner module is seen.
- Each request had plain options. A callback (`onLoaded`, a counter of queries, a checker of its own) hands out more than the result. The door's own use of `onLoaded` for the schema domains is part of the result.
- The front end wrote nothing to the console, and the test does not time it, count its queries, measure its memory, interrupt it or make it fail on purpose. The tracer does not see this: such files are on a list, with a guard that looks for the words. In doubt a file is on it.

## Shadow mode
Until 50 real changes have been compared, nothing is skipped: the output says "would count" for a file, and the file runs. One file that would have counted and was red, or had other counts, is a fault of the design: it is explained and repaired, and the 50 begin again. The daily check without any reuse stays for good.

## Known limit
A change that makes the front end slower or hungrier with the same output: the tests that keep their record do not notice it. What notices it: `scale-sweep.test.ts`, which looks at the front end itself, and the daily check without reuse.

## Acceptance criteria
- [ ] The design is approved by the reviewer before the first commit of code
- [ ] A row for each condition above: the file runs when it is broken
- [ ] A row for each part of the result: a change of it alone makes the file run
- [ ] A row: a noted program that is refused now, or that cannot be extracted, makes the file run
- [ ] The report of the shadow mode: 50 changes, the files that would have counted, how each of them ended
- [ ] Before and after: processor seconds and wall time of a full check after the same small change of the front end, the cost of extracting again included

## Out of scope
- The front end's own tests: see T-P6-519 for the numbers

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
