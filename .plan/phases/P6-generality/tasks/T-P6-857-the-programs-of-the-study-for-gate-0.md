---
id: T-P6-857
title: "The programs and theorems of the study for gate 0 are in the repository, with one command that runs them and the answers that are expected"
phase: P6
lane: evidence
status: done
owner: obj-O1-gate0
claimed_at: 2027-01-01T19:40Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "tests/fixtures/gate0/**"
  - "tests/gate0-rows.test.ts"
  - "fixtures/provenance/tests_fixtures_gate0.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-857 — The programs and theorems of the study for gate 0 are in the repository

> **Filed 2027-01-01 under PROTOCOL §16** (O1) by obj-O1-gate0, the reader of T-P6-316 step 2, by order of the coordinator.

## Goal
The adversarial study that T-P6-316 asks for can be run again by anybody, on any commit, with one command that says what is red.

## Why
The study found eight ways (G0-1 to G0-8) in which a PROVEN theorem is false in Node with no word at the theorem. Each has its repair in a task of its own. Gate 0 has to see that each repair holds, and that nothing found right before has become wrong. Until now all of it was in a worktree.

## What it holds
- `programs*/`: sets of ordinary programs, each function compared with Node. `theorems/t*/`: small projects with theorems, and `node.test` with what Node answers. `real/`: theorems of functions of foreign packages, and drawn calls for each. `externals/`: a library call repeated, exact powers.
- `rows.mjs`: what is expected. `OPEN`: theorems that are false in Node and not named; each is **red until its repair is in**. `NAMED`: false in Node, and named at the theorem. `REFUSED`, `TURNED_DOWN`, `EXCEPTIONS`.
- `all.mjs`: runs all of it, or a part (`--part`, `--shard`); `--list` shows the units.

## Rules
1. It enters no check of `main` and no gate of a landing. T-P6-316 runs it. It took 1,596 s in one go.
2. Who repairs one of G0-1 to G0-8 runs its project with `--part` and sees the row green. When the repair says it in other words, the row's `words` change in the same branch, and the reviewer of that branch reads them.
3. One test keeps it loadable: `--list` works, and every row names a project, a theorem, a declaration and a set that exist.

## Acceptance criteria
- [x] `tests/gate0-rows.test.ts` is green, and red when a row names what is not there
- [x] a landing that changes only `tests/fixtures/gate0/**` starts that test and no run of the study
- [x] on the head of this branch the study has no red line but those of `OPEN`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The repairs: T-P6-839, T-P6-840, T-P6-843, T-P6-844, T-P6-846, T-P6-847, T-P6-852, and the one for G0-6.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T21:29Z · obj-O1-gate0 · claimed → review
- Did: the study stands in `tests/fixtures/gate0/`: 19 sets of programs, 40 projects with theorems, and the theorems of four groups of foreign packages. `all.mjs` runs it, `rows.mjs` says what is expected. New since the task was filed: G0-9 to G0-14 (`t37` to `t43`), `programsS` and `programsC` (order, holes, getters, `-0` and `NaN` in keys, dates, by the text of ECMA-262), and `programsP`, files of seven repositories byte for byte with 25 theorems about them. `tests/gate0-rows.test.ts` is new; `vitest.config.ts` has its name in `SPAWNING_TESTS`.
- Acceptance: `pnpm vitest run tests/gate0-rows.test.ts` exit 0, 11 tests, 7 of them show a wrong row red. The gate's own table, asked about three paths in `tests/fixtures/gate0/`: no unknown path, that test and the three that stand for every path, no run of the study. `all.mjs` with Node 22.22.0, `TZ=UTC`: 68 units, 2,145 s, 26 red: 23 statements of `OPEN`, `programsT` (G0-7), `programsZ` in two zones (G0-3). That run was on a95ce13d0; `t43` was added after it and run alone: red, as `OPEN` says. `pnpm check` is left to the sentinel (§9.2).
- Tree: b6dcd79fe4f8e8da110359f68564a881b9f81bbe before this entry; base 8b2670dba
- Baseline-only: no
- Probes: 13 changes of `rows.mjs`, `rows-exist.mjs` and `all.mjs` by hand, 13 found by the test, no survivor; they ran before the rows from `t37` on were added
- Regenerated artifacts: unchanged
- Flakes: none in the tests of this task
- Evidence: `.tmp/all-857c.log` in the worktree, not committed
- Changed after that run, by the rules of the repository: `real/check.mjs` draws from `tests/support/random.ts`, and the program of `t36` takes the number as a parameter, not from a variable of the shell. Both ran again alone, with the same result.
- Deviations: (1) the folder is `tests/fixtures/gate0/` and not `gate0/`: the gate knows that place, a new folder at the top would start every check. (2) The files with calls end in `.spec.ts`, since vitest takes `tests/**/*.test.ts`.
- Open: each row of `OPEN` until its repair lands. T-P6-839 turned three rows of `t06` green; they may leave `OPEN` for `NAMED`. `tests/test-record.test.ts` has 23 red tests, 17 of them about mounts, in this worktree; the one that I ran on main's head, in this same worktree, is red there too.
- Next: a repair runs `all.mjs --part <unit>` and changes the `words` of its rows in its own branch.

### 2027-01-01T21:55Z · obj-O1-gate0 · review → review
- Did: what the review of 5287857e8 asked for. The judging is a function of its own, `tests/fixtures/gate0/judge.mjs`, and `tests/gate0-rows.test.ts` calls it with small reports. An error of ts-lean itself (`TSL-E241`, `TSL-E599`) is red in each unit, also in a set of programs. A project that is refused counts as a refusal only by an error in the file of the row's declaration, and never for a project that is not set up (a type error, an option, a path). A proof file that verify turns down has to fail first at the step that its row names, each failure for the reason that the row gives; for that, `t36` now fails for one reason. The patterns of G0-3, G0-4 and G0-5 are narrower.
- The three rows of `t06` that T-P6-839 repaired are in `NAMED`. They rest on `c:callers`, which stands at nearly every theorem, so these rows also ask for the words about a `Map`.
- Acceptance: `tests/gate0-rows.test.ts` exit 0, 46 tests. The 40 reports that were saved, judged again: 17 projects red, all with rows of `OPEN`. With every declaration refused by `TSL-E241`, or by `TSL-E599`, all 40 are red. `t38` verified by the front end of T-P6-860: green, "the project, TSL-E015". `t06`, `t08`, `t36`, `t38` and `programsC` ran again with Node 22.22.0: red only where `OPEN` says so. The whole study did not run again.
- Baseline-only: no
- Regenerated artifacts: unchanged
- Next: a yes for the new head, then place 1.

### 2027-01-01T23:53Z · a4acaf9379d5cf3d7 (obj-O1, reviewer) · review → done (review of the judged head c2371bc6a)
- **Reviewed:** faf78f76e; its 33 commits are on this head with the same patches. What I asked for at 5287857e8 is repaired: an error of ts-lean itself is red, a project that is refused for the row's own file counts, and a proof file that is turned down has to fail at its step and for its reason.
- **The judge, tried:** the 40 saved reports, each damaged in eight ways. No project turned green because something broke. With an internal error everywhere, without a build, or without declarations all 40 are red; without identities all 31 rows of `NAMED`; with everything accepted all 7 rows of `REFUSED`.
- **Foreign files:** the 40 files and their 7 licences are identical to their sources.
- **The gate of place 1 is green:** 41 checks on a71272443, the same patches above T-P6-474 before that one was on main, and then on c2371bc6a, where the checks that main had changed ran again. Outside of `.plan/` the two differ only in spec/CHANGES.md. Its records: front 416 files, 24,266 tests; translate 470 files, 5,930; drt 52 files, 1,144; cli 133 files, 3,256. Many files were reused by their records from runs just before.
- **In the gate:** only tests/gate0-rows.test.ts (46 tests). The whole study did not run on this head; no landing runs it. 24 rows of `OPEN` wait for their repairs.
- Not run: `pnpm check` (the sentinel's, §9.2); mutation tests.

### 2027-01-02T02:12Z · obj-O1-gate0 · done → done (the judge; lines of the first landing 24014be7b are replaced)
- Did: eight commits after the landing, this one included, only in `tests/fixtures/gate0/` and `tests/gate0-rows.test.ts`. They replace lines of 24014be7b in `judge.mjs`, `rows.mjs`, `rows-exist.mjs`, `all.mjs`, `seconds.json`, the files of `t32` and the test.
- What was replaced, and why:
  1. `inside` and its theorem `inside_1` left `t32` for a project of their own, `t45`. T-P6-844 refuses `inside` and names the fault at `from_caller`; in one proof file the refusal stops the build, and `from_caller` could not be judged.
  2. A row of `OPEN` whose fault is gone is red now, and says where it has to move. Before, it stayed green, and a repaired row could stand there for ever.
  3. `NAMED` takes only an entry that is about the declaration. An entry for the whole program stands at every theorem and shows nothing about one. Four rows that have only such an entry (`t14` two, `t24`, `t35`) moved to the new list `EXCLUDED`, which the test holds row by row.
  4. `REFUSED` wants the code, and the theorem at which the proof file then fails, and nowhere else. `CORRECTED` is new: the value of the model is the value of Node.
  5. Rows moved for repairs: `t01` to `NAMED` and `t43` to `REFUSED` (T-P6-843), `t38` to `REFUSED` (T-P6-860), `t13` to `CORRECTED` (T-P6-852). `t30` is in `OPEN` again: the entry of T-P6-859 is for the whole program; T-P6-861 names the copy at the declaration.
  6. Two titles of the test changed with their meaning. The test of the words asserts also when a project has no row of `OPEN` left; before, the move of `t13` made it red.
- New: `t44` (G0-15), an Effect with an iterator of its own, for T-P6-846.
- Nothing is gone: compared with 24014be7b no file is deleted, and each theorem that had a row still has one.
- Acceptance: `pnpm vitest run tests/gate0-rows.test.ts` exit 0, 56 tests. `all.mjs --part` with Node 22.22.0, the last run of each on the base it then had: `t13`, `t38`, `t01`, `t43` green; `t30`, `t37`, `t06`, `t15`, `t44` red only for their rows of `OPEN`. The whole study did not run again.
- Tree: 31ba700a41dc15e0241daeb6088da2e89f644e63 before this entry; base dca952bfd
- Baseline-only: no
- Probes: for the test of the words, two by hand: `t20` without a row of `OPEN` passes, a word too many at `t15` is red
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the logs in `.tmp` of the worktree, not committed
- Deviations: none
- Open: the rows of `OPEN`, until their repairs land
- Next: whoever lands second moves the row. The whole study runs again when the repairs have landed.

### 2027-01-02T03:10Z · obj-O1 (reviewer) · done → done (the judge, second part, at 04e5dbba4)
- Judged head: 04e5dbba4551f1402b12fd39a9a821d26995d8b9. I read each commit of it since the landing 24014be7b.
- **The replaced lines:** I agree with the author that nothing meant to stay is gone. By command I compared the lists of `rows.mjs` at 24014be7b and at this head: no theorem has lost its row, no file is deleted. `inside_1` has moved from `t32` to `t45`. The other moves between the lists are those of his entry: `t13` (2), `t14` (2), `t24`, `t35`, `t01` (2), `t38` (2) and `t43`. Each makes the row ask for more, or follows a repair.
- One thing his entry leaves out: `t36 count_2` is new in `REFUSED`. It takes nothing away.
- **Gate of landing place 1, by its report:** the joined gate with T-P6-859 and T-P6-860 is green, 28 checks on dca952bfd, on main 91f3703a0. On 04e5dbba4 itself (tree ff56eb3fc) his gate is green too, 28 checks, ended 04:09:46 local time; I read the end of its log.
- By the author's report: `t13` in full with Node 22.22.0, no red row; 71 of 71 tests of his own.
- I did not run the study or the test myself. The whole study has not run on this head; it runs again when the repairs have landed.
