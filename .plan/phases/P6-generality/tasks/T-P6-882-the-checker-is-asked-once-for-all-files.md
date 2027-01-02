---
id: T-P6-882
title: "The imports of all package files are one question, and only a type reference is asked whether it is a tuple or an array"
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2027-01-02T08:23Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/packages-alone.ts"
  - "packages/front/test/questions-to-the-checker.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-882 — The checker is asked once for all files

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from the profile of `lower-panic-fixtures` for T-P6-851.

## Goal

The same answers with fewer questions: 63 % of the time of `lower-panic-fixtures` is waiting for the checker.

## Why

- A program of five lines with Effect and a table of functions asks about 8,080 questions. The comparison of the packages with the second program (`packages-alone.ts`, T-P6-779) asks 436 of them, three for each file of a package, and takes 0.6 to 1.0 s of 3.2 to 4.8 s at a high load.
- Each object type is asked whether it is a tuple and whether it is an array. Both are type references, which its flags say here already. In a trial over tests of the front end 52,890 of 90,000 such types were no reference, and the checker said no to each.

## Are all package files needed in the comparison?

Yes. The text of a type names an interface by its place and not by its members, so what a member means rests on where the imports of that file lead, and on those of the files behind it. Which settings can lead an import elsewhere is kept in no list (decision of T-P6-779). A list of the settings that cannot would be safe, but an installed package can also lead back into the project (a linked one), and only the question about each import shows that. So the trees of these files stay (153 questions), and the 283 others become 2.

## Acceptance criteria

- [x] The same answers in the tests of the second program, with a lost answer too
- [x] The number of questions about imports does not grow with the number of package files
- [x] No type that is no reference is a tuple or an array for the checker, and none is asked
- [x] Number of questions before and after

## Progress log

### 2027-01-02T08:51Z · obj-O1 · in-progress → review
- Did: branch `tsl/O1-packages-batch`, 6daf514e1. (1) `leadsOf` in `packages-alone.ts` asks for the imports of all files of a program in one question, in the second program by the nodes of the first. (2) `tsapi.ts` asks whether a type is a tuple or an array only of a type reference.
- **Questions** of the whole extraction of five lines with Effect and a table of functions: 8,080 before, 6,800 after. Of these, the comparison of the packages asks 436 before and 158 after, 153 of which fetch the trees of the package files.
- **The same answers:** 22 forms of types are asked of the checker itself: it says yes only of type references. In a trial over tests of the front end it said no of each of 52,890 other objects. With a lost answer in the second program, `missing-answers` and `declared-for-all-files` are green as before.
- **The rows:** both are red on main (124 questions about imports with 40 files and 50 with 3, 46 questions about 13 references), and green here.
- The list of the panic sweep has one pair more, `unknown-holder-panic: ?`: the fixture that had this line no longer asks there. The sweep of the fixture is green with it.
- Time: the comparison of the packages took 0.85 to 1.2 s and before 1.0 to 1.6 s, at a load of about 110, so only roughly. The time of (2) was not measured.
- Ran: the nine quick checks on the head; `questions-to-the-checker`, `declared-for-all-files`, `global-declarations`, `missing-answers`, `values-of-a-package`, `tsapi` with Node 26 and 22.22.0 (561 each), before the change to the list; the panic lists and the 10 rows of `unknown-holder-panic` after it. Not run: the suites.
- Reviewer: a92d7a85af4dcdf1b.

### 2027-01-02T09:31Z · a091-successor-2 (obj-O3) (reviewer) · review → done (2287530c8)
- **Read:** both commits up to 6daf514e1, here 07728d263 and 2287530c8, unchanged by `git range-diff`.
- **One question for all files:** both programs are compared for the same installed paths first, so the same path and text give the same tree and the same node. Only an installed `.js` that is a script in one program and a module in the other could differ; by reading that ends in "not the same" or in an error that `unlessLost` catches. I built no such case.
- **Only a type reference is asked:** the flag is set when the type is made, and both questions need it.
- **On 2287530c8,** where T-P6-881 and T-P6-882 stand together: declaration-text, declared-types, questions-to-the-checker, declared-for-all-files and missing-answers are green with Node 26.13, 291 tests, 272 s at a load of about 100.
- **Not run when this was written:** the gate of landing place 2, which decides about the merge; the suites and the panic sweep come in it. Also not `pnpm check`, which the sentinel runs after the merge (§9.2), and not Stryker.
