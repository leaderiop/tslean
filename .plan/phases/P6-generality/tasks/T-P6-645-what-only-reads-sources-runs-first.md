---
id: T-P6-645
title: "A test whose verdict rests only on reading source or test files runs at the start of the gate, and a guard keeps the list whole"
phase: P6
lane: process
status: done
owner: obj-O1-rev-262
claimed_at: 2026-12-29T16:49Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/gate.mjs"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
  - "scripts/lib/source-rows.mjs"
  - "scripts/lib/source-rows.d.mts"
  - "scripts/check-gate-readers.mjs"
  - "tests/source-rows-guard.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-readers.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-645 — What only reads sources runs first

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by obj-O1-rev-262 on the coordinator's order. Reviewer: a868d9042a7000864.

## Goal
A gate that will be red because of the text of a source or test file is red in its first checks, before any long suite.

## Why
`packages/front/test/program-config.test.ts` judges the text of the other test files in milliseconds. It ran only inside `front-suite`, and turned landing place 2 red after 69 minutes, for two test files of T-P6-605 that write a `tsconfig.json` of their own.

`source-readers` and `source-rows` in `scripts/lib/gate-rules.mjs` are lists written by hand, one entry for each `main` that turned red. `scripts/check-gate-readers.mjs` asks of a test that lists the others only whether some check starts it. A suite of an hour is such a check.

## Read first
- `source-readers`, `source-rows` and `TEST_LISTERS` in `scripts/lib/gate-rules.mjs`
- `listers` and `LISTS_ELSEWHERE` in `scripts/check-gate-readers.mjs` (T-P6-494)

## Instructions
1. Find every test whose verdict rests only on reading source or test files, and let it run at the start. Of a long file only its rows of this kind.
2. A guard, itself at the start: a new test of this kind that no first check runs is red by name, unless a reason is written down.
3. Measure what the start costs before and after. It should stay within about a minute.
4. No other change to what the gate runs. The suites keep their files.

## Acceptance criteria
- [x] The row of `program-config.test.ts` runs in a check with `first: true`, and is red there with a test file that writes its own configuration
- [x] `npx vitest run tests/source-rows-guard.test.ts` → exit 0; with a planted test of this kind it is red and names the file and the row
- [x] The guard runs at the start of each gate
- [x] The handoff lists the tests that were moved to the start, those that stay with their reason, and the cost of the start before and after
- [x] Hand-applied mutants of the guard are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Tests that read data files, goldens or `spec/`: `DATA_READERS` and `DOCUMENT_READERS` have them.
- Tests that start a program or extract one.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T17:18Z · obj-O1-rev-262 · claimed → review
- Why the row was missed: `source-readers` and `source-rows` were lists by hand, one entry for each red `main`. The only guard, `listers` in `scripts/check-gate-readers.mjs`, was content when any check runs the test, and `front-suite` is one. It also runs last.
- Did: `SOURCE_ROWS` in `scripts/lib/gate-rules.mjs` is the list of single tests, and `source-rows` runs it. `scripts/lib/source-rows.mjs` finds, from the syntax of a test file, which tests read sources or tests: it follows the constants and functions of the file and works the paths out. `tests/source-rows-guard.test.ts` is red for one that no first check runs, by file and name; its name puts it into the check `guards`. `listers` now wants a first check, not any check.
- Moved to the start: 4 whole files into `source-readers` (helper-watch-copy, lean-files-are-built, mutation-scope, script-types) and 41 tests of 28 files into `source-rows`, which had three that ran. The suites keep their files. `tests/random-numbers` moved out of `TEST_LISTERS`: it also reads `scripts/`, which did not start `test-lists`.
- Found on the way: one of the old entries of `source-rows` started nothing. T-P6-493 had moved "names .plan/ or .tasks/ outside a comment" to `tests/gates-on-the-repository.test.ts`, which `source-readers` runs. vitest says nothing of a name that no test has. The guard now holds each entry against its file.
- Those that stay: `LATER` in the guard, 11 files, each with its reason. They start Lean or another program, extract, translate, or read the corpus.
- Not seen by the finder (its header says so): a read inside an imported helper or a started program, and a path of which the text says nothing. For test files the records are the second net.
- Cost of the whole first stage, three lanes as in `gate.mjs`, nothing reused: 50 and 55 s before, 80 and 73 s after at a load of 60 to 90; 84 and 76 s before, 108 and 88 s after at a load of 95. So it costs 12 to 30 s more, and on a machine this busy the start is ABOVE the minute that was asked for; at the higher load it already was. `source-rows` alone went from 4 to 6 s to 15 s (load 60). The last pair has the final order (`seconds: 12`).
- Acceptance: with a planted `packages/front/test/planted-own-config.test.ts` that writes its own `tsconfig.json` and reads a source, `source-rows` → exit 1 ("every file does, but those that say why not") and the guard → 1 failed, naming the file and the test. Without it: `npx vitest run tests/source-rows-guard.test.ts` → exit 0, 29 passed. gate-table, gate-readers, gate, vitest-projects, longest-first-order, affected-tests, test-tree-purity → exit 0, 150 passed. `check-gate-readers.mjs --any` → ok, 1133 of 1138 records. The static steps of the gate → green.
- Probes: 21 hand mutants of the finder, the table and `listers`: 20 killed; the survivor (`globSync` no reader) got a row and is killed.
- For who lands it: four waiting tests become red in the guard after a join, and each needs one line. Into `SOURCE_ROWS`: `packages/drt/test/handed.test.ts` "is that of Lean" (T-P6-610). Into `LATER`: `tests/check-test-types.test.ts` "names what its script exports, and nothing else" (T-P6-606, it loads every script), `packages/cli/test/lean-judge-build.test.ts` "is its text, and the committed hash" (T-P6-614, it starts Lean), `packages/cli/test/lean-compiled-files.test.ts` "the hash is the one that Lake writes" (T-P6-615, it reads what Lake built). An entry for a file that is not there is red too, so the lines cannot go in before.
- Baseline-only: no full check was run (PROTOCOL §9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open: `guards` is the longest first check (44 to 57 s) and says `seconds: 15`, so it starts late. That is as before and was not touched. Nothing else shortens the first stage as much: with `guards` and `static-steps` started first, the measured times would fit into about 55 s (a calculation, not a run). The gate starts the short checks first on purpose, so that is a decision of its own.
- Next: review by a868d9042a7000864

### 2026-12-29T18:12Z · obj-O1-rev-262 · review (findings of a868d9042a7000864 on bfa0095a9; order of the coordinator)
- **An excuse is given per row.** `LATER` takes no empty name: each part must name exactly one test of its file. "the harness is found by following imports" of `tests/drt-mutation-key.test.ts`, which the excuse for the whole file had hidden, runs first now; the 15 others of that file have their reason by name. The reason of the effect-oracle row is corrected.
- **The finder follows more:** the tables of `it.each` and `describe.each`, by column; `Object.keys`, `values` and `entries`; a member of an object, also of one that a function of the file returns; `new Set`; the `cwd` of a glob; a function handed over by its name; the default of a parameter; what a `map` makes; `openSync`, `createReadStream`, `statSync`; `git ls-files` without a place and `git grep`. What it does not follow stands in its header by name.
- **Into `SOURCE_ROWS`, 11 more:** the two of `step-record` over every check step, the two of `missing-answers` (T-P6-605), two of `gate-table`, and one each of `gate-readers`, `drt-mutation-key`, `import-reader`, `compare-outputs` and, found by the wider finder, `mutation-ledger` ("reads a NON_INPUT_PATHS entry"). "each named reader is a test file" left `TEST_LISTERS`: it also reads the table, whose change did not start it.
- `tests/lean-canary.test.ts` "the file of %s in the repository" stays where it is: it reads a list of open failures and `.plan/`, no source. The finder does not see it, so it is written here and not in `LATER`.
- **The order:** `scripts/gate.mjs` starts the two longest first checks at once, then the others, the short ones first. `guards` says 45 s and `source-rows` 20 s, as measured. A new row of `tests/gate.test.ts`.
- **Cost of the first stage**, in turn on one load (91 to 108), three times each, nothing reused: `main` 61.0, 69.6, 71.7 s (mean 67.4); the new rows in the old order 70.8, 77.5, 75.3 s (74.5); in the new order 72.2, 71.9, 72.4 s (72.2). So the task adds about 5 s. **The order gains about 2 s, no more**: the seven checks need about 200 s on three lanes, and that is 67 s in any order. My calculation of 55 s above was wrong: the checks take longer beside one another. `source-rows` alone: 22 s, 70 tests of 35 files.
- Run on the rebased head: the guard 54 of 54; gate, gate-table, gate-readers, vitest-projects, longest-first-order, affected-tests, test-tree-purity 152 of 152; `check-gate-readers.mjs --any` ok; the static steps of the gate green. Eleven hand mistakes, ten in the finder and one in the order: all killed.
- Of the four waiting tests named above, all still hold.
- Next: second look by a868d9042a7000864

### 2026-12-29T18:17Z · obj-O1-rev-430 · review → done (head 920ed390a)
- **Did:** second look. Read the finder, the guard, the table of the gate and the new order in `scripts/gate.mjs` whole. All four findings of the first look are repaired.
- **Acceptance:** all boxes but `pnpm check` are met.
- **Tree:** /home/yopu/Project/Perso/tsl-O1-rev-448, detached.
- **Probes:** my own wider finder over the same files names 7 tests that this one does not: three of `build-store.test.ts` that ask who owns a folder, and four that run first already or, as `lean-canary`, read no source.
- **Mutants:** 3 of 3 found (a row of `SOURCE_ROWS` removed; `statSync` and `git` as a word not seen; one longest check in place of two started first).
- **Commands:** `source-rows-guard`, `gate-table`, `gate-readers`, `gate` 146 of 146; the check `source-rows` as the gate starts it, 35 files, 70 passed; static steps green.
- **Not run by me:** the cost of the first stage (the author's three measurements), `pnpm check`, macOS, Windows.
- **Limits:** as the header of `source-rows.mjs` says: a read inside an imported helper or a started program is not seen.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move whose range-diff shows only "=". A move needs the guard again, because main can bring a new test of this kind.
