---
id: T-P6-691
title: "Two test files that start the tracer say so, and are no longer red alone in each check"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T11:10Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "tests/noted-extractions.test.ts"
  - "tests/noted-extractions-traced.test.ts"
  - "tests/vitest-projects.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-691 — Two tests that start the tracer say so

> **Filed 2026-12-30T11:03Z under PROTOCOL §16** (O3) by obj-O7-rev-421 on the coordinator's order.

## Goal
`tests/noted-extractions.test.ts` and `tests/shadow-extractions.test.ts` are not tried under the tracer, where they cannot be green.

## Why
A test file that runs alone runs under our tracer, and a process that is traced cannot trace another one. Both files start the tracer, and `DECLARED` in `scripts/lib/declared-inputs.mjs` does not name them, so they are traced, are red alone and run a second time in vitest:

- `shadow-extractions` loads `tests/support/reuse-repository.ts`, which says "this file starts the tracer, and is traced itself".
- `noted-extractions` has one row ("are kept by a test of this repository that imports the front end itself …") that calls `runAlone`: "ptrace: Operation not permitted". The other 39 rows are green alone.

Seen in the checks of main at 5447ffa53 and ac255a029 (2026-12-30). Every other test file that starts the tracer is declared with `reads`.

## Instructions
1. `shadow-extractions` gets a list with `reads`, as the `test-reuse*` files have.
2. The row of `noted-extractions` that starts the tracer moves to a file that is declared, so that the other rows keep a list from the tracer. That row loads the front end: if its list by hand is too long to be worth it, the row stays in vitest alone, and the file says so.
3. A row in `tests/declared-inputs.test.ts` that is red when a test file starts the tracer (by `buildTracer`, `runAlone` or `tests/support/reuse-repository.ts`) and is not declared with `reads`, nor named as one for vitest alone.

## Acceptance criteria
- [x] `node scripts/test-record.mjs run` over both files: none is red alone
- [x] The row of 3 is red without the entry of `shadow-extractions`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T11:30Z · obj-O7-rev-421 · claimed → review, code 016719e8e and d46f22200, one branch with T-P6-689
- Did:
  - `shadow-extractions` has a declared list, that of the `test-reuse*` files.
  - The traced row of `noted-extractions` is `tests/noted-extractions-traced.test.ts`, with a list: the tools, the test file it traces and its fixture.
  - `noted-extractions` had no key even so: it "lists the processes of the machine". That is `tests/support/run-command.mjs`, which looks for what a killed command left alive, by a mark of its own. The reason is waived, as for `hand-mutants`.
  - The row of instruction 3 is rule (h) of `tests/vitest-projects.test.ts` and not in `declared-inputs.test.ts`: that file runs in a view where the other test files are spoiled, so it cannot read them. Rule (h) finds a call of `buildTracer` or `startReuse` in a test file or in a helper of tests that it imports. A file that takes the tracer in another way is not found.
  - `vitest-projects` (coordinator's order; 30 s limit under load): its rule (d) read and searched each source again for each test file that reaches it. Now each source is read once. That change is, word for word, the one that the O3 stack has already, so that its landing meets no conflict. Rule (d) took 11.2 and 13.3 s before and 0.2 to 0.3 s after, at a load that was not the same. The limit stays. The file is in `SPAWNING_TESTS`, since it loads the declarations.
- `node scripts/test-record.mjs run` over these three, the new file and `test-reuse-commands`: 5 of 5 green alone, 0 in vitest; in the next run 5 of 5 reused.
- Acceptance on d46f22200: the touched test files, `declared-inputs`, `source-rows-guard` and `gate-table`, 220 of 220. `check-test-types` ok. Gate parts `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`, `documents` green. Not run: the whole suites, `pnpm check` (PROTOCOL §9.2).
- Probes: `shadow-extractions` undeclared, its list turned into a waiver, helpers of tests not followed: all red.

### 2026-12-30T11:43Z · obj-O1-rev-262 · review → done (head 21e916e0d, one branch for T-P6-689 and T-P6-691)
- **Did:** read the whole change and approved it.
- **The waiver of `noted-extractions`** ("lists the processes of the machine") holds. `tests/support/run-command.mjs` alone lists them, and only after a command that did not end by itself. One row does that on purpose, and it drops the error that would name how many processes were ended. The waiver is for the whole file, as for `hand-mutants`: a later row that lists processes for its answer would not be seen.
- **Rule (h):** I searched all test files more widely, for every call or name of the tracer's tools, also through helpers. Each file that calls the tracer is declared with `reads`. The rule does not see a tracer started by a command or by `import()`; `load-flakes` and `memory-scope` start commands of these tools and are declared already.
- **Run by me on 21e916e0d:** `test-record.mjs run` over `noted-extractions`, `noted-extractions-traced`, `shadow-extractions`, `test-reuse-commands` and `vitest-projects`: 5 of 5 green alone, 0 in vitest, 87 tests. `declared-inputs`, `gate-readers` and `tests-of-packages`: 70 of 70. `static-steps`, `guards`, `source-readers`, `source-rows`: green.
- **By the author, not repeated by me:** that the next run reuses all five; `test-lists` and `documents`; the hand mutants. None by me.
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **Valid for:** 21e916e0d, and a move of it whose range-diff shows only "=".

### 2026-12-30T12:13Z · landing-2 · done → done, one line added on the join with the O3 stack

- **Added by landing-2:** 914298f8b, in `scripts/lib/declared-inputs.mjs`. The commit is signed obj-O7-rev-421, but the author did not write it. `tests/declared-inputs.test.ts` was red alone at c43ad4e5b, which the entry above does not say: its own list missed the paths that this branch declares for other tests. Now its list is made from theirs.
- **Read by** ab8aa09ce4c03d8c2 (the author of this branch) and a16a6959638695214 (its reviewer). Both said yes on condition that the file is green alone; it is, on 914298f8b.
- **The move onto the O3 stack:** the first commit was in conflict in `tests/vitest-projects.test.ts`; the final file is the reviewed one. The other commits are equal by range-diff.
