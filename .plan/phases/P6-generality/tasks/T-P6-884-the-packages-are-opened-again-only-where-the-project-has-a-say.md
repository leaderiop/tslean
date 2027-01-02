---
id: T-P6-884
title: "The packages are opened a second time only where the project has a say in them"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T08:32Z
size: M
priority: critical-path
depends_on: [T-P6-881, T-P6-882]
human_gate: null
touches:
  - "packages/front/test/support/says-of-packages.ts"
  - "packages/front/test/packages-alone.test.ts"
  - "packages/front/src/lower/package-copies.ts"
  - ".plan/mutation-scope.json"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "docs/getting-started.md"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/fixtures/panic-visible-calls/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/cli/test/libraries-against-node.test.ts"
  - "packages/front/src/lower/packages-alone.ts"
  - "packages/front/src/lower/package-types.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/src/declared-types.ts"
  - "packages/front/test/declaration-text.test.ts"
  - "packages/front/test/declared-for-all-files.test.ts"
  - "packages/front/test/questions-to-the-checker.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-884 — The packages are opened again only where the project has a say in them

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, who made it critical-path.

## Goal

A program with Effect is read with a fraction of the questions to the checker, and no project that changes what a package says is overlooked.

## Why

- A program of five lines with Effect and a table of functions asks about 8,080 questions. About 6,400 of them write one type in words, that of `pipe` with its many overloads, in the project's program and in a second one that has the packages without the project (T-P6-779, T-P6-537).
- The words find a project that changes what a name in a package means. That the declaration is the same one is compared before, and does not show it.
- Where the project has no say in the packages, the second program would say what the first says. In a first trial the whole extraction then asks 939 questions. Nothing is stored.

## When the second program is not opened

Each setting is in a list of those that say nothing about a type or a place, or is given to the second program as it is. Each file of the project is a module of TypeScript that adds nothing outside itself. Each import of a package file leads to a package file. Anything else, and each setting that TypeScript adds, is compared as before: no list says which settings are dangerous (decision of T-P6-779).

## Acceptance criteria

- [ ] Each way in `declared-for-all-files.test.ts` is caught as before
- [ ] A row, caught or shown to be the same, for each way in which nobody writes of the package and the programs could differ: `@types` that are taken in by themselves, and from which folder; the order of files where declarations of one name are merged or overloads joined; `lib` and a `/// <reference>` in a file of the project; `customConditions`; `moduleSuffixes`; `preserveSymlinks`; `imports` and `type` in the project's `package.json`; two copies of one package; a file of the project inside a package's folder
- [ ] Each answer computed both ways over the tests with packages, and each difference explained
- [ ] For each form that was refused only for want of a comparison and is now accepted, a program that runs in Node against its theorem
- [ ] Number of questions before and after
- [ ] Review by ab8aa09ce4c03d8c2, who has not seen the idea

## Progress log
