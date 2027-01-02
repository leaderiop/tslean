---
id: T-P6-881
title: "Whether a declaration file adds to the global scope is told by its text, and only the rest is fetched from the checker"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T07:54Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/declared-types.ts"
  - "packages/front/src/declaration-text.ts"
  - "packages/front/test/declaration-text.test.ts"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-881 — A declaration file is judged by its text

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from the profile of `lower-panic-fixtures` for T-P6-851.

## Goal

`filesRead` in `declared-types.ts` gives the same files as today, and fetches only those of them whose text leaves it open.

## Why

It asks the checker for the tree of every declaration file that the program loads, only to see whether the file adds to the global scope or to another module. In a program of one line with Effect these are 168 files, and the fetch of all 248 with the library's takes 215 to 236 ms of an extraction of 2.7 s. In `lower-panic-fixtures` it is 61 s of 1,307, the second dearest place. The user pays it in each extraction, the first one too, so a store in the process does not help him.

## Instructions

1. The text says "it adds nothing" only where that is certain: the first words after comments are an import or an export that make it a module, and nowhere stands what could be a `declare global` or a `declare module "x"`, comments included. Anything else, also a file that cannot be read, is asked of the checker as today.
2. A trial of 3,001 declaration files of our packages decided 2,555 by their text, none wrongly.

## Acceptance criteria

- [ ] The same answer as the tree for every declaration file of our installed packages, and for each form of a module, a script and an addition that TypeScript has
- [ ] A row for each thing that looks like the one and is the other: words in comments, in strings, escapes, `export as namespace`, `import a = b.c`, an empty file
- [ ] Time and instructions of the first extraction of an Effect program, before and after

## Progress log
