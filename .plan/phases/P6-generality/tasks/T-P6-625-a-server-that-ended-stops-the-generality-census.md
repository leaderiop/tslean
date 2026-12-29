---
id: T-P6-625
title: "the generality census stops when the TypeScript server of a library was ended, and writes no row for it"
phase: P6
lane: evidence
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T14:17Z
size: S
priority: normal
depends_on: [T-P6-602]
human_gate: null
touches:
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/worker-result.mjs"
  - "tests/worker-result.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-625 — A server that ended stops the generality census

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O2, from the review of T-P6-602 by ab8aa09ce4c03d8c2. It is older than T-P6-602.

## Goal
A TypeScript server that was ended from outside, or by its memory, never gives a number in the generality census.

## Why
`tsl-census.mjs` stops when the server of a worker ended too early (T-P6-446, T-P6-602). `measureLibrary` and `verifyLibrary` in `scripts/tsl-census-generality.mjs` run `ts-lean extract` and `ts-lean verify`. These turn the front end's `CheckerEndedError` into `NoResult`, with an exit code of its own. The census asks only `requireEnded`, which sees signals, and writes any other exit code than 0 and 1 as a row: "extraction failed", or a library without its end-to-end stages. So one kill makes a library look worse than it is, and the file is written. This is read in the code; it is not tried yet.

## Instructions
1. Try it first with the real command: end the server while a library is extracted, by its number and only the one that this run started.
2. The exit code for "no result" stops the census with `WorkerStopped`, in both functions, and nothing is written. A refused project (exit 2) stays a row.

## Acceptance criteria
- [x] A row for each of the two functions, red on the code before: the command ends without a result, the census stops, no file is written.
- [x] A refused project and a library with refused functions give the same rows as before; the committed census files do not change.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T12:40Z · obj-O2 · note, the committed census files hold no such row today
- `.reports/tsl/census` on main has one row with a problem, "project refused by extract (exit 2)", which is a refusal and no ended server. "extraction failed" was never in a committed generality census (`git log -S`). Two commits of 2026-09-28 (a9e8f8a59, 597d382c5) added and removed `extraction-failed` in the files of qadi.
- So nothing that is written now is false by this. A later run can still write one: it is a visible failure, and not a library that looks better than it is. Not tried yet.
- **Order** (the coordinator): after T-P6-616.

### 2026-12-29T14:24Z · obj-O7-rev-421 · claimed → review
**The fault, with the real command.** The census of one vendored library, in a folder of its own; the TypeScript server below the running command was ended by its number, 150 ms after it began, only one that this run had started. On the code before, with SIGKILL and with SIGTERM: under `extract` compare-versions became the row "extraction failed"; under `verify` std-semver lost its 32 of 89 and was "not measured end to end". `census.json` was written each time. The exit code was 1: under `verify` for the library itself ("TSL-C3 not measured end to end"), under `extract` only because the folder had one library of the five; `censusViolations` says nothing of a row with a problem.
**The repair.** `requireResult` in `scripts/lib/worker-result.mjs`: as `requireEnded`, and the exit code for "no result" (`NO_RESULT_EXIT` of the CLI, 5) is a `WorkerStopped` too. Both functions ask it.
**After it,** the same four ends on std-semver: the census says which library, which command and why, ends with 1, and nothing is written.
**Rows** in `worker-result.test.ts`, with stand-ins for the commands: one for each function, red on the code before; a refused project and a library that `verify` gives no report of (exit 2) stay rows, green before and after.
**Committed census:** `node scripts/tsl-census.mjs --corpus generality --check` finds nothing stale, on all five libraries.
**Ran, green:** worker-result (15), and with census-generality, census-generality-fresh, vitest-projects, step-record, gate-table and a-defect-is-loud 294 tests in 7 files. `worker-result.test.ts` has no type error under the check of T-P6-606.
**Seen, not changed:** `extract` ends with 1 on an error of its own, and that is still the row "extraction failed", as the comment there says on purpose; an ended `tsc` cannot give a count, as `tscErrorCount` throws when a run that failed names no error.

### 2026-12-29T14:28Z · obj-O1-rev-262 · review → done
- **Approved:** 59b12f9bf, on `tsl/T-P6-625-reviewed`.
- **By reading:** only `NoResult` ends a command with 5, and only an ended TypeScript server makes one, so the message says the right cause. Both commands go through `requireResult`. A refused project (2) and a defect of ts-lean (4) go the way they went before. That the code is an argument is right: the test copies `worker-result.mjs` alone.
- **By hand, in the judgement of the exit code only:** 5 is not looked at: both new rows of the ended server are red. Every code from 2 up stops the census: the row of the refused project is red.
- **Ran:** `worker-result.test.ts`, 15 of 15. The branch joins main without a conflict.
- **Not run by me:** the gate; the real ends with SIGKILL and SIGTERM, which are the author's trial.
