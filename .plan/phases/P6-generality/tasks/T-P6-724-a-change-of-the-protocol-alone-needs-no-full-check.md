---
id: T-P6-724
title: "A change of PROTOCOL.md alone runs the checks of the plan, not the full check"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-30T19:36Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/ci-scope.mjs"
  - "scripts/plan-checks.mjs"
  - "scripts/check-gate-readers.mjs"
  - "tests/ci-scope.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/gate-table.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-724 — A change of the protocol alone needs no full check

> **Filed 2026-12-30T19:36Z under PROTOCOL §16** (O7) on the coordinator's order.

## Goal
A commit that changes `.plan/PROTOCOL.md`, alone or beside task files, is judged by `scripts/plan-checks.mjs`, on GitHub, in the gate and by the sentinel.

## Why
The full checks of main on 32baee3b6 (22.6 min) and 84346520d (23.7 min) ran because `PROTOCOL.md` had changed; everything else in them was task files. The nine tasks that merged on 2026-12-30 at 20:22:54 stood behind the second one until 20:34.

## What is there
`PLAN_PATHS` of `scripts/lib/gate-rules.mjs` says which files the checks of the plan answer for. `ci-scope.mjs` asks it, and `check-gate-readers.mjs` is red when the record of a test outside `PLAN_READERS` says that it read one of them. `PROTOCOL.md` is not on the list.

On 2026-12-30 all 1,220 test files have a record. Four of them read `PROTOCOL.md`: `check-plan`, `check-step-10-adapter`, `check-step-10-plan-lint` and `qadi-figure-guard`. All four are in `PLAN_READERS`.

## Scope
1. `PROTOCOL.md` is on that one list. No other file of `.plan/` or `.tasks/` joins it.
2. A test that begins to read `PROTOCOL.md` and is not in `PLAN_READERS` turns `check-gate-readers` red, as it is for the task files. What nobody can say is the full check.
3. (Coordinator, 2026-12-30.) `tests/import-layers.test.ts` runs in the first checks of the gate: T-P6-697 added a file of the front end without a layer, and that was red only after 19 minutes of a gate. The pattern of the check `guards` had `import-layers-*` and missed the file without a hyphen. `check-gate-readers` names each test whose record lists the source folder of a package and that no first check starts.

The line of the sentinel is the coordinator's: it follows when this is on main.

## Acceptance criteria
- [x] A row: a push of `PROTOCOL.md`, alone and beside a task, is `plan`; one of `.plan/mutation-scope.json` or of code beside it is `whole`.
- [x] A row: a reader of `PROTOCOL.md` outside `PLAN_READERS` is named.
- [x] `plan-checks.mjs` is red for a `PROTOCOL.md` that is broken (by hand, in the handoff).
- [x] A new file of `packages/front/src` starts `tests/import-layers.test.ts` in a first check, and a row names a test like it that is in none.

## Log

### 2026-12-30T20:01Z · obj-O7 · claimed → review
- `PROTOCOL.md` is on `PLAN_PATHS`, the one list that `ci-scope.mjs`, the gate, `plan-checks.mjs` and `check-gate-readers.mjs` ask. `isTaskFile` is called `isPlanDocument` now. All four readers of the protocol were in `PLAN_READERS` already.
- By hand, `plan-checks.mjs` on this branch: green for the protocol as it is; red (exit 1) when a snippet of it is changed, when section 8 is taken out and when it is empty. The file is back.
- `tests/import-layers.test.ts` and `tests/import-layers-translate.test.ts` run in the check `source-readers`, which §7 asks before a handoff and every gate asks first. The second one stood in `guards`, by a pattern with a hyphen that missed the first. Of the 1,220 test files, by their records, it was the only short one that lists the source folder of a package and was in no first check. `construct-coverage`, `lower-panic-fixtures` and `stryker-lean-skip` do that too and start extractions or run for minutes: they stand in `LISTS_SOURCES_LATER` with the reason.
- `check-gate-readers.mjs` is red for the next one, by its record, so also when a helper does the reading, which `tests/source-rows-guard.test.ts` does not see. Mistake made on purpose: with the old pattern in `guards` it names `tests/import-layers.test.ts` on the real records and ends with 1; with the new one it is green.
- Mistake made on purpose: a file `packages/front/src/planted-file.ts` without a layer turns the tests of `source-readers` red; it is gone again.
- Run, all green: static-steps and source-readers of the gate, check-gate-readers over the records (1,217 of 1,220 files), types of the tests, and all affected tests with affected-tests.mjs --run (exception (a), 234 s; the four files of the gate among them).
- Not run: the full check. Texts that still say "task files alone": `.github/workflows/check.yml` line 11 and `.harness/03-spec-validation/README.md`; both are comments and in no touches of mine.
- After the merge: the coordinator adds the path to the line of the sentinel.

### 2026-12-30T20:03Z · obj-O1-rev-262 · review → done
- **Did:** read the whole change, approved. The code is that of 902d8e121; ac5e827f2 adds only the handoff and one path to `touches`.
- **Nothing else reads the protocol in the full check:** the only check beside the plan checks that could, `spec/scripts/check-links.mjs`, walks `spec/` and `.harness/` alone. The old name `isTaskFile` is used nowhere any more.
- **Tried:** a source file of front without a layer turns `import-layers` red (1 of 49 rows), which `source-readers` starts now. A protocol without the tables of its section 8 turns the tests of `PLAN_READERS` red (1 of 346); unchanged they are green (346 of 346).
- **The four entries of `LISTS_SOURCES_LATER`:** accepted. A new row that lists sources through a helper in a file of `SOURCE_ROWS` is not named, as the handoff says; `LISTS_ELSEWHERE` has the same limit. `test-lists`, which stands for `stryker-lean-skip`, does not start for a new source file; the row it runs judges test files, so nothing is missed today.
- **Limit, not blocking:** a test that lists only a folder below the source folder of a package is not named. The rule says so on purpose, since programs list `src/registry` when they run.
- **Run by me on 902d8e121:** `ci-scope`, the `gate-*` tests and `gates-on-the-repository`, 302 of 302. `static-steps`, `guards`, `source-readers`, `source-rows` 0; `source-readers` takes 10 s with the two files more.
- **Open until the coordinator changes it:** the sentinel has its own list of paths, so it still runs a full check for a change of the protocol alone.
- **Not run:** `pnpm check`. The full check is left to the gate.
