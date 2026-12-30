---
id: T-P6-689
title: "test-reuse-commands.test.ts has a key again: its list names the script that it starts"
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
  - "scripts/check-gate-readers.mjs"
  - "scripts/tests-of-packages.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/gate-readers.test.ts"
  - "tests/tests-of-packages.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-689 — test-reuse-commands says what it reads

> **Filed 2026-12-30T03:21Z under PROTOCOL §16** (O3) by obj-O7-rev-421 on the coordinator's order.

## Goal
`tests/test-reuse-commands.test.ts` has a key, so that it is reused, and `check-gate-readers.mjs` can judge it.

## Why
The gate of place 2 (2026-12-30) says "NOT JUDGED": the file is green in vitest and red with every file outside its declared list spoiled. Its row about the check `script-tests` starts `scripts/tests-of-packages.mjs`, which the list does not name. So it runs in every check, about 90 s of one processor under load.

To name the script alone is not enough. It imports `scripts/check-gate-readers.mjs`, for the constant `BROKEN_LOG` alone, and that imports the table of the gate. `tests/declared-inputs.test.ts` is then red, rightly: a change of the table must not run these tests again (T-P6-622).

## Instructions
1. `BROKEN_LOG` moves to a module without the table, for example `scripts/lib/test-record.mjs`; both scripts and their tests take it from there.
2. `scripts/tests-of-packages.mjs` stands in the declared list of the file.

## Acceptance criteria
- [x] `node scripts/test-record.mjs run tests/test-reuse-commands.test.ts` leaves a record with a key
- [x] `tests/declared-inputs.test.ts` is green with its row of T-P6-622 unchanged
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T11:30Z · obj-O7-rev-421 · claimed → review, code 016719e8e, one branch with T-P6-691
- Did: `BROKEN_LOG` is in `scripts/tests-of-packages.mjs`, and `check-gate-readers.mjs` takes it from there: the import is turned round. The declared list of `test-reuse-commands` names that script.
- Deviation: instruction 1 gives `scripts/lib/test-record.mjs` as the example. That file is in the key of every record, so a change there makes all test files run once more. It has the same text already, for itself.
- `node scripts/test-record.mjs run`: green alone (70 s; 143 s beside more load), and reused in the next run.
- Acceptance on d46f22200: the touched test files, `declared-inputs`, `source-rows-guard` and `gate-table`, 220 of 220. `check-test-types` ok. Gate parts `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`, `documents` green. Not run: the whole suites, `pnpm check` (PROTOCOL §9.2).
- Probe: another text for the constant is red in `gate-readers.test.ts`.

### 2026-12-30T11:43Z · obj-O1-rev-262 · review → done (head 21e916e0d, one branch for T-P6-689 and T-P6-691)
- **Did:** read the whole change and approved it. `check-gate-readers.mjs` now imports from `tests-of-packages.mjs` and not the other way round, so what `test-reuse-commands` starts no longer loads the table of the gate.
- **Deviation accepted:** the constant is not in `test-record.mjs`, since a change of that file ends every record. The text stands in both files, and `gate-readers.test.ts` is red when they differ (the author's probe).
- **Run by me on 21e916e0d:** `test-record.mjs run` over `noted-extractions`, `noted-extractions-traced`, `shadow-extractions`, `test-reuse-commands` and `vitest-projects`: 5 of 5 green alone, 0 in vitest, 87 tests. `declared-inputs`, `gate-readers` and `tests-of-packages`: 70 of 70. `static-steps`, `guards`, `source-readers`, `source-rows`: green.
- **By the author, not repeated by me:** that the next run reuses all five; `test-lists` and `documents`; the hand mutants. None by me.
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **Valid for:** 21e916e0d, and a move of it whose range-diff shows only "=".
