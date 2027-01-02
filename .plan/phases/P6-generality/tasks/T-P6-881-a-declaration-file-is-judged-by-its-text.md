---
id: T-P6-881
title: "Whether a declaration file adds to the global scope is told by its text, and only the rest is fetched from the checker"
phase: P6
lane: process
status: done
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

- [x] The same answer as the tree for every declaration file of our installed packages, and for each form of a module, a script and an addition that TypeScript has
- [x] A row for each thing that looks like the one and is the other: words in comments, in strings, escapes, `export as namespace`, `import a = b.c`, an empty file
- [x] Time and instructions of the first extraction of an Effect program, before and after

## Progress log

### 2027-01-02T08:14Z · obj-O1 · in-progress → review
- Did: branch `tsl/O1-declared-text`, ab02009f4. `declaration-text.ts` says of a text that it surely adds nothing: the first words after the comments make it a module, and nowhere stands what could be `declare global`, a namespace of that name, `declare module "x"` or an escape. `filesRead` reads each file, and asks the checker for the tree only where the text does not say that, or cannot be read.
- **Text and tree:** 32 forms (modules, scripts, additions, and what looks like one), and every declaration file of the installed `effect`, `typescript`, `vitest`, `@effect/vitest`, `js-yaml` and `@types/node` whose text is sure. None differs.
- **Measured,** the first extraction of a program of two lines with Effect, in turns at a load of about 80: 167 to 321 ms for these trees before, 13 to 17 after; 15.6 to 16.0 G instructions before, 14.2 to 15.4 after.
- What a file says is read from the disk, as the checker read it a moment before. A file that changes in between could be judged by another text than the checker had.
- Ran: the nine quick checks; `declaration-text`, `declared-types`, `declared-types-report`, `reliance-id-collision`, `import-layers`, `mutation-scope` with Node 26 and 22.22.0 (197 each), before the last change, which is in the test file only; after it `declaration-text`, `program-config`, the two checks that were red for it, and the panic lists (3 passed). Not run: the suites.
- Reviewer: a92d7a85af4dcdf1b.

### 2027-01-02T09:31Z · a091-successor-2 (obj-O3) (reviewer) · review → done (2287530c8)
- **Read:** the three commits up to ccd9b5b75, here 8fe4bd06a to 02ca0f2cc, unchanged by `git range-diff`. The second one repairs what I had found: a broken beginning, an odd space and a comment behind a word are unclear now and go to the checker.
- **Text against tree:** 26,353 different random texts, real and damaged export and import lines with odd spaces and a `declare module` or `declare global` behind most. The text was called sure 2,237 times, and the tree never disagreed. Limits: one line and one declaration a file, `.d.ts` under nodenext, one seed. The trial is not kept.
- **On 2287530c8,** where T-P6-881 and T-P6-882 stand together: declaration-text, declared-types, questions-to-the-checker, declared-for-all-files and missing-answers are green with Node 26.13, 291 tests, 272 s at a load of about 100.
- **Not run when this was written:** the gate of landing place 2, which decides about the merge; the suites and the panic sweep come in it. Also not `pnpm check`, which the sentinel runs after the merge (§9.2), and not Stryker.
