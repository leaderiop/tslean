---
id: T-P6-736
title: "Three shapes of one body no longer take the square of its length, or more"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-30T21:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/lower/patterns.ts"
  - "packages/front/src/lower/expr/constant-value.ts"
  - "packages/front/src/lower/expr/present.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/long-programs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-736 — Three shapes of one body that take the square of its length, or more

> **Filed 2026-12-30T21:17Z under PROTOCOL §16** (O7), from the two last lines "Found on the way" of O7 in `.plan/OBJECTIVES.md`, measured again on main.

## Goal
Four times as many of these statements in one body take about four times the steps of the extraction.

## Why
Steps of the front end, counted 2026-12-30, `noUncheckedIndexedAccess` off:

| each line | lines | steps | |
|---|---|---|---|
| `const c1 = xs[1]; if (c1 === undefined) return 1` | 120, 480 | 5.3 and 45.1 million | x8.5 |
| `const c2 = k > 0 ? c0 : c1; c2.v = 1` | 120, 480 | 2.4 and 14.6 million | x6.0 |
| `const a1: V[] = [a0[0]!]; a1[0]!.v = 1` | 8, 16 | 0.3 and 1.0 million | x3.5 for twice as many; 480 lines had not ended after 15 minutes |
| `const c1 = c0` | 120, 480 | 0.9 and 3.4 million | x4.0 |

- The first: `assignedAgain` of `patterns.ts` walks the whole function for each name, and `provenPresent` of `present.ts` goes over every earlier `if` for each read.
- The second and the third: `freshOwned` of `module-init.ts` goes back over all names before for each write, and for a container over the whole function each time. It also takes a name that it meets twice in one question for a ring, so an object of this function's own can be refused as one that may be shared.
- The fourth is linear on main today; its line in the objectives was out of date.

## Scope
1. The assignments of a function are listed once, by name, and each question reads those of its name.
2. The earlier `if`s that leave a statement list are listed once for each list, by the names in their tests.
3. `freshOwned` and `freshContents` judge each name once, and the names of a function are listed once. A name met twice is no ring, and names that hold each other have one answer, whichever is asked about first.

## Acceptance criteria
- [x] The three shapes are rows of `long-programs.test.ts`, red before the change.
- [x] A name met twice in one question is judged as when it is met once, and one that holds a shared object is refused as before, whichever name was asked about first.
- [x] The committed TSIR of the corpus and of the recorded programs is the same.

## Log

### 2026-12-30T22:53Z · obj-O7 · claimed → review
- **Assignments:** `assignedAgain` asks `writesByName` of `captures.ts`, which lists them once by name.
- **Leaving tests:** `present.ts` lists the `if`s of a statement list that leave it once, by each name in their test. A test without the name proves nothing of it.
- **Fresh objects:** `judgedOnce` in `module-init.ts` keeps the answer about a name. A "no" is final. A name met again while its own answer is sought is taken as fresh, and a "yes" that rests on it is kept only together with the "yes" of that name. The identifiers of a function are listed once.
- **After:** each shape of the table takes 1.9 to 2.0 times the steps for twice the lines.
- `constant-value.ts` stays as it is, though it is in `touches`: a change there was tried and no measurement supported it.
- **The task text says that an object of the function's own "can be refused".** I found no program where that happened: eleven forms gave the same answers before and after. So this makes the front end faster; it repairs no wrong answer that I can show.

**Rows** in `long-programs.test.ts`: the three shapes (limit 5), red with the old files: 6.54 with `patterns.ts`, 5.92 with `present.ts`, 5.97 with `module-init.ts`. A table of six rows says which containers are reached, and one row says that a list filled from one that holds a class of the file is not taken for the function's own.

**Mistakes made on purpose**, each red: the names listed again each time (8.89); a "no" taken for a "yes"; the uses of a list not asked; a "yes" kept that rests on an open name; the tests after the read counted; the `else` branch forgotten; the other truth of a test. With answers not kept at all the run had not ended after 190 s and I stopped it, so that one has no verdict of the test.

**Run:** on 1731f6c25, green: static-steps and source-readers; types of the tests and of the packages; `long-programs.test.ts` with its record (68 rows); `check-gate-readers` over all 1,223 records; the guard tests that were red before and their neighbours (223 rows).
**Same output:** goldens, loop examples, `record-tsir --all` and the unsupported features were made again and nothing changed. That was before the rebase on a8d367e6c and before the last two commits, which only change how two lines are written (the comparison of two places, and a loop in place of a spread).
**Not run:** the whole front suite again after its one red file (`same-node-guard`) was repaired; that file is green now. No full check.

### 2026-12-30T23:07Z · obj-O1-rev-430 · review → done (head 854727c96)
  - **Did:** read the whole change. `judgedOnce` is a correct search for names that hold each other: a "no" is final, and a "yes" that rests on an open name is kept only with the "yes" of that name. `leavingTests` and `writesByName` list by name what was walked for each question. Approved.
  - **Acceptance:** the three criteria hold. Whole suites: in the gate.
  - **Tree:** 854727c96 on a8d367e6c.
  - **Probes:** 1,800 random functions with containers, 191 of them with an object that is shared: none is wrongly taken as the function's own. 53 are refused beyond need; the base refuses 58. So five programs that main refuses wrongly are accepted now: the case for which the author found no program.
  - **Commands:** `long-programs`, `same-node-guard`, `program-config`, both `import-layers`, `spread-calls`, `lower-panic`: 7 files, 312 tests passed.
  - **By the author, not repeated by me:** on 1731f6c25 static-steps, source-readers, types, `check-gate-readers` over 1,223 records, 223 guard rows; goldens, `record-tsir --all` and the unsupported features unchanged, before the rebase and the last two commits; the mistakes made on purpose.
  - **Not run by me:** the static steps, the whole front suite, `pnpm check`, Stryker.
  - **Limits:** the 53 refusals beyond need stay; they are no wrong answer.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none changed, none seen, no.
  - **Valid for:** this head, and a move of it whose `range-diff` shows only equal commits.
