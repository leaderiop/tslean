---
id: T-P6-652
title: "Who uses a changed built-in is found in a time that grows with the program, not with its square"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-29T19:30Z
size: M
priority: critical-path
depends_on: [T-P6-574]
human_gate: null
touches:
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/test/changed-built-in-cost.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
---

# T-P6-652 — The uses of a changed built-in in linear time

> **Filed 2026-12-29 under PROTOCOL §16** (O7) by obj-O7 on the coordinator's order. Found while the cause of T-P6-649 was looked for; it is not that cause.

## Goal
`usersOf` and `builtInAssumptions` (`changed-built-in.ts`) take a time that grows about as the program does, and give the same answers in the same order as before, but for one kind of entry that was lost.

**The lost entry (review by a868d9042a7000864, 2026-12-29).** The name in a constant's declaration was left out by `same()`, which compares the kind and the place of two nodes and not their file. So a use of `b` was left out too when it stood in one file where another file declares `b`, and `a:realm.1.f.Date.pkg` was missing without a message. Here the name is no longer left out, so that this cannot happen. `same()` itself and its other callers are a task of their own (coordinator's decision).

## Why
Since T-P6-490 (on main since 2026-12-29) the front end asks which declarations use a built-in that the project changes. For each constant that uses one, `#throughConstants` goes through every name of every file again. In a profile of 10 minutes of processor and waiting time on the test files of `packages/translate/test` (main of that evening) this one function took 52 % of the processor time, and the extraction had not ended.

A user can have it: one polyfill, one constructor that a package is given, or one write whose object the source does not show is enough, and the time grows with constants times names. It starts over for each constructor and each kind of write. No answer is wrong, only late.

## Instructions
1. Collect the names of the project by their symbol once; a constant visits only its own names. What must stay (from the author of T-P6-490): the key is `symbolOf`, not the text; a name on which the checker failed is a use of every constant; a constant whose own symbol it fails to give is used by every name; the name in the declaration is left out; the first entry of a list decides the message.
2. Look at both passes, and at what is done again for each constructor and each kind of write, not only at the innermost loop.
3. The answers and their order stay: compare over all our programs.

## Acceptance criteria
- [x] A row counts the lookups for two sizes of a program with a changed built-in and many constants made by package calls, and is red when they grow worse than about linearly; the same for several constructors and several kinds of write
- [x] The front goldens and the extraction of all our programs are the same bytes as before, but for entries lost as above; each of these is named in the handoff log
- [x] The time of the program that showed it, before and after, is in the handoff log
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T20:32Z · obj-O7 · claimed → review
- **Did:** `Source.names` holds the names of the project by symbol, read once; a constant visits its own names and those on which the checker failed. The constants to take wait in a list in the order in which the old loop met them. One `Source` serves all questions about a project. A write to a member of an object that is not shown asks only the nodes that can use that member, and a constructor that is handed on only those that can name it.
- **Growth, counted** (lookups in a `Map` or a `Set` and reads of a kind; program 8 times as large): before 54 to 56 times, now 7.7 to 7.9 times, for a changed member, one and eight constructors handed to a package, one and eight kinds of write, and a checker that fails on every constant of a file.
- **Same answers:** 0 of 739 programs changed (`compare-outputs --package front`, 4847b24f4 to 624433f2f, both sides run). The commits after 624433f2f take out checks that had no effect; the comparison is made again on the head that lands. Old and new code beside each other on random programs, message by message and in order: equal in 535 runs before the last checks were taken out, and in 300 more on the last code; in most of them the checker fails on many names. The reviewer found one difference in 1,800 more runs: an entry that the old code lost and the new one has (see Goal). A row with the two names at one place, and one character apart, is red on the old code. Ten rows hold the exact text, made with the old code.
- **Mistakes planted:** the order of the rounds, lost names, a lost constant, the order of joined lists, the first use by place, keys and unnamed reads left out, the chain of constants, names added again: found by the new rows; constants that are not asked: by the table. Three had no effect (the name in the declaration itself, a name added twice, the order of two uses at one place), so that code is gone. Not found, and only time: one `Source` for each question, and every node asked for each constructor.
- **Not run yet:** the whole front suite and the time of the program that showed it (box 3); both after the yes to the content.
- **Review by a868d9042a7000864:** yes to the content of 4a300081a. For `done`: the comparison, the whole front suite and the time, on one head.

### 2026-12-29T22:10Z · obj-O7 · the comparison and the time
- **Same answers:** 0 of 739 programs changed (`compare-outputs --package front`, 4847b24f4 to 6531fc2da, exit 0), so there is no difference to name.
- **Time of the program that showed it** (the test files directly in `packages/translate/test`, 809 modules, 13,259 declarations): before, not ended after 10 min; now 187 s on the clock and 93 s of processor time, 2.0 GiB, load 40 to 50. Only 12 declarations are extracted there: two of the files reach `node:inspector`, and TSL-E248 refuses what is beside them. The question about changed built-ins is asked before that.
- **Not run by me:** the whole front suite; ae7abec53ee039d37 runs it once on the head above T-P6-574, 652, 646 and 653.

### 2026-12-29T23:16Z · obj-O1-rev-430 · review → done (head 8f4e48adf)
- **Did:** read the code against the rule that it replaces; the review found an entry that the old code lost, and it has a row.
- **Acceptance:** met but for `pnpm check` (the sentinel). Whole suites: in the gate. By the coordinator's order (2026-12-29) the gate itself is the whole run for this stack (PROTOCOL §9.2).
- **By the author, not repeated by me:** 0 of 739 programs changed; 4751 of 4753 tests in 31 files, the two red rows were guard rows and are repaired on the stack.
- **Not run by me:** the whole suites, the comparison, a full check.
- **By the author on 49e52256d, not repeated by me:** the four lower-panic files with the three changed-built-in files 1801, 23 guard files 514, the other touched files 922, what `affected-tests.mjs` names beyond them 186, static steps exit 0. The two commits after it change task files and the report digest only; every generator ran, and no golden, corpus file or recording moved.
- **Recordings, regenerated artifacts, flakes, baseline-only:** the report digest: 254 declarations with proven theorems for 253, by T-P6-635; 956 theorems proven as before. No flakes. Baseline-only: no.
- **Valid for:** this head with the other five tasks of the stack, and one move in which range-diff shows only "=".
