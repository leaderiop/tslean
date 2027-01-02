---
id: T-P6-882
title: "The imports of all package files are one question, and only a type reference is asked whether it is a tuple or an array"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T08:23Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/support/lower-panic-sweep.ts"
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

- [ ] The same answers in the tests of the second program, with a lost answer too
- [ ] The number of questions about imports does not grow with the number of package files
- [ ] No type that is no reference is a tuple or an array for the checker, and none is asked
- [ ] Number of questions before and after

## Progress log
