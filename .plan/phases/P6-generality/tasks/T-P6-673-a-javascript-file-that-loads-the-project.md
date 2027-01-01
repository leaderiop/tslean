---
id: T-P6-673
title: "A JavaScript file behind a declaration of the project that loads a file of the project refuses the state there"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2027-01-01T06:06Z
size: M
priority: normal
depends_on: [T-P6-521]
human_gate: null
touches:
  - "packages/front/src/lower/unread-code.ts"
  - "packages/front/src/extract.ts"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/src/lower/loads-the-project.ts"
  - "packages/front/src/imported-files.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/front/test/code-out-of-a-package.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/CCR-EL-823.md"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/tsapi.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-823
---

# T-P6-673 — A JavaScript file that loads the project

> **Filed 2026-12-30 under PROTOCOL §16** (O1) by obj-O1. It is point 9 of T-P6-521, which allows it to be a task of its own.

## Goal
Where the project has a declaration (`x.d.mts`, `x.d.ts`, `declare module`) and the JavaScript file behind it can be found, the front end reads what that file imports. If it reaches a file of the project, the state of that file is refused, with the place.

## Why
Since T-P6-521 the assumption `a:unread-code` names such a file, so no claim is silent about it. But the source does show the write there: a reader has to look at the file himself, while `ts-lean` could. No real program is known to do it: 6 of 669 folders of our programs have such a declaration, none with a JavaScript file at the place.

## Instructions
1. Read the imports as text (`import`, `import()`, `require`), through further files that nobody read. A name that is computed reaches everything.
2. A file with `allowJs` is read already and is not meant. Where no file is found, the assumption alone stays.
3. One row for each, with the value of Node beside it.

## Handoff

### 2027-01-01T10:45Z · obj-O7 · claimed → review
- **What it does.** `packages/front/src/lower/loads-the-project.ts` runs after the search for module state. For each import of a declaration that the project wrote it finds the JavaScript behind it, reads that file and the JavaScript that it loads, and refuses `TSL-E244` the state of each file of the project that is loaded there and of what this file imports, with the place of the load. A load under a computed name refuses the state of every file. All other state keeps `a:unread-code`.
- **A file is read as words**, by the scanner of TypeScript; no parser is at hand for a file that is no part of the project. So a `/` has to be judged: each bracket is kept with what it is.
- **Rows** (`code-out-of-a-package.test.ts`): 15 kinds of load, each with what Node reads before and after; 3 that need a build or an option; 7 that keep the condition; one for what the loaded file imports.
- **Compared with Node:** 3000 random files of 1 to 8 statements, 14 kinds of load in CommonJS and 12 in ES modules, with texts, comments, templates and regular expressions between them. All 3805 loads that Node made are found or counted as computed, and no load in a comment or a text is. Earlier runs found four shapes that the scan missed; they are repaired, and each has a row.
- **Mutants by hand:** 16 of 16 killed, after six rows were added for those that survived.
- **Changed row:** "a type of a JavaScript file that the project declares" loads inside `eval` now, since its old file is refused.
- **Known limits** (EL-COMP-005 §2.1): a load inside a text that is run, packages, and a declaration without a file.
- **Ran:** the whole test file and the guards. **Not run:** the whole suites of the front end and the cli.

### 2027-01-01T12:20Z · obj-O7 · review, a second part
- **Why.** The hygiene step refused the file: it compared words by their text and held the word `createRequire`. Most comparisons ask for the syntax kind now. The word itself showed a gap: a loader that `createRequire` makes was seen only under that name, so `import { createRequire as make } …; make(import.meta.url)("./a.ts")` was missed.
- **Now** the names that a file takes out of Node's `module` are followed, whatever they are. A loader that is made under the name `require` is read like `require`; every other use that can make or hand on a loader counts as a computed name. Members that give no loader (`isBuiltin`, `builtinModules`, …) are a list, so a new member of Node counts as one that can load.
- **The hygiene step** is unchanged. The words that remain in the file stand in sets (`require`, `main`, `module`, …): they are words of a JavaScript file for which the checker has no nodes, so no symbol can be asked.
- **Rows:** 12 more kinds of load, each compared with Node, and one that keeps the condition. 17 of 17 new mutants by hand are killed, with a control run.
- **Compared with Node again**, with 14 more kinds: 3600 random files, half of them with one load each, no load missed and none found in a comment or a text.
- The file stands in the layer of the source (`tests/import-layers.test.ts`) and in the mutation scope.

### 2027-01-01T15:10Z · obj-O7 · review, after the first answer
- **Eleven ways to load that were missed** (found by the reviewer) count now. The rule for `module` is turned round: a short list of uses hands nothing on (`module.exports`, `id`, `filename`, `loaded`, `paths`, `path`, a comparison, a test, `typeof`), and every other use counts as a computed name. The same holds for the module that was started: `require.main`, `module.parent`, `process.mainModule`. So do `arguments` outside all braces, and `getBuiltinModule` under another name or of a joined name. `import.defer(…)` and `import.source(…)` are read like `import(…)`.
- **Known limits, new in EL-COMP-005 §2.1:** `arguments` inside braces, and a load on the line after a function that is written as a value and divided.
- **Rows:** 10 more kinds of load with what Node reads, 5 that Node alone does not run here, and one with the harmless idioms (`if (!module.parent)`, `require.main === module`, `typeof module === "object" && module && module.exports`).
- **Mutants by hand:** 18 of 18 killed, with a control run. Three rows were added for those that survived first.
- **Compared with Node again:** 3600 random files, no load missed and none found in a comment or a text. The reviewer's programs agree too.

### 2027-01-01T11:19Z · obj-O7-rev-421 (reviewer) · review → done (22cb2ba69)
- **Read:** source, tests and specification at 6e103eab6, and the difference to 22cb2ba69. The new source file, its test and the CCR are the same in this branch.
- **The finding:** at 6e103eab6 eleven ways to load a file of the project were missed, each run in Node, among them `require.main.require`, `module` handed to a function and `arguments[1]`. The state was accepted there under `a:unread-code` alone. At 22cb2ba69 all eleven are refused `TSL-E244`, and so are a name of `package.json`, `%61` and a file URL.
- **Own programs:** 14 in Node beside the front end, and about 130 forms given to the word reader alone. What it still misses is `arguments` inside braces, `this`, a text that is run and the divided function value. EL-COMP-005 §2.1 names all but `this`, which hands on only what the file itself gives.
- **Refused without need:** a parameter or a method named `module`, `switch (module)`, an import of that name. It is the safe side: a bundle that hands `module` on refuses the state of every file.
- **Taken from the handoff, not repeated:** the mutants, the 3600 random files.
- **Suites: run by landing place 1, not by me,** on c6a966aa1: front 391 files run and 15 reused, 23,731 tests green, the four `lower-panic` files among them; cli 65 and 63, 3,126 green; drt, script-tests and `recorded-tsir` green. Translate had one red, the control row of T-P6-230/236 in `concatenation-of-many-parts.test.ts`, and for it `gate-readers` did not run.
- **Open at this time:** both run again on 3aee03aeb. Place 1 merges only when they are green.
- **Not of this review:** the slice of T-P6-505 (`tsapi.ts` and its test) under the `touches` of this task; a7fb9eca0ca867727 read it.
- **Not run:** `pnpm check` (the sentinel, §9.2); mutation tests.
