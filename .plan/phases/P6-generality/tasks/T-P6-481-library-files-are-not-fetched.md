---
id: T-P6-481
title: "Opening a project fetches the syntax tree of every library file and throws it away"
phase: P6
lane: front
status: done
owner: obj-O3-375
claimed_at: 2026-12-28T07:51Z
size: S
priority: critical-path
depends_on: [T-P6-477]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/test/project-opening.test.ts"
  - "scripts/record-tsir.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-481 — A library file is not fetched to find out that it is one

> **Filed 2026-12-28T07:51Z under PROTOCOL §16** by obj-O3-375, found while the sweeps of injected panics were measured.

## Goal
`withProject` fetches the source files of the project and no others.

## Why
`withProject` asks the checker process for each file of the program, with its whole syntax tree, and only then whether it is a library file. The tree of the DOM library alone is about 2 MB. Measured on this machine, processor milliseconds of one extraction, both processes: the fixture `panic` (no DOM) 733 → 633, the fixture `expr` (with DOM) 1,288 → 845. Every test that opens a project pays it, and every run of a user.

The checker answers by NAME whether a file is a library's (`getSourceFileMetadata`).

## Instructions
1. Ask by name first; fetch only what is left.
2. The whole result of the extraction (program, outcomes, errors, advisories) is equal to the one before, for every fixture project of the front end and the projects of the corpus.
3. A test that fails when a library file is fetched that nobody asked for.

4. The same in `scripts/record-tsir.mjs` (`loadedFiles`), which fetches each library file only to ask whether it is one.
5. Say what could rely on the fetch: global augmentations, `lib` references, merged declarations. The recorded programs and qadi as one program give the same bytes, the same refusals, the same order. The reviewer is a868d9042a7000864; it lands alone, because it changes the product.

## Acceptance criteria
- [x] Instruction 2, with the number of projects
- [x] The test of instruction 3 is red on the code before
- [x] Processor time of an extraction before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Requests that are asked again in the same run: half of 1,008,000 over 201 fixture projects. Some answers come back with other flags or another symbol id, so a memo there needs a proof of its own.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T08:27Z · obj-O3-375 · claimed → review
- **Head:** bf76485b2 on `tsl/T-P6-481-library-files`, which stands on cc95adb79 of T-P6-477.
- **Did:** `withProject` asks `getSourceFileMetadata` by name and fetches what is left. `record-tsir.mjs` (`loadedFiles`) asks by name too.
- **The whole result is equal, byte for byte, old code against new** (program, outcomes, their order; for all but the first line also the errors):
  - 669 fixture projects of the repository, 33,642 declarations;
  - 2,062 programs that the front tests write, captured from their runs, 44 of them with errors or refused as a project;
  - qadi's core as one project: 73 files, 995 declarations, 515 refused, 1.29 MB.
  - `record-tsir.mjs --check`: all 435 recordings are what the front end gives.
- **What could rely on the fetch:** nothing found. It is a read: the client decodes the answer and keeps it in a cache that only `getSourceFile` asks; nothing in the front end lists that cache. A declaration in the library is still fetched when somebody resolves it, through the same call. Augmentations, `lib` references and merged declarations are the checker's, which loads the whole program before we ask. A program with all of them (`lib="dom"` by reference, `declare global` for `ReadonlyArray`, `String` and `Error`, `declare module "effect"`, a `.d.ts` of its own) gives the same bytes, whichever code runs first. Not read: the source of the checker process, which is a binary here.
- **The test:** `project-opening.test.ts`; on the code before, 222 files are fetched instead of 4.
- **Processor seconds, one run each, before → after:** alias-chains 44.2 → 23.5, ts-nocheck 9.1 → 3.5, lower-panic-classes 129.3 → 82.7, class-heritage 3.3 → 2.9, origin 3.9 → 2.4, lower-expr 17.2 → 6.8, cli pipeline 16.9 → 12.6. Together 224 → 134. The runs before came first, under more load, so a part of the gain can be that; one extraction alone, measured in turns: `panic` 733 → 633 ms, `expr` 1,288 → 845 ms.
- **Tests:** 15 files, 1,421 rows green; the types clean. No hand mutants.
- **Next:** the review by a868d9042a7000864; then its own landing after T-P6-477.

### 2026-12-28T09:49Z · obj-O1-rev-430 · review → done
- Did: reviewed bf76485b2 against cc95adb79; no change of mine to the code. The head rebased onto main 696c419f5 is 5a22dca22, one commit, equal to bf76485b2 (`git range-diff`: `=`).
- Acceptance, run on bf76485b2: `vitest run` of project-opening, project, origin, specs and ts-nocheck of `packages/front/test`: exit 0, 119 passed. `project-opening.test.ts` on cc95adb79: 1 failed, 222 files fetched instead of 4, as the entry above says. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 85550c4bc4a7a51a33dfaab678458881749704b4 (5a22dca22); base 696c419f5.
- Baseline-only: no
- Probes: 30 small projects of my own, `extractProgram` and `extractTypeValid`, each at two repository roots, old code and new code in one process, old first and then new first: 240 comparisons, no difference (refusals and thrown errors included). They have a linked package (its source or its `.d.ts`, also a root file, also with `preserveSymlinks`), a `.d.ts` and a `.ts` inside `node_modules` that is a root file, first and last, or reached by a relative import, one package of the same version in three places (also with a copy of the project's own), global and module augmentations from the project and from a package, `lib` and `path` references, `types` and `typeRoots`, a replaced library file, `noLib` with an own library, files called `lib.es5.d.ts`, JSON and JavaScript, project references, a project inside `node_modules`, one opened through a link, and names with spaces, `%`, `#` and other letters.
- Probes, the answer by name: for each file of these 30 programs `getSourceFileMetadata(name)` agrees with what the two old questions say of the fetched file; no file lacks an answer. The client reads both from the same request; only the path could differ, and it did not.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: 5a22dca22. My runs were on bf76485b2; on 5a22dca22 the author ran project-opening, ts-nocheck and program-config (107 tests green), which I did not repeat. The comparisons of 669 projects, 2,062 programs, qadi and the 435 recordings are the author's; I did not repeat them.
- Deviations: none.
- Open: the checker process is a binary and was not read, so that a fetch has no effect in it rests on the comparisons.
- Next: lands alone; the author starts the gate.
