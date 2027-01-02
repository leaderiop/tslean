---
id: T-P6-894
title: "A test that keeps the extraction takes that back before the next file of its worker, and a guard asks it of every test that replaces a module"
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2027-01-02T14:47Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "tests/mutation-gate.test.ts"
  - "tests/vitest-projects.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-894 — A replaced module does not stay for the next test file

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-O1, by order of the coordinator: two rows were red on GitHub (run 53296367264, 3abd5ea68) and green in the next run (53297168372, 69ebd2f0c).

## Goal
What a test file puts in place of a module is gone when the next file of its worker begins.

## Why
`packages/cli/test/verify-shipped-build.test.ts` replaced `src/pipeline/extract.ts`, by a hoisted `vi.mock`, with one that keeps each extraction by the path of its project. The files of a worker share its modules (`isolate: false`) and vitest empties nothing between them. When that file is the first of its worker that loads `verify`, the command keeps extractions for every later file there. Then `walled-build-twice` changes a program and gets the old one, [0, []] in place of [1, ["TsLeanProject", "P"]]; `ended-checker` gets a kept answer where the TypeScript process was ended, code 1 in place of 5. The command of ts-lean keeps nothing: no wrong proof. Which files share a worker is chance, so any head could be red. T-P6-650 repaired the same fault in another file.

## Acceptance criteria
- [x] The order of files that was red is green
- [x] A test file that leaves a replaced module is red by its name
- [x] Every other file that replaces a module was looked at
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The third red row of that run, in `tests/test-record.test.ts` (T-P6-855): it is red in both runs and has another cause.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T14:47Z · obj-O1 · filed → review at d4c6fbb07
- **Did:** the shipped-build file replaces the module in a `beforeAll` and takes it back in an `afterAll`, and empties the modules both times. `tests/mutation-gate.test.ts` empties them after its `vi.doUnmock` too. Rule (i) in `tests/vitest-projects.test.ts`: no `vi.mock`; each `vi.doMock` has its `vi.doUnmock`, and a `vi.resetModules` after that.
- **Red before, green after:** verify-shipped-build, ended-checker, walled-build-twice in this order in one worker. On 69ebd2f0c, with -t for the rows concerned: the two rows red, with the values of GitHub. Here, all rows: 13 of 13. Without the first file's `verify` row, main is green: that row is what loads `verify`.
- **The guard:** with main's version of either test file it is red and names the file. 17 of 17 under Node 26.13.0 and 22.22.0.
- **Mutants by hand:** 6 of the guard, all killed. Two survived first; they have rows now.
- **Commands:** `check-test-types` ok. Two rows of `tests/mutation-gate.test.ts` with TSL_CHECK_PROFILE=local: 2 passed; they start no Stryker.
- **Limits:** the guard reads the text. It does not see a `vi.doMock` after the last `vi.doUnmock`, since an `afterAll` can stand above, nor a replacement by `vi.spyOn`, which changes an object and no module.
- **Not run:** the gate, `pnpm check`, a whole suite. **Flakes, recordings, regenerated artifacts:** none.
- **Baseline-only:** no.

### 2027-01-02T15:02Z · obj-O1 · review → review at 5176b9cb0, after the finding of a91488634540f9860
- **Did:** rule (i) read the text and missed a call with type arguments, a chained one, and one behind the signs of a remark or a quote in a template text. It now asks the parser (`parseAst` of vitest, as other guards do), and takes the call whatever it stands on, so also `vitest.doMock` and `vi["doMock"]`. Only `tests/vitest-projects.test.ts` changed since d4c6fbb07.
- **Rows:** each of the four forms of the review, and five more.
- **Commands:** the file, 17 of 17 under Node 26.13.0 and 22.22.0; `check-test-types` ok; red with main's version of either test file, and it names the file.
- **Mutants by hand:** 9 of the new rule, all killed. They replace the 6 above.
- **Limits:** as above, and a method taken off `vi` first (`const { doMock } = vi`) is not seen.
- **Not run:** the gate, `pnpm check`, a whole suite; the three files in one worker were not run again, for the two repaired ones are unchanged.

### 2027-01-02T15:09Z · a91488634540f9860/obj-O3 (reviewer) · review → done (5176b9cb0)
- **Read:** the whole change, and every present call of `vi.mock`, `vi.doMock`, `vi.doUnmock` and `vi.resetModules` in 3,830 test files. At d4c6fbb07 rule (i) missed four valid forms (type arguments, a chain, and two behind a template text); 5176b9cb0 asks the parser and has a row for each.
- **Ran:** verify-shipped-build, ended-checker, walled-build-twice in this order in one worker, all rows, at d4c6fbb07: 13 of 13. With main's version of the first file: 2 red, with the values of GitHub. The three files did not change after that.
- **Ran at 5176b9cb0:** `vitest-projects` and `blocking-calls-guard`, 55 of 55; `check-test-types` exit 0. With main's version of the shipped-build file rule (i) is red and names it.
- **Limits, accepted:** the three that the author names.
- **Not checked:** the author's nine mutants and the run under Node 22.22.0. **Not run:** the gate, whole suites, `pnpm check` (the sentinel, §9.2).
